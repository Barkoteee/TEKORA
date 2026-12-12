import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, PanInfo, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

interface HowItHelpsModalProps {
  open: boolean;
  onClose: () => void;
  onRequestAssessment: () => void;
}

interface HelpSlide {
  num: string;
  shortLabel: string;
  tag: string;
  title: string;
  body: string;
  takeaway: string;
}

const SLIDES: HelpSlide[] = [
  {
    num: '01',
    shortLabel: 'Visitor Trust',
    tag: 'Visitor Trust',
    title: 'Stops scary warning screens before customers see them',
    body: 'Websites need a digital safety pass to show visitors they are genuine. TEKORA warns you early before that pass expires so customers are never blocked by a "This site is not safe" message.',
    takeaway: 'Early reminders weeks before your padlock expires.',
  },
  {
    num: '02',
    shortLabel: 'Private Files',
    tag: 'Private Files',
    title: 'Catches accidental leaks',
    body: 'Sometimes when a website is built or updated, private files or setup details accidentally get left out in public view—like leaving the back office door unlocked. TEKORA checks from the outside and alerts you right away.',
    takeaway: 'Finds exposed configuration files and open folders fast.',
  },
  {
    num: '03',
    shortLabel: 'Brand Name',
    tag: 'Brand Protection',
    title: "Helps protect your company's good name",
    body: 'It checks basic website settings that help stop scammers from sending fake emails pretending to be your business.',
    takeaway: 'Keeps scammers from impersonating your business email.',
  },
  {
    num: '04',
    shortLabel: 'After Updates',
    tag: 'Continuous Watch',
    title: 'Keeps watch after every update',
    body: 'Even if your website is safe today, a future update by a developer or hosting company can accidentally switch off an important protection. TEKORA watches for those changes automatically.',
    takeaway: 'Catches accidental changes right after site updates.',
  },
  {
    num: '05',
    shortLabel: 'Clear Reports',
    tag: 'Plain-English Reports',
    title: 'Gives you a clear report, not confusing computer talk',
    body: 'You get a clean, easy-to-read PDF report showing what is healthy, what needs attention, why it matters to your business, and simple steps your developer can fix—plus a re-check to confirm it is solved.',
    takeaway: 'Plain-English advice for you, exact fixes for your developer.',
  },
  {
    num: '06',
    shortLabel: 'Permission',
    tag: 'Permission First',
    title: 'Only checks with permission',
    body: 'TEKORA never tries to break into websites or disrupt visitors, and it only inspects a site after the owner gives clear permission.',
    takeaway: 'Safe, read-only outside checks with zero site downtime.',
  },
];

function SlideVisual({ index, reduced }: { index: number; reduced: boolean }) {
  switch (index) {
    case 0:
      // 01: Digital Safety Pass / Padlock Renewal Shield
      return (
        <div className="relative w-full h-full min-h-[260px] flex items-center justify-center p-5">
          <motion.div
            initial={reduced ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[340px] rounded-[16px] bg-[#13151B] border border-white/12 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
          >
            {/* Browser Bar */}
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-[10px] bg-[#0B0C0F] border border-white/10">
              <motion.div
                animate={reduced ? undefined : { scale: [1, 1.15, 1] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                className="w-6 h-6 rounded-md bg-[#269B69]/18 flex items-center justify-center shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-[#34D399]" />
              </motion.div>
              <span className="text-xs font-mono text-[#E5E7EB] truncate">
                https://yourbusiness.com
              </span>
            </div>

            {/* Rotating Shield Core */}
            <div className="mt-5 flex items-center justify-between gap-4">
              <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                <motion.div
                  animate={reduced ? undefined : { rotate: 360 }}
                  transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0 rounded-full border border-dashed border-[#F47B20]/50"
                />
                <motion.div
                  animate={reduced ? undefined : { scale: [1, 1.07, 1] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-14 h-14 rounded-2xl bg-[#F47B20]/15 border border-[#F47B20]/40 flex items-center justify-center"
                >
                  <ShieldCheck className="w-7 h-7 text-[#F47B20]" />
                </motion.div>
              </div>

              <div className="flex-1 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9CA3AF]">Safety Pass</span>
                  <span className="font-mono font-semibold text-[#34D399]">Verified</span>
                </div>
                <div className="h-2 rounded-full bg-white/8 overflow-hidden">
                  <motion.div
                    initial={{ width: '25%' }}
                    animate={{ width: '88%' }}
                    transition={{ duration: reduced ? 0.01 : 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-gradient-to-r from-[#F47B20] to-[#34D399]"
                  />
                </div>
                <p className="text-[11px] text-[#A1A5AE] tabular-nums">
                  Early alert active · 30d &amp; 14d warnings
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      );

    case 1:
      // 02: Accidental File Leak Radar Sweep
      return (
        <div className="relative w-full h-full min-h-[260px] flex items-center justify-center p-5">
          <div className="relative w-full max-w-[340px] rounded-[16px] bg-[#13151B] border border-white/12 p-5 overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
            {/* Scanning beam */}
            {!reduced && (
              <motion.div
                animate={{ y: [-30, 210, -30] }}
                transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-[#F47B20]/18 to-transparent"
              />
            )}
            <div className="relative space-y-2.5">
              {[
                { label: 'Public Website Pages', path: '/home', safe: true, state: 'Open for visitors' },
                { label: 'Private Passwords File', path: '/.env', safe: false, state: 'Flagged & Locked' },
                { label: 'Internal Code History', path: '/.git', safe: false, state: 'Flagged & Locked' },
              ].map((row, idx) => (
                <motion.div
                  key={row.path}
                  initial={reduced ? false : { opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.08 * idx, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-[11px] border ${
                    row.safe
                      ? 'bg-[#0B0C0F] border-white/10'
                      : 'bg-[#F47B20]/10 border-[#F47B20]/35'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{row.label}</p>
                    <p className="text-[11px] font-mono text-[#8D929C]">{row.path}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                      row.safe ? 'text-[#34D399]' : 'text-[#FFA756]'
                    }`}
                  >
                    {row.safe ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    {row.state}
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      );

    case 2:
      // 03: Fake Email Deflection Shield
      return (
        <div className="relative w-full h-full min-h-[260px] flex items-center justify-center p-5">
          <div className="w-full max-w-[340px] rounded-[16px] bg-[#13151B] border border-white/12 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] space-y-3.5">
            <motion.div
              initial={reduced ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[11px] bg-[#241315] border border-[#D94B4B]/40"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-[#F87171] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">Fake Invoice Email</p>
                  <p className="text-[11px] text-[#FCA5A5] truncate">Impersonating your brand</p>
                </div>
              </div>
              <motion.span
                animate={reduced ? undefined : { scale: [1, 1.08, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="text-[11px] font-semibold text-[#F87171] shrink-0"
              >
                Blocked
              </motion.span>
            </motion.div>

            {/* Domain Shield Divider */}
            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#F47B20]/60 to-transparent" />
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#F47B20]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Domain Mail Rules</span>
              </div>
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#F47B20]/60 to-transparent" />
            </div>

            <motion.div
              initial={reduced ? false : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[11px] bg-[#0B0C0F] border border-[#269B69]/40"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-[#34D399] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">Official Company Email</p>
                  <p className="text-[11px] text-[#9CA3AF] truncate">Verified sender approved</p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#34D399] shrink-0">Delivered</span>
            </motion.div>
          </div>
        </div>
      );

    case 3:
      // 04: Continuous Watch After Every Site Update
      return (
        <div className="relative w-full h-full min-h-[260px] flex items-center justify-center p-5">
          <div className="w-full max-w-[340px] rounded-[16px] bg-[#13151B] border border-white/12 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
            <div className="space-y-4">
              {[
                { step: 'Monday', title: 'Site launch — All protections on', tone: 'green' },
                { step: 'Thursday', title: 'Hosting update switches off a guard', tone: 'orange' },
                { step: 'Same Day', title: 'TEKORA spots the change & alerts you', tone: 'white' },
              ].map((node, idx) => (
                <motion.div
                  key={node.step}
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: 0.1 * idx, ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-start gap-3.5"
                >
                  <div className="mt-0.5 flex flex-col items-center">
                    <motion.div
                      animate={
                        !reduced && node.tone === 'orange'
                          ? { scale: [1, 1.12, 1] }
                          : undefined
                      }
                      transition={{ duration: 1.8, repeat: Infinity }}
                      className={`w-6 h-6 rounded-md border flex items-center justify-center ${
                        node.tone === 'green'
                          ? 'bg-[#269B69]/15 border-[#34D399]/35 text-[#34D399]'
                          : node.tone === 'orange'
                          ? 'bg-[#F47B20]/15 border-[#F47B20]/45 text-[#F47B20]'
                          : 'bg-white/10 border-white/25 text-white'
                      }`}
                    >
                      {node.tone === 'green' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : node.tone === 'orange' ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                    </motion.div>
                    {idx < 2 && <div className="w-px h-5 bg-white/12 mt-1.5" />}
                  </div>
                  <div className="pb-1">
                    <p className="text-[11px] font-mono text-[#8D929C]">{node.step}</p>
                    <p className="text-xs font-medium text-white mt-0.5">{node.title}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      );

    case 4:
      // 05: Jargon Translator -> Clean Human PDF Report
      return (
        <div className="relative w-full h-full min-h-[260px] flex items-center justify-center p-5">
          <div className="w-full max-w-[340px] space-y-3">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 0.65, y: 0 }}
              transition={{ duration: 0.35 }}
              className="px-3.5 py-2.5 rounded-[10px] bg-[#0B0C0F] border border-white/10 font-mono text-[11px] text-[#737882] line-through decoration-[#F47B20]/70 truncate"
            >
              ERR: Missing HSTS / X-Frame-Options nosniff
            </motion.div>

            <div className="flex justify-center">
              <motion.div
                animate={reduced ? undefined : { y: [0, 3, 0] }}
                transition={{ duration: 1.8, repeat: Infinity }}
                className="w-7 h-7 rounded-full bg-[#F47B20]/18 border border-[#F47B20]/40 flex items-center justify-center text-[#F47B20]"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </motion.div>
            </div>

            <motion.div
              initial={reduced ? false : { opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.42, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-[14px] bg-[#13151B] border border-[#F47B20]/40 p-4 shadow-[0_20px_50px_rgba(244,123,32,0.14)]"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#F47B20]" />
                  <span className="text-xs font-semibold text-white">Your Plain PDF Report</span>
                </div>
                <span className="text-[11px] font-mono text-[#34D399]">Ready</span>
              </div>
              <div className="mt-3 space-y-2 text-xs text-[#D4D7DF]">
                <p>
                  <span className="text-[#FFA756] font-semibold">What it means:</span> Simple terms
                  anyone can follow.
                </p>
                <p>
                  <span className="text-[#FFA756] font-semibold">What to do:</span> Exact fix ready
                  to hand to your developer.
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      );

    default:
      // 06: Owner Verification & Safe Read-Only Check
      return (
        <div className="relative w-full h-full min-h-[260px] flex items-center justify-center p-5">
          <div className="w-full max-w-[340px] rounded-[16px] bg-[#13151B] border border-white/12 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] space-y-4">
            <motion.div
              initial={reduced ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[11px] bg-[#0B0C0F] border border-[#F47B20]/40"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#F47B20]/18 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-[#F47B20]" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">1. Owner Approves First</p>
                  <p className="text-[11px] text-[#9CA3AF]">Domain ownership verified</p>
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
            </motion.div>

            <motion.div
              initial={reduced ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[11px] bg-[#0B0C0F] border border-white/10"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/8 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">2. Gentle Outside Inspection</p>
                  <p className="text-[11px] text-[#9CA3AF]">Never alters or slows live site</p>
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
            </motion.div>
          </div>
        </div>
      );
  }
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction >= 0 ? 72 : -72,
    opacity: 0,
    scale: 0.97,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (direction: number) => ({
    x: direction >= 0 ? -72 : 72,
    opacity: 0,
    scale: 0.97,
  }),
};

export function HowItHelpsModal({
  open,
  onClose,
  onRequestAssessment,
}: HowItHelpsModalProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [[activeIdx, direction], setSlideState] = useState<[number, number]>([0, 1]);

  const goTo = useCallback((nextIdx: number) => {
    setSlideState(([curr]) => {
      const clamped = (nextIdx + SLIDES.length) % SLIDES.length;
      const dir = clamped >= curr ? 1 : -1;
      return [clamped, dir];
    });
  }, []);

  const step = useCallback((delta: number) => {
    setSlideState(([curr]) => {
      const next = (curr + delta + SLIDES.length) % SLIDES.length;
      return [next, delta >= 0 ? 1 : -1];
    });
  }, []);

  // Reset to page 01 whenever modal opens
  useEffect(() => {
    if (open) {
      setSlideState([0, 1]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        step(1);
      } else if (e.key === 'ArrowLeft') {
        step(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, step]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -55 || info.velocity.x < -300) {
      step(1);
    } else if (info.offset.x > 55 || info.velocity.x > 300) {
      step(-1);
    }
  };

  const currentSlide = SLIDES[activeIdx];
  const progressPct = ((activeIdx + 1) / SLIDES.length) * 100;

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="how-tekora-helps-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 md:p-8 overflow-y-auto tekora-scroll"
        >
          {/* Blurred Dark Obsidian Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#050608]/84 backdrop-blur-md"
          />

          {/* Interactive 6-Page Obsidian Stage */}
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[1060px] bg-[#0D0E12] border border-white/12 rounded-[22px] text-white shadow-[0_36px_120px_rgba(0,0,0,0.8)] overflow-hidden my-auto"
          >
            {/* Dynamic Top Progress Bar */}
            <div className="h-1 w-full bg-white/8">
              <motion.div
                className="h-full bg-gradient-to-r from-[#F47B20] to-[#FFA756]"
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: prefersReduced ? 0.01 : 0.36, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>

            {/* Ambient Atmospheric Glow */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_60%_90%_at_75%_0%,rgba(244,123,32,0.18)_0%,transparent_75%)] pointer-events-none"
            />

            {/* Header */}
            <div className="relative px-4 pt-4 pb-3.5 sm:px-9 sm:pt-7 sm:pb-5 border-b border-white/10 flex items-start justify-between gap-3 sm:gap-4">
              <div>
                <p className="text-[11px] sm:text-xs font-mono font-medium text-[#F47B20]">
                  How TEKORA Helps · 6 Quick Pages
                </p>
                <h2
                  id="how-tekora-helps-title"
                  className="mt-1 sm:mt-1.5 font-hero font-bold text-lg sm:text-2xl tracking-[-0.02em] text-white"
                >
                  A safety watchman for your business website
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close guide"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[10px] border border-white/12 bg-[#16181F] hover:bg-[#222530] hover:border-[#F47B20]/45 text-[#D4D7DF] hover:text-white cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 6-Page Interactive Chapter Bar */}
            <div className="relative px-4 sm:px-9 border-b border-white/10 bg-[#0A0B0E]/80 overflow-x-auto tekora-scroll">
              <div className="flex items-center justify-between gap-1 min-w-max">
                {SLIDES.map((s, idx) => {
                  const selected = idx === activeIdx;
                  return (
                    <button
                      key={s.num}
                      type="button"
                      onClick={() => goTo(idx)}
                      className={`relative px-3 py-3 sm:px-3.5 sm:py-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                        selected ? 'text-white' : 'text-[#8D929C] hover:text-[#D4D7DF]'
                      }`}
                    >
                      <span
                        className={`font-mono font-semibold ${
                          selected ? 'text-[#F47B20]' : 'text-[#6E737D]'
                        }`}
                      >
                        {s.num}
                      </span>
                      <span>{s.shortLabel}</span>
                      {selected && (
                        <motion.span
                          layoutId="how-helps-active-tab"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#F47B20]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Animated 2-Column Slide Deck (Swipe / Arrow / Click Supported) */}
            <div className="relative px-4 py-5 sm:px-9 sm:py-9 overflow-hidden">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={currentSlide.num}
                  custom={direction}
                  variants={prefersReduced ? undefined : slideVariants}
                  initial={prefersReduced ? { opacity: 0 } : 'enter'}
                  animate={prefersReduced ? { opacity: 1 } : 'center'}
                  exit={prefersReduced ? { opacity: 0 } : 'exit'}
                  transition={
                    prefersReduced
                      ? { duration: 0.01 }
                      : {
                          x: { type: 'spring', stiffness: 320, damping: 32 },
                          opacity: { duration: 0.22 },
                          scale: { duration: 0.24 },
                        }
                  }
                  drag={prefersReduced ? false : 'x'}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  onDragEnd={handleDragEnd}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-center min-h-[240px] sm:min-h-[300px] cursor-grab active:cursor-grabbing"
                >
                  {/* Left Narrative */}
                  <div className="lg:col-span-6 space-y-3.5 sm:space-y-5">
                    <div className="flex items-center gap-2.5 text-xs font-mono">
                      <span className="font-semibold text-[#F47B20] tabular-nums">
                        Page {currentSlide.num} of 06
                      </span>
                      <span className="text-white/25" aria-hidden="true">·</span>
                      <span className="text-[#9CA3AF]">{currentSlide.tag}</span>
                    </div>

                    <h3 className="font-hero font-bold text-xl sm:text-[1.85rem] leading-[1.15] tracking-[-0.02em] text-white text-balance">
                      {currentSlide.title}
                    </h3>

                    <p className="text-sm sm:text-base text-[#B6BAC4] leading-relaxed">
                      {currentSlide.body}
                    </p>

                    <div className="pt-2 border-t border-white/10 flex items-center gap-2.5 text-xs sm:text-sm text-[#FFA756]">
                      <CheckCircle2 className="w-4 h-4 text-[#F47B20] shrink-0" />
                      <span>{currentSlide.takeaway}</span>
                    </div>
                  </div>

                  {/* Right Interactive Motion Scene */}
                  <div className="lg:col-span-6 rounded-[14px] sm:rounded-[16px] bg-[#090A0D] border border-white/10 relative overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(244,123,32,0.14)_0%,transparent_65%)] pointer-events-none"
                    />
                    <SlideVisual index={activeIdx} reduced={prefersReduced} />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Controls: Prev / Dots / Next + Primary Action */}
            <div className="relative px-4 py-3.5 sm:px-9 sm:py-4 border-t border-white/10 bg-[#090A0D] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
              {/* Slide Controls */}
              <div className="flex items-center gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous page"
                  className="btn-tekora-subtle min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#14161B] text-xs font-medium text-[#D4D7DF] hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>

                <div className="flex items-center gap-1.5 px-1 sm:px-2" aria-label="Slide indicators">
                  {SLIDES.map((s, idx) => {
                    const active = idx === activeIdx;
                    return (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => goTo(idx)}
                        aria-label={`Go to page ${idx + 1}: ${s.shortLabel}`}
                        className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                          active
                            ? 'w-6 sm:w-7 bg-[#F47B20]'
                            : 'w-2 bg-white/20 hover:bg-white/45'
                        }`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next page"
                  className="btn-tekora-subtle min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#14161B] text-xs font-medium text-[#D4D7DF] hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="hidden sm:inline-flex px-3.5 py-2 text-xs font-medium text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestAssessment();
                  }}
                  className="group btn-tekora w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span>Request Assessment</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
