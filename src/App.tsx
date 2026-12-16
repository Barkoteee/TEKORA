/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './client/AuthContext.tsx';
import { apiRequest } from './client/api.ts';
import { DEFAULT_PLANS } from './shared/plans.ts';
import { PlanConfig } from './shared/types.ts';
import { PublicLayout } from './pages/public/PublicLayout.tsx';
import { TekoraPreloader } from './components/TekoraPreloader.tsx';
import { HomePage } from './pages/public/HomePage.tsx';
import { SecurityScanPage } from './pages/public/SecurityScanPage.tsx';
import {
  FeaturesPage,
  PricingPage,
  ProductPage,
  ResourcesPage,
} from './pages/public/MarketingPages.tsx';
import {
  AboutPage,
  AssessmentRequestPage,
  ContactPage,
} from './pages/public/AssessmentAndContactPages.tsx';
import { TermsPage } from './pages/public/TermsPage.tsx';
import { AuthPages } from './pages/public/AuthPages.tsx';
import { AppSection, DashboardShell } from './pages/app/DashboardShell.tsx';
import { DashboardData, OverviewPage } from './pages/app/OverviewPage.tsx';
import { WebsiteDetailPage, WebsitesPage } from './pages/app/WebsitesPages.tsx';
import { FindingsPage } from './pages/app/FindingsPage.tsx';
import { MonitoringPage, NotificationsPage } from './pages/app/MonitoringAndAlertsPages.tsx';
import { ReportsPage, TeamPage } from './pages/app/ReportsAndTeamPages.tsx';
import { SettingsPage } from './pages/app/SettingsPage.tsx';
import { AdminAssessmentsPage } from './pages/app/AdminAssessmentsPage.tsx';
import { AdminOneTimeScansPage } from './pages/app/AdminOneTimeScansPage.tsx';
import { AdminPackagesPage } from './pages/app/AdminPackagesPage.tsx';
import { OneTimeScansPage } from './pages/app/OneTimeScansPage.tsx';
import { DeepAuditPage } from './pages/app/DeepAuditPage.tsx';
import {
  AdminContactsPage,
  AdminCustomersPage,
} from './pages/app/AdminCustomersAndContactsPages.tsx';

function TekoraRouter() {
  const { isAuthenticated, user } = useAuth();
  const [route, setRoute] = useState(() => window.location.pathname + window.location.search);
  const [plans, setPlans] = useState<PlanConfig[]>(DEFAULT_PLANS);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(false);

  const navigate = useCallback((to: string) => {
    if (to !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const fetchPlans = useCallback(async () => {
    try {
      const res = await apiRequest<{ plans: PlanConfig[] }>('/api/plans');
      if (res.plans && res.plans.length > 0) {
        setPlans(res.plans);
      }
    } catch {
      // Keep default plans fallback
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const fetchDashboard = useCallback(async () => {
    if (!isAuthenticated) return;
    setDashLoading(true);
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setDashboardData(res);
    } catch {
      // ignore
    } finally {
      setDashLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboard();
    } else {
      setDashboardData(null);
    }
  }, [isAuthenticated, fetchDashboard]);

  const [routeWithoutHash] = route.split('#');
  const [pathname, searchStr] = routeWithoutHash.split('?');
  const searchParams = new URLSearchParams(searchStr || '');

  // Auth routes
  if (pathname === '/login') {
    return <AuthPages mode="login" navigate={navigate} />;
  }
  if (pathname === '/admin') {
    return <AuthPages mode="admin" navigate={navigate} />;
  }
  if (pathname === '/register') {
    return <AuthPages mode="register" navigate={navigate} />;
  }
  if (pathname === '/forgot-password' || pathname === '/reset-password') {
    return <AuthPages mode="forgot" navigate={navigate} />;
  }
  if (pathname === '/verify-email') {
    return <AuthPages mode="verify" navigate={navigate} />;
  }

  // Protected Dashboard Routes
  if (pathname.startsWith('/app')) {
    if (!isAuthenticated) {
      return <AuthPages mode="login" navigate={navigate} />;
    }

    let activeSection: AppSection = 'overview';
    let breadcrumb = 'Overview';
    let websiteDetailId: string | null = null;

    if (pathname === '/app/assessments') {
      activeSection = 'assessments';
      breadcrumb = 'Assessment Requests';
    } else if (pathname === '/app/admin-one-time-scans') {
      activeSection = 'admin_one_time_scans';
      breadcrumb = 'One-Time Scan Management';
    } else if (pathname === '/app/admin-packages') {
      activeSection = 'admin_packages';
      breadcrumb = 'Service & Price Packages';
    } else if (pathname === '/app/customers') {
      activeSection = 'customers';
      breadcrumb = 'Customers';
    } else if (pathname === '/app/inquiries') {
      activeSection = 'inquiries';
      breadcrumb = 'Contact Inquiries';
    } else if (pathname === '/app/websites') {
      activeSection = 'websites';
      breadcrumb = 'Websites';
    } else if (pathname === '/app/one-time-scans') {
      activeSection = 'one_time_scans';
      breadcrumb = 'One-Time Scans';
    } else if (pathname === '/app/deep-audit') {
      activeSection = 'deep_audit';
      breadcrumb = 'Deep Audit';
    } else if (pathname.startsWith('/app/websites/')) {
      activeSection = 'website_detail';
      websiteDetailId = pathname.replace('/app/websites/', '').split('/')[0];
      const matchedSite = dashboardData?.websites.find((w) => w.id === websiteDetailId);
      breadcrumb = matchedSite ? `Websites / ${matchedSite.name}` : 'Website Detail';
    } else if (pathname === '/app/findings') {
      activeSection = 'findings';
      breadcrumb = 'Findings';
    } else if (pathname === '/app/monitoring') {
      activeSection = 'monitoring';
      breadcrumb = 'Monitoring';
    } else if (pathname === '/app/reports') {
      activeSection = 'reports';
      breadcrumb = 'Reports';
    } else if (pathname === '/app/notifications') {
      activeSection = 'notifications';
      breadcrumb = 'Notifications';
    } else if (pathname === '/app/team') {
      activeSection = 'team';
      breadcrumb = 'Team';
    } else if (pathname === '/app/settings') {
      activeSection = 'settings';
      breadcrumb = 'Settings';
    }

    const isAdminSection =
      activeSection === 'assessments' ||
      activeSection === 'admin_one_time_scans' ||
      activeSection === 'admin_packages' ||
      activeSection === 'customers' ||
      activeSection === 'inquiries';

    return (
      <DashboardShell
        activeSection={activeSection}
        breadcrumb={breadcrumb}
        unreadNotifications={dashboardData?.unreadNotifications ?? 0}
        websiteCount={dashboardData?.metrics.websitesMonitored ?? 0}
        navigate={navigate}
      >
        {isAdminSection && !user?.isPlatformAdmin ? (
          <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 text-center">
            <h2 className="font-display font-semibold text-base text-white">
              TEKORA Administrator Access Required
            </h2>
            <p className="mt-2 text-sm text-[#9CA3AF]">
              This section is restricted to TEKORA platform administrators.
            </p>
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="mt-4 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
            >
              Return to Overview
            </button>
          </div>
        ) : (
          <>
            {activeSection === 'assessments' && (
              <AdminAssessmentsPage onDataChanged={fetchDashboard} />
            )}
            {activeSection === 'admin_one_time_scans' && <AdminOneTimeScansPage />}
            {activeSection === 'admin_packages' && (
              <AdminPackagesPage plans={plans} onPlansUpdated={fetchPlans} />
            )}
            {activeSection === 'customers' && <AdminCustomersPage />}
            {activeSection === 'inquiries' && <AdminContactsPage />}
            {activeSection === 'overview' && (
              <OverviewPage
                data={dashboardData}
                loading={dashLoading}
                onRefresh={fetchDashboard}
                navigate={navigate}
              />
            )}
            {activeSection === 'websites' && (
              <WebsitesPage
                openAddInitially={searchParams.get('add') === '1'}
                onDataChanged={fetchDashboard}
                navigate={navigate}
              />
            )}
            {activeSection === 'one_time_scans' && <OneTimeScansPage navigate={navigate} />}
            {activeSection === 'deep_audit' && <DeepAuditPage />}
            {activeSection === 'website_detail' && websiteDetailId && (
              <WebsiteDetailPage
                websiteId={websiteDetailId}
                onDataChanged={fetchDashboard}
                navigate={navigate}
              />
            )}
            {activeSection === 'findings' && <FindingsPage onDataChanged={fetchDashboard} />}
            {activeSection === 'monitoring' && <MonitoringPage onDataChanged={fetchDashboard} />}
            {activeSection === 'reports' && <ReportsPage />}
            {activeSection === 'notifications' && (
              <NotificationsPage onDataChanged={fetchDashboard} />
            )}
            {activeSection === 'team' && <TeamPage />}
            {activeSection === 'settings' && (
              <SettingsPage plans={plans} onPlansUpdated={fetchPlans} />
            )}
          </>
        )}
      </DashboardShell>
    );
  }

  // Public Website Routes
  return (
    <PublicLayout currentPath={pathname} navigate={navigate}>
      {pathname === '/services' || pathname === '/product' ? (
        <ProductPage navigate={navigate} />
      ) : pathname === '/features' ? (
        <FeaturesPage navigate={navigate} />
      ) : pathname === '/pricing' ? (
        <PricingPage plans={plans} navigate={navigate} />
      ) : pathname === '/resources' ? (
        <ResourcesPage navigate={navigate} />
      ) : pathname === '/about' ? (
        <AboutPage navigate={navigate} />
      ) : pathname === '/contact' ? (
        <ContactPage navigate={navigate} />
      ) : pathname === '/terms' || pathname === '/authorization-policy' ? (
        <TermsPage navigate={navigate} />
      ) : pathname === '/request-assessment' ? (
        <AssessmentRequestPage navigate={navigate} />
      ) : pathname === '/security-scan' ? (
        <SecurityScanPage navigate={navigate} />
      ) : (
        <HomePage plans={plans} navigate={navigate} />
      )}
    </PublicLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <TekoraPreloader />
      <TekoraRouter />
    </AuthProvider>
  );
}
