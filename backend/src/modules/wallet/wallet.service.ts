import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LedgerDirection, Prisma, TransactionType } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../config/prisma.service';

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  private generateTxCode(prefix = 'TX'): string {
    return `${prefix}-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
  }

  /**
   * Trừ hoặc cộng tiền an toàn tuyệt đối bằng Database Transaction + Optimistic Locking + Ledger + Idempotency Key
   */
  async executeBalanceChange(params: {
    userId: string;
    amount: number; // Số dương
    direction: LedgerDirection;
    type: TransactionType;
    description: string;
    idempotencyKey: string;
    orderId?: string;
    externalRef?: string;
    createdById?: string;
    reason?: string;
    ipAddress?: string;
  }) {
    if (params.amount <= 0) {
      throw new BadRequestException('Số tiền giao dịch phải lớn hơn 0.');
    }

    const decimalAmount = new Prisma.Decimal(params.amount);

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Chống giao dịch trùng lặp bằng Idempotency Key
        const existingTx = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey },
        });
        if (existingTx) {
          return existingTx;
        }

        // 2. Lấy tài khoản ví hiện tại
        const wallet = await tx.walletAccount.findUnique({
          where: { userId: params.userId },
        });
        if (!wallet) {
          throw new NotFoundException('Không tìm thấy ví người dùng.');
        }
        if (wallet.isLocked) {
          throw new ConflictException('Ví người dùng hiện đang bị khóa.');
        }

        const balanceBefore = wallet.balance;
        const balanceAfter =
          params.direction === 'CREDIT'
            ? balanceBefore.add(decimalAmount)
            : balanceBefore.sub(decimalAmount);

        if (balanceAfter.lt(0)) {
          throw new BadRequestException('Số dư ví không đủ để thực hiện giao dịch.');
        }

        // 3. Optimistic Locking update (kiểm tra version để chống Race Condition)
        const updated = await tx.walletAccount.updateMany({
          where: { id: wallet.id, version: wallet.version },
          data: {
            balance: balanceAfter,
            version: { increment: 1 },
            ...(params.type === 'DEPOSIT' && {
              totalDeposited: { increment: decimalAmount },
            }),
            ...(params.type === 'PURCHASE' && {
              totalSpent: { increment: decimalAmount },
            }),
            ...(params.type === 'REFUND' && {
              totalRefunded: { increment: decimalAmount },
            }),
          },
        });

        if (updated.count === 0) {
          throw new ConflictException('Xung đột giao dịch đồng thời. Vui lòng thử lại.');
        }

        // 4. Ghi nhận Transaction
        const transaction = await tx.transaction.create({
          data: {
            txCode: this.generateTxCode(params.type.slice(0, 3)),
            idempotencyKey: params.idempotencyKey,
            userId: params.userId,
            orderId: params.orderId,
            type: params.type,
            status: 'SUCCESS',
            amount: decimalAmount,
            description: params.description,
            externalRef: params.externalRef,
            createdById: params.createdById,
          },
        });

        // 5. Ghi sổ cái bất biến (Immutable Ledger)
        await tx.walletLedger.create({
          data: {
            walletAccountId: wallet.id,
            transactionId: transaction.id,
            direction: params.direction,
            amount: decimalAmount,
            balanceBefore,
            balanceAfter,
            note: params.reason || params.description,
          },
        });

        // 6. Ghi Audit Log nếu thao tác bởi Admin
        if (params.createdById) {
          await tx.auditLog.create({
            data: {
              actorId: params.createdById,
              action: `WALLET_${params.type}`,
              entityType: 'WalletAccount',
              entityId: wallet.id,
              beforeData: { balance: balanceBefore.toString() },
              afterData: { balance: balanceAfter.toString() },
              reason: params.reason || params.description,
              ipAddress: params.ipAddress,
            },
          });
        }

        return transaction;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
