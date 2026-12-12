import React, { useEffect, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { FileText, Globe, Lock, SearchCheck, ShieldCheck } from 'lucide-react';

interface SecurityOfferLayer {
  id: string;
  index: string;
  label: string;
  title: string;
  outcome: string;
  angleDeg: number;
  Icon: React.ComponentType<{ className?: string }>;
}

export const OFFER_LAYERS: SecurityOfferLayer[] = [
  {
    id: 'tls',
    index: '01',
    label: 'TLS & HTTPS',
    title: 'Certificate & Transport Watch',
    outcome: 'Verifies certificate trust, HTTPS redirects, and catches upcoming expirations early.',
    angleDeg: -90,
    Icon: Lock,
  },
  {
    id: 'headers',
    index: '02',
    label: 'Headers',
    title: 'HTTP Security Header Audits',
    outcome: 'Checks HSTS, Content-Security-Policy, framing, and browser hardening headers.',
    angleDeg: -18,
    Icon: ShieldCheck,
  },
  {
    id: 'dns',
    index: '03',
    label: 'DNS Trust',
    title: 'SPF, DMARC & CAA Verification',
    outcome: 'Protects domain reputation against email spoofing and unauthorized certificate issuance.',
    angleDeg: 54,
    Icon: Globe,
  },
  {
    id: 'exposure',
    index: '04',
    label: 'Exposures',
    title: 'Public File & Drift Checks',
    outcome: 'Passively inspects for accidentally exposed .env, .git metadata, or source maps.',
    angleDeg: 126,
    Icon: SearchCheck,
  },
  {
    id: 'reports',
    index: '05',
    label: 'PDF Reports',
    title: 'Actionable Security Reports',
    outcome: 'Delivers clear findings, technical evidence, and prioritized remediation steps.',
    angleDeg: 198,
    Icon: FileText,
  },
];

export function TekoraSecurityOrbit({
  onExploreServices,
  activeIndex: controlledIndex,
  onSelectIndex,
}: {
  onExploreServices: () => void;
  activeIndex?: number;
  onSelectIndex?: (idx: number) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [internalIndex, setInternalIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const activeIndex = controlledIndex !== undefined ? controlledIndex : internalIndex;
  const updateIndex = (idx: number) => {
    setInternalIndex(idx);
    onSelectIndex?.(idx);
  };

  // Interactive 3D tilt driven by pointer coordinates
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 20 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 20 });
  const tiltY = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const tiltX = useTransform(smoothY, [-0.5, 0.5], [10, -10]);

  useEffect(() => {
    if (prefersReduced || paused) return;
    const timer = window.setInterval(() => {
      const next = (activeIndex + 1) % OFFER_LAYERS.length;
      updateIndex(next);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [prefersReduced, paused, activeIndex]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handlePointerLeave = () => {
    setPaused(false);
    pointerX.set(0);
    pointerY.set(0);
  };

  const activeLayer = OFFER_LAYERS[activeIndex];

  return (
    <div
      className="relative flex flex-col items-center justify-center select-none"
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={handlePointerLeave}
    >
      {/* Interactive 3D Orbital Perimeter Stage */}
      <div
        className="relative w-[244px] h-[244px] min-[375px]:w-[276px] min-[375px]:h-[276px] min-[420px]:w-[310px] min-[420px]:h-[310px] sm:w-[440px] sm:h-[440px] lg:w-[500px] lg:h-[500px] xl:w-[580px] xl:h-[580px] 2xl:w-[640px] 2xl:h-[640px] flex items-center justify-center"
        style={{ perspective: 1200 }}
      >
        <motion.div
          className="relative w-full h-full flex items-center justify-center"
          style={{
            rotateX: prefersReduced ? 0 : tiltX,
            rotateY: prefersReduced ? 0 : tiltY,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Ambient Luminous Core Halo */}
          <div
            aria-hidden="true"
            className="absolute inset-[14%] rounded-full bg-[radial-gradient(circle,rgba(244,123,32,0.28)_0%,rgba(244,123,32,0.1)_48%,transparent_72%)] pointer-events-none"
          />

          {/* Outer Rotating Precision Azimuth Dial */}
          <motion.svg
            viewBox="0 0 400 400"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
            animate={prefersReduced ? undefined : { rotate: 360 }}
            transition={{ duration: 54, repeat: Infinity, ease: 'linear' }}
          >
            <circle
              cx="200"
              cy="200"
              r="182"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1"
              strokeDasharray="4 8"
            />
            <circle
              cx="200"
              cy="200"
              r="142"
              fill="none"
              stroke="rgba(244,123,32,0.34)"
              strokeWidth="1"
            />
            {Array.from({ length: 12 }).map((_, idx) => {
              const deg = idx * 30;
              return (
                <line
                  key={deg}
                  x1="200"
                  y1="14"
                  x2="200"
                  y2={idx % 3 === 0 ? '26' : '21'}
                  stroke={idx % 3 === 0 ? '#F47B20' : 'rgba(255,255,255,0.28)'}
                  strokeWidth={idx % 3 === 0 ? '1.75' : '1'}
                  transform={`rotate(${deg} 200 200)`}
                />
              );
            })}
          </motion.svg>

          {/* Counter-Rotating Inner Segmented Calibration Ring */}
          <motion.svg
            viewBox="0 0 400 400"
            aria-hidden="true"
            className="absolute inset-[14%] w-[72%] h-[72%] pointer-events-none"
            animate={prefersReduced ? undefined : { rotate: -360 }}
            transition={{ duration: 34, repeat: Infinity, ease: 'linear' }}
          >
            <circle
              cx="200"
              cy="200"
              r="164"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.5"
              strokeDasharray="46 28 14 28"
            />
            <circle
              cx="200"
              cy="200"
              r="134"
              fill="none"
              stroke="rgba(244,123,32,0.62)"
              strokeWidth="1.5"
              strokeDasharray="24 44"
            />
          </motion.svg>

          {/* Tilted 3D Orbital Inspection Plane + Sweeping Pulse Beacon */}
          <div
            aria-hidden="true"
            className="absolute inset-[8%] pointer-events-none flex items-center justify-center"
            style={{
              transform: 'rotateX(66deg) rotateZ(-18deg)',
              transformStyle: 'preserve-3d',
            }}
          >
            <motion.div
              className="relative w-full h-full rounded-full border border-[#F47B20]/55 shadow-[0_0_28px_rgba(244,123,32,0.3)]"
              animate={prefersReduced ? undefined : { rotate: 360 }}
              transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
            >
              {/* Orbiting Beacon Node */}
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#F47B20] border-2 border-white shadow-[0_0_16px_#F47B20]" />
            </motion.div>
          </div>

          {/* Secondary Cross-Tilted 3D Trajectory */}
          <div
            aria-hidden="true"
            className="absolute inset-[14%] pointer-events-none flex items-center justify-center"
            style={{
              transform: 'rotateX(68deg) rotateY(28deg)',
              transformStyle: 'preserve-3d',
            }}
          >
            <motion.div
              className="relative w-full h-full rounded-full border border-white/22"
              animate={prefersReduced ? undefined : { rotate: -360 }}
              transition={{ duration: 15, repeat: Infinity, ease: 'linear' }}
            >
              <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.85)]" />
            </motion.div>
          </div>

          {/* Active Layer Indicator Arm */}
          <motion.div
            aria-hidden="true"
            className="absolute inset-[22%] pointer-events-none"
            animate={{ rotate: activeLayer.angleDeg + 90 }}
            transition={{ type: 'spring', stiffness: 90, damping: 16 }}
          >
            <div className="mx-auto w-[2px] h-1/2 bg-gradient-to-t from-transparent via-[#F47B20] to-white" />
          </motion.div>

          {/* Expanding Passive Scan Ripple */}
          {!prefersReduced && (
            <motion.div
              aria-hidden="true"
              className="absolute w-36 h-36 xl:w-44 xl:h-44 rounded-full border border-[#F47B20]/45 pointer-events-none"
              animate={{ scale: [0.8, 2.35], opacity: [0.55, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeOut' }}
            />
          )}

          {/* Central Sculpted Obsidian Core */}
          <motion.div
            className="relative z-10 w-20 h-20 min-[375px]:w-24 min-[375px]:h-24 sm:w-28 sm:h-28 xl:w-36 xl:h-36 rounded-[22px] sm:rounded-[26px] bg-[#14161B] border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex items-center justify-center"
            animate={prefersReduced ? undefined : { y: [-5, 5, -5] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <div className="absolute inset-2 sm:inset-2.5 rounded-[14px] sm:rounded-[18px] border border-[#F47B20]/45 pointer-events-none" />
            <div className="w-10 h-10 min-[375px]:w-12 min-[375px]:h-12 sm:w-14 sm:h-14 xl:w-20 xl:h-20 rounded-[14px] sm:rounded-[16px] overflow-hidden bg-[#F47B20] flex items-center justify-center shadow-[0_0_28px_rgba(244,123,32,0.5)]">
              <img
                src="/assets/aistudio/LOGO2_d3267090.png"
                alt="TEKORA Security Core"
                className="w-full h-full object-cover scale-[2.75]"
                referrerPolicy="no-referrer"
              />
            </div>
          </motion.div>

          {/* 5 Interactive Business Offer Anchors Positioned Cleanly Along Outer Ring */}
          {OFFER_LAYERS.map((layer, idx) => {
            const rad = (layer.angleDeg * Math.PI) / 180;
            const radiusPct = 42;
            const left = `${50 + radiusPct * Math.cos(rad)}%`;
            const top = `${50 + radiusPct * Math.sin(rad)}%`;
            const isActive = idx === activeIndex;
            const Icon = layer.Icon;

            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => {
                  setPaused(true);
                  updateIndex(idx);
                }}
                style={{ left, top, transform: 'translate(-50%, -50%)' }}
                className={`absolute z-20 inline-flex items-center gap-1.5 sm:gap-2 px-2 py-1 sm:px-3.5 sm:py-2 rounded-[8px] sm:rounded-[10px] text-[11px] sm:text-sm font-semibold whitespace-nowrap transition-transform duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F47B20] ${
                  isActive
                    ? 'bg-[#F47B20] text-white border border-[#FFA756]/70 shadow-[0_10px_28px_rgba(244,123,32,0.38)] scale-105'
                    : 'bg-[#14161B]/90 hover:bg-[#1C1F26] text-[#E5E7EB] border border-white/15 backdrop-blur-sm'
                }`}
              >
                <Icon
                  className={`w-3 h-3 sm:w-4 sm:h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-[#F47B20]'
                  }`}
                />
                <span>{layer.label}</span>
              </button>
            );
          })}
        </motion.div>
      </div>

      {/* Subtle Centered Outcome Caption Beneath Orbital Stage */}
      <div className="mt-3 sm:mt-4 max-w-lg text-center px-2 sm:px-4 min-h-[42px] sm:min-h-[48px]">
        <p className="text-xs sm:text-sm text-[#D4D7DF] leading-relaxed">
          <span className="font-semibold text-[#F47B20]">{activeLayer.title}</span>
          <span className="text-[#737882] mx-1.5 sm:mx-2" aria-hidden="true">·</span>
          <span>{activeLayer.outcome}</span>
        </p>
      </div>
    </div>
  );
}
