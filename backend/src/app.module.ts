import { Module } from '@nestjs/common';
import { PrismaService } from './config/prisma.service';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { AuthService } from './modules/auth/auth.service';
import { AuthController } from './modules/auth/auth.controller';
import { WalletService } from './modules/wallet/wallet.service';
import { WalletController } from './modules/wallet/wallet.controller';
import { PaymentWebhookService } from './modules/payments/payment-webhook.service';
import { PaymentWebhookController } from './modules/payments/payment-webhook.controller';
import { OrdersService } from './modules/orders/orders.service';
import { AdminService } from './modules/admin/admin.service';

@Module({
  imports: [],
  controllers: [
    AuthController,
    WalletController,
    PaymentWebhookController,
  ],
  providers: [
    PrismaService,
    SessionAuthGuard,
    PermissionsGuard,
    AuthService,
    WalletService,
    PaymentWebhookService,
    OrdersService,
    AdminService,
  ],
  exports: [
    PrismaService,
    SessionAuthGuard,
    PermissionsGuard,
    WalletService,
    OrdersService,
    AdminService,
  ],
})
export class AppModule {}
