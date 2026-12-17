import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../config/prisma.service';
import { WalletService } from '../wallet/wallet.service';

export interface CreateOrderItemInput {
  productId: string;
  quantity: number;
}

export interface CreateOrderDto {
  userId: string;
  items: CreateOrderItemInput[];
  couponCode?: string;
  customerNote?: string;
  idempotencyKey: string;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
  ) {}

  private generateOrderCode(): string {
    return `HHM-ORD-${Date.now().toString().slice(-6)}-${randomBytes(2).toString('hex').toUpperCase()}`;
  }

  /**
   * Tạo đơn hàng và thanh toán trực tiếp qua Ví nội bộ bằng Transaction nguyên tử:
   * - Kiểm tra tồn kho & trạng thái sản phẩm
   * - Áp dụng chiết khấu cấp bậc thành viên (Membership)
   * - Kiểm tra & khóa lượt dùng mã giảm giá (Coupon)
   * - Trừ số dư ví qua WalletService (có Ledger & Idempotency Key)
   * - Trừ tồn kho an toàn & ghi nhận lịch sử đơn hàng
   */
  async createAndPayWithWallet(dto: CreateOrderDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Giỏ hàng đang trống.');
    }

    for (const item of dto.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new BadRequestException('Số lượng sản phẩm phải là số nguyên dương.');
      }
    }

    // Chống tạo đơn trùng lặp bằng idempotencyKey
    const existingOrder = await this.prisma.order.findFirst({
      where: {
        transactions: {
          some: { idempotencyKey: `order:${dto.idempotencyKey}` },
        },
      },
      include: { items: true },
    });
    if (existingOrder) {
      return existingOrder;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      include: { membership: true, profile: true },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người mua.');
    }

    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    if (products.length !== productIds.length) {
      throw new NotFoundException('Một hoặc nhiều sản phẩm không tồn tại.');
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    let subtotal = new Prisma.Decimal(0);

    const preparedItems = dto.items.map((reqItem) => {
      const product = productMap.get(reqItem.productId)!;
      if (product.status !== 'ACTIVE') {
        throw new BadRequestException(`Sản phẩm "${product.name}" hiện không mở bán.`);
      }
      if (product.stockQuantity < reqItem.quantity) {
        throw new ConflictException(
          `Sản phẩm "${product.name}" chỉ còn ${product.stockQuantity} sản phẩm.`,
        );
      }

      const unitPrice = product.salePrice ?? product.price;
      const lineTotal = unitPrice.mul(reqItem.quantity);
      subtotal = subtotal.add(lineTotal);

      return {
        productId: product.id,
        productName: product.name,
        quantity: reqItem.quantity,
        unitPrice,
        totalPrice: lineTotal,
        currentStock: product.stockQuantity,
      };
    });

    // Chiết khấu theo cấp độ thành viên
    const vipDiscountRate = user.membership?.discountPercent ?? new Prisma.Decimal(0);
    const vipDiscount = subtotal.mul(vipDiscountRate).div(100);

    let afterVipSubtotal = subtotal.sub(vipDiscount);
    if (afterVipSubtotal.lt(0)) afterVipSubtotal = new Prisma.Decimal(0);

    // Kiểm tra mã giảm giá nếu có
    let couponDiscount = new Prisma.Decimal(0);
    let couponId: string | undefined;

    if (dto.couponCode) {
      const normalizedCode = dto.couponCode.trim().toUpperCase();
      const coupon = await this.prisma.coupon.findUnique({
        where: { code: normalizedCode },
      });

      const now = new Date();
      if (
        !coupon ||
        !coupon.isActive ||
        coupon.startsAt > now ||
        coupon.expiresAt < now
      ) {
        throw new BadRequestException('Mã giảm giá không hợp lệ hoặc đã hết hạn.');
      }

      if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
        throw new BadRequestException('Mã giảm giá đã hết lượt sử dụng.');
      }

      if (afterVipSubtotal.lt(coupon.minOrderAmount)) {
        throw new BadRequestException(
          `Đơn hàng tối thiểu ${coupon.minOrderAmount.toString()} VND để áp dụng mã này.`,
        );
      }

      const userUsedCount = await this.prisma.couponUsage.count({
        where: { couponId: coupon.id, userId: user.id },
      });
      if (userUsedCount >= coupon.perUserLimit) {
        throw new BadRequestException('Bạn đã đạt giới hạn sử dụng mã giảm giá này.');
      }

      if (coupon.discountType === 'PERCENTAGE') {
        couponDiscount = afterVipSubtotal.mul(coupon.discountValue).div(100);
        if (coupon.maxDiscount && couponDiscount.gt(coupon.maxDiscount)) {
          couponDiscount = coupon.maxDiscount;
        }
      } else {
        couponDiscount = coupon.discountValue;
      }

      if (couponDiscount.gt(afterVipSubtotal)) {
        couponDiscount = afterVipSubtotal;
      }

      couponId = coupon.id;
    }

    const totalDiscount = vipDiscount.add(couponDiscount);
    let totalAmount = subtotal.sub(totalDiscount);
    if (totalAmount.lt(0)) totalAmount = new Prisma.Decimal(0);

    const orderCode = this.generateOrderCode();

    // Tạo đơn hàng ở trạng thái PENDING_PAYMENT, trừ ví, cập nhật tồn kho & coupon
    const order = await this.prisma.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          orderCode,
          userId: user.id,
          couponId,
          subtotal,
          discountAmount: couponDiscount,
          vipDiscount,
          totalAmount,
          paymentMethod: 'WALLET',
          status: OrderStatus.PENDING_PAYMENT,
          customerNote: dto.customerNote,
          items: {
            create: preparedItems.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
            })),
          },
        },
        include: { items: true },
      });

      // Trừ tồn kho an toàn có điều kiện số lượng >= quantity
      for (const item of preparedItems) {
        const decResult = await tx.product.updateMany({
          where: {
            id: item.productId,
            stockQuantity: { gte: item.quantity },
          },
          data: {
            stockQuantity: { decrement: item.quantity },
            soldCount: { increment: item.quantity },
          },
        });
        if (decResult.count === 0) {
          throw new ConflictException(`Hết hàng trong lúc xử lý: ${item.productName}`);
        }
      }

      // Ghi nhận lượt dùng coupon nếu có
      if (couponId) {
        await tx.coupon.update({
          where: { id: couponId },
          data: { usedCount: { increment: 1 } },
        });

        await tx.couponUsage.create({
          data: {
            couponId,
            userId: user.id,
            orderId: createdOrder.id,
            discountAmount: couponDiscount,
          },
        });
      }

      return createdOrder;
    });

    // Thực hiện trừ tiền ví qua WalletService (có Ledger + Idempotency Key)
    if (totalAmount.gt(0)) {
      await this.walletService.executeBalanceChange({
        userId: user.id,
        amount: Number(totalAmount),
        direction: 'DEBIT',
        type: 'PURCHASE',
        description: `Thanh toán đơn hàng ${order.orderCode}`,
        idempotencyKey: `order:${dto.idempotencyKey}`,
        orderId: order.id,
      });
    }

    // Chuyển đơn sang trạng thái PAID & cập nhật thống kê chi tiêu người dùng
    const paidOrder = await this.prisma.$transaction(async (tx) => {
      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.PAID,
          paidAt: new Date(),
        },
        include: { items: true },
      });

      await tx.userProfile.upsert({
        where: { userId: user.id },
        update: {
          totalOrders: { increment: 1 },
          totalSpent: { increment: totalAmount },
        },
        create: {
          userId: user.id,
          displayName: user.username,
          totalOrders: 1,
          totalSpent: totalAmount,
        },
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          type: 'ORDER',
          title: `Thanh toán thành công đơn ${order.orderCode}`,
          content: `Đơn hàng trị giá ${Number(totalAmount).toLocaleString('vi-VN')} VND đã được thanh toán qua ví và đang chờ xử lý.`,
          linkUrl: `/orders/${order.id}`,
        },
      });

      return updatedOrder;
    });

    return paidOrder;
  }
}
