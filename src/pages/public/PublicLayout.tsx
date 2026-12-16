import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Lock, Menu, ShieldCheck, X } from 'lucide-react';
import { TekoraLogo } from '../../components/TekoraBrand.tsx';
import { useAuth } from '../../client/AuthContext.tsx';

export type PublicRoute =
  | '/'
  | '/services'
  | '/product'
  | '/features'
  | '/pricing'
  | '/resources'
  | '/about'
  | '/contact'
  | '/terms'
  | '/authorization-policy'
  | '/security-scan'
  | '/request-assessment'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/verify-email';

interface PublicLayoutProps {
  currentPath: string;
  navigate: (to: string) => void;
  children: React.ReactNode;
}

export function PublicLayout({ currentPath, navigate, children }: PublicLayoutProps) {
  const { isAuthenticated, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const isHome = currentPath === '/' || currentPath === '';
  const dashboardPath = user?.isPlatformAdmin ? '/app/assessments' : '/app';

  const navLinks: { label: string; path: PublicRoute }[] = [
    { label: 'Home', path: '/' },
    { label: 'Services', path: '/services' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'About', path: '/about' },
    { label: 'Contact', path: '/contact' },
  ];

  const handleNav = (path: string) => {
    setMobileOpen(false);
    navigate(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-[#202124]">
      <header
        className={
          isHome
            ? 'absolute top-0 left-0 right-0 z-40 h-16 md:h-20 bg-transparent'
            : 'sticky top-0 z-40 h-16 bg-[#111215]/95 backdrop-blur-sm border-b border-white/10'
        }
      >
        <div className="w-full max-w-[1680px] mx-auto h-full px-4 sm:px-6 md:px-12 xl:px-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F47B20] rounded-lg cursor-pointer shrink-0"
          >
            <TekoraLogo size="md" tone="light" />
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navLinks.map((item) => {
              const active =
                item.path === '/'
                  ? currentPath === '/' || currentPath === ''
                  : currentPath === item.path ||
                    (item.path === '/services' &&
                      (currentPath === '/product' || currentPath === '/features'));
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 cursor-pointer ${
                    active
                      ? 'text-white border-[#F47B20]'
                      : isHome
                      ? 'text-[#D1D5DB] border-transparent hover:text-white hover:border-[#F47B20]/70'
                      : 'text-[#A1A5AE] border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNav(isAuthenticated ? dashboardPath : '/login')}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                isHome ? 'text-[#D1D5DB] hover:text-white' : 'text-[#A1A5AE] hover:text-white'
              }`}
            >
              {isAuthenticated
                ? user?.isPlatformAdmin
                  ? 'Admin Console'
                  : 'Dashboard'
                : 'Login'}
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleNav(isAuthenticated ? dashboardPath : '/request-assessment')
              }
              className="hidden md:inline-flex items-center justify-center px-4 py-2 rounded-[10px] text-sm font-semibold btn-tekora whitespace-nowrap shrink-0 cursor-pointer bg-[#F47B20] hover:bg-[#DD6412] text-white"
            >
              {isAuthenticated ? 'Open Console' : 'Request Assessment'}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] border border-white/15 bg-[#1B1D22]/90 text-white cursor-pointer"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div
                key="mobile-backdrop"
                initial={shouldReduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setMobileOpen(false)}
                className="md:hidden fixed inset-0 top-16 bg-black/55 backdrop-blur-[2px] z-30"
              />
              <motion.div
                key="mobile-drawer"
                initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="md:hidden relative z-40 bg-[#111215] border-b border-white/12 px-4 sm:px-6 pt-2 pb-5 shadow-[0_20px_48px_rgba(0,0,0,0.5)]"
              >
                <div className="divide-y divide-white/8">
                  {navLinks.map((item) => {
                    const active =
                      item.path === '/'
                        ? currentPath === '/' || currentPath === ''
                        : currentPath === item.path;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => handleNav(item.path)}
                        className={`flex items-center justify-between w-full text-left min-h-[44px] py-2.5 text-sm font-medium cursor-pointer ${
                          active ? 'text-[#F47B20]' : 'text-white'
                        }`}
                      >
                        <span>{item.label}</span>
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#F47B20]" />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => handleNav(isAuthenticated ? dashboardPath : '/login')}
                    className="flex items-center justify-between w-full text-left min-h-[44px] py-2.5 text-sm font-medium text-[#D1D5DB] cursor-pointer"
                  >
                    <span>
                      {isAuthenticated
                        ? user?.isPlatformAdmin
                          ? 'Admin Console'
                          : 'Dashboard'
                        : 'Login'}
                    </span>
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleNav(isAuthenticated ? dashboardPath : '/request-assessment')
                    }
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
                  >
                    {isAuthenticated ? 'Open Console' : 'Request Assessment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('/security-scan')}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-[10px] border border-white/15 bg-[#1B1D22] text-[#E5E7EB] text-sm font-medium cursor-pointer"
                  >
                    One-Time Scan (From 4,500 ETB)
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#09090B] border-t border-white/10 text-[#A1A5AE]">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 md:px-12 xl:px-16 pt-10 md:pt-14 pb-6">
          <div className="grid grid-cols-2 md:grid-cols-12 gap-6 sm:gap-8 md:gap-10 pb-8 md:pb-10">
            <div className="col-span-2 md:col-span-5 space-y-3 md:space-y-4">
              <TekoraLogo size="md" tone="light" />
              <p className="text-sm text-[#A1A5AE] max-w-sm leading-relaxed">
                Website security assessments and continuous monitoring for Ethiopian businesses, web
                development agencies, and technical teams.
              </p>
              <p className="text-xs text-[#737882] leading-relaxed max-w-sm">
                TEKORA performs passive, authorized external security assessments. Absence of
                findings does not replace formal penetration testing or constitute a security
                certification.
              </p>
            </div>

            <div className="col-span-1 md:col-span-2 space-y-2.5 md:space-y-3">
              <h4 className="text-xs font-semibold text-white">Services</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button type="button" onClick={() => handleNav('/services')} className="hover:text-white cursor-pointer text-left">
                    Security Services
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/product')} className="hover:text-white cursor-pointer text-left">
                    Platform
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/features')} className="hover:text-white cursor-pointer text-left">
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/pricing')} className="hover:text-white cursor-pointer text-left">
                    Pricing
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/resources')} className="hover:text-white cursor-pointer text-left">
                    Resources
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-1 md:col-span-2 space-y-2.5 md:space-y-3">
              <h4 className="text-xs font-semibold text-white">Company & Access</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <button type="button" onClick={() => handleNav('/')} className="hover:text-white cursor-pointer text-left">
                    Home
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/request-assessment')} className="hover:text-white cursor-pointer text-left">
                    Request Assessment
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/about')} className="hover:text-white cursor-pointer text-left">
                    About TEKORA
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/contact')} className="hover:text-white cursor-pointer text-left">
                    Contact Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/login')} className="hover:text-white cursor-pointer text-left">
                    Sign In
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/register')} className="hover:text-white cursor-pointer text-left">
                    Agency Trial
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-2 md:col-span-3 space-y-2.5 md:space-y-3">
              <h4 className="text-xs font-semibold text-white">Addis Ababa Desk</h4>
              <div className="space-y-1.5 text-sm leading-relaxed">
                <p>Addis Ababa, Ethiopia</p>
                <p>
                  <a
                    href="tel:+251941583795"
                    className="font-mono text-xs text-[#D1D5DB] hover:text-white tabular-nums"
                  >
                    +251 94 158 3795
                  </a>
                </p>
                <p>
                  <a
                    href="mailto:barkotteketel943@gmail.com"
                    className="font-mono text-xs text-[#D1D5DB] hover:text-white"
                  >
                    barkotteketel943@gmail.com
                  </a>
                </p>
              </div>
              <p className="text-xs text-[#737882] leading-relaxed">
                Websites are only inspected after TEKORA confirms domain ownership or written
                authorization from the owner.
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-[#8D929C]">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                onClick={() => handleNav('/authorization-policy')}
                className="inline-flex items-center gap-1.5 text-[#D1D5DB] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#F47B20]" />
                <span>Authorized Only</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('/services')}
                className="inline-flex items-center gap-1.5 text-[#D1D5DB] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#F47B20]" />
                <span>Passive Checks</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('/terms')}
                className="inline-flex items-center gap-1.5 text-[#D1D5DB] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#F47B20]" />
                <span>Confidential Reports</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                onClick={() => handleNav('/services')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Services
              </button>
              <button
                type="button"
                onClick={() => handleNav('/pricing')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => handleNav('/terms')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => handleNav('/authorization-policy')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Authorization Policy
              </button>
              <button
                type="button"
                onClick={() => handleNav('/contact')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Contact
              </button>
              <span className="text-[#6E737D] whitespace-nowrap shrink-0">
                © {new Date().getFullYear()} TEKORA
              </span>
            </div>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="bg-tekora-footer-glow w-full pt-8 sm:pt-10 md:pt-14 overflow-hidden select-none"
        >
          <div className="w-full flex justify-center overflow-hidden">
            <span className="font-display font-extrabold tracking-[-0.055em] leading-[0.72] text-[#08090B] text-[27vw] sm:text-[26vw] lg:text-[24.5vw] translate-y-[12%] whitespace-nowrap">
              tekora
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
