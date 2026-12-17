import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../config/prisma.service';
import { WalletService } from '../wallet/wallet.service';

@Injectable()
export class PaymentWebhookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
  ) {}

  verifyHmacSignature(rawBody: string, receivedSignature: string): boolean {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret || !receivedSignature) return false;

    const computed = createHmac('sha256', secret).update(rawBody).digest('hex');
    const sigBuffer = Buffer.from(receivedSignature, 'utf8');
    const compBuffer = Buffer.from(computed, 'utf8');

    if (sigBuffer.length !== compBuffer.length) return false;
    return timingSafeEqual(sigBuffer, compBuffer);
  }

  async handleVietQrWebhook(params: {
    rawBody: string;
    signature: string;
    payload: {
      eventId: string;
      userId: string;
      amount: number;
      bankRef: string;
      description: string;
    };
  }) {
    const isValid = this.verifyHmacSignature(params.rawBody, params.signature);

    // Lưu mọi webhook để đối soát bảo mật
    const webhookRecord = await this.prisma.paymentWebhook.upsert({
      where: { eventId: params.payload.eventId },
      update: {},
      create: {
        provider: 'VIETQR',
        eventId: params.payload.eventId,
        signature: params.signature,
        signatureValid: isValid,
        payload: params.payload,
      },
    });

    if (!isValid) {
      throw new UnauthorizedException('Chữ ký Webhook không hợp lệ.');
    }

    if (webhookRecord.processed) {
      return { status: 'ALREADY_PROCESSED' };
    }

    await this.walletService.executeBalanceChange({
      userId: params.payload.userId,
      amount: params.payload.amount,
      direction: 'CREDIT',
      type: 'DEPOSIT',
      description: `Nạp tiền VietQR: ${params.payload.description}`,
      idempotencyKey: `vietqr:${params.payload.eventId}`,
      externalRef: params.payload.bankRef,
    });

    await this.prisma.paymentWebhook.update({
      where: { id: webhookRecord.id },
      data: { processed: true, processedAt: new Date() },
    });

    return { status: 'SUCCESS' };
  }
}
