import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Users,
  Plus,
  Copy,
  Check,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Calculator,
  CalendarCheck,
  RefreshCw,
  Loader2,
  Clock,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function round100(n) {
  return Math.round(n / 100) * 100;
}

export default function ManagedFundsView({ data, unit, privacy, apiUrl, authToken, onManagedUpdated }) {
  const mf = data.managedFunds;
  const portfolioYield = data.latest?.portfolioYield || mf?.config?.portfolioYield || 6.82;

  // Scheme B default: 全戶殖利率 × 85%
  const [factorPct, setFactorPct] = useState(mf?.config?.factorPct || 85);
  const [memberFilter, setMemberFilter] = useState('all'); // all | mom | dad | unpaid
  const [settlePeriod, setSettlePeriod] = useState('may1'); // feb1 | may1 | nov1
  const [settleYear, setSettleYear] = useState(String(new Date().getFullYear()));
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  // New capital contribution & instant interest calculator
  const [form, setForm] = useState({
    member: 'mom',
    date: todayIso(),
    amount: '',
    floorPaid: false,
    note: '期中加碼',
  });

  const showNotice = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  if (!mf) {
    return (
      <div className="fin-card rounded-2xl p-8 text-center space-y-3">
        <Users className="w-10 h-10 mx-auto" style={{ color: 'var(--accent)' }} />
        <div className="text-base font-bold">代操帳戶管理（咕投）尚未啟用</div>
        <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          請將最新版 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)' }}>FinHub_Sync_Engine.gs</code> 貼至 Apps Script 並部署新版本，即可啟用爸媽代操系統化管理，並自動同步回寫「咕投」N3 / Q5 / Y5。
        </p>
      </div>
    );
  }

  // Scheme B Dynamic Yield Math
  const baseYield = +(portfolioYield * (factorPct / 100)).toFixed(2); // e.g., 7.04 * 85% = 5.98%
  const floorRate = 2.0;
  const semiAnnualTotalRate = +Math.max(0, (baseYield - floorRate) * 0.8).toFixed(2); // 5/1 + 11/1 combined annual rate
  const parentTotalRate = +(floorRate + semiAnnualTotalRate).toFixed(2);
  const userSpreadRate = +(portfolioYield - parentTotalRate).toFixed(2);

  const mom = mf.members?.mom || { id: 'mom', name: '媽媽', bankName: '台灣銀行', bankCode: '004', accountNumber: '', principal: 0 };
  const dad = mf.members?.dad || { id: 'dad', name: '爸爸', bankName: '中華郵局', bankCode: '700', accountNumber: '', principal: 0 };
  const totalPrincipal = (mom.principal || 0) + (dad.principal || 0);
  const contributions = mf.contributions || [];
  const payouts = mf.payouts || [];

  const momUnpaidFloor = contributions.filter((c) => c.member === 'mom' && !c.floorPaid).reduce((s, c) => s + c.floorAmount, 0);
  const dadUnpaidFloor = contributions.filter((c) => c.member === 'dad' && !c.floorPaid).reduce((s, c) => s + c.floorAmount, 0);

  const momLifetime = payouts.filter((p) => p.member === 'mom').reduce((s, p) => s + p.total, 0);
  const dadLifetime = payouts.filter((p) => p.member === 'dad').reduce((s, p) => s + p.total, 0);

  // Instant calculator for new contribution (投入當月即算 1 個月: 13 - month)
  const formMonth = Number(String(form.date || todayIso()).slice(5, 7)) || 1;
  const formMonths = Math.max(1, Math.min(12, 13 - formMonth));
  const formAmtNum = Number(form.amount) > 0 ? Math.round(Number(form.amount)) : 0;
  const instantFloorInterest = Math.round((formAmtNum * 0.02 / 12) * formMonths);
  const instantSingleSemiPayout = Math.round((formAmtNum * (semiAnnualTotalRate / 100) / 12) * formMonths / 2);

  // Compute exact payout for each member for the selected settlement period & year
  const calcMemberPeriodPayout = (memberId) => {
    const memberContribs = contributions.filter((c) => c.member === memberId);
    const totalPrin = memberContribs.reduce((s, c) => s + c.amount, 0);
    if (settlePeriod === 'feb1') {
      // 2/1 guaranteed 2% on full principal carried into year
      return { principal: totalPrin, amount: Math.round(totalPrin * 0.02) };
    }
    // 5/1 or 11/1 weighted by months for each contribution in settleYear (prior-year contributions count as 12 months!)
    let rawSum = 0;
    memberContribs.forEach((c) => {
      const m = c.year === settleYear ? c.months : (c.year < settleYear ? 12 : 0);
      if (m > 0) {
        rawSum += (c.amount * (semiAnnualTotalRate / 100) / 12) * m / 2;
      }
    });
    return { principal: totalPrin, amount: round100(rawSum) };
  };

  const momSettle = calcMemberPeriodPayout('mom');
  const dadSettle = calcMemberPeriodPayout('dad');
  const totalSettle = momSettle.amount + dadSettle.amount;

  const filteredContribs = useMemo(() => {
    return contributions.filter((c) => {
      if (memberFilter === 'mom' && c.member !== 'mom') return false;
      if (memberFilter === 'dad' && c.member !== 'dad') return false;
      if (memberFilter === 'unpaid' && c.floorPaid) return false;
      return true;
    });
  }, [contributions, memberFilter]);

  // Yearly combined chart data (2019-2026+)
  const yearlyChartData = useMemo(() => {
    const map = {};
    payouts.forEach((p) => {
      if (!map[p.year]) map[p.year] = { year: p.year, mom: 0, dad: 0, total: 0 };
      if (p.member === 'mom') map[p.year].mom = p.total;
      else map[p.year].dad = p.total;
      map[p.year].total = map[p.year].mom + map[p.year].dad;
    });
    return Object.values(map).sort((a, b) => a.year.localeCompare(b.year));
  }, [payouts]);

  const callManagedApi = async (payload, okMsg) => {
    setBusy(true);
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          token: authToken,
          factorPct,
          ...payload,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '寫入失敗');
      if (json.managedFunds && onManagedUpdated) onManagedUpdated(json.managedFunds);
      showNotice('ok', okMsg || '已同步寫回中樞表與「咕投」N3/Q5/Y5');
      return json;
    } catch (err) {
      showNotice('err', `寫入失敗：${err.message}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (id, label, num) => {
    if (!num) return;
    try {
      await navigator.clipboard.writeText(num);
      setCopiedId(id);
      showNotice('ok', `已複製${label}帳號：${num}`);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      showNotice('err', '瀏覽器不允許自動複製');
    }
  };

  const handleAddContrib = async (e) => {
    e.preventDefault();
    if (!formAmtNum) {
      showNotice('err', '請輸入投入金額');
      return;
    }
    const res = await callManagedApi(
      {
        action: 'managed_add_contrib',
        contrib: {
          member: form.member,
          date: form.date,
          amount: formAmtNum,
          floorPaid: form.floorPaid,
          note: form.note,
        },
      },
      `已新增${form.member === 'mom' ? '媽媽' : '爸爸'}投入並同步回寫「咕投」`
    );
    if (res) {
      setForm({ member: form.member, date: todayIso(), amount: '', floorPaid: false, note: '期中加碼' });
    }
  };

  const handleToggleFloor = async (c) => {
    await callManagedApi(
      { action: 'managed_toggle_floor', contribId: c.id, floorPaid: !c.floorPaid },
      !c.floorPaid ? `已標記「${c.date}」2% 期中保底息為已發放` : `已改回未發放狀態`
    );
  };

  const handleDeleteContrib = async (c) => {
    if (!window.confirm(`確定要刪除「${c.date} ${c.member === 'mom' ? '媽媽' : '爸爸'} ${fmtMoney(c.amount, { unit: 'full' })}」嗎？`)) return;
    await callManagedApi(
      { action: 'managed_delete_contrib', contribId: c.id },
      '已刪除投入紀錄並同步更新「咕投」總本金'
    );
  };

  const handleRecordPayout = async () => {
    const periodLabel = settlePeriod === 'feb1' ? '2/1 保底 2%' : settlePeriod === 'may1' ? '5/1 上半年分潤' : '11/1 下半年分潤';
    if (!window.confirm(`確認將 ${settleYear} 年 ${periodLabel}（媽媽 ${fmtMoney(momSettle.amount, { unit: 'full' })}、爸爸 ${fmtMoney(dadSettle.amount, { unit: 'full' })}）寫入歷年發放紀錄嗎？`)) {
      return;
    }
    await callManagedApi(
      {
        action: 'managed_record_payout',
        year: settleYear,
        period: settlePeriod,
        items: [
          { member: 'mom', principal: momSettle.principal, amount: momSettle.amount },
          { member: 'dad', principal: dadSettle.principal, amount: dadSettle.amount },
        ],
      },
      `已記錄 ${settleYear} 年 ${periodLabel} 發放成績！`
    );
  };

  const handleSyncRateToSheet = async () => {
    await callManagedApi(
      { action: 'managed_sync_rate', factorPct },
      `已將方案 B 基準 (${baseYield.toFixed(2)}%) 與總本金同步回寫「咕投」N3/Q5/Y5`
    );
  };

  return (
    <div className="space-y-4">
      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className="text-xs font-semibold px-3.5 py-2 rounded-xl border shadow-2xl flex items-center gap-1.5"
            style={{
              background: 'var(--bg-sidebar)',
              color: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
              borderColor: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
            }}
          >
            {toast.type === 'err' ? <AlertCircle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Row 1: Scheme B Rate Benchmark Bar */}
      <div className="fin-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Users className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              爸媽代操資金系統化管理（方案 B：全戶殖利率 × {factorPct}% 穩健分潤）
            </div>
            <p className="text-xs mt-0.5 num-mono" style={{ color: 'var(--text-secondary)' }}>
              全戶殖利率 {portfolioYield.toFixed(2)}% × {factorPct}% = 基準 {baseYield.toFixed(2)}% → 5/11 合計配發率 {semiAnnualTotalRate.toFixed(2)}% ＋ 保底 2.00% ＝{' '}
              <span className="font-bold" style={{ color: 'var(--up)' }}>爸媽年化 {parentTotalRate.toFixed(2)}%</span>
              {' ｜ '}您的稅務/風險保留利差 <span className="font-bold" style={{ color: 'var(--accent)' }}>+{userSpreadRate.toFixed(2)}%</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--text-muted)' }}>基準折數</span>
              <input
                type="range"
                min={70}
                max={100}
                step={5}
                value={factorPct}
                onChange={(e) => setFactorPct(Number(e.target.value))}
                className="w-24 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span className="num-mono font-bold w-10">{factorPct}%</span>
            </div>
            <button
              onClick={handleSyncRateToSheet}
              disabled={busy}
              className="px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition"
              style={{ background: 'var(--accent)', color: '#fff' }}
              title="立即將目前方案 B 基準率與總投入本金回寫至理財試算表「咕投」N3 / Q5 / Y5"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              回寫咕投 N3/Q5/Y5
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Mom & Dad Prestige Shareholder Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          {
            m: mom,
            unpaid: momUnpaidFloor,
            lifetime: momLifetime,
            gradient: 'linear-gradient(135deg, #4C1D4B 0%, #7E2268 55%, #A21CAF 100%)',
            border: 'rgba(240, 171, 252, 0.35)',
          },
          {
            m: dad,
            unpaid: dadUnpaidFloor,
            lifetime: dadLifetime,
            gradient: 'linear-gradient(135deg, #133C29 0%, #166534 55%, #15803D 100%)',
            border: 'rgba(134, 239, 172, 0.35)',
          },
        ].map(({ m, unpaid, lifetime, gradient, border }) => {
          const sharePct = totalPrincipal > 0 ? ((m.principal / totalPrincipal) * 100).toFixed(1) : '0.0';
          return (
            <div
              key={m.id}
              className="rounded-2xl p-4 border text-white shadow-lg"
              style={{ background: gradient, borderColor: border }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold">{m.name} 代操專戶</span>
                    <span className="text-[11px] num-mono px-2 py-0.5 rounded-md bg-black/25">
                      持股佔比 {sharePct}%
                    </span>
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    收款帳戶：{m.bankName} ({m.bankCode})
                  </div>
                </div>
                {unpaid > 0 && (
                  <button
                    onClick={() => setMemberFilter('unpaid')}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-400 text-black flex items-center gap-1"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    待補發 2% 息 {fmtMoney(unpaid, { unit: 'full', privacy })}
                  </button>
                )}
              </div>

              {m.accountNumber && (
                <button
                  onClick={() => handleCopy(m.id, `${m.name}${m.bankName}`, m.accountNumber)}
                  className="mt-3 w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-black/25 hover:bg-black/35 transition text-left"
                >
                  <span className="num-mono text-sm font-bold tracking-widest">
                    {privacy ? '••••••••••••' : m.accountNumber}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-white/15">
                    {copiedId === m.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === m.id ? '已複製' : '複製帳號'}
                  </span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t border-white/15">
                <div>
                  <div className="text-[10px] opacity-75">目前總投入本金</div>
                  <div className="text-base font-extrabold num-mono mt-0.5">
                    {fmtMoney(m.principal, { unit, privacy })}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] opacity-75">歷年累計已領息</div>
                  <div className="text-base font-extrabold num-mono mt-0.5">
                    {fmtMoney(lifetime, { unit, privacy })}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] opacity-75">預估年領 (方案B)</div>
                  <div className="text-base font-bold num-mono mt-0.5">
                    {fmtMoney(Math.round(m.principal * (parentTotalRate / 100)), { unit, privacy })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 3: Left Instant New-Funds Calculator + Right 2/1, 5/1, 11/1 Settlement Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* New Capital & Instant Interest Calculator */}
        <form onSubmit={handleAddContrib} className="fin-card rounded-2xl p-4 xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Calculator className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              收到新資金 → 即時試算當下應發利息並入帳
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              當月即算 1 個月（13 − 月份）
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 text-xs items-end">
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>股東</label>
              <select
                value={form.member}
                onChange={(e) => setForm({ ...form, member: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="mom">媽媽</option>
                <option value="dad">爸爸</option>
              </select>
            </div>
            <div className="col-span-1 sm:col-span-3">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>投入日期</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                required
              />
            </div>
            <div className="col-span-1 sm:col-span-4">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>投入金額 (元)</label>
              <input
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="例如：200000"
                className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                required
              />
            </div>
            <div className="col-span-1 sm:col-span-3">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-secondary)' }}>備註</label>
              <input
                type="text"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          {/* Live Instant Preview Box */}
          <div className="grid grid-cols-3 gap-2.5 rounded-xl p-3 border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>本年度計息月數</div>
              <div className="text-base font-extrabold num-mono mt-0.5">{formMonths} 個月</div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{formMonth}月投入至12月</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: 'var(--warn)' }}>⚡ 當下應發 2% 保底息</div>
              <div className="text-base font-extrabold num-mono mt-0.5" style={{ color: 'var(--warn)' }}>
                {fmtMoney(instantFloorInterest, { unit: 'full', privacy })}
              </div>
              <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>2% ÷ 12 × {formMonths}月</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: 'var(--up)' }}>下次 5/1 或 11/1 單次分潤</div>
              <div className="text-base font-extrabold num-mono mt-0.5" style={{ color: 'var(--up)' }}>
                {fmtMoney(instantSingleSemiPayout, { unit: 'full', privacy })}
              </div>
              <div className="text-[10px] num-mono" style={{ color: 'var(--text-muted)' }}>{semiAnnualTotalRate.toFixed(2)}% ÷ 12 × {formMonths} ÷ 2</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={form.floorPaid}
                onChange={(e) => setForm({ ...form, floorPaid: e.target.checked })}
              />
              當下已將這筆 2% 保底息匯給{form.member === 'mom' ? '媽媽' : '爸爸'}（未勾則自動標記「待發放」）
            </label>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              確認投入並回寫「咕投」
            </button>
          </div>
        </form>

        {/* 2/1, 5/1, 11/1 Settlement Calculator */}
        <div className="fin-card rounded-2xl p-4 xl:col-span-5 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <CalendarCheck className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                三大發放日一鍵結算
              </div>
              <select
                value={settleYear}
                onChange={(e) => setSettleYear(e.target.value)}
                className="px-2 py-1 rounded-lg border text-xs num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {['2026', '2027', '2028'].map((y) => (
                  <option key={y} value={y}>{y} 年</option>
                ))}
              </select>
            </div>

            <div className="flex gap-1 p-1 rounded-xl mb-3" style={{ background: 'var(--bg-elevated)' }}>
              {[
                { id: 'feb1', label: '2/1 保底 2%' },
                { id: 'may1', label: '5/1 上半年分潤' },
                { id: 'nov1', label: '11/1 下半年分潤' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSettlePeriod(p.id)}
                  className="flex-1 py-1.5 rounded-lg text-xs font-bold transition"
                  style={{
                    background: settlePeriod === p.id ? 'var(--accent)' : 'transparent',
                    color: settlePeriod === p.id ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                <span>媽媽本次應匯（本金 {fmtMoney(momSettle.principal, { unit, privacy })}）</span>
                <span className="num-mono font-extrabold text-sm" style={{ color: 'var(--up)' }}>
                  {fmtMoney(momSettle.amount, { unit: 'full', privacy })}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                <span>爸爸本次應匯（本金 {fmtMoney(dadSettle.principal, { unit, privacy })}）</span>
                <span className="num-mono font-extrabold text-sm" style={{ color: 'var(--up)' }}>
                  {fmtMoney(dadSettle.amount, { unit: 'full', privacy })}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl border font-bold" style={{ borderColor: 'var(--border-strong)' }}>
                <span>本次合計應備分潤預備金</span>
                <span className="num-mono text-base" style={{ color: 'var(--accent)' }}>
                  {fmtMoney(totalSettle, { unit: 'full', privacy })}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleRecordPayout}
            disabled={busy}
            className="w-full py-2 rounded-xl text-xs font-bold transition"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }}
          >
            確認已發放 → 寫入 {settleYear} 年歷史成績單
          </button>
        </div>
      </div>

      {/* Row 4: Contributions Detail Table (Every date & amount, zero missed dividends!) */}
      <div className="fin-card rounded-2xl p-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-sm font-bold">逐筆投入日期明細與配息檢核表</div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              清楚追蹤每筆資金投入日期、計息月數、2% 期中保底發放狀態，確保絕不漏發
            </p>
          </div>
          <div className="flex gap-1 p-0.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
            {[
              { id: 'all', label: `全部 (${contributions.length})` },
              { id: 'mom', label: '媽媽' },
              { id: 'dad', label: '爸爸' },
              { id: 'unpaid', label: `待發 2% 息 (${contributions.filter((c) => !c.floorPaid).length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setMemberFilter(t.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                style={{
                  background: memberFilter === t.id ? 'var(--accent)' : 'transparent',
                  color: memberFilter === t.id ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
              <th className="py-2 text-left">投入日期</th>
              <th className="py-2 text-left">股東</th>
              <th className="py-2 text-right">投入金額</th>
              <th className="py-2 text-right">計息月數</th>
              <th className="py-2 text-right">2% 保底息</th>
              <th className="py-2 text-center">2% 發放狀態</th>
              <th className="py-2 text-right">單次 5/11 分潤</th>
              <th className="py-2 text-left pl-3">備註</th>
              <th className="py-2 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredContribs.map((c) => {
              const singleSemi = Math.round((c.amount * (semiAnnualTotalRate / 100) / 12) * c.months / 2);
              return (
                <tr key={c.id} style={{ background: !c.floorPaid ? 'rgba(245, 158, 11, 0.07)' : 'transparent' }}>
                  <td className="py-2.5 num-mono">{c.date}</td>
                  <td className="py-2.5 font-bold">{c.member === 'mom' ? '媽媽' : '爸爸'}</td>
                  <td className="py-2.5 text-right num-mono font-semibold">{fmtMoney(c.amount, { unit: 'full', privacy })}</td>
                  <td className="py-2.5 text-right num-mono">{c.months} 個月</td>
                  <td className="py-2.5 text-right num-mono font-semibold" style={{ color: 'var(--warn)' }}>
                    {fmtMoney(c.floorAmount, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2.5 text-center">
                    <button
                      onClick={() => handleToggleFloor(c)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold transition"
                      style={{
                        background: c.floorPaid ? 'var(--up-bg)' : 'rgba(245, 158, 11, 0.22)',
                        color: c.floorPaid ? 'var(--up)' : 'var(--warn)',
                      }}
                    >
                      {c.floorPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                      {c.floorPaid ? '已發放' : '未發放（點此確認）'}
                    </button>
                  </td>
                  <td className="py-2.5 text-right num-mono font-semibold" style={{ color: 'var(--up)' }}>
                    {fmtMoney(singleSemi, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2.5 pl-3" style={{ color: 'var(--text-muted)' }}>{c.note}</td>
                  <td className="py-2.5 text-right">
                    <button
                      onClick={() => handleDeleteContrib(c)}
                      disabled={busy}
                      className="p-1 rounded-lg hover:opacity-80"
                      style={{ color: 'var(--text-muted)' }}
                      title="刪除此筆投入"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Row 5: Historical Payouts Chart (2019–2026+) */}
      {yearlyChartData.length > 0 && (
        <div className="fin-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-bold">歷年代操配息成長成績單（媽媽＋爸爸）</div>
            <span className="text-xs num-mono" style={{ color: 'var(--text-secondary)' }}>
              累計已發 {fmtMoney(momLifetime + dadLifetime, { unit, privacy })}
            </span>
          </div>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearlyChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="year" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${Math.round(v / 10000)}萬`}
                  width={48}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div
                        className="rounded-xl px-3 py-2 text-xs shadow-xl border space-y-0.5"
                        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      >
                        <div className="font-bold mb-1">{label} 年實領分潤</div>
                        <div className="num-mono">媽媽：{fmtMoney(d.mom, { unit: 'full', privacy })}</div>
                        <div className="num-mono">爸爸：{fmtMoney(d.dad, { unit: 'full', privacy })}</div>
                        <div className="num-mono font-bold pt-1 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}>
                          合計：{fmtMoney(d.total, { unit: 'full', privacy })}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="mom" stackId="a" fill="#C026D3" radius={[0, 0, 0, 0]} name="媽媽" />
                <Bar dataKey="dad" stackId="a" fill="#16A34A" radius={[4, 4, 0, 0]} name="爸爸" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
