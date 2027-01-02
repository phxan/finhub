import React, { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LabelList,
} from 'recharts';
import {
  Upload,
  Wallet,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Plus,
  Pencil,
  X,
  ClipboardCheck,
  Target,
} from 'lucide-react';
import { fmtMoney, fmtPct } from '../utils/format';
import { gasPost } from '../utils/gasApi';

const NAME_TO_CODE = {
  '元大高股息': '0056',
  '元大台灣高息低波': '00713',
  '國泰永續高股息': '00878',
  '主動統一全球創新': '00988A',
  '元大台灣50': '0050',
  '富邦NASDAQ': '00662',
  '元大S&P500': '00646',
  '群益台灣精選高息': '00919',
};

function parseCsvLine(line) {
  const res = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      res.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur.trim());
  return res;
}

function parseNum(v) {
  const s = String(v || '').replace(/[,$%\s元]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function parseCathayCsv(text, existingHoldings) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]);
  const nameIdx = header.findIndex((h) => h.includes('股票名稱') || h.includes('名稱'));
  const sharesIdx = header.findIndex((h) => h.includes('股數'));
  const avgIdx = header.findIndex((h) => h.includes('成交均價') || h.includes('均價'));
  const costIdx = header.findIndex((h) => h.includes('付出成本') || h.includes('成本'));
  if (nameIdx < 0 || sharesIdx < 0 || avgIdx < 0) return [];

  const existingMap = {};
  (existingHoldings || []).forEach((h) => {
    existingMap[h.code] = h;
    if (h.name) NAME_TO_CODE[h.name] = h.code;
  });

  const matched = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawName = (cols[nameIdx] || '').trim();
    if (!rawName || rawName.startsWith('總')) continue;
    let code = NAME_TO_CODE[rawName] || '';
    if (!code) {
      const found = (existingHoldings || []).find((h) => rawName.includes(h.code) || (h.name && rawName.includes(h.name)));
      if (found) code = found.code;
    }
    if (!code || !existingMap[code]) continue;
    const shares = Math.round(parseNum(cols[sharesIdx]));
    const avgCost = +parseNum(cols[avgIdx]).toFixed(2);
    const totalCost = costIdx >= 0 ? Math.round(parseNum(cols[costIdx])) : Math.round(shares * avgCost);
    if (shares <= 0 || avgCost <= 0) continue;
    const old = existingMap[code];
    matched.push({
      code,
      name: old.name || rawName,
      oldShares: old.shares || 0,
      oldAvgCost: old.avgCost || 0,
      shares,
      avgCost,
      totalCost,
    });
  }
  return matched;
}

export default function CathayManagedPanel({ portfolio, unit, privacy, gasUrl, apiToken, onUpdated }) {
  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const fileInputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  // Balance modal
  const [showBalModal, setShowBalModal] = useState(false);
  const [balDate, setBalDate] = useState(todayIso);
  const [balVal, setBalVal] = useState('');
  const [balNote, setBalNote] = useState('校正');

  // Manual holdings edit modal
  const [editHolding, setEditHolding] = useState(null);
  const [holdDate, setHoldDate] = useState(todayIso);
  const [holdAvg, setHoldAvg] = useState('');
  const [holdShares, setHoldShares] = useState('');
  const [holdCost, setHoldCost] = useState('');

  // CSV preview modal
  const [csvPreview, setCsvPreview] = useState(null);
  const [csvDate, setCsvDate] = useState(todayIso);

  // Add dividend modal
  const [showDivModal, setShowDivModal] = useState(false);
  const [divDate, setDivDate] = useState(todayIso);
  const [divCode, setDivCode] = useState('0056');
  const [divAmount, setDivAmount] = useState('');

  // Harvest modal (An only)
  const [showHarvestModal, setShowHarvestModal] = useState(false);
  const [harvestDate, setHarvestDate] = useState(todayIso);
  const [harvestAmt, setHarvestAmt] = useState('10000');
  const [harvestDeductCash, setHarvestDeductCash] = useState(true);

  if (!portfolio) {
    return (
      <div className="fin-card rounded-2xl p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        尚未載入國泰專案資料，請點擊左下角重新同步。
      </div>
    );
  }

  const { summary = {}, holdings = [], harvest, annualHistory = [], currentYearDivLogs = [], monthlyDivEstimate = [], recentCashLogs = [] } = portfolio;
  const isAn = portfolio.key === 'an';
  const changedCount = holdings.filter((h) => h.needsDcaChange).length;
  const totalRecDca = holdings.reduce((s, h) => s + (h.recommendedDca || 0), 0);
  const totalPrevDca = holdings.reduce((s, h) => s + (h.prevDca || 0), 0);
  const h988 = holdings.find((h) => h.code === '00988A');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const runAction = async (payload, okMsg) => {
    setBusy(true);
    try {
      const res = await gasPost(gasUrl, apiToken, { target: portfolio.key, ...payload });
      if (!res?.ok) throw new Error(res?.error || '寫入失敗');
      if (res.cathayManaged && onUpdated) onUpdated(res.cathayManaged);
      notify(okMsg);
      return true;
    } catch (e) {
      notify(`⚠️ ${e.message || e}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseCathayCsv(ev.target?.result || '', holdings);
      if (parsed.length === 0) {
        notify('⚠️ CSV 中未比對到此帳戶的持股（0056 / 00713 / 00878 / 00988A）');
        return;
      }
      setCsvDate(todayIso);
      setCsvPreview(parsed);
    };
    reader.readAsText(file, 'utf-8');
  };

  const openDivModal = () => {
    const first = holdings.find((h) => h.code !== '00988A') || holdings[0];
    const code = first?.code || '0056';
    setDivCode(code);
    setDivDate(todayIso);
    const perShare = portfolio.divPerShareMap?.[code] || 0;
    const est = first && perShare > 0 ? Math.round(first.shares * perShare) : '';
    setDivAmount(est ? String(est) : '');
    setShowDivModal(true);
  };

  const handleDivCodeChange = (nextCode) => {
    setDivCode(nextCode);
    const h = holdings.find((x) => x.code === nextCode);
    const perShare = portfolio.divPerShareMap?.[nextCode] || 0;
    if (h && perShare > 0) setDivAmount(String(Math.round(h.shares * perShare)));
  };

  const harvestPct = portfolio.harvestThreshold > 0 ? Math.min(100, (portfolio.cashBalance / portfolio.harvestThreshold) * 100) : 0;

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-xl px-4 py-2.5 text-xs font-semibold border flex items-center justify-between"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--accent)', color: 'var(--text-primary)' }}
        >
          <span>{toast}</span>
          <button onClick={() => setToast('')}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Header & Quick Actions */}
      <div className="fin-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold flex items-center gap-2">
            <span>{portfolio.label}</span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
              {portfolio.subLabel}
            </span>
            {portfolio.harvestReady && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md" style={{ background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>
                🌾 已達收成門檻！可回收 $10,000
              </span>
            )}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            每月 10 號定期定額（遇假日順延）｜起始日 {summary.startDate || '—'}｜庫存 {summary.totalLots || 0} 張
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
          <button
            disabled={busy}
            onClick={() => {
              setBalDate(todayIso);
              setBalVal(String(portfolio.cashBalance || 0));
              setBalNote('校正');
              setShowBalModal(true);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition hover:opacity-90"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Wallet className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            更新交割餘額
          </button>
          <button
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            <Upload className="w-3.5 h-3.5" />
            上傳國泰 CSV 更新庫存
          </button>
          <a
            href={portfolio.sheetUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            開啟試算表 <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Top 5 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>帳上總值（市值＋現金）</div>
          <div className="text-2xl font-extrabold num-mono mt-1">{fmtMoney(summary.totalValueWithCash, { unit, privacy })}</div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            投入總額 {fmtMoney(summary.investedCapital, { unit, privacy })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>總淨利 / 報酬率</div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: summary.netProfit >= 0 ? 'var(--up)' : 'var(--down)' }}>
            {fmtMoney(summary.netProfit, { unit, privacy, signed: true })}
          </div>
          <div className="text-xs num-mono mt-0.5" style={{ color: summary.netProfit >= 0 ? 'var(--up)' : 'var(--down)' }}>
            {fmtPct(summary.netProfitPct, { signed: true })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
            <span>國泰交割帳戶餘額</span>
            <span className="num-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>{portfolio.lastCashDate || '—'}</span>
          </div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: '#38bdf8' }}>
            {fmtMoney(portfolio.cashBalance, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            庫存市值 {fmtMoney(summary.marketValue, { unit, privacy })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>預估年／月配息</div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--up)' }}>
            {fmtMoney(summary.monthlyDividend, { unit: 'full', privacy })}<span className="text-xs font-normal">/月</span>
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            年息 {fmtMoney(summary.annualDividend, { unit: 'full', privacy })}・殖利率 {summary.yieldPct.toFixed(2)}%
          </div>
        </div>
        {isAn ? (
          <div className="fin-card rounded-2xl p-4 col-span-2 lg:col-span-1">
            <div className="text-xs flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
              <span>收成門檻 (M4)</span>
              <span className="num-mono text-[10px]" style={{ color: portfolio.harvestReady ? '#34d399' : 'var(--text-muted)' }}>
                {portfolio.harvestReady ? '已達標' : `${harvestPct.toFixed(0)}%`}
              </span>
            </div>
            <div className="text-xl font-extrabold num-mono mt-1" style={{ color: portfolio.harvestReady ? '#34d399' : 'var(--accent)' }}>
              {fmtMoney(portfolio.harvestThreshold, { unit: 'full', privacy })}
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden mt-1.5" style={{ background: 'var(--bg-elevated)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${harvestPct}%`, background: portfolio.harvestReady ? '#34d399' : 'var(--accent)' }}
              />
            </div>
            <div className="text-[10px] num-mono mt-1" style={{ color: 'var(--text-muted)' }}>
              {portfolio.harvestReady
                ? '現金已超過門檻，可提領 $10,000'
                : `尚差 ${fmtMoney(Math.max(0, portfolio.harvestThreshold - portfolio.cashBalance), { unit: 'full', privacy })}`}
            </div>
          </div>
        ) : (
          <div className="fin-card rounded-2xl p-4 col-span-2 lg:col-span-1">
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>下期 10 號建議定扣</div>
            <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--accent)' }}>
              {fmtMoney(totalRecDca, { unit: 'full', privacy })}
            </div>
            <div className="text-[11px] num-mono mt-0.5" style={{ color: changedCount > 0 ? 'var(--warn)' : 'var(--text-muted)' }}>
              {changedCount > 0 ? `${changedCount} 檔建議調整（前期 ${fmtMoney(totalPrevDca, { unit: 'full', privacy })}）` : '全部與前期一致'}
            </div>
          </div>
        )}
      </div>

      {/* Section 1: Holdings & Next DCA Decision Table */}
      <div className="fin-card rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <div className="text-sm font-bold flex items-center gap-2">
              <span>證券庫存 ＆ 下期 10 號定扣決策對照</span>
              {changedCount > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-md font-bold" style={{ background: 'rgba(245,158,11,0.18)', color: 'var(--warn)' }}>
                  {changedCount} 檔扣款金額需調整
                </span>
              )}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              調整完國泰 App 定扣設定後，點右側「套用建議金額為前期扣款」即可鎖定 R 欄供下月比對
            </div>
          </div>
          <button
            disabled={busy || holdings.length === 0}
            onClick={() =>
              runAction(
                {
                  action: 'cathay_apply_prev_dca',
                  items: holdings.map((h) => ({ code: h.code, amount: h.recommendedDca })),
                },
                '✅ 已將建議扣款金額寫回「前期扣款 (R欄)」'
              )
            }
            className="px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition hover:opacity-90"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            套用建議金額為前期扣款 (R欄)
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)' }}>
                <th className="py-2.5 px-4 font-semibold">標的</th>
                <th className="py-2.5 px-3 font-semibold text-right">股數 / 更新日</th>
                <th className="py-2.5 px-3 font-semibold text-right">均價 / 現價</th>
                <th className="py-2.5 px-3 font-semibold text-right">庫存市值</th>
                <th className="py-2.5 px-3 font-semibold text-right">未實現損益</th>
                <th className="py-2.5 px-3 font-semibold text-right">預估年息</th>
                <th className="py-2.5 px-3 font-semibold text-right">前期扣款 (R)</th>
                <th className="py-2.5 px-3 font-semibold text-right">建議扣款 (P)</th>
                <th className="py-2.5 px-3 font-semibold text-center">變動提示</th>
                <th className="py-2.5 px-3 font-semibold text-center">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {holdings.map((h) => (
                <tr key={h.code} className="hover:bg-white/[0.03] transition">
                  <td className="py-2.5 px-4">
                    <div className="font-bold flex items-center gap-1.5">
                      <span className="num-mono" style={{ color: 'var(--accent)' }}>{h.code}</span>
                      <span>{h.name}</span>
                      {h.isExitTarget && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold" style={{ background: 'rgba(239,68,68,0.16)', color: '#f87171' }}>
                          均價+2%停利清倉
                        </span>
                      )}
                    </div>
                    {h.isExitTarget && h.exitTargetPrice && (
                      <div className="text-[10px] num-mono mt-0.5" style={{ color: h.exitGapPct >= 0 ? '#34d399' : 'var(--text-muted)' }}>
                        目標價 {h.exitTargetPrice.toFixed(2)}（距目標 {fmtPct(h.exitGapPct, { signed: true })}）
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right num-mono">
                    <div className="font-semibold">{h.shares.toLocaleString()}</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{h.lastUpdated || '—'}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right num-mono">
                    <div>{h.price.toFixed(2)}</div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>均 {h.avgCost.toFixed(2)}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right num-mono font-semibold">{fmtMoney(h.marketValue, { unit: 'full', privacy })}</td>
                  <td className="py-2.5 px-3 text-right num-mono font-semibold" style={{ color: h.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                    <div>{fmtMoney(h.pnl, { unit: 'full', privacy, signed: true })}</div>
                    <div className="text-[10px]">{fmtPct(h.pnlPct, { signed: true })}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right num-mono" style={{ color: h.estAnnualDiv > 0 ? 'var(--up)' : 'var(--text-muted)' }}>
                    {h.estAnnualDiv > 0 ? fmtMoney(h.estAnnualDiv, { unit: 'full', privacy }) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right num-mono" style={{ color: 'var(--text-secondary)' }}>
                    {fmtMoney(h.prevDca, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2.5 px-3 text-right num-mono font-bold" style={{ color: 'var(--accent)' }}>
                    {fmtMoney(h.recommendedDca, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {h.needsDcaChange ? (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold" style={{ background: 'rgba(245,158,11,0.18)', color: 'var(--warn)' }}>
                        調整金額
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: 'rgba(16,185,129,0.14)', color: '#34d399' }}>
                        維持不變
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      onClick={() => {
                        setEditHolding(h);
                        setHoldDate(todayIso);
                        setHoldAvg(String(h.avgCost));
                        setHoldShares(String(h.shares));
                        setHoldCost(String(h.invTotalCost || h.cost));
                      }}
                      className="p-1.5 rounded-lg hover:bg-white/10 transition"
                      title="手動更新此檔庫存"
                    >
                      <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="font-bold border-t-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}>
                <td className="py-2.5 px-4">合計 ({holdings.length} 檔)</td>
                <td className="py-2.5 px-3 text-right num-mono">{(holdings.reduce((s, h) => s + h.shares, 0) / 1000).toFixed(2)} 張</td>
                <td className="py-2.5 px-3" />
                <td className="py-2.5 px-3 text-right num-mono">{fmtMoney(summary.marketValue, { unit: 'full', privacy })}</td>
                <td className="py-2.5 px-3 text-right num-mono" style={{ color: summary.unrealizedPnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
                  {fmtMoney(summary.unrealizedPnl, { unit: 'full', privacy, signed: true })}
                </td>
                <td className="py-2.5 px-3 text-right num-mono" style={{ color: 'var(--up)' }}>
                  {fmtMoney(summary.annualDividend, { unit: 'full', privacy })}
                </td>
                <td className="py-2.5 px-3 text-right num-mono">{fmtMoney(totalPrevDca, { unit: 'full', privacy })}</td>
                <td className="py-2.5 px-3 text-right num-mono" style={{ color: 'var(--accent)' }}>{fmtMoney(totalRecDca, { unit: 'full', privacy })}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: An-only Harvest Plan */}
      {isAn && harvest && (
        <div className="fin-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" style={{ color: '#34d399' }} />
                收成計畫（每回收 1 萬 → 月定扣 +$100，已達以息養股）
              </div>
              <div className="text-[11px] mt-0.5 num-mono" style={{ color: 'var(--text-secondary)' }}>
                投入 {fmtMoney(harvest.investedTotal, { unit: 'full', privacy })} ｜ 已回收 <b style={{ color: '#34d399' }}>{fmtMoney(harvest.recoveredTotal, { unit: 'full', privacy })} ({harvest.recoveredPct.toFixed(2)}%)</b> ｜ 待回收 {fmtMoney(harvest.remainingPrincipal, { unit: 'full', privacy })} ｜ 目前月定扣 <b>{fmtMoney(harvest.monthlyDca, { unit: 'full', privacy })}</b>
              </div>
            </div>
            <button
              disabled={busy}
              onClick={() => {
                setHarvestDate(todayIso);
                setHarvestAmt('10000');
                setHarvestDeductCash(true);
                setShowHarvestModal(true);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition hover:opacity-90"
              style={{
                background: portfolio.harvestReady ? '#10b981' : 'var(--bg-elevated)',
                color: portfolio.harvestReady ? '#fff' : 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              記錄回收 $10,000
            </button>
          </div>

          <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, harvest.recoveredPct)}%`, background: '#34d399' }} />
          </div>

          <div className="overflow-x-auto max-h-52 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-1.5 text-left">序號</th>
                  <th className="py-1.5 text-left">回收日期</th>
                  <th className="py-1.5 text-right">周期差 (天)</th>
                  <th className="py-1.5 text-right">回收金額</th>
                  <th className="py-1.5 text-right">累計回收</th>
                  <th className="py-1.5 text-right">調整後月投入</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {[...harvest.records].reverse().map((r) => (
                  <tr key={r.seq}>
                    <td className="py-1.5 num-mono" style={{ color: 'var(--text-muted)' }}>#{r.seq}</td>
                    <td className="py-1.5 num-mono">{r.date}</td>
                    <td className="py-1.5 text-right num-mono" style={{ color: 'var(--text-secondary)' }}>{r.gapDays} 天</td>
                    <td className="py-1.5 text-right num-mono font-bold" style={{ color: '#34d399' }}>+{fmtMoney(r.amount, { unit: 'full', privacy })}</td>
                    <td className="py-1.5 text-right num-mono">{fmtMoney(r.cumAmount, { unit: 'full', privacy })}</td>
                    <td className="py-1.5 text-right num-mono font-semibold" style={{ color: 'var(--accent)' }}>{fmtMoney(r.monthlyDcaAfter, { unit: 'full', privacy })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 3: 1-12M Dividend Calendar + Annual Realized History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="fin-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold">1–12 月預估配息分佈（彌平大小月參考）</div>
            <div className="text-[11px] num-mono" style={{ color: 'var(--text-muted)' }}>
              月均 {fmtMoney(summary.monthlyDividend, { unit: 'full', privacy })}
            </div>
          </div>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyDivEstimate} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)' }}
                  formatter={(v) => [fmtMoney(v, { unit: 'full', privacy }), '預估配息']}
                />
                <Bar dataKey="amount" fill="var(--up)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="fin-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold">歷年收益（股息、價差與合計）</div>
              <div className="text-[11px] num-mono" style={{ color: 'var(--text-muted)' }}>
                累計股息 {fmtMoney(portfolio.totalRealizedDiv, { unit: 'full', privacy })} ｜ 累計價差 {fmtMoney(portfolio.totalRealizedGain, { unit: 'full', privacy })}
              </div>
            </div>
            <button
              disabled={busy}
              onClick={openDivModal}
              className="px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              <Plus className="w-3.5 h-3.5" /> 記錄配息
            </button>
          </div>

          {annualHistory.length > 0 && (
            <div className="h-[195px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={annualHistory} margin={{ top: 20, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} tickFormatter={(y) => `${y}年`} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} tickFormatter={(v) => (privacy ? '***' : `${Math.round(v / 1000)}k`)} />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-strong)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)' }}
                    itemSorter={(item) => (item.dataKey === 'gain' ? 0 : 1)}
                    formatter={(v, name) => [fmtMoney(v, { unit: 'full', privacy }), name === 'dividend' ? '股息' : '價差']}
                    labelFormatter={(y) => `${y} 年`}
                  />
                  <Bar dataKey="dividend" name="dividend" stackId="a" fill="var(--accent)" fillOpacity={0.92} radius={[0, 0, 4, 4]} />
                  <Bar dataKey="gain" name="gain" stackId="a" fill="var(--up)" fillOpacity={0.92} radius={[4, 4, 0, 0]}>
                    <LabelList
                      dataKey="total"
                      position="top"
                      formatter={(v) => (privacy ? '***' : v > 0 ? Number(v).toLocaleString() : '')}
                      style={{ fontSize: 10, fill: 'var(--text-secondary)', fontWeight: 700 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="overflow-x-auto max-h-[160px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-1.5 text-left">年度</th>
                  <th className="py-1.5 text-right">股息</th>
                  <th className="py-1.5 text-right">價差</th>
                  <th className="py-1.5 text-right">年度合計</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {[...annualHistory].reverse().map((a) => (
                  <tr key={a.year}>
                    <td className="py-1.5 num-mono font-bold">{a.year}</td>
                    <td className="py-1.5 text-right num-mono" style={{ color: 'var(--accent)' }}>{fmtMoney(a.dividend, { unit: 'full', privacy })}</td>
                    <td className="py-1.5 text-right num-mono" style={{ color: a.gain >= 0 ? 'var(--up)' : 'var(--down)' }}>{fmtMoney(a.gain, { unit: 'full', privacy })}</td>
                    <td className="py-1.5 text-right num-mono font-bold">{fmtMoney(a.total, { unit: 'full', privacy })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Cash Logs */}
      {recentCashLogs.length > 0 && (
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs font-bold mb-2" style={{ color: 'var(--text-secondary)' }}>國泰交割帳戶近期異動紀錄（最新 6 筆）</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {recentCashLogs.map((l, idx) => (
              <div key={idx} className="rounded-xl px-3 py-2 text-xs border flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="num-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>{l.date}</div>
                  <div className="font-semibold">{l.title}</div>
                </div>
                <div className="text-right num-mono">
                  <div className="font-bold" style={{ color: l.deposit >= 0 && l.withdraw === 0 ? 'var(--up)' : 'var(--down)' }}>
                    {l.withdraw > 0 ? `-${fmtMoney(l.withdraw, { unit: 'full', privacy })}` : fmtMoney(l.deposit, { unit: 'full', privacy, signed: true })}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>餘 {fmtMoney(l.balance, { unit: 'full', privacy })}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal: Update Balance */}
      {showBalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowBalModal(false)}>
          <div className="fin-card rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">更新 {portfolio.label} 交割餘額</div>
              <button onClick={() => setShowBalModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              目前帳面餘額：<b className="num-mono">{fmtMoney(portfolio.cashBalance, { unit: 'full', privacy })}</b>（系統將自動算差額並寫入校正列）
            </div>
            <div className="space-y-2 text-xs">
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>更新日期</span>
                <input type="date" value={balDate} onChange={(e) => setBalDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>最新實際餘額（元）</span>
                <input type="number" value={balVal} onChange={(e) => setBalVal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none num-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>備註科目</span>
                <input type="text" value={balNote} onChange={(e) => setBalNote(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowBalModal(false)} className="px-3 py-1.5 rounded-xl text-xs" style={{ color: 'var(--text-secondary)' }}>取消</button>
              <button
                disabled={busy}
                onClick={async () => {
                  const ok = await runAction(
                    { action: 'cathay_update_balance', date: balDate, balance: Number(balVal), note: balNote },
                    '✅ 已更新國泰交割帳戶餘額並重算次期定扣！'
                  );
                  if (ok) setShowBalModal(false);
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {busy ? '寫入中…' : '確認更新'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Manual Holding Update */}
      {editHolding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setEditHolding(null)}>
          <div className="fin-card rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">更新庫存：{editHolding.code} {editHolding.name}</div>
              <button onClick={() => setEditHolding(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>交易／更新日期 (A欄)</span>
                <input type="date" value={holdDate} onChange={(e) => setHoldDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>庫存均價 (C欄)</span>
                <input type="number" step="0.01" value={holdAvg} onChange={(e) => setHoldAvg(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none num-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>庫存股數 (D欄)</span>
                <input type="number" value={holdShares} onChange={(e) => setHoldShares(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none num-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>總成本 (G欄，留空自動按 均價×股數)</span>
                <input type="number" value={holdCost} onChange={(e) => setHoldCost(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none num-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditHolding(null)} className="px-3 py-1.5 rounded-xl text-xs" style={{ color: 'var(--text-secondary)' }}>取消</button>
              <button
                disabled={busy}
                onClick={async () => {
                  const ok = await runAction(
                    {
                      action: 'cathay_update_holdings',
                      date: holdDate,
                      items: [{ code: editHolding.code, avgCost: Number(holdAvg), shares: Number(holdShares), totalCost: Number(holdCost) || 0 }],
                    },
                    `✅ 已更新 ${editHolding.code} 庫存並重算定扣建議！`
                  );
                  if (ok) setEditHolding(null);
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {busy ? '寫入中…' : '確認寫入'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: CSV Upload Diff Preview */}
      {csvPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setCsvPreview(null)}>
          <div className="fin-card rounded-2xl p-5 w-full max-w-lg space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">📤 CSV 批次更新預覽 → {portfolio.label}</div>
              <button onClick={() => setCsvPreview(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>更新日期：</span>
              <input type="date" value={csvDate} onChange={(e) => setCsvDate(e.target.value)} className="px-2.5 py-1 rounded-lg border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              <span style={{ color: 'var(--text-muted)' }}>（請確認這是「{portfolio.label}」的 CSV）</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th className="py-1.5 text-left">標的</th>
                    <th className="py-1.5 text-right">股數變化</th>
                    <th className="py-1.5 text-right">均價變化</th>
                    <th className="py-1.5 text-right">付出成本</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {csvPreview.map((r) => (
                    <tr key={r.code}>
                      <td className="py-2 font-bold"><span className="num-mono mr-1" style={{ color: 'var(--accent)' }}>{r.code}</span>{r.name}</td>
                      <td className="py-2 text-right num-mono">
                        <span style={{ color: 'var(--text-muted)' }}>{r.oldShares.toLocaleString()}</span> → <b>{r.shares.toLocaleString()}</b>
                      </td>
                      <td className="py-2 text-right num-mono">
                        <span style={{ color: 'var(--text-muted)' }}>{r.oldAvgCost.toFixed(2)}</span> → <b>{r.avgCost.toFixed(2)}</b>
                      </td>
                      <td className="py-2 text-right num-mono">{fmtMoney(r.totalCost, { unit: 'full', privacy })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setCsvPreview(null)} className="px-3 py-1.5 rounded-xl text-xs" style={{ color: 'var(--text-secondary)' }}>取消</button>
              <button
                disabled={busy}
                onClick={async () => {
                  const ok = await runAction(
                    { action: 'cathay_update_holdings', date: csvDate, items: csvPreview },
                    `✅ 已批次更新 ${csvPreview.length} 檔持股至「${portfolio.label}」並重算定扣建議！`
                  );
                  if (ok) setCsvPreview(null);
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {busy ? '寫入中…' : `確認寫入這 ${csvPreview.length} 檔`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Dividend to 歷年收益 */}
      {showDivModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowDivModal(false)}>
          <div className="fin-card rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">記錄配息 → 歷年收益 (G~I欄)</div>
              <button onClick={() => setShowDivModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>除息日 (G欄)</span>
                <input type="date" value={divDate} onChange={(e) => setDivDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>標的 ETF (H欄)</span>
                <select value={divCode} onChange={(e) => handleDivCodeChange(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}>
                  {holdings.map((h) => (
                    <option key={h.code} value={h.code}>{h.code} {h.name}（{h.shares.toLocaleString()} 股）</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>配息金額 (I欄，自動按庫存×最新配息試算)</span>
                <input type="number" value={divAmount} onChange={(e) => setDivAmount(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none num-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowDivModal(false)} className="px-3 py-1.5 rounded-xl text-xs" style={{ color: 'var(--text-secondary)' }}>取消</button>
              <button
                disabled={busy}
                onClick={async () => {
                  const ok = await runAction(
                    { action: 'cathay_add_dividend', date: divDate, code: divCode, amount: Number(divAmount) },
                    `✅ 已寫入 ${divCode} 配息 ${fmtMoney(Number(divAmount), { unit: 'full', privacy })} 至歷年收益！`
                  );
                  if (ok) setShowDivModal(false);
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {busy ? '寫入中…' : '確認寫入'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Record Harvest (An only) */}
      {showHarvestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowHarvestModal(false)}>
          <div className="fin-card rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">🌾 記錄安帳戶收成回收</div>
              <button onClick={() => setShowHarvestModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>回收日期</span>
                <input type="date" value={harvestDate} onChange={(e) => setHarvestDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="block">
                <span style={{ color: 'var(--text-secondary)' }}>回收金額（每 1 萬自動將月定扣 +$100）</span>
                <input type="number" step="10000" value={harvestAmt} onChange={(e) => setHarvestAmt(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border outline-none num-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
              </label>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input type="checkbox" checked={harvestDeductCash} onChange={(e) => setHarvestDeductCash(e.target.checked)} />
                <span>同步在「國泰交割帳戶」扣除這筆提領金額</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowHarvestModal(false)} className="px-3 py-1.5 rounded-xl text-xs" style={{ color: 'var(--text-secondary)' }}>取消</button>
              <button
                disabled={busy}
                onClick={async () => {
                  const ok = await runAction(
                    { action: 'cathay_record_harvest', date: harvestDate, amount: Number(harvestAmt), alsoDeductCash: harvestDeductCash },
                    '🌾 已寫入收成計畫並自動更新月投入金額！'
                  );
                  if (ok) setShowHarvestModal(false);
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold"
                style={{ background: '#10b981', color: '#fff' }}
              >
                {busy ? '寫入中…' : '確認記錄回收'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
