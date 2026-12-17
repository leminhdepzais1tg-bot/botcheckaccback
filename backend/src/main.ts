import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import * as cookieParser from 'cookie-parser';
import { randomBytes, timingSafeEqual } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    rawBody: true, // Cần rawBody để xác thực chữ ký HMAC Webhook thanh toán
  });

  // 1. Bảo mật HTTP Headers bằng Helmet
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // 2. Đọc Cookie an toàn
  app.use(cookieParser(process.env.SESSION_SECRET));

  // 3. Cấu hình CORS chặt chẽ cho Frontend
  const allowedOrigins = [
    process.env.FRONTEND_URL || 'http://localhost:3000',
    'https://honghaimedia.vn',
    'https://www.honghaimedia.vn',
  ];

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Không được phép truy cập từ nguồn (Origin) này.'), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'x-idempotency-key'],
  });

  // 4. CSRF Double-Submit Cookie Protection cho các phương thức làm thay đổi dữ liệu
  // (Bỏ qua webhook từ cổng thanh toán vì webhook xác thực bằng chữ ký HMAC-SHA256)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isProd = process.env.NODE_ENV === 'production';
    const cookieDomain = process.env.COOKIE_DOMAIN || undefined;

    if (!req.cookies?.hhm_csrf_token) {
      const token = randomBytes(32).toString('hex');
      res.cookie('hhm_csrf_token', token, {
        httpOnly: false, // Frontend đọc để gửi header x-csrf-token
        secure: isProd,
        sameSite: isProd ? 'strict' : 'lax',
        domain: cookieDomain,
        path: '/',
      });
    }

    const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    const isWebhookRoute = req.path.includes('/payments/webhook');

    if (mutatingMethods.includes(req.method) && !isWebhookRoute) {
      const cookieToken = req.cookies?.hhm_csrf_token;
      const headerToken = req.headers['x-csrf-token'] as string | undefined;

      if (!cookieToken || !headerToken) {
        return res.status(403).json({ message: 'Thiếu mã xác thực CSRF.' });
      }

      const bufA = Buffer.from(cookieToken, 'utf8');
      const bufB = Buffer.from(headerToken, 'utf8');
      if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
        return res.status(403).json({ message: 'Mã xác thực CSRF không hợp lệ.' });
      }
    }

    next();
  });

  // 5. Validation toàn cục & loại bỏ trường dư thừa
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api/v1');

  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`HỒNG HẢI MEDIA Backend đang chạy trên cổng ${port}`);
}

bootstrap();
