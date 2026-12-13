import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  ClipboardCheck,
  FileText,
  Globe,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  ScanSearch,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TekoraLogo } from '../../components/TekoraBrand.tsx';
import { useAuth } from '../../client/AuthContext.tsx';
import { apiRequest } from '../../client/api.ts';

export type AppSection =
  | 'overview'
  | 'assessments'
  | 'admin_one_time_scans'
  | 'admin_packages'
  | 'customers'
  | 'inquiries'
  | 'websites'
  | 'website_detail'
  | 'one_time_scans'
  | 'deep_audit'
  | 'findings'
  | 'monitoring'
  | 'reports'
  | 'notifications'
  | 'team'
  | 'settings';

interface DashboardShellProps {
  activeSection: AppSection;
  breadcrumb: string;
  unreadNotifications: number;
  websiteCount: number;
  navigate: (to: string) => void;
  children: React.ReactNode;
}

export function DashboardShell({
  activeSection,
  breadcrumb,
  unreadNotifications,
  websiteCount,
  navigate,
  children,
}: DashboardShellProps) {
  const { user, agency, membership, plan, emailOutbox, logout, refreshSession } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');
  const prefersReducedMotion = useReducedMotion();

  const adminNavItems: {
    id: AppSection;
    label: string;
    path: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = user?.isPlatformAdmin
    ? [
        { id: 'assessments', label: 'Requests', path: '/app/assessments', Icon: ClipboardCheck },
        { id: 'admin_one_time_scans', label: 'One-Time Scans', path: '/app/admin-one-time-scans', Icon: ScanSearch },
        { id: 'admin_packages', label: 'Packages', path: '/app/admin-packages', Icon: Lock },
        { id: 'customers', label: 'Customers', path: '/app/customers', Icon: Building2 },
        { id: 'inquiries', label: 'Inquiries', path: '/app/inquiries', Icon: Mail },
      ]
    : [];

  const navItems: {
    id: AppSection;
    label: string;
    path: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', path: '/app', Icon: LayoutDashboard },
    { id: 'websites', label: 'Websites', path: '/app/websites', Icon: Globe },
    { id: 'one_time_scans', label: 'One-Time Scans', path: '/app/one-time-scans', Icon: ScanSearch },
    { id: 'deep_audit', label: 'Deep Audit', path: '/app/deep-audit', Icon: ShieldCheck },
    { id: 'findings', label: 'Findings', path: '/app/findings', Icon: AlertTriangle },
    { id: 'monitoring', label: 'Monitoring', path: '/app/monitoring', Icon: Activity },
    { id: 'reports', label: 'Reports', path: '/app/reports', Icon: FileText },
    {
      id: 'notifications',
      label: 'Notifications',
      path: '/app/notifications',
      Icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
    { id: 'team', label: 'Team', path: '/app/team', Icon: Users },
    { id: 'settings', label: 'Settings', path: '/app/settings', Icon: Settings },
  ];

  const handleNav = (path: string) => {
    setSidebarOpen(false);
    navigate(path);
  };

  const handleQuickVerify = async () => {
    const latestVerif = emailOutbox.find((e) => e.kind === 'verification' && e.actionUrl);
    if (!latestVerif?.actionUrl) {
      setVerifying(true);
      try {
        const res = await apiRequest<{ verificationPreviewToken?: string }>(
          '/api/auth/resend-verification',
          { method: 'POST' }
        );
        if (res.verificationPreviewToken) {
          await apiRequest('/api/auth/verify-email', {
            method: 'POST',
            body: JSON.stringify({ token: res.verificationPreviewToken }),
          });
          await refreshSession();
          setVerifyMsg('Email verified.');
        }
      } catch {
        setVerifyMsg('Unable to verify email.');
      } finally {
        setVerifying(false);
      }
      return;
    }

    const token = latestVerif.actionUrl.split('token=')[1];
    if (!token) return;
    setVerifying(true);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      await refreshSession();
      setVerifyMsg('Email verified.');
    } catch {
      setVerifyMsg('Verification token invalid or expired.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isSelected = (id: AppSection) =>
    id === activeSection || (id === 'websites' && activeSection === 'website_detail');

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-[#111215] text-white border-r border-white/10 overflow-y-auto">
      <div>
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={() => handleNav(user?.isPlatformAdmin ? '/app/assessments' : '/app')}
            className="cursor-pointer focus-visible:outline-none"
          >
            <TekoraLogo size="sm" tone="light" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-4 border-b border-white/10">
          <p className="text-[11px] font-mono text-[#737882]">
            {user?.isPlatformAdmin ? 'TEKORA Admin Console' : 'Agency Workspace'}
          </p>
          <p className="text-sm font-semibold text-white truncate mt-0.5">{agency?.name}</p>
          <p className="mt-0.5 text-xs text-[#9CA3AF]">
            {user?.isPlatformAdmin ? 'Platform Administrator' : `${membership?.role} · ${plan?.name}`}
          </p>
        </div>

        {adminNavItems.length > 0 && (
          <div className="p-3 pb-1 space-y-1 border-b border-white/10">
            <p className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#737882]">
              Assessments & CRM
            </p>
            {adminNavItems.map((item) => {
              const Icon = item.Icon;
              const active = isSelected(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#F47B20] text-white'
                      : 'text-[#A1A5AE] hover:bg-white/6 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#737882]'}`} />
                    <span>{item.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.Icon;
            const active = isSelected(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#F47B20] text-white'
                    : 'text-[#A1A5AE] hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#737882]'}`} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums ${
                      active ? 'text-white' : 'text-[#F47B20]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="p-3 rounded-[10px] bg-[#181A1F] border border-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9CA3AF]">Website quota</span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {websiteCount} / {plan?.maxWebsites ?? 1}
            </span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#F47B20] rounded-full transition-all"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((websiteCount / Math.max(1, plan?.maxWebsites ?? 1)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleNav('/')}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-xs font-medium text-[#A1A5AE] hover:bg-white/6 hover:text-white cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-xs font-medium text-[#A1A5AE] hover:bg-white/6 hover:text-white cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0C0F] text-[#E5E7EB] flex relative">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen z-20">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-[3px]"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.div
              initial={{ x: prefersReducedMotion ? 0 : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: prefersReducedMotion ? 0 : '-100%' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 36 }
              }
              className="relative w-[272px] max-w-[85vw] h-full z-10 shadow-2xl"
            >
              {sidebarContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div
        className="flex-1 min-w-0 flex flex-col"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 65% 28% at 50% 0%, rgba(244, 123, 32, 0.08), transparent 70%)',
        }}
      >
        <header className="h-16 bg-[#111215]/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[10px] border border-white/12 bg-[#181A20] text-[#E5E7EB] hover:bg-white/10 shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm text-[#8D929C] truncate">
              <span className="hidden min-[380px]:inline">{agency?.name}</span>
              <span className="hidden min-[380px]:inline mx-1.5 sm:mx-2 text-white/20">/</span>
              <span className="font-semibold text-white">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('/app/websites?add=1')}
              className="min-h-[38px] px-3 sm:px-3.5 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Add Website
            </button>
            <div className="hidden sm:block text-right">
              <p className="text-xs font-medium text-white">{user?.name}</p>
              <p className="text-[11px] text-[#8D929C]">{user?.email}</p>
            </div>
          </div>
        </header>

        {!user?.emailVerified && (
          <div className="bg-[#F47B20]/10 border-b border-[#F47B20]/25 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-xs">
            <span className="text-[#FFD7BA]">
              Your email address (<span className="font-medium break-all text-white">{user?.email}</span>) is pending
              verification.
              {verifyMsg && <span className="ml-2 text-[#34D399] font-medium">{verifyMsg}</span>}
            </span>
            <button
              type="button"
              onClick={handleQuickVerify}
              disabled={verifying}
              className="font-semibold text-[#FFA756] hover:underline cursor-pointer whitespace-nowrap"
            >
              {verifying ? 'Verifying...' : 'Verify Email Now'}
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-[1280px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
