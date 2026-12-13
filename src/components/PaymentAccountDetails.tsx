import React, { useState } from 'react';
import { Building2, Check, Copy, Smartphone } from 'lucide-react';

interface PaymentAccountDetailsProps {
  amountEtb: number;
  referenceCode: string;
  tone?: 'light' | 'dark';
}

export function PaymentAccountDetails({
  amountEtb,
  referenceCode,
  tone = 'dark',
}: PaymentAccountDetailsProps) {
  const [copiedKey, setCopiedKey] = useState<'cbe' | 'telebirr' | null>(null);

  const handleCopy = async (key: 'cbe' | 'telebirr', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard permission restrictions
    }
  };

  const isLight = tone === 'light';

  return (
    <div className="space-y-3">
      <p className={`text-xs leading-relaxed ${isLight ? 'text-[#202124]' : 'text-[#D4D7DF]'}`}>
        Transfer <span className="font-semibold">{amountEtb.toLocaleString()} ETB</span> to either
        account below using order reference{' '}
        <span className={`font-mono font-semibold ${isLight ? 'text-[#DD6412]' : 'text-white'}`}>
          {referenceCode}
        </span>
        , then submit your transaction reference number.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* CBE Bank Account */}
        <div
          className={`rounded-[10px] border p-3.5 space-y-2 ${
            isLight
              ? 'bg-white border-[#F4C49C]/80 text-[#202124]'
              : 'bg-[#0D0F14] border-white/12 text-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${
                isLight ? 'text-[#DD6412]' : 'text-[#FFA756]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>CBE Bank Transfer</span>
            </span>
            <button
              type="button"
              onClick={() => handleCopy('cbe', '1000671822677')}
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                isLight
                  ? 'border-[#EAEAEA] text-[#555555] hover:text-[#202124] hover:border-[#D1D5DB]'
                  : 'border-white/12 text-[#9CA3AF] hover:text-white hover:border-white/25'
              }`}
            >
              {copiedKey === 'cbe' ? (
                <>
                  <Check className="w-3 h-3 text-[#269B69]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div>
            <div className={`text-[11px] ${isLight ? 'text-[#6B7280]' : 'text-[#8D929C]'}`}>
              Account Number
            </div>
            <div className="font-mono font-semibold text-sm tracking-wide tabular-nums select-all">
              1000671822677
            </div>
          </div>
          <div>
            <div className={`text-[11px] ${isLight ? 'text-[#6B7280]' : 'text-[#8D929C]'}`}>
              Account Name
            </div>
            <div className="text-xs font-semibold">BEREKET TEKETEL</div>
          </div>
        </div>

        {/* Telebirr */}
        <div
          className={`rounded-[10px] border p-3.5 space-y-2 ${
            isLight
              ? 'bg-white border-[#F4C49C]/80 text-[#202124]'
              : 'bg-[#0D0F14] border-white/12 text-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${
                isLight ? 'text-[#DD6412]' : 'text-[#FFA756]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>Telebirr</span>
            </span>
            <button
              type="button"
              onClick={() => handleCopy('telebirr', '0941583795')}
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                isLight
                  ? 'border-[#EAEAEA] text-[#555555] hover:text-[#202124] hover:border-[#D1D5DB]'
                  : 'border-white/12 text-[#9CA3AF] hover:text-white hover:border-white/25'
              }`}
            >
              {copiedKey === 'telebirr' ? (
                <>
                  <Check className="w-3 h-3 text-[#269B69]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div>
            <div className={`text-[11px] ${isLight ? 'text-[#6B7280]' : 'text-[#8D929C]'}`}>
              Telebirr Number
            </div>
            <div className="font-mono font-semibold text-sm tracking-wide tabular-nums select-all">
              0941583795
            </div>
          </div>
          <div>
            <div className={`text-[11px] ${isLight ? 'text-[#6B7280]' : 'text-[#8D929C]'}`}>
              Account Name
            </div>
            <div className="text-xs font-semibold">TEKETELE</div>
          </div>
        </div>
      </div>
    </div>
  );
}
