'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Wallet,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  User,
  LogOut,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';

interface NavbarProps {
  unreadNotifications?: number;
  siteName?: string;
  logoUrl?: string | null;
}

export function Navbar({
  unreadNotifications = 0,
  siteName = 'HỒNG HẢI MEDIA',
  logoUrl = null,
}: NavbarProps) {
  const router = useRouter();
  const { user, isLoading, fetchCurrentUser, logout } = useAuthStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [darkMode, setDarkMode] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  useEffect(() => {
    fetchCurrentUser();
    const isDark = document.documentElement.classList.contains('dark');
    setDarkMode(isDark);
  }, [fetchCurrentUser]);

  const toggleTheme = () => {
    const nextDark = !darkMode;
    setDarkMode(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  const formatVND = (amount: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);

  const hasAdminAccess =
    user && ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT', 'FULFILLMENT'].includes(user.role);

  return (
    <header className="sticky top-0 z-50 glass-panel border-b border-cyan-500/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Logo HỒNG HẢI MEDIA */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
          {logoUrl ? (
            <img src={logoUrl} alt={siteName} className="h-9 w-9 rounded-xl object-cover" />
          ) : (
            <div className="h-9 w-9 rounded-xl brand-gradient flex items-center justify-center shadow-lg shadow-cyan-500/25">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
          )}
          <div className="leading-tight">
            <span className="font-extrabold tracking-tight text-base sm:text-lg brand-text-gradient block">
              {siteName}
            </span>
            <span className="text-[10px] uppercase tracking-widest text-slate-400 hidden sm:block">
              Digital Commerce Platform
            </span>
          </div>
        </Link>

        {/* Thanh tìm kiếm (Desktop & Tablet) */}
        <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md mx-2">
          <div className="relative w-full">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tài khoản số, dịch vụ media, thiết kế..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-slate-900/50 dark:bg-slate-900/80 border border-slate-700/60 focus:border-cyan-400 focus:outline-none text-white placeholder:text-slate-400 transition"
            />
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </div>
        </form>

        {/* Cụm điều khiển phải */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Đổi Dark / Light Mode */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Chuyển đổi giao diện sáng tối"
            className="p-2 rounded-xl border border-slate-700/50 hover:border-cyan-400/60 text-slate-300 hover:text-cyan-300 transition"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isLoading ? (
            <div className="h-9 w-28 rounded-xl bg-slate-800/70 animate-pulse" />
          ) : user ? (
            <>
              {/* Số dư thực tế từ Database */}
              <Link
                href="/wallet"
                title="Ví điện tử & Lịch sử giao dịch"
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-xs sm:text-sm font-semibold hover:bg-cyan-500/20 transition"
              >
                <Wallet className="h-4 w-4 shrink-0" />
                <span>{formatVND(Number(user.balance || 0))}</span>
              </Link>

              {/* Thông báo */}
              <Link
                href="/notifications"
                aria-label="Trung tâm thông báo"
                className="relative p-2 rounded-xl border border-slate-700/50 hover:border-cyan-400/60 text-slate-300 hover:text-cyan-300 transition"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </Link>

              {/* Avatar & Menu cá nhân */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-slate-700/60 hover:border-cyan-400/60 transition"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="h-7 w-7 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="h-7 w-7 rounded-lg brand-gradient flex items-center justify-center text-white text-xs font-bold">
                      {user.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="hidden lg:inline text-sm font-medium max-w-[120px] truncate">
                    {user.displayName}
                  </span>
                </button>

                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-2xl glass-panel shadow-2xl py-2 z-50">
                    <div className="px-4 py-2 border-b border-slate-700/50">
                      <p className="text-sm font-semibold truncate">{user.displayName}</p>
                      <p className="text-xs text-slate-400 truncate">@{user.username}</p>
                      <p className="text-xs text-cyan-400 font-medium mt-1 sm:hidden">
                        Số dư: {formatVND(Number(user.balance || 0))}
                      </p>
                    </div>

                    <Link
                      href="/profile"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-white/5 transition"
                    >
                      <User className="h-4 w-4 text-cyan-400" />
                      <span>Hồ sơ cá nhân</span>
                    </Link>

                    <Link
                      href="/wallet"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-white/5 transition"
                    >
                      <Wallet className="h-4 w-4 text-cyan-400" />
                      <span>Ví & Nạp tiền</span>
                    </Link>

                    {hasAdminAccess && (
                      <Link
                        href="/admin"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-purple-300 hover:bg-white/5 transition"
                      >
                        <ShieldCheck className="h-4 w-4 text-purple-400" />
                        <span>Quản trị Admin</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={async () => {
                        setProfileDropdownOpen(false);
                        await logout();
                        router.push('/auth/login');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-400 hover:bg-rose-500/10 transition mt-1 border-t border-slate-700/50"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/auth/login"
                className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium border border-slate-700/70 hover:border-cyan-400 transition"
              >
                Đăng nhập
              </Link>
              <Link
                href="/auth/register"
                className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-white brand-gradient shadow-md shadow-blue-600/25 hover:opacity-95 transition"
              >
                Đăng ký
              </Link>
            </div>
          )}

          {/* Nút mở menu Mobile */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Mở menu danh mục"
            className="md:hidden p-2 rounded-xl border border-slate-700/50 text-slate-300"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menu danh mục trên Desktop */}
      <nav className="hidden md:block border-t border-slate-800/60 bg-slate-950/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center gap-6 text-xs lg:text-sm font-medium text-slate-300 overflow-x-auto">
          <Link href="/products?category=tai-khoan-so" className="hover:text-cyan-400 whitespace-nowrap transition">
            Tài khoản số
          </Link>
          <Link href="/products?category=dich-vu-media" className="hover:text-cyan-400 whitespace-nowrap transition">
            Dịch vụ media
          </Link>
          <Link href="/products?category=dich-vu-thiet-ke" className="hover:text-cyan-400 whitespace-nowrap transition">
            Dịch vụ thiết kế
          </Link>
          <Link href="/products?category=dich-vu-ky-thuat-so" className="hover:text-cyan-400 whitespace-nowrap transition">
            Dịch vụ kỹ thuật số
          </Link>
          <Link href="/products?category=goi-thanh-vien" className="hover:text-cyan-400 whitespace-nowrap transition">
            Gói thành viên
          </Link>
          <Link href="/products?category=san-pham-dac-biet" className="hover:text-cyan-400 whitespace-nowrap transition">
            Sản phẩm đặc biệt
          </Link>
          <Link href="/support" className="hover:text-cyan-400 whitespace-nowrap transition ml-auto text-cyan-300">
            Hỗ trợ & Bảo hành
          </Link>
        </div>
      </nav>

      {/* Drawer Mobile */}
      {mobileMenuOpen && (
        <div className="md:hidden glass-panel border-t border-slate-800 px-4 py-4 space-y-3">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm sản phẩm, dịch vụ..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-slate-900/80 border border-slate-700 text-white"
            />
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </form>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Link href="/products?category=tai-khoan-so" className="p-2 rounded-lg bg-white/5">Tài khoản số</Link>
            <Link href="/products?category=dich-vu-media" className="p-2 rounded-lg bg-white/5">Dịch vụ media</Link>
            <Link href="/products?category=dich-vu-thiet-ke" className="p-2 rounded-lg bg-white/5">Dịch vụ thiết kế</Link>
            <Link href="/products?category=dich-vu-ky-thuat-so" className="p-2 rounded-lg bg-white/5">Kỹ thuật số</Link>
            <Link href="/products?category=goi-thanh-vien" className="p-2 rounded-lg bg-white/5">Gói thành viên</Link>
            <Link href="/products?category=san-pham-dac-biet" className="p-2 rounded-lg bg-white/5">Sản phẩm đặc biệt</Link>
          </div>
        </div>
      )}
    </header>
  );
}
