import React from 'react';

export default function FinHubLogo({ size = 38, showText = true }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className="shrink-0 drop-shadow-md"
        aria-label="FinHub PRO Logo"
      >
        <defs>
          <linearGradient id="fh-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1b2234" />
            <stop offset="50%" stopColor="#0b0e16" />
            <stop offset="100%" stopColor="#161210" />
          </linearGradient>
          <linearGradient id="fh-rim" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="50%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#d6b98c" />
          </linearGradient>
          <linearGradient id="fh-gold" x1="16" y1="44" x2="48" y2="16" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="55%" stopColor="#93c5fd" />
            <stop offset="100%" stopColor="#f3dfc1" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#fh-bg)" stroke="url(#fh-rim)" strokeWidth="2.5" />
        <rect x="6" y="6" width="52" height="52" rx="11.5" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
        <path d="M17 45V19H36.5" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M17 31.5H31" stroke="#60a5fa" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M29 45V36" stroke="#3b82f6" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M38.5 45V29" stroke="#60a5fa" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M48 45V20" stroke="url(#fh-gold)" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="48" cy="14.5" r="2.6" fill="#f3dfc1" />
      </svg>

      {showText && (
        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-sm tracking-tight">FinHub</span>
            <span
              className="text-[9px] font-extrabold tracking-widest px-1.5 py-0.5 rounded border"
              style={{
                background: 'linear-gradient(135deg, rgba(37,99,235,0.22), rgba(214,185,140,0.2))',
                borderColor: 'rgba(214,185,140,0.45)',
                color: '#e8d5b7',
              }}
            >
              PRO
            </span>
          </div>
          <div className="text-[10px] tracking-wider mt-0.5" style={{ color: 'var(--text-muted)' }}>
            WEALTH COMMAND
          </div>
        </div>
      )}
    </div>
  );
}
