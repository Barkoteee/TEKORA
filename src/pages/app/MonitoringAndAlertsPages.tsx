import React, { useEffect, useState } from 'react';
import { Bell, Check, Mail, Play, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { EmailOutboxEntry, NotificationItem, ScanResult, Website } from '../../shared/types.ts';
import { PostureIndicator } from '../../components/TekoraBrand.tsx';

export function MonitoringPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [scans, setScans] = useState<ScanResult[]>([]);
  const [websites, setWebsites] = useState<Website[]>([]);
  const [scheduler, setScheduler] = useState<{ active: boolean; tickSeconds: number; dueCount: number }>({
    active: true,
    tickSeconds: 60,
    dueCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [runningDue, setRunningDue] = useState(false);
  const [msg, setMsg] = useState('');

  const loadMonitoring = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        scans: ScanResult[];
        websites: Website[];
        scheduler: { active: boolean; tickSeconds: number; dueCount: number };
      }>('/api/monitoring');
      setScans(res.scans);
      setWebsites(res.websites);
      setScheduler(res.scheduler);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMonitoring();
  }, []);

  const handleRunDue = async () => {
    setRunningDue(true);
    setMsg('');
    try {
      const res = await apiRequest<{ executed: number }>('/api/monitoring/run-due', {
        method: 'POST',
      });
      setMsg(
        res.executed > 0
          ? `Completed ${res.executed} due scheduled scan(s).`
          : 'No websites are currently overdue for their scheduled scan.'
      );
      await loadMonitoring();
      onDataChanged();
    } catch (err: any) {
      setMsg(err?.message || 'Unable to run due scans.');
    } finally {
      setRunningDue(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Monitoring</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Scheduled background scan worker, scan history, and change detection logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={loadMonitoring}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleRunDue}
            disabled={runningDue}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{runningDue ? 'Running...' : 'Run Due Scans'}</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3.5 rounded-[10px] bg-[#F47B20]/10 border border-[#F47B20]/30 text-xs text-[#FFD7BA]">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden divide-y md:divide-y-0 md:divide-x divide-white/10">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#8D929C]">Background scheduler</p>
          <p className="mt-1 sm:mt-1.5 font-display font-bold text-base sm:text-lg text-[#34D399]">
            {scheduler.active ? 'Active' : 'Paused'} · {scheduler.tickSeconds}s interval
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#8D929C]">Websites due now</p>
          <p className="mt-1 sm:mt-1.5 font-display font-bold text-base sm:text-lg text-white tabular-nums">
            {scheduler.dueCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#8D929C]">Recorded scans</p>
          <p className="mt-1 sm:mt-1.5 font-display font-bold text-base sm:text-lg text-white tabular-nums">
            {scans.length}
          </p>
        </div>
      </div>

      {/* Scan History Table / Mobile Cards */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10">
          <h2 className="font-display font-semibold text-base text-white">Scan execution log</h2>
        </div>
        {loading ? (
          <div className="h-48 animate-pulse" />
        ) : scans.length === 0 ? (
          <div className="p-6 sm:p-8 text-center text-sm text-[#8D929C]">
            No monitoring scans executed yet.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-white/8">
              {scans.map((s) => {
                const site = websites.find((w) => w.id === s.websiteId);
                return (
                  <div key={s.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-white truncate">
                          {site?.name || s.websiteId}
                        </p>
                        <p className="font-mono text-[11px] text-[#8D929C] tabular-nums">
                          {new Date(s.startedAt).toLocaleString()}
                        </p>
                      </div>
                      <PostureIndicator posture={s.posture} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#A1A5AE]">
                      <span className="capitalize">Trigger: {s.trigger}</span>
                      <span className="tabular-nums">
                        HTTP {s.httpStatusCode ?? '—'} · {s.durationMs}ms
                      </span>
                    </div>
                    <p className="text-[#9CA3AF] leading-relaxed">
                      {s.errorMessage ? (
                        <span className="text-[#F87171]">{s.errorMessage}</span>
                      ) : (
                        s.changesDetected[0] || 'Completed'
                      )}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1015] text-xs font-medium text-[#8D929C]">
                    <th className="py-3 px-5">Website</th>
                    <th className="py-3 px-4">Trigger</th>
                    <th className="py-3 px-4">Posture</th>
                    <th className="py-3 px-4">HTTP / IP</th>
                    <th className="py-3 px-4 text-right">Duration</th>
                    <th className="py-3 px-5">Changes / Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-xs">
                  {scans.map((s) => {
                    const site = websites.find((w) => w.id === s.websiteId);
                    return (
                      <tr key={s.id} className="hover:bg-white/[0.03]">
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-white">
                            {site?.name || s.websiteId}
                          </div>
                          <div className="text-[#8D929C] font-mono tabular-nums">
                            {new Date(s.startedAt).toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 capitalize text-[#A1A5AE]">{s.trigger}</td>
                        <td className="py-3.5 px-4">
                          <PostureIndicator posture={s.posture} />
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-[#A1A5AE]">
                          {s.httpStatusCode ?? '—'} {s.resolvedIp ? `· ${s.resolvedIp}` : ''}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#A1A5AE]">
                          {s.durationMs}ms
                        </td>
                        <td className="py-3.5 px-5 text-[#A1A5AE] max-w-sm">
                          {s.errorMessage ? (
                            <span className="text-[#F87171]">{s.errorMessage}</span>
                          ) : (
                            s.changesDetected[0] || 'Completed'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Coverage Disclaimer */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#F47B20] shrink-0 mt-0.5" />
        <div className="text-xs text-[#9CA3AF] leading-relaxed">
          <span className="font-semibold text-white">
            Monitoring Scope &amp; SSRF Safeguards:{' '}
          </span>
          All scans validate public DNS resolution against private/loopback IP ranges, enforce
          request timeouts and size caps, and evaluate passive HTTP/TLS/DNS signals. Passing
          passive checks does not guarantee complete application security.
        </div>
      </div>
    </div>
  );
}

export function NotificationsPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [outbox, setOutbox] = useState<EmailOutboxEntry[]>([]);
  const [tab, setTab] = useState<'alerts' | 'outbox'>('alerts');
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        notifications: NotificationItem[];
        emailOutbox: EmailOutboxEntry[];
      }>('/api/notifications');
      setNotifications(res.notifications);
      setOutbox(res.emailOutbox);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await loadNotifications();
    onDataChanged();
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await loadNotifications();
    onDataChanged();
  };

  const shown = filterUnread ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Notifications</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Security alerts, TLS expiration warnings, configuration changes, and email dispatches.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setFilterUnread((v) => !v)}
            className={`min-h-[40px] px-3.5 py-2 rounded-[10px] border text-xs font-medium cursor-pointer ${
              filterUnread
                ? 'border-[#F47B20]/40 bg-[#F47B20]/15 text-[#FFA756]'
                : 'border-white/12 bg-[#181B22] text-[#A1A5AE] hover:text-white'
            }`}
          >
            Unread only
          </button>
          <button
            type="button"
            onClick={markAllRead}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 p-1 bg-[#13151B] border border-white/10 rounded-[10px] max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('alerts')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'alerts'
              ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
              : 'text-[#9CA3AF] hover:text-white border border-transparent'
          }`}
        >
          Alert Feed ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('outbox')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'outbox'
              ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
              : 'text-[#9CA3AF] hover:text-white border border-transparent'
          }`}
        >
          Email Delivery Log ({outbox.length})
        </button>
      </div>

      {tab === 'alerts' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] divide-y divide-white/8">
          {loading ? (
            <div className="h-40 animate-pulse" />
          ) : shown.length === 0 ? (
            <div className="p-8 sm:p-10 text-center">
              <Bell className="w-6 h-6 text-[#6B7280] mx-auto mb-2" />
              <p className="text-sm text-[#8D929C]">No notifications to display.</p>
            </div>
          ) : (
            shown.map((n) => (
              <div
                key={n.id}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 ${
                  !n.read ? 'bg-[#F47B20]/[0.06]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8D929C]">
                    <span className="font-medium text-white">{n.websiteName || 'Agency'}</span>
                    <span>·</span>
                    <span className="tabular-nums">{new Date(n.createdAt).toLocaleString()}</span>
                    {n.emailQueued && (
                      <>
                        <span>·</span>
                        <span className="text-[#FFA756]">Email queued</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 font-display font-semibold text-sm text-white">
                    {n.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#A1A5AE] leading-relaxed">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="text-xs font-medium text-[#FFA756] hover:underline shrink-0 self-start cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'outbox' && (
        <div className="space-y-4">
          <div className="bg-[#0E1015] border border-white/10 rounded-[12px] p-4 text-xs text-[#9CA3AF]">
            External SMTP credentials are not configured in this workspace runtime, so transactional
            verification, password reset, and alert emails are recorded below for inspection.
          </div>
          <div className="bg-[#13151B] border border-white/10 rounded-[12px] divide-y divide-white/8">
            {outbox.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8D929C]">No outbound emails yet.</div>
            ) : (
              outbox.map((e) => (
                <div key={e.id} className="p-5 flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">{e.subject}</span>
                      <span className="text-[#8D929C] tabular-nums">
                        {new Date(e.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#8D929C]">To: {e.to}</p>
                    <p className="mt-1.5 text-xs text-[#A1A5AE] break-all">{e.preview}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
