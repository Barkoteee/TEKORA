import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  FileCode2,
  Package,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { useAuth } from '../../client/AuthContext.tsx';
import { DeepAuditKind, DeepAuditRecord } from '../../shared/types.ts';
import { PostureIndicator, SeverityIndicator } from '../../components/TekoraBrand.tsx';

const AUDIT_KINDS: {
  id: DeepAuditKind;
  label: string;
  defaultTarget: string;
  placeholder: string;
  example: string;
  accept: string;
}[] = [
  {
    id: 'firestore_rules',
    label: 'Firestore Rules',
    defaultTarget: 'firestore.rules',
    placeholder: 'Paste your firestore.rules file here...',
    accept: '.rules,.txt',
    example: `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, create, update: if request.auth != null && request.auth.uid == userId;
    }
    match /packages/{pkgId} {
      allow read: if true;
      allow write: if request.auth != null;
    }
  }
}`,
  },
  {
    id: 'supabase_rls',
    label: 'Supabase RLS SQL',
    defaultTarget: 'supabase-rls.sql',
    placeholder: 'Paste your PostgreSQL / Supabase table & RLS policy SQL here...',
    accept: '.sql,.txt',
    example: `CREATE TABLE public.users (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  role text DEFAULT 'member',
  plan text DEFAULT 'free'
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can update own profile"
ON public.users
FOR UPDATE
USING (auth.uid() = id);`,
  },
  {
    id: 'package_json',
    label: 'Dependencies (package.json)',
    defaultTarget: 'package.json',
    placeholder: 'Paste your package.json contents here...',
    accept: '.json',
    example: `{
  "name": "sample-web-app",
  "version": "1.0.0",
  "dependencies": {
    "express": "4.18.2",
    "jsonwebtoken": "8.5.1",
    "axios": "1.6.0",
    "lodash": "4.17.20"
  }
}`,
  },
];

const KIND_LABEL_MAP: Record<DeepAuditKind, string> = {
  firestore_rules: 'Firestore Rules',
  supabase_rls: 'Supabase RLS SQL',
  package_json: 'package.json Dependencies',
};

export function DeepAuditPage() {
  const { membership } = useAuth();
  const canDelete = membership?.role === 'Owner' || membership?.role === 'Admin';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [kind, setKind] = useState<DeepAuditKind>('firestore_rules');
  const [targetLabel, setTargetLabel] = useState('firestore.rules');
  const [content, setContent] = useState('');
  const [audits, setAudits] = useState<DeepAuditRecord[]>([]);
  const [selectedAudit, setSelectedAudit] = useState<DeepAuditRecord | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const activeSpec = AUDIT_KINDS.find((k) => k.id === kind) || AUDIT_KINDS[0];

  const loadAudits = async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ audits: DeepAuditRecord[] }>('/api/deep-audits');
      setAudits(res.audits || []);
      if (res.audits && res.audits.length > 0 && !selectedAudit) {
        setSelectedAudit(res.audits[0]);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load saved deep audits.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadAudits();
  }, []);

  const handleKindChange = (nextKind: DeepAuditKind) => {
    setKind(nextKind);
    const spec = AUDIT_KINDS.find((k) => k.id === nextKind);
    if (spec) {
      setTargetLabel(spec.defaultTarget);
    }
    setError('');
  };

  const handleLoadExample = () => {
    setContent(activeSpec.example);
    setTargetLabel(`sample-${activeSpec.defaultTarget}`);
    setError('');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      setError('Selected file is larger than the 200 KB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setContent(reader.result);
        setTargetLabel(file.name);
        setError('');
      }
    };
    reader.onerror = () => setError('Unable to read the selected file.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (content.trim().length < 10) {
      setError('Paste or upload your rules, SQL, or package.json before running an audit.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await apiRequest<{ audit: DeepAuditRecord }>('/api/deep-audits/analyze', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          targetLabel: targetLabel.trim() || activeSpec.defaultTarget,
          content,
        }),
      });
      setAudits((prev) => [res.audit, ...prev]);
      setSelectedAudit(res.audit);
    } catch (err: any) {
      setError(err?.message || 'Unable to run deep audit.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError('');
    try {
      await apiRequest(`/api/deep-audits/${id}`, { method: 'DELETE' });
      const next = audits.filter((a) => a.id !== id);
      setAudits(next);
      if (selectedAudit?.id === id) {
        setSelectedAudit(next[0] || null);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to delete deep audit.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Deep Audit</h1>
        <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF] max-w-3xl">
          Inspect internal database access rules and npm dependencies for privilege-escalation flaws, free-package
          bypass bugs, missing Row-Level Security, and known CVEs that external surface scans cannot see.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Input Workbench */}
      <form
        onSubmit={handleAnalyze}
        className="bg-[#13151B] border border-white/10 rounded-[12px] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#0E1015] border border-white/10 rounded-[10px] max-w-full overflow-x-auto">
            {AUDIT_KINDS.map((item) => {
              const active = kind === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleKindChange(item.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 transition-colors flex items-center gap-2 ${
                    active
                      ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
                      : 'text-[#9CA3AF] hover:text-white border border-transparent'
                  }`}
                >
                  {item.id === 'firestore_rules' && <FileCode2 className="w-3.5 h-3.5" />}
                  {item.id === 'supabase_rls' && <Database className="w-3.5 h-3.5" />}
                  {item.id === 'package_json' && <Package className="w-3.5 h-3.5" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept={activeSpec.accept}
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[38px] px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] hover:bg-white/6 text-xs font-medium text-[#E5E7EB] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-[#9CA3AF]" />
              <span>Upload File</span>
            </button>
            <button
              type="button"
              onClick={handleLoadExample}
              className="min-h-[38px] px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] hover:bg-white/6 text-xs font-medium text-[#9CA3AF] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              Load Sample
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <label className="block text-xs font-medium text-[#D1D5DB] mb-1.5">
              Target / Project Label
            </label>
            <input
              type="text"
              value={targetLabel}
              onChange={(e) => setTargetLabel(e.target.value)}
              placeholder={activeSpec.defaultTarget}
              className="w-full min-h-[40px] px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Source files are analyzed in memory and never stored in full—only security findings, line numbers, and
              remediation steps are saved to your workspace history.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#D1D5DB] mb-1.5">
            {activeSpec.label} Content
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={8}
            placeholder={activeSpec.placeholder}
            spellCheck={false}
            className="w-full p-3.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs font-mono text-[#E5E7EB] placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20] leading-relaxed"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#8D929C] font-mono tabular-nums">
            {content.length.toLocaleString()} / 200,000 characters
          </span>
          <button
            type="submit"
            disabled={analyzing}
            className="min-h-[42px] px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {analyzing ? 'Analyzing...' : 'Run Deep Audit'}
          </button>
        </div>
      </form>

      {/* Results & Saved History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Saved Audit History */}
        <div className="lg:col-span-4 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display font-semibold text-sm text-white">Audit History</h2>
            <span className="text-xs font-mono text-[#8D929C] tabular-nums">{audits.length}</span>
          </div>

          {loadingList ? (
            <div className="p-6 text-xs text-[#9CA3AF]">Loading deep audits...</div>
          ) : audits.length === 0 ? (
            <div className="p-6 text-xs text-[#9CA3AF] leading-relaxed">
              No deep audits run yet. Paste your Firestore rules, Supabase SQL policies, or package.json above to get
              started.
            </div>
          ) : (
            <div className="divide-y divide-white/8 max-h-[600px] overflow-y-auto">
              {audits.map((audit) => {
                const isSelected = selectedAudit?.id === audit.id;
                return (
                  <div
                    key={audit.id}
                    className={`px-4 py-3.5 flex items-start justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-[#F47B20]/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedAudit(audit)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-white truncate">{audit.targetLabel}</p>
                        <PostureIndicator posture={audit.posture} />
                      </div>
                      <p className="mt-1 text-xs text-[#9CA3AF]">
                        {KIND_LABEL_MAP[audit.kind]} · {audit.findings.length} finding(s)
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono text-[#737882] tabular-nums">
                        {new Date(audit.createdAt).toLocaleString()}
                      </p>
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(audit.id)}
                        disabled={deletingId === audit.id}
                        aria-label={`Delete ${audit.targetLabel}`}
                        className="p-1.5 rounded-[8px] text-[#737882] hover:text-[#FCA5A5] hover:bg-white/6 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Audit Details */}
        <div className="lg:col-span-8 bg-[#13151B] border border-white/10 rounded-[12px] p-5 sm:p-6">
          {!selectedAudit ? (
            <div className="py-12 text-center">
              <ShieldAlert className="w-8 h-8 text-[#737882] mx-auto mb-3" />
              <h3 className="font-display font-semibold text-base text-white">
                Select or Run a Deep Audit
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-[#9CA3AF] max-w-md mx-auto">
                Detailed privilege-escalation checks, missing database guards, and package advisories will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="font-display font-bold text-lg text-white">
                      {selectedAudit.targetLabel}
                    </h2>
                    <PostureIndicator posture={selectedAudit.posture} />
                  </div>
                  <p className="mt-1 text-xs text-[#9CA3AF]">
                    {KIND_LABEL_MAP[selectedAudit.kind]} · Audited by {selectedAudit.createdByName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {new Date(selectedAudit.createdAt).toLocaleString()}
                    </span>
                  </p>
                  {selectedAudit.dependencyStats && (
                    <p className="mt-1 text-xs text-[#9CA3AF] font-mono tabular-nums">
                      Checked {selectedAudit.dependencyStats.totalChecked} versioned dependencies (
                      {selectedAudit.dependencyStats.source === 'osv_live' ? 'Live OSV API' : 'Offline Baseline'})
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-[#FCA5A5] font-semibold">{selectedAudit.summary.critical}</span>{' '}
                    <span className="text-[#8D929C]">Crit</span>
                  </div>
                  <div>
                    <span className="text-[#FDBA74] font-semibold">{selectedAudit.summary.high}</span>{' '}
                    <span className="text-[#8D929C]">High</span>
                  </div>
                  <div>
                    <span className="text-[#FCD34D] font-semibold">
                      {selectedAudit.summary.medium + selectedAudit.summary.low}
                    </span>{' '}
                    <span className="text-[#8D929C]">Med/Low</span>
                  </div>
                  <div>
                    <span className="text-[#34D399] font-semibold">{selectedAudit.summary.passedChecks}</span>{' '}
                    <span className="text-[#8D929C]">Passed</span>
                  </div>
                </div>
              </div>

              {selectedAudit.findings.length === 0 ? (
                <div className="p-5 rounded-[10px] bg-[#34D399]/8 border border-[#34D399]/25 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-white">No security issues flagged</p>
                    <p className="mt-1 text-xs text-[#D1D5DB]">
                      This configuration passed all static rules checked by TEKORA Deep Audit.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    Identified Weaknesses ({selectedAudit.findings.length})
                  </h3>
                  <div className="divide-y divide-white/10 border border-white/10 rounded-[10px] bg-[#0D0F14]">
                    {selectedAudit.findings.map((f) => (
                      <div key={f.id} className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SeverityIndicator severity={f.severity} />
                            <h4 className="text-sm font-semibold text-white">{f.title}</h4>
                          </div>
                          {f.lineHint && (
                            <span className="text-xs font-mono text-[#8D929C] tabular-nums shrink-0">
                              {f.lineHint}
                            </span>
                          )}
                        </div>

                        {f.snippet && (
                          <pre className="p-2.5 rounded-[8px] bg-[#13151B] border border-white/8 text-[11px] font-mono text-[#D1D5DB] overflow-x-auto">
                            {f.snippet}
                          </pre>
                        )}

                        <p className="text-xs text-[#D1D5DB] leading-relaxed">
                          <span className="font-semibold text-white">Why this matters: </span>
                          {f.whyMatters}
                        </p>

                        <p className="text-xs text-[#9CA3AF] leading-relaxed">
                          <span className="font-semibold text-[#FFA756]">How to fix: </span>
                          {f.remediation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedAudit.passedNotes.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    Verified Protections
                  </h3>
                  <ul className="space-y-1.5">
                    {selectedAudit.passedNotes.map((note, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-[#D1D5DB]">
                        <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
