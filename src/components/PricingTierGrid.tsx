import React from 'react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { BillingCycle, PlanConfig } from '../shared/types.ts';
import { formatEtb } from '../shared/plans.ts';

interface PricingTierGridProps {
  plans: PlanConfig[];
  billingCycle: BillingCycle;
  navigate: (to: string) => void;
}

const TOTAL_METER_TICKS = 36;

export function PricingTierGrid({ plans, billingCycle, navigate }: PricingTierGridProps) {
  const maxScaleWebsites = Math.max(...plans.map((p) => p.maxWebsites), 40);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
      {plans.map((p) => {
        const isLocked = Boolean(p.locked);
        const activePrice =
          billingCycle === 'annual' ? p.annualMonthlyPriceEtb : p.monthlyPriceEtb;
        const filledTicks = Math.max(
          2,
          Math.min(
            TOTAL_METER_TICKS,
            Math.round((p.maxWebsites / maxScaleWebsites) * TOTAL_METER_TICKS)
          )
        );

        const bottomLink =
          p.id === 'essential'
            ? { label: 'Explore external checks', to: '/services' }
            : p.id === 'business'
            ? { label: 'TEKORA for studios & teams', to: '/features' }
            : { label: 'Request enterprise assessment', to: '/request-assessment' };

        return (
          <div
            key={p.id}
            className={`relative rounded-[14px] p-5 sm:p-7 md:p-8 border flex flex-col justify-between transition-colors ${
              isLocked
                ? 'border-white/10 bg-[#0D0E12] opacity-85'
                : p.highlighted
                ? 'border-[#F47B20]/80 bg-[radial-gradient(ellipse_95%_55%_at_50%_0%,rgba(244,123,32,0.34)_0%,rgba(244,123,32,0.08)_52%,#111216_100%)] shadow-[0_24px_70px_rgba(244,123,32,0.12)]'
                : 'border-white/10 bg-[#111216]'
            }`}
          >
            <div>
              {/* Plan Heading + Target Audience + Clean Status Marker */}
              <div className="flex items-start justify-between gap-3 sm:gap-4">
                <p className="text-sm sm:text-base md:text-lg leading-snug text-[#9CA3AF]">
                  <span className="font-display font-bold text-white">{p.name}.</span>{' '}
                  <span>{p.targetAudience}.</span>
                </p>
                {isLocked ? (
                  <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-mono font-medium text-[#9CA3AF] whitespace-nowrap shrink-0 pt-0.5 sm:pt-1">
                    <Lock className="w-3 h-3 text-[#F47B20]" />
                    <span>Locked</span>
                  </span>
                ) : p.highlighted ? (
                  <span className="text-[11px] sm:text-xs font-mono font-medium text-[#FFA756] whitespace-nowrap shrink-0 pt-0.5 sm:pt-1">
                    Recommended
                  </span>
                ) : null}
              </div>

              {/* Pixel Dot-Matrix Price Readout */}
              <div className="mt-5 sm:mt-8 flex items-baseline gap-2.5 flex-wrap">
                <span className="font-pixel text-[34px] sm:text-[40px] md:text-[46px] leading-none tracking-[0.02em] text-white tabular-nums">
                  {Math.round(activePrice).toLocaleString('en-US')}
                </span>
                <span className="text-xs md:text-sm text-[#9CA3AF] font-medium whitespace-nowrap">
                  ETB / month
                </span>
                {billingCycle === 'annual' && (
                  <span className="text-xs text-[#6E737D] line-through tabular-nums whitespace-nowrap">
                    {formatEtb(p.monthlyPriceEtb)}
                  </span>
                )}
              </div>

              {billingCycle === 'annual' ? (
                <p className="mt-1.5 text-xs text-[#9CA3AF] tabular-nums">
                  Billed {formatEtb(activePrice * 12)}/year · Save 20%
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-[#737882] tabular-nums">
                  Or {formatEtb(p.annualMonthlyPriceEtb)}/mo billed annually
                </p>
              )}

              {/* Website Capacity & Stepped Vertical Tick Bar */}
              <div className="mt-5 sm:mt-8">
                <div className="flex items-baseline gap-2">
                  <span className="font-pixel text-lg sm:text-xl leading-none text-white tabular-nums">
                    {p.maxWebsites}
                  </span>
                  <span className="text-xs text-[#A1A5AE]">
                    {p.maxWebsites === 1 ? 'website' : 'websites'} monitored
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="mt-2.5 sm:mt-3 flex items-center gap-[2px] sm:gap-[3px] h-5"
                >
                  {Array.from({ length: TOTAL_METER_TICKS }).map((_, idx) => {
                    const isFilled = idx < filledTicks;
                    const isMarker = idx === filledTicks - 1;
                    return (
                      <span
                        key={idx}
                        className={`flex-1 rounded-[1px] transition-colors ${
                          isMarker
                            ? 'h-5 bg-white'
                            : isFilled
                            ? isLocked
                              ? 'h-3.5 bg-[#8D929C]'
                              : 'h-3.5 bg-[#F47B20]'
                            : 'h-3.5 bg-white/12'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#737882] tabular-nums">
                  <span>1</span>
                  <span>{Math.round(maxScaleWebsites / 2)}</span>
                  <span>{maxScaleWebsites}+</span>
                </div>

                <p className="mt-2 text-xs text-[#9CA3AF]">
                  {p.maxTeamMembers} team seats · {p.historyDays}-day history retention
                </p>
              </div>

              {/* Primary Tier CTA */}
              {isLocked ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="mt-5 sm:mt-7 w-full min-h-[44px] py-2.5 sm:py-3 px-4 rounded-[8px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-[#181A20] border border-white/10 text-[#8D929C] cursor-not-allowed whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Package Locked</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className={`mt-5 sm:mt-7 w-full min-h-[44px] py-2.5 sm:py-3 px-4 rounded-[8px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    p.highlighted
                      ? 'btn-tekora bg-[#F47B20] hover:bg-[#DD6412] text-white'
                      : 'btn-tekora-subtle bg-[#1D1F25] hover:bg-[#272A33] border border-white/10 text-[#FFA756]'
                  }`}
                >
                  Start 14-Day Trial
                </button>
              )}

              {/* Feature List */}
              <ul className="mt-5 sm:mt-7 space-y-2 sm:space-y-2.5 text-xs text-[#D4D7DF]">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 leading-snug">
                    <Check className="w-3.5 h-3.5 text-[#F47B20] shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Bottom Contextual Link */}
            <div className="mt-6 sm:mt-8 pt-3.5 sm:pt-4 border-t border-white/8">
              <button
                type="button"
                onClick={() => navigate(bottomLink.to)}
                className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#F47B20] hover:text-[#FFA756] transition-colors cursor-pointer"
              >
                <span>{bottomLink.label}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
