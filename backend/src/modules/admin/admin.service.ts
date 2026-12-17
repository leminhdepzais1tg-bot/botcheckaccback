import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { LedgerDirection, OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../config/prisma.service';
import { WalletService } from '../wallet/wallet.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
  ) {}

  async getDashboardMetrics() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      newUsersToday,
      totalOrders,
      ordersToday,
      pendingTransactions,
      activeProducts,
      outOfStockProducts,
      pendingFulfillmentOrders,
      revenueAgg,
      todayRevenueAgg,
      depositAgg,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.order.count(),
      this.prisma.order.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.transaction.count({ where: { status: 'PENDING' } }),
      this.prisma.product.count({ where: { status: 'ACTIVE' } }),
      this.prisma.product.count({ where: { stockQuantity: { lte: 0 } } }),
      this.prisma.order.count({
        where: { status: { in: [OrderStatus.PAID, OrderStatus.PROCESSING] } },
      }),
      this.prisma.order.aggregate({
        _sum: { totalAmount: true },
        where: {
          status: { in: [OrderStatus.PAID, OrderStatus.PROCESSING, OrderStatus.DELIVERING, OrderStatus.COMPLETED] },
        },
      }),
      this.prisma.order.aggregate({
        _sum: { totalAmount: true },
        where: {
          paidAt: { gte: startOfToday },
          status: { in: [OrderStatus.PAID, OrderStatus.PROCESSING, OrderStatus.DELIVERING, OrderStatus.COMPLETED] },
        },
      }),
      this.prisma.transaction.aggregate({
        _sum: { amount: true },
        where: { type: 'DEPOSIT', status: 'SUCCESS' },
      }),
    ]);

    return {
      totalUsers,
      newUsersToday,
      totalOrders,
      ordersToday,
      totalRevenue: Number(revenueAgg._sum.totalAmount ?? 0),
      todayRevenue: Number(todayRevenueAgg._sum.totalAmount ?? 0),
      totalDeposited: Number(depositAgg._sum.amount ?? 0),
      pendingTransactions,
      activeProducts,
      outOfStockProducts,
      pendingFulfillmentOrders,
    };
  }

  /**
   * Điều chỉnh số dư người dùng bởi Admin:
   * - Bắt buộc có lý do
   * - Ghi vào WalletLedger & AuditLog
   * - Không bao giờ xóa lịch sử giao dịch
   */
  async adjustUserBalance(params: {
    adminId: string;
    targetUserId: string;
    direction: LedgerDirection;
    amount: number;
    reason: string;
    ipAddress?: string;
  }) {
    const trimmedReason = params.reason?.trim();
    if (!trimmedReason || trimmedReason.length < 5) {
      throw new BadRequestException('Vui lòng nhập lý do điều chỉnh số dư rõ ràng (tối thiểu 5 ký tự).');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: params.targetUserId },
    });
    if (!targetUser) {
      throw new NotFoundException('Không tìm thấy người dùng cần điều chỉnh số dư.');
    }

    const txRecord = await this.walletService.executeBalanceChange({
      userId: params.targetUserId,
      amount: params.amount,
      direction: params.direction,
      type: params.direction === 'CREDIT' ? 'ADMIN_CREDIT' : 'ADMIN_DEBIT',
      description: `Admin điều chỉnh số dư: ${trimmedReason}`,
      idempotencyKey: `admin_adj:${params.adminId}:${params.targetUserId}:${Date.now()}:${Math.random()}`,
      createdById: params.adminId,
      reason: trimmedReason,
      ipAddress: params.ipAddress,
    });

    await this.prisma.notification.create({
      data: {
        userId: params.targetUserId,
        type: 'ADMIN',
        title: 'Biến động số dư từ quản trị viên',
        content: `Tài khoản của bạn được ${params.direction === 'CREDIT' ? 'cộng' : 'trừ'} ${Number(params.amount).toLocaleString('vi-VN')} VND. Lý do: ${trimmedReason}`,
        linkUrl: '/wallet',
      },
    });

    return txRecord;
  }

  async updateOrderStatus(params: {
    adminId: string;
    orderId: string;
    nextStatus: OrderStatus;
    internalNote?: string;
    ipAddress?: string;
  }) {
    const order = await this.prisma.order.findUnique({ where: { id: params.orderId } });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id },
        data: {
          status: params.nextStatus,
          internalNote: params.internalNote ?? order.internalNote,
          ...(params.nextStatus === OrderStatus.COMPLETED && { completedAt: new Date() }),
          ...(params.nextStatus === OrderStatus.CANCELLED && { cancelledAt: new Date() }),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: params.adminId,
          action: 'ORDER_STATUS_UPDATE',
          entityType: 'Order',
          entityId: order.id,
          beforeData: { status: order.status },
          afterData: { status: params.nextStatus },
          reason: params.internalNote || `Chuyển trạng thái sang ${params.nextStatus}`,
          ipAddress: params.ipAddress,
        },
      });

      await tx.notification.create({
        data: {
          userId: order.userId,
          type: 'ORDER',
          title: `Cập nhật đơn hàng ${order.orderCode}`,
          content: `Trạng thái đơn hàng của bạn hiện là: ${params.nextStatus}.`,
          linkUrl: `/orders/${order.id}`,
        },
      });

      return updated;
    });
  }
}
