import React from 'react';
import { ExternalLink, CheckCircle2, Sparkles } from 'lucide-react';
import { fmtMoney } from '../utils/format';
import CtbcVipProgressBar from './CtbcVipProgressBar';

const TIERS = [
  { name: '創富家', threshold: 500000, label: '50 萬' },
  { name: '首富家', threshold: 3000000, label: '300 萬' },
  { name: '鼎富家', threshold: 15000000, label: '1,500 萬', target: true },
  { name: '臻富家', threshold: 30000000, label: '3,000 萬' },
];

export default function CtbcVipCard({ ctbcVip, unit, privacy }) {
  if (!ctbcVip) return null;

  const principal = ctbcVip.aumByPrincipal || 0;
  const nav = ctbcVip.aumByNav || 0;
  const currentTier =
    principal >= 30000000
      ? '臻富家'
      : principal >= 15000000
      ? '鼎富家'
      : principal >= 3000000
      ? '首富家'
      : '創富家';

  return (
    <div
      className="relative rounded-2xl p-5 md:p-6 overflow-hidden border shadow-2xl"
      style={{
        background: 'linear-gradient(135deg, #16181f 0%, #0e1015 55%, #1a1612 100%)',
        borderColor: 'rgba(214, 185, 140, 0.38)',
        boxShadow: '0 12px 36px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(232, 213, 183, 0.16)',
        color: '#f5efe6',
      }}
    >
      {/* Signature CTBC Family Banking Soft Eclipse Orb + Subtle Lens Flare Backdrop */}
      <svg
        viewBox="0 0 640 340"
        className="pointer-events-none select-none absolute -right-10 -top-8 w-[500px] h-[300px] opacity-75"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="ctbcHalo" cx="50%" cy="50%" r="50%">
            <stop offset="56%" stopColor="#d6b98c" stopOpacity="0" />
            <stop offset="76%" stopColor="#c4a278" stopOpacity="0.24" />
            <stop offset="86%" stopColor="#efe2d0" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#d6b98c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ctbcOrb" cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#070606" stopOpacity="0.98" />
            <stop offset="44%" stopColor="#14100d" stopOpacity="0.92" />
            <stop offset="72%" stopColor="#6c5642" stopOpacity="0.52" />
            <stop offset="91%" stopColor="#cbb294" stopOpacity="0.48" />
            <stop offset="99%" stopColor="#f7efe4" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ctbcStarCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="22%" stopColor="#f5e6d3" stopOpacity="0.52" />
            <stop offset="58%" stopColor="#d6b98c" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#d6b98c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ctbcRay" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="50%" stopColor="#fff7ed" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Outer atmospheric halo */}
        <circle cx="430" cy="140" r="225" fill="url(#ctbcHalo)" />
        {/* Smoked bronze-to-pearl eclipse orb */}
        <circle cx="430" cy="140" r="168" fill="url(#ctbcOrb)" />
        {/* Whisper-thin hairline micro-rings only along the bright outer edge */}
        {[148, 153, 158, 163].map((r, i) => (
          <circle
            key={r}
            cx="430"
            cy="140"
            r={r}
            fill="none"
            stroke="#f5e6d3"
            strokeOpacity={0.05 + i * 0.025}
            strokeWidth="0.45"
          />
        ))}
        {/* Delicate bright outer eclipse rim */}
        <circle cx="430" cy="140" r="168" fill="none" stroke="#f7efe4" strokeOpacity="0.45" strokeWidth="0.9" />
        {/* Smaller intersecting crescent ring */}
        <circle cx="290" cy="222" r="58" fill="none" stroke="#f5e6d3" strokeOpacity="0.32" strokeWidth="0.85" />
        {/* Soft diagonal lens flare at the intersection */}
        <g transform="translate(274, 172)">
          <circle cx="0" cy="0" r="46" fill="url(#ctbcStarCore)" />
          <line x1="-58" y1="-34" x2="58" y2="34" stroke="url(#ctbcRay)" strokeWidth="1.2" />
          <line x1="-22" y1="22" x2="22" y2="-22" stroke="url(#ctbcRay)" strokeWidth="0.7" opacity="0.6" />
        </g>
      </svg>

      {/* Top Prestige Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-5 pb-3.5 border-b" style={{ borderColor: 'rgba(214, 185, 140, 0.18)' }}>
        <div className="flex items-center gap-3">
          {/* Prestige Emblem */}
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-xs tracking-wider border shrink-0"
            style={{
              background: 'linear-gradient(145deg, #2a241c, #141210)',
              borderColor: 'rgba(214, 185, 140, 0.5)',
              color: '#e8d5b7',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)',
            }}
          >
            VIP
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: '#d6b98c' }}>
                CTBC WEALTH MANAGEMENT
              </span>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
                style={{
                  background: 'rgba(214, 185, 140, 0.14)',
                  borderColor: 'rgba(214, 185, 140, 0.42)',
                  color: '#f3dfc1',
                }}
              >
                目前等級：{currentTier}
              </span>
            </div>
            <h3 className="text-base font-extrabold tracking-tight mt-0.5 text-white">
              中國信託財富管理 · 鼎富家 1,500 萬資格進度
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="https://mkt.ctbcbank.com/long/creditcard/WMmember/index.html"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition hover:opacity-90"
            style={{ background: 'rgba(214, 185, 140, 0.12)', borderColor: 'rgba(214, 185, 140, 0.35)', color: '#e8d5b7' }}
          >
            會員權益官網 <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="https://docs.google.com/spreadsheets/d/1bmQMAPPZEyjCOzNk0g31ewN_pHdk0K1G3WxADwG7NJw/edit"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition hover:opacity-90"
            style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)', color: '#d4d4d8' }}
          >
            TISA 表 <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Miniature Black-Bronze Membership Card + Tier Ladder */}
        <div className="xl:col-span-4 flex flex-col justify-between gap-3.5">
          {/* Metallic Black-Bronze VIP Card Visual */}
          <div
            className="relative rounded-2xl p-4 overflow-hidden border flex flex-col justify-between min-h-[184px]"
            style={{
              background: 'linear-gradient(125deg, #1b1d24 0%, #111318 48%, #2e251c 100%)',
              borderColor: 'rgba(232, 213, 183, 0.34)',
              boxShadow: '0 10px 26px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.15)',
            }}
          >
            {/* Mini Card Soft Eclipse Orb & Diagonal Lens Flare */}
            <svg viewBox="0 0 280 170" className="pointer-events-none absolute inset-0 w-full h-full opacity-90" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
              <defs>
                <radialGradient id="miniOrbHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="55%" stopColor="#c4a278" stopOpacity="0" />
                  <stop offset="78%" stopColor="#c4a278" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#c4a278" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="miniOrbFill" cx="50%" cy="45%" r="52%">
                  <stop offset="0%" stopColor="#070606" stopOpacity="0.98" />
                  <stop offset="46%" stopColor="#17120e" stopOpacity="0.9" />
                  <stop offset="75%" stopColor="#7a614b" stopOpacity="0.55" />
                  <stop offset="93%" stopColor="#d8c1a6" stopOpacity="0.58" />
                  <stop offset="99%" stopColor="#fff7ed" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="miniFlare" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="25%" stopColor="#f5e6d3" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#d6b98c" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="miniRay" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
                  <stop offset="50%" stopColor="#ffffff" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <circle cx="196" cy="56" r="108" fill="url(#miniOrbHalo)" />
              <circle cx="196" cy="56" r="82" fill="url(#miniOrbFill)" />
              {[72, 75, 78].map((r, i) => (
                <circle key={r} cx="196" cy="56" r={r} fill="none" stroke="#f5e6d3" strokeOpacity={0.07 + i * 0.03} strokeWidth="0.35" />
              ))}
              <circle cx="196" cy="56" r="82" fill="none" stroke="#f7efe4" strokeOpacity="0.5" strokeWidth="0.75" />
              <circle cx="132" cy="108" r="32" fill="none" stroke="#f5e6d3" strokeOpacity="0.38" strokeWidth="0.7" />
              <g transform="translate(120, 78)">
                <circle cx="0" cy="0" r="22" fill="url(#miniFlare)" />
                <line x1="-30" y1="-17" x2="30" y2="17" stroke="url(#miniRay)" strokeWidth="1" />
              </g>
            </svg>

            <div className="relative z-10 flex items-start justify-between">
              <div>
                <div className="text-[11px] font-bold tracking-wider text-white">中國信託銀行</div>
                <div className="text-[9px] tracking-[0.18em] text-zinc-400">CTBC BANK</div>
              </div>
              <span
                className="text-[10px] font-extrabold tracking-widest px-2 py-0.5 rounded border"
                style={{ borderColor: 'rgba(232,213,183,0.45)', color: '#f3dfc1', background: 'rgba(0,0,0,0.35)' }}
              >
                鼎富家 TARGET
              </span>
            </div>

            {/* Metallic Chip + Live AUM */}
            <div className="relative z-10 my-3 flex items-center gap-3">
              <div
                className="w-9 h-7 rounded-md border shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #e5e7eb, #9ca3af 55%, #f3f4f6)',
                  borderColor: 'rgba(255,255,255,0.5)',
                }}
              />
              <div>
                <div className="text-[10px] text-zinc-400">實際認列往來資產（含基金淨值）</div>
                <div className="text-xl font-extrabold num-mono tracking-tight" style={{ color: '#f3dfc1' }}>
                  {fmtMoney(nav, { unit, privacy })}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex items-end justify-between">
              <div className="text-xs font-semibold tracking-[0.22em] text-zinc-200">
                FAMILY <span className="font-normal text-[10px] tracking-[0.16em] text-zinc-400">BANKING</span>
              </div>
              <div className="text-[10px] num-mono text-zinc-400">
                本金口徑 {fmtMoney(principal, { unit, privacy })}
              </div>
            </div>
          </div>

          {/* 4-Tier Membership Ladder */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {TIERS.map((t) => {
              const reached = principal >= t.threshold;
              const isTarget = t.target;
              return (
                <div
                  key={t.name}
                  className="rounded-xl py-2 px-1 border"
                  style={{
                    background: isTarget
                      ? 'rgba(214, 185, 140, 0.16)'
                      : reached
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(0,0,0,0.28)',
                    borderColor: isTarget
                      ? 'rgba(214, 185, 140, 0.65)'
                      : reached
                      ? 'rgba(214, 185, 140, 0.28)'
                      : 'rgba(255,255,255,0.08)',
                  }}
                >
                  <div className="text-[11px] font-bold flex items-center justify-center gap-0.5" style={{ color: isTarget ? '#f3dfc1' : reached ? '#e5e7eb' : '#71717a' }}>
                    {reached && <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: '#d6b98c' }} />}
                    {isTarget && !reached && <Sparkles className="w-3 h-3 shrink-0" style={{ color: '#d6b98c' }} />}
                    {t.name}
                  </div>
                  <div className="text-[10px] num-mono mt-0.5" style={{ color: isTarget ? '#d6b98c' : '#9ca3af' }}>
                    {t.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Dual-State Progress Bar + Strategy + 3 Components + 2 Core Funds */}
        <div className="xl:col-span-8 flex flex-col justify-between gap-4">
          <div className="rounded-xl p-4 border" style={{ background: 'rgba(0,0,0,0.32)', borderColor: 'rgba(214, 185, 140, 0.22)' }}>
            <CtbcVipProgressBar ctbcVip={ctbcVip} unit={unit} privacy={privacy} prestige />
          </div>

          {/* 3 Components */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl p-3 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(214,185,140,0.16)' }}>
              <div className="text-[11px] text-zinc-400">TISA 投入本金</div>
              <div className="text-base font-extrabold num-mono mt-0.5 text-white">{fmtMoney(ctbcVip.fundInvested, { unit, privacy })}</div>
              <div className="text-[10px] num-mono mt-0.5" style={{ color: ctbcVip.fundPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                淨值 {fmtMoney(ctbcVip.fundMv, { unit, privacy })} ({ctbcVip.fundPnlPct}%)
              </div>
            </div>
            <div className="rounded-xl p-3 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(214,185,140,0.16)' }}>
              <div className="text-[11px] text-zinc-400">中信房貸 40% 認列</div>
              <div className="text-base font-extrabold num-mono mt-0.5 text-white">{fmtMoney(ctbcVip.loan40Pct, { unit, privacy })}</div>
              <div className="text-[10px] num-mono mt-0.5 text-zinc-400">
                總房貸 {fmtMoney(ctbcVip.loanBalance, { unit, privacy })}
              </div>
            </div>
            <div className="rounded-xl p-3 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(214,185,140,0.16)' }}>
              <div className="text-[11px] text-zinc-400">中信帳戶現金</div>
              <div className="text-base font-extrabold num-mono mt-0.5 text-white">{fmtMoney(ctbcVip.ctbcCash, { unit, privacy })}</div>
              <div className="text-[10px] num-mono mt-0.5 text-zinc-400">
                淨值基準 {ctbcVip.navDate}
              </div>
            </div>
          </div>

          {/* 2 Core TISA Funds + Strategy Note */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(ctbcVip.funds || []).map((f) => (
              <div
                key={f.name}
                className="rounded-xl p-3 border text-xs"
                style={{ background: 'rgba(255,255,255,0.035)', borderColor: 'rgba(214,185,140,0.18)' }}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-bold truncate text-white">{f.name}</span>
                  <span
                    className="num-mono font-bold px-2 py-0.5 rounded shrink-0"
                    style={{
                      color: f.pnl >= 0 ? 'var(--up)' : 'var(--down)',
                      background: f.pnl >= 0 ? 'var(--up-bg)' : 'var(--down-bg)',
                    }}
                  >
                    {f.pnlPct > 0 ? '+' : ''}{f.pnlPct}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 num-mono text-[11px]">
                  <div>
                    <div className="text-zinc-400">累積投入</div>
                    <div className="font-semibold text-zinc-100 mt-0.5">{fmtMoney(f.invested, { unit, privacy })}</div>
                  </div>
                  <div>
                    <div className="text-zinc-400">帳上淨值</div>
                    <div className="font-semibold text-zinc-100 mt-0.5">{fmtMoney(f.mv, { unit, privacy })}</div>
                  </div>
                  <div>
                    <div className="text-zinc-400">帳上損益</div>
                    <div className="font-bold mt-0.5" style={{ color: f.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                      {fmtMoney(f.pnl, { unit, privacy, signed: true })}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div
            className="rounded-xl px-3.5 py-2.5 text-[11px] leading-relaxed border"
            style={{ background: 'rgba(214, 185, 140, 0.08)', borderColor: 'rgba(214, 185, 140, 0.25)', color: '#d4d4d8' }}
          >
            <span className="font-bold mr-1.5" style={{ color: '#e8d5b7' }}>鼎富家永續策略：</span>
            實際認列達 <strong className="text-white">1,500 萬</strong> 後，兩檔基金全數贖回再重新投入（墊高認列本金至 1,500 萬即停扣）；後續每年提領獲利達 100% 基金之 <strong className="text-white">8%</strong>（4% 留現金、4% 轉投另一檔）永續維持 VIP。
          </div>
        </div>
      </div>
    </div>
  );
}
