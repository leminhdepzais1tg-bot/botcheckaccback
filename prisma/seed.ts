import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Bắt đầu khởi tạo dữ liệu hệ thống HỒNG HẢI MEDIA ---');

  // 1. Khởi tạo Permissions
  const permissionDefinitions = [
    { code: 'dashboard.view', module: 'admin', description: 'Xem thống kê dashboard' },
    { code: 'users.read', module: 'users', description: 'Xem danh sách người dùng' },
    { code: 'users.update', module: 'users', description: 'Cập nhật / khóa tài khoản' },
    { code: 'users.roles', module: 'users', description: 'Phân quyền người dùng' },
    { code: 'wallet.read', module: 'wallet', description: 'Xem ví và lịch sử giao dịch' },
    { code: 'wallet.adjust', module: 'wallet', description: 'Điều chỉnh số dư thủ công (có audit log)' },
    { code: 'products.manage', module: 'products', description: 'Thêm/sửa/ẩn/xóa sản phẩm & danh mục' },
    { code: 'orders.read', module: 'orders', description: 'Xem toàn bộ đơn hàng' },
    { code: 'orders.process', module: 'orders', description: 'Xử lý / giao / hoàn thành đơn hàng' },
    { code: 'orders.refund', module: 'orders', description: 'Hủy và hoàn tiền đơn hàng' },
    { code: 'support.reply', module: 'support', description: 'Trả lời ticket hỗ trợ khách hàng' },
    { code: 'cms.manage', module: 'cms', description: 'Quản lý banner, logo, cài đặt website' },
    { code: 'audit.read', module: 'audit', description: 'Xem nhật ký quản trị hệ thống' },
  ];

  const permissions = [];
  for (const def of permissionDefinitions) {
    const p = await prisma.permission.upsert({
      where: { code: def.code },
      update: {},
      create: def,
    });
    permissions.push(p);
  }

  // 2. Khởi tạo Roles & gán Permissions
  const roleDefinitions: Record<string, string[]> = {
    SUPER_ADMIN: permissionDefinitions.map((p) => p.code),
    ADMIN: permissionDefinitions.filter((p) => p.code !== 'users.roles').map((p) => p.code),
    MODERATOR: ['dashboard.view', 'users.read', 'products.manage', 'orders.read', 'support.reply'],
    SUPPORT: ['users.read', 'orders.read', 'support.reply'],
    FULFILLMENT: ['orders.read', 'orders.process'],
    CUSTOMER: [],
  };

  for (const [roleName, codes] of Object.entries(roleDefinitions)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        description: `Vai trò ${roleName} trong hệ thống`,
        isSystem: true,
      },
    });

    for (const code of codes) {
      const perm = permissions.find((p) => p.code === code);
      if (perm) {
        await prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: { roleId: role.id, permissionId: perm.id },
          },
          update: {},
          create: { roleId: role.id, permissionId: perm.id },
        });
      }
    }
  }

  // 3. Khởi tạo 5 cấp bậc thành viên
  const tiers = [
    { name: 'Thành viên thường', slug: 'member', minTotalSpent: 0, discountPercent: 0, badgeColor: '#64748b', sortOrder: 1 },
    { name: 'Bạc', slug: 'silver', minTotalSpent: 1000000, discountPercent: 2, badgeColor: '#94a3b8', sortOrder: 2 },
    { name: 'Vàng', slug: 'gold', minTotalSpent: 5000000, discountPercent: 5, badgeColor: '#f59e0b', sortOrder: 3 },
    { name: 'Kim cương', slug: 'diamond', minTotalSpent: 20000000, discountPercent: 8, badgeColor: '#06b6d4', sortOrder: 4 },
    { name: 'VIP', slug: 'vip', minTotalSpent: 50000000, discountPercent: 12, badgeColor: '#8b5cf6', sortOrder: 5 },
  ];

  for (const tier of tiers) {
    await prisma.membership.upsert({
      where: { slug: tier.slug },
      update: {},
      create: tier,
    });
  }

  // 4. Khởi tạo tài khoản Super Admin (lấy mật khẩu từ biến môi trường)
  const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
  const defaultTier = await prisma.membership.findUniqueOrThrow({ where: { slug: 'vip' } });
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@honghaimedia.vn';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe_StrongPass#2026!';

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MB
      timeCost: 3,
      parallelism: 4,
    });

    await prisma.user.create({
      data: {
        username: 'superadmin',
        email: adminEmail,
        passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        referralCode: `HHM-${randomBytes(4).toString('hex').toUpperCase()}`,
        roleId: superAdminRole.id,
        membershipId: defaultTier.id,
        profile: {
          create: { displayName: 'Quản trị viên Hồng Hải Media' },
        },
        walletAccount: {
          create: { balance: 0, currency: 'VND' },
        },
      },
    });
    console.log(`Đã tạo tài khoản Super Admin: ${adminEmail}`);
  }

  // 5. Khởi tạo phương thức thanh toán
  await prisma.paymentMethod.upsert({
    where: { code: 'VIETQR' },
    update: {},
    create: {
      code: 'VIETQR',
      name: 'Chuyển khoản VietQR 24/7',
      description: 'Tự động cộng tiền sau khi ngân hàng xác nhận webhook hợp lệ',
      minAmount: 10000,
      maxAmount: 100000000,
      isActive: true,
      sortOrder: 1,
    },
  });

  console.log('--- Hoàn tất Seed Database ---');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
