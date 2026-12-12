import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import { FindingStatus, SecurityPosture, Severity } from '../shared/types.ts';

export function TekoraLogo({
  size = 'md',
  tone = 'dark',
}: {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
}) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-9 h-9' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';
  const textColor = tone === 'light' ? 'text-white' : 'text-[#202124]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`${iconDim} rounded-[9px] overflow-hidden bg-[#F47B20] inline-flex items-center justify-center shrink-0 ${
          tone === 'dark' ? 'ring-1 ring-[#111215]/15' : 'ring-1 ring-white/15'
        }`}
      >
        <img
          src="/assets/aistudio/LOGO2_d3267090.png"
          alt="TEKORA emblem"
          className="w-full h-full object-cover scale-[2.75]"
          referrerPolicy="no-referrer"
        />
      </span>
      <span className={`font-display font-bold tracking-[-0.03em] ${textSize} ${textColor}`}>
        TEKORA
      </span>
    </span>
  );
}

export function PostureIndicator({ posture }: { posture: SecurityPosture }) {
  const map: Record<
    SecurityPosture,
    { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    Healthy: {
      label: 'Healthy',
      colorClass: 'text-[#34D399]',
      Icon: CheckCircle2,
    },
    Warning: {
      label: 'Needs Attention',
      colorClass: 'text-[#FBBF24]',
      Icon: AlertTriangle,
    },
    Critical: {
      label: 'Critical Risk',
      colorClass: 'text-[#F87171]',
      Icon: AlertCircle,
    },
    Pending: {
      label: 'Pending Scan',
      colorClass: 'text-[#9CA3AF]',
      Icon: Clock,
    },
    Failed: {
      label: 'Scan Failed',
      colorClass: 'text-[#F87171]',
      Icon: XCircle,
    },
  };
  const cfg = map[posture] || map.Pending;
  const Icon = cfg.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function SeverityIndicator({ severity }: { severity: Severity }) {
  const styles: Record<Severity, { text: string; Icon: React.ComponentType<{ className?: string }> }> = {
    Critical: { text: 'text-[#F87171]', Icon: AlertCircle },
    High: { text: 'text-[#FB923C]', Icon: AlertTriangle },
    Medium: { text: 'text-[#FBBF24]', Icon: AlertTriangle },
    Low: { text: 'text-[#9CA3AF]', Icon: Info },
    Informational: { text: 'text-[#A1A5AE]', Icon: Info },
  };
  const cfg = styles[severity] || styles.Informational;
  const Icon = cfg.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${cfg.text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{severity}</span>
    </span>
  );
}

export function FindingStatusLabel({ status }: { status: FindingStatus }) {
  const styles: Record<FindingStatus, string> = {
    Open: 'text-[#F87171]',
    Reviewed: 'text-[#FB923C]',
    Resolved: 'text-[#34D399]',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${styles[status] || 'text-[#9CA3AF]'}`}>
      {status}
    </span>
  );
}
