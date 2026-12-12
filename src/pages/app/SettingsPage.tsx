import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Lock, Unlock } from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { useAuth } from '../../client/AuthContext.tsx';
import {
  Agency,
  BillingCycle,
  BillingInvoice,
  PlanConfig,
  PlanId,
  PublicUser,
} from '../../shared/types.ts';
import { formatEtb } from '../../shared/plans.ts';

type SettingsTab =
  | 'profile'
  | 'agency'
  | 'security'
  | 'notifications'
  | 'subscription'
  | 'billing'
  | 'admin_pricing';

export function SettingsPage({
  plans,
  onPlansUpdated,
}: {
  plans: PlanConfig[];
  onPlansUpdated: () => Promise<void>;
}) {
  const { user, agency, membership, plan, refreshSession, setAuthData } = useAuth();
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Personal Profile
  const [userName, setUserName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Agency Profile
  const [agencyName, setAgencyName] = useState(agency?.name || '');
  const [agencyWebsite, setAgencyWebsite] = useState(agency?.website || '');
  const [contactEmail, setContactEmail] = useState(agency?.contactEmail || '');
  const [country, setCountry] = useState(agency?.country || '');
  const [whiteLabelBrand, setWhiteLabelBrand] = useState(agency?.whiteLabelBrandName || '');

  // Preferences
  const [secPrefs, setSecPrefs] = useState(
    agency?.securityPreferences || {
      requireAuthorizationConfirmation: true,
      autoResolveFixedFindings: true,
      sessionTimeoutHours: 24,
      enforceStrongPasswords: true,
    }
  );
  const [notifPrefs, setNotifPrefs] = useState(
    agency?.notificationPreferences || {
      emailOnCritical: true,
      emailOnHigh: true,
      emailOnTlsExpiry: true,
      emailOnConfigChange: true,
      emailOnScanFailure: true,
      digestFrequency: 'immediate' as const,
    }
  );

  // Billing
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(agency?.billingCycle || 'monthly');
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);

  // Admin Pricing Config
  const [editablePlans, setEditablePlans] = useState<PlanConfig[]>(plans);

  useEffect(() => {
    setEditablePlans(plans);
  }, [plans]);

  useEffect(() => {
    if (tab === 'billing') {
      apiRequest<{ invoices: BillingInvoice[] }>('/api/settings/billing')
        .then((res) => setInvoices(res.invoices))
        .catch(() => {});
    }
  }, [tab]);

  const canManageAgency = membership?.role === 'Owner' || membership?.role === 'Admin';
  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);

  const clearStatus = () => {
    setMsg('');
    setError('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    clearStatus();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/settings/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: userName,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      setAuthData({ user: res.user });
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Personal profile updated.');
    } catch (err: any) {
      setError(err?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    clearStatus();
    setSaving(true);
    try {
      const res = await apiRequest<{ agency: Agency }>('/api/settings/agency', {
        method: 'PATCH',
        body: JSON.stringify({
          name: agencyName,
          website: agencyWebsite,
          contactEmail,
          country,
          whiteLabelBrandName: whiteLabelBrand,
          securityPreferences: secPrefs,
          notificationPreferences: notifPrefs,
        }),
      });
      setAuthData({ agency: res.agency });
      setMsg('Settings saved.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePlan = async (planId: PlanId) => {
    clearStatus();
    setSaving(true);
    try {
      const res = await apiRequest<{ agency: Agency; plan: PlanConfig }>(
        '/api/settings/subscription',
        {
          method: 'POST',
          body: JSON.stringify({ planId, billingCycle }),
        }
      );
      setAuthData({ agency: res.agency, plan: res.plan });
      await refreshSession();
      setMsg(`Subscription switched to ${res.plan.name} (${billingCycle}).`);
    } catch (err: any) {
      setError(err?.message || 'Unable to change plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdminPlans = async (e: React.FormEvent) => {
    e.preventDefault();
    clearStatus();
    setSaving(true);
    try {
      await apiRequest('/api/admin/plans', {
        method: 'PUT',
        body: JSON.stringify({ plans: editablePlans }),
      });
      await onPlansUpdated();
      await refreshSession();
      setMsg('Pricing and lock configuration updated across platform.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save pricing configuration.');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; visible?: boolean }[] = [
    { id: 'profile', label: 'Personal Profile', visible: true },
    { id: 'agency', label: 'Agency Profile', visible: canManageAgency },
    { id: 'security', label: 'Security Preferences', visible: canManageAgency },
    { id: 'notifications', label: 'Notifications', visible: canManageAgency },
    { id: 'subscription', label: 'Subscription', visible: canManageAgency },
    { id: 'billing', label: 'Billing History', visible: canManageAgency },
    { id: 'admin_pricing', label: 'Pricing & Locks', visible: isPlatformAdmin },
  ];

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Settings</h1>
        <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
          Manage your account, agency configuration, alert preferences, and subscription plan.
        </p>
      </div>

      <div className="flex flex-nowrap sm:flex-wrap gap-1.5 p-1 bg-[#13151B] border border-white/10 rounded-[10px] overflow-x-auto max-w-full">
        {tabs
          .filter((t) => t.visible)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                clearStatus();
                setTab(t.id);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
                  : 'text-[#9CA3AF] hover:text-white border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {msg && (
        <div className="p-3.5 rounded-[10px] bg-[#269B69]/12 border border-[#269B69]/30 text-xs text-[#6EE7B7] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 max-w-xl space-y-4"
        >
          <h2 className="font-display font-semibold text-base text-white">Personal Profile</h2>
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Full name</label>
            <input
              type="text"
              required
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Email</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/8 bg-[#0B0C0F] text-sm text-[#8D929C]"
            />
          </div>
          <div className="pt-4 border-t border-white/10 space-y-4">
            <h3 className="text-xs font-semibold text-white">Change password (optional)</h3>
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                Current password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                New password
              </label>
              <input
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      )}

      {tab === 'agency' && (
        <form
          onSubmit={handleSaveAgency}
          className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 max-w-xl space-y-4"
        >
          <h2 className="font-display font-semibold text-base text-white">Agency Profile</h2>
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Agency name</label>
            <input
              type="text"
              required
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
              Security contact email
            </label>
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                Agency website
              </label>
              <input
                type="text"
                value={agencyWebsite}
                onChange={(e) => setAgencyWebsite(e.target.value)}
                placeholder="https://agency.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Ethiopia"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
              White-label report brand name (Agency &amp; Enterprise plan)
            </label>
            <input
              type="text"
              value={whiteLabelBrand}
              onChange={(e) => setWhiteLabelBrand(e.target.value)}
              placeholder={agencyName}
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Agency Profile'}
          </button>
        </form>
      )}

      {tab === 'security' && (
        <form
          onSubmit={handleSaveAgency}
          className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 max-w-xl space-y-4"
        >
          <h2 className="font-display font-semibold text-base text-white">
            Security Preferences
          </h2>
          <label className="flex items-start gap-3 text-sm text-[#D4D7DF] cursor-pointer">
            <input
              type="checkbox"
              checked={secPrefs.autoResolveFixedFindings}
              onChange={(e) =>
                setSecPrefs({ ...secPrefs, autoResolveFixedFindings: e.target.checked })
              }
              className="mt-1 accent-[#F47B20]"
            />
            <span>
              Automatically resolve findings when subsequent scans verify the issue is no longer
              present
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm text-[#D4D7DF] cursor-pointer">
            <input
              type="checkbox"
              checked={secPrefs.requireAuthorizationConfirmation}
              onChange={(e) =>
                setSecPrefs({ ...secPrefs, requireAuthorizationConfirmation: e.target.checked })
              }
              className="mt-1 accent-[#F47B20]"
            />
            <span>Require explicit domain authorization confirmation for all new websites</span>
          </label>
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
              Session lifetime (hours)
            </label>
            <select
              value={secPrefs.sessionTimeoutHours}
              onChange={(e) =>
                setSecPrefs({ ...secPrefs, sessionTimeoutHours: Number(e.target.value) })
              }
              className="px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
            >
              <option value={8}>8 hours</option>
              <option value={24}>24 hours</option>
              <option value={72}>72 hours</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
          >
            Save Security Preferences
          </button>
        </form>
      )}

      {tab === 'notifications' && (
        <form
          onSubmit={handleSaveAgency}
          className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 max-w-xl space-y-4"
        >
          <h2 className="font-display font-semibold text-base text-white">
            Notification Preferences
          </h2>
          {(
            [
              ['emailOnCritical', 'Notify on new Critical findings'],
              ['emailOnHigh', 'Notify on new High-severity findings'],
              ['emailOnTlsExpiry', 'Notify on TLS certificate expiration warnings (<= 30 days)'],
              ['emailOnConfigChange', 'Notify on significant security configuration changes'],
              ['emailOnScanFailure', 'Notify when a scheduled or manual scan fails'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 text-sm text-[#D4D7DF] cursor-pointer">
              <input
                type="checkbox"
                checked={notifPrefs[key]}
                onChange={(e) => setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                className="accent-[#F47B20]"
              />
              <span>{label}</span>
            </label>
          ))}
          <div>
            <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
              Email delivery cadence
            </label>
            <select
              value={notifPrefs.digestFrequency}
              onChange={(e) =>
                setNotifPrefs({
                  ...notifPrefs,
                  digestFrequency: e.target.value as 'immediate' | 'daily' | 'off',
                })
              }
              className="px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
            >
              <option value="immediate">Immediate alerts</option>
              <option value="daily">Daily summary</option>
              <option value="off">In-app notifications only</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
          >
            Save Notification Preferences
          </button>
        </form>
      )}

      {tab === 'subscription' && (
        <div className="space-y-6">
          <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#8D929C]">Active subscription</p>
              <h2 className="mt-1 font-display font-bold text-xl text-white">
                {plan?.name} ({agency?.billingCycle})
              </h2>
              <p className="mt-1 text-xs text-[#9CA3AF]">
                Up to {plan?.maxWebsites} websites · {plan?.maxTeamMembers} team seats ·{' '}
                {plan?.historyDays}-day history
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-[#0E1015] border border-white/10 rounded-[10px] self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-[#1D2029] text-white border border-white/15'
                    : 'text-[#8D929C] hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer ${
                  billingCycle === 'annual'
                    ? 'bg-[#1D2029] text-white border border-white/15'
                    : 'text-[#8D929C] hover:text-white'
                }`}
              >
                Annual
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((p) => {
              const isCurrent = p.id === agency?.planId;
              const isLocked = Boolean(p.locked) && !isPlatformAdmin;
              const price = billingCycle === 'annual' ? p.annualMonthlyPriceEtb : p.monthlyPriceEtb;
              return (
                <div
                  key={p.id}
                  className={`rounded-[12px] p-6 border flex flex-col justify-between ${
                    isLocked
                      ? 'border-white/10 bg-[#0E1015] opacity-80'
                      : isCurrent
                      ? 'border-[#F47B20] bg-[#F47B20]/[0.08]'
                      : 'border-white/10 bg-[#13151B]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-white">{p.name}</h3>
                      {Boolean(p.locked) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#FFA756]">
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="font-display font-bold text-2xl tabular-nums text-white">
                        {formatEtb(price)}
                      </span>
                      <span className="text-xs text-[#8D929C]">/mo</span>
                    </div>
                    <ul className="mt-4 space-y-2 text-xs text-[#A1A5AE]">
                      {p.features.map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {isLocked ? (
                    <button
                      type="button"
                      disabled
                      className="mt-5 w-full min-h-[40px] py-2 px-3 rounded-[10px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-[#181B22] border border-white/10 text-[#8D929C] cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Locked by Administrator</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={saving || (isCurrent && billingCycle === agency?.billingCycle)}
                      onClick={() => handleChangePlan(p.id)}
                      className={`mt-5 w-full min-h-[40px] py-2 px-3 rounded-[10px] text-xs font-semibold cursor-pointer ${
                        isCurrent && billingCycle === agency?.billingCycle
                          ? 'bg-white/10 text-[#8D929C] cursor-default'
                          : 'bg-[#F47B20] hover:bg-[#DD6412] text-white'
                      }`}
                    >
                      {isCurrent && billingCycle === agency?.billingCycle
                        ? 'Current Plan'
                        : `Switch to ${p.name}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-[#8D929C]">
            Note: Plan availability may be locked by your TEKORA platform administrator. Plan
            switches enforce backend quotas and record subscription ledger entries directly.
          </p>
        </div>
      )}

      {tab === 'billing' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10">
            <h2 className="font-display font-semibold text-base text-white">Billing History</h2>
          </div>
          {invoices.length === 0 ? (
            <div className="p-6 sm:p-8 text-center text-sm text-[#8D929C]">No billing records yet.</div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-white/8">
                {invoices.map((inv) => (
                  <div key={inv.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm text-white">{inv.planName}</span>
                      <span className="font-mono font-semibold tabular-nums text-white">
                        {formatEtb(inv.amountEtb)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[#8D929C]">
                      <span>{inv.periodLabel}</span>
                      <span className="capitalize text-[#34D399] font-medium">{inv.status}</span>
                    </div>
                    <p className="font-mono text-[11px] text-[#8D929C] tabular-nums">
                      Issued {new Date(inv.issuedAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#0E1015] font-medium text-[#8D929C]">
                      <th className="py-3 px-5">Issued</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Period</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-[#8D929C]">
                          {new Date(inv.issuedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-white">{inv.planName}</td>
                        <td className="py-3.5 px-4 text-[#A1A5AE]">{inv.periodLabel}</td>
                        <td className="py-3.5 px-4 capitalize text-[#34D399] font-medium">
                          {inv.status}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-white">
                          {formatEtb(inv.amountEtb)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'admin_pricing' && isPlatformAdmin && (
        <form
          onSubmit={handleSaveAdminPlans}
          className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="font-display font-semibold text-base text-white">
              Administrative Package &amp; Pricing Configuration
            </h2>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Lock/unlock packages and adjust monthly ETB pricing and website quotas across TEKORA.
            </p>
          </div>

          {/* Mobile Plan Config Cards */}
          <div className="md:hidden space-y-4">
            {editablePlans.map((ep, idx) => (
              <div
                key={ep.id}
                className="p-4 rounded-[10px] border border-white/10 bg-[#0E1015] space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display font-semibold text-sm text-white">{ep.name}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...editablePlans];
                      next[idx] = { ...ep, locked: !Boolean(ep.locked) };
                      setEditablePlans(next);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border text-[11px] font-semibold cursor-pointer ${
                      ep.locked
                        ? 'border-[#F47B20]/40 bg-[#F47B20]/15 text-[#FFA756]'
                        : 'border-[#269B69]/35 bg-[#269B69]/12 text-[#34D399]'
                    }`}
                  >
                    {ep.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    <span>{ep.locked ? 'Locked' : 'Unlocked'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#8D929C] mb-1">Monthly (ETB)</label>
                    <input
                      type="number"
                      min={0}
                      value={ep.monthlyPriceEtb}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...ep, monthlyPriceEtb: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8D929C] mb-1">Annual/mo (ETB)</label>
                    <input
                      type="number"
                      min={0}
                      value={ep.annualMonthlyPriceEtb}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...ep, annualMonthlyPriceEtb: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8D929C] mb-1">Max Websites</label>
                    <input
                      type="number"
                      min={1}
                      value={ep.maxWebsites}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...ep, maxWebsites: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8D929C] mb-1">Max Team</label>
                    <input
                      type="number"
                      min={1}
                      value={ep.maxTeamMembers}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...ep, maxTeamMembers: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-[#8D929C] mb-1">History (days)</label>
                    <input
                      type="number"
                      min={1}
                      value={ep.historyDays}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...ep, historyDays: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1015] font-medium text-[#8D929C]">
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-3">User Access</th>
                  <th className="py-3 px-3">Monthly (ETB)</th>
                  <th className="py-3 px-3">Annual/mo (ETB)</th>
                  <th className="py-3 px-3">Max Websites</th>
                  <th className="py-3 px-3">Max Team</th>
                  <th className="py-3 px-3">History (days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {editablePlans.map((ep, idx) => (
                  <tr key={ep.id}>
                    <td className="py-3 px-4 font-semibold text-white">{ep.name}</td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...editablePlans];
                          next[idx] = { ...ep, locked: !Boolean(ep.locked) };
                          setEditablePlans(next);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border text-[11px] font-semibold cursor-pointer ${
                          ep.locked
                            ? 'border-[#F47B20]/40 bg-[#F47B20]/15 text-[#FFA756]'
                            : 'border-[#269B69]/35 bg-[#269B69]/12 text-[#34D399]'
                        }`}
                      >
                        {ep.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        <span>{ep.locked ? 'Locked' : 'Unlocked'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        value={ep.monthlyPriceEtb}
                        onChange={(e) => {
                          const next = [...editablePlans];
                          next[idx] = { ...ep, monthlyPriceEtb: Number(e.target.value) };
                          setEditablePlans(next);
                        }}
                        className="w-24 px-2 py-1 rounded border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        value={ep.annualMonthlyPriceEtb}
                        onChange={(e) => {
                          const next = [...editablePlans];
                          next[idx] = { ...ep, annualMonthlyPriceEtb: Number(e.target.value) };
                          setEditablePlans(next);
                        }}
                        className="w-24 px-2 py-1 rounded border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={1}
                        value={ep.maxWebsites}
                        onChange={(e) => {
                          const next = [...editablePlans];
                          next[idx] = { ...ep, maxWebsites: Number(e.target.value) };
                          setEditablePlans(next);
                        }}
                        className="w-20 px-2 py-1 rounded border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={1}
                        value={ep.maxTeamMembers}
                        onChange={(e) => {
                          const next = [...editablePlans];
                          next[idx] = { ...ep, maxTeamMembers: Number(e.target.value) };
                          setEditablePlans(next);
                        }}
                        className="w-20 px-2 py-1 rounded border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={1}
                        value={ep.historyDays}
                        onChange={(e) => {
                          const next = [...editablePlans];
                          next[idx] = { ...ep, historyDays: Number(e.target.value) };
                          setEditablePlans(next);
                        }}
                        className="w-20 px-2 py-1 rounded border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Updating...' : 'Save Pricing Configuration'}
          </button>
        </form>
      )}
    </div>
  );
}
