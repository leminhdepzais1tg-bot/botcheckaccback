import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../config/prisma.service';

export interface RegisterDto {
  username: string;
  email: string;
  phone?: string;
  password: string;
  referralCode?: string;
  acceptTerms: boolean;
}

export interface LoginDto {
  identifier: string; // email hoặc username
  password: string;
  ipAddress: string;
  userAgent: string;
}

@Injectable()
export class AuthService {
  private readonly MAX_FAILED_ATTEMPTS = 5;
  private readonly LOCK_DURATION_MINUTES = 15;
  private readonly SESSION_TTL_DAYS = 7;

  constructor(private readonly prisma: PrismaService) {}

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  async register(dto: RegisterDto) {
    if (!dto.acceptTerms) {
      throw new BadRequestException('Bạn phải đồng ý với điều khoản dịch vụ.');
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedUsername = dto.username.trim().toLowerCase();

    const exists = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { username: normalizedUsername }],
      },
    });

    if (exists) {
      throw new ConflictException('Email hoặc tên tài khoản đã được sử dụng.');
    }

    const customerRole = await this.prisma.role.findUniqueOrThrow({
      where: { name: 'CUSTOMER' },
    });
    const baseMembership = await this.prisma.membership.findUnique({
      where: { slug: 'member' },
    });

    let referredById: string | undefined;
    if (dto.referralCode) {
      const referrer = await this.prisma.user.findUnique({
        where: { referralCode: dto.referralCode.trim().toUpperCase() },
      });
      if (referrer) referredById = referrer.id;
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const user = await this.prisma.$transaction(async (tx) => {
      return tx.user.create({
        data: {
          username: normalizedUsername,
          email: normalizedEmail,
          phone: dto.phone?.trim(),
          passwordHash,
          status: 'ACTIVE', // Có thể chuyển sang PENDING_VERIFICATION khi bật bắt buộc SMTP
          referralCode: `HHM-${randomBytes(4).toString('hex').toUpperCase()}`,
          referredById,
          roleId: customerRole.id,
          membershipId: baseMembership?.id,
          profile: {
            create: { displayName: dto.username.trim() },
          },
          walletAccount: {
            create: { balance: 0, currency: 'VND' },
          },
        },
        select: {
          id: true,
          username: true,
          email: true,
          referralCode: true,
          createdAt: true,
        },
      });
    });

    return {
      message: 'Đăng ký tài khoản thành công.',
      user,
    };
  }

  async login(dto: LoginDto) {
    const identifier = dto.identifier.trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        profile: true,
        walletAccount: { select: { balance: true, currency: true } },
      },
    });

    if (!user) {
      await this.prisma.loginLog.create({
        data: {
          username: identifier,
          ipAddress: dto.ipAddress,
          userAgent: dto.userAgent,
          success: false,
          failReason: 'USER_NOT_FOUND',
        },
      });
      throw new UnauthorizedException('Thông tin đăng nhập không chính xác.');
    }

    // Kiểm tra khóa tạm do Brute Force
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException(
        `Tài khoản đang bị tạm khóa đến ${user.lockedUntil.toISOString()} do nhập sai nhiều lần.`,
      );
    }

    if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
      throw new UnauthorizedException('Tài khoản của bạn đã bị khóa.');
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= this.MAX_FAILED_ATTEMPTS;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + this.LOCK_DURATION_MINUTES * 60 * 1000)
            : null,
        },
      });

      await this.prisma.loginLog.create({
        data: {
          userId: user.id,
          username: identifier,
          ipAddress: dto.ipAddress,
          userAgent: dto.userAgent,
          success: false,
          failReason: shouldLock ? 'BRUTE_FORCE_LOCKED' : 'WRONG_PASSWORD',
        },
      });

      throw new UnauthorizedException('Thông tin đăng nhập không chính xác.');
    }

    // Reset bộ đếm sai và tạo Session token
    const rawSessionToken = randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawSessionToken);
    const expiresAt = new Date(Date.now() + this.SESSION_TTL_DAYS * 86400 * 1000);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.userSession.create({
        data: {
          userId: user.id,
          tokenHash,
          ipAddress: dto.ipAddress,
          userAgent: dto.userAgent,
          expiresAt,
        },
      }),
      this.prisma.loginLog.create({
        data: {
          userId: user.id,
          username: identifier,
          ipAddress: dto.ipAddress,
          userAgent: dto.userAgent,
          success: true,
        },
      }),
    ]);

    return {
      sessionToken: rawSessionToken, // Gửi qua HttpOnly, Secure, SameSite Cookie ở Controller
      expiresAt,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        displayName: user.profile?.displayName,
        role: user.role.name,
        permissions: user.role.permissions.map((rp) => rp.permission.code),
        balance: user.walletAccount?.balance ?? 0,
      },
    };
  }

  async logoutAllDevices(userId: string) {
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { message: 'Đã đăng xuất khỏi toàn bộ thiết bị.' };
  }
}
