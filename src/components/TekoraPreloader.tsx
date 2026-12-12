import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TekoraLogo } from './TekoraBrand.tsx';

export function TekoraPreloader() {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState(() => !prefersReduced);

  useEffect(() => {
    if (prefersReduced) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 780);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="tekora-preloader"
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[100] bg-[#0B0C0F] flex flex-col items-center justify-center px-6 pointer-events-none select-none overflow-hidden"
        >
          {/* Ambient Orange Radial Glow */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(244,123,32,0.22)_0%,transparent_56%)]" />

          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex flex-col items-center"
          >
            {/* Animated Perimeter Ring + Emblem */}
            <div className="relative w-24 h-24 flex items-center justify-center">
              <motion.svg
                viewBox="0 0 100 100"
                className="absolute inset-0 w-full h-full"
                initial={{ rotate: 0 }}
                animate={{ rotate: 220 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              >
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="#F47B20"
                  strokeWidth="2"
                  strokeDasharray="96 180"
                  strokeLinecap="round"
                />
              </motion.svg>

              <motion.div
                initial={{ scale: 0.86, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="w-12 h-12 rounded-[14px] overflow-hidden bg-[#F47B20] shadow-[0_0_32px_rgba(244,123,32,0.45)] flex items-center justify-center"
              >
                <img
                  src="/assets/aistudio/LOGO2_d3267090.png"
                  alt=""
                  className="w-full h-full object-cover scale-[2.75]"
                  referrerPolicy="no-referrer"
                />
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 flex flex-col items-center gap-2"
            >
              <TekoraLogo size="md" tone="light" />
              <p className="text-xs text-[#9CA3AF] tracking-wide">
                Stay aware. Stay protected.
              </p>
            </motion.div>

            {/* Compositor-Only Sweeping Orange Hairline Bar */}
            <div className="mt-6 w-40 h-[2px] rounded-full bg-white/10 overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.68, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: '0% 50%' }}
                className="w-full h-full bg-gradient-to-r from-[#F47B20] to-[#FFA756]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
