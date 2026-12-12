import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Save,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { useAuth } from '../../client/AuthContext.tsx';
import { formatEtb } from '../../shared/plans.ts';
import { PlanConfig, PlanId } from '../../shared/types.ts';

interface AdminPackagesPageProps {
  plans: PlanConfig[];
  onPlansUpdated: () => Promise<void>;
}

export function AdminPackagesPage({ plans, onPlansUpdated }: AdminPackagesPageProps) {
  const { refreshSession } = useAuth();
  const [editablePlans, setEditablePlans] = useState<PlanConfig[]>(plans);
  const [busyId, setBusyId] = useState<PlanId | 'all' | 'save' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setEditablePlans(plans);
  }, [plans]);

  const lockedCount = plans.filter((p) => Boolean(p.locked)).length;
  const unlockedCount = plans.length - lockedCount;

  const handleToggleLock = async (plan: PlanConfig) => {
    setBusyId(plan.id);
    setError('');
    setNotice('');
    try {
      const nextLocked = !Boolean(plan.locked);
      const res = await apiRequest<{ plan: PlanConfig; plans: PlanConfig[] }>(
        `/api/admin/plans/${plan.id}/toggle-lock`,
        {
          method: 'POST',
          body: JSON.stringify({ locked: nextLocked }),
        }
      );
      setEditablePlans(res.plans);
      await onPlansUpdated();
      await refreshSession();
      setNotice(
        `${res.plan.name} package is now ${
          res.plan.locked ? 'LOCKED (disabled on user pages)' : 'UNLOCKED (available to customers)'
        }.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to toggle package lock state.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLockAll = async (locked: boolean) => {
    setBusyId('all');
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ plans: PlanConfig[] }>('/api/admin/plans/lock-all', {
        method: 'POST',
        body: JSON.stringify({ locked }),
      });
      setEditablePlans(res.plans);
      await onPlansUpdated();
      await refreshSession();
      setNotice(
        locked
          ? 'All 3 service & price packages are now LOCKED on user pages.'
          : 'All 3 service & price packages are now UNLOCKED for customers.'
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to update package lock states.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('save');
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ plans: PlanConfig[] }>('/api/admin/plans', {
        method: 'PUT',
        body: JSON.stringify({ plans: editablePlans }),
      });
      setEditablePlans(res.plans);
      await onPlansUpdated();
      await refreshSession();
      setNotice('Service package pricing, quotas, and lock settings saved across platform.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save service package settings.');
    } finally {
      setBusyId(null);
    }
  };

  const updatePlanField = <K extends keyof PlanConfig>(
    id: PlanId,
    field: K,
    value: PlanConfig[K]
  ) => {
    setEditablePlans((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
            Service &amp; Price Packages
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Lock or unlock the three customer service packages and adjust monthly ETB pricing and
            monitoring quotas reflected on the public site and customer dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busyId !== null || unlockedCount === plans.length}
            onClick={() => handleLockAll(false)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-white/15 bg-[#181B22] hover:border-[#34D399]/50 disabled:opacity-45 text-xs font-medium text-[#E5E7EB] cursor-pointer"
          >
            <Unlock className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Unlock All</span>
          </button>
          <button
            type="button"
            disabled={busyId !== null || lockedCount === plans.length}
            onClick={() => handleLockAll(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#F47B20]/40 bg-[#F47B20]/12 hover:bg-[#F47B20]/20 disabled:opacity-45 text-xs font-semibold text-[#FFA756] cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock All 3 Packages</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-white/10">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#8D929C]">Total Service Tiers</p>
          <p className="mt-1.5 font-display font-bold text-2xl text-white tabular-nums">
            {plans.length}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#8D929C]">Unlocked (Active on User Page)</p>
          <p className="mt-1.5 font-display font-bold text-2xl text-[#34D399] tabular-nums">
            {unlockedCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#8D929C]">Locked (Blocked for Users)</p>
          <p
            className={`mt-1.5 font-display font-bold text-2xl tabular-nums ${
              lockedCount > 0 ? 'text-[#FFA756]' : 'text-white'
            }`}
          >
            {lockedCount}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-[10px] bg-[#269B69]/12 border border-[#269B69]/30 text-xs text-[#6EE7B7] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Package Cards + Inline Config */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {editablePlans.map((ep) => {
            const isLocked = Boolean(ep.locked);
            return (
              <div
                key={ep.id}
                className={`rounded-[14px] border p-5 sm:p-6 flex flex-col justify-between transition-colors ${
                  isLocked
                    ? 'bg-[#101217] border-[#F47B20]/45'
                    : 'bg-[#13151B] border-white/10 hover:border-white/20'
                }`}
              >
                <div className="space-y-5">
                  {/* Top Header + Instant Lock Toggle */}
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="font-display font-bold text-lg text-white truncate">
                          {ep.name}
                        </h2>
                        {ep.highlighted && !isLocked && (
                          <span className="text-[11px] font-mono text-[#FFA756]">Recommended</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#8D929C]">{ep.targetAudience}</p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold shrink-0 px-2.5 py-1 rounded-[8px] border ${
                        isLocked
                          ? 'bg-[#F47B20]/12 border-[#F47B20]/35 text-[#FFA756]'
                          : 'bg-[#269B69]/12 border-[#269B69]/30 text-[#34D399]'
                      }`}
                    >
                      {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      <span>{isLocked ? 'Locked' : 'Unlocked'}</span>
                    </span>
                  </div>

                  {/* Quick Lock/Unlock Action Button */}
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => handleToggleLock(ep)}
                    className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] text-xs font-semibold cursor-pointer border transition-colors ${
                      isLocked
                        ? 'bg-[#269B69] hover:bg-[#1E8256] border-transparent text-white'
                        : 'bg-[#181B22] hover:bg-[#222631] border-[#F47B20]/45 text-[#FFA756]'
                    }`}
                  >
                    {isLocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>
                          {busyId === ep.id ? 'Unlocking...' : `Unlock ${ep.name} Package`}
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {busyId === ep.id ? 'Locking...' : `Lock ${ep.name} Package`}
                        </span>
                      </>
                    )}
                  </button>

                  {/* Pricing & Quota Inputs */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-[#8D929C] mb-1">
                        Monthly Price (ETB)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={ep.monthlyPriceEtb}
                        onChange={(e) =>
                          updatePlanField(ep.id, 'monthlyPriceEtb', Number(e.target.value))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8D929C] mb-1">
                        Annual/mo (ETB)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={ep.annualMonthlyPriceEtb}
                        onChange={(e) =>
                          updatePlanField(ep.id, 'annualMonthlyPriceEtb', Number(e.target.value))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8D929C] mb-1">Max Websites</label>
                      <input
                        type="number"
                        min={1}
                        value={ep.maxWebsites}
                        onChange={(e) =>
                          updatePlanField(ep.id, 'maxWebsites', Number(e.target.value))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8D929C] mb-1">
                        Max Team Seats
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={ep.maxTeamMembers}
                        onChange={(e) =>
                          updatePlanField(ep.id, 'maxTeamMembers', Number(e.target.value))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] text-[#8D929C] mb-1">
                        History Retention (days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={ep.historyDays}
                        onChange={(e) =>
                          updatePlanField(ep.id, 'historyDays', Number(e.target.value))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white font-mono tabular-nums focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-white/10 text-[11px] text-[#8D929C] flex items-center justify-between tabular-nums">
                  <span>Current rate: {formatEtb(ep.monthlyPriceEtb)}/mo</span>
                  <span>{isLocked ? 'User CTA disabled' : 'User CTA active'}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs text-[#9CA3AF]">
            <ShieldCheck className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
            <span>
              Lock toggles apply immediately on the public Homepage, Pricing page, and User
              Subscription screen. Use Save Pricing &amp; Quotas below if you edited any numbers.
            </span>
          </div>
          <button
            type="submit"
            disabled={busyId !== null}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{busyId === 'save' ? 'Saving...' : 'Save Pricing & Quotas'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
