import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  Repeat,
  Search,
  Pencil,
  Trash2,
  Check,
  X,
  Wrench,
  Clock,
  AlertCircle,
  Loader2,
  Sparkles,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { fmtMoney } from '../utils/format';

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysAgoIso(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function LedgerView({ data, unit, privacy, apiUrl, authToken, onLedgerUpdated }) {
  const ledger = data.ledger;
  const [filterMode, setFilterMode] = useState('1m'); // 1m | 3m | 1y | future | pending
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null); // { type: 'ok' | 'err', text }

  // Add entry form
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({
    date: todayIso(),
    title: '',
    type: 'withdraw',
    amount: '',
    scheduled: false,
    status: 'normal',
  });

  // Inline editing existing row
  const [editingRow, setEditingRow] = useState(null); // { rowIndex, date, title, type, amount, scheduled }

  // Recurring rules drawer
  const [showRecurring, setShowRecurring] = useState(false);
  const [newRule, setNewRule] = useState({
    title: '',
    dayOfMonth: 5,
    type: 'withdraw',
    amount: '',
    note: '',
  });

  const showNotice = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const callLedgerApi = async (payload, okMsg) => {
    setBusy(true);
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          token: authToken,
          accountId: ledger?.account?.id || 'ctbc',
          ...payload,
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '寫入失敗');
      if (json.ledger && onLedgerUpdated) onLedgerUpdated(json.ledger);
      showNotice('ok', okMsg || '已同步寫回「理財-Google版」');
      return json;
    } catch (err) {
      showNotice('err', `寫入失敗：${err.message}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const entries = ledger?.entries || [];
  const pendingOrEstCount = useMemo(
    () => entries.filter((e) => e.isPendingAmount || e.status === 'estimated').length,
    [entries]
  );
  const futureCount = useMemo(() => entries.filter((e) => e.isFuture).length, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff1m = daysAgoIso(31);
    const cutoff3m = daysAgoIso(92);
    // Chronological order: earliest -> latest (matches passbook & Google Sheets habit)
    return entries.filter((e) => {
      if (filterMode === '1m' && !e.isFuture && e.date < cutoff1m) return false;
      if (filterMode === '3m' && !e.isFuture && e.date < cutoff3m) return false;
      if (filterMode === 'future' && !e.isFuture) return false;
      if (filterMode === 'pending' && !e.isPendingAmount && e.status !== 'estimated') return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.date.includes(q)) return false;
      return true;
    });
  }, [entries, filterMode, search]);

  if (!ledger) {
    return (
      <div className="fin-card rounded-2xl p-8 text-center space-y-3">
        <BookOpen className="w-10 h-10 mx-auto" style={{ color: 'var(--accent)' }} />
        <div className="text-base font-bold">帳務管理（中國信託）尚未啟用</div>
        <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          請先將最新版 <code className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)' }}>FinHub_Sync_Engine.gs</code> 貼至 Apps Script 並部署新版本，即可直接在此雙向讀寫「理財-Google版」的中國信託流水帳與自動循環排程。
        </p>
      </div>
    );
  }

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!addForm.date || !addForm.title.trim()) {
      showNotice('err', '請填寫日期與科目');
      return;
    }
    const today = todayIso();
    const isFuture = addForm.date > today;
    const res = await callLedgerApi(
      {
        action: 'ledger_add',
        entry: {
          date: addForm.date,
          title: addForm.title.trim(),
          type: addForm.type,
          amount: addForm.amount === '' ? '' : Number(addForm.amount),
          scheduled: isFuture || addForm.scheduled,
          status: addForm.status,
        },
      },
      '已依日期插入並同步寫回中國信託帳本'
    );
    if (res) {
      setAddForm({ date: todayIso(), title: '', type: 'withdraw', amount: '', scheduled: false, status: 'normal' });
      setShowAddForm(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRow || !editingRow.title.trim()) return;
    const today = todayIso();
    const res = await callLedgerApi(
      {
        action: 'ledger_update',
        rowIndex: editingRow.rowIndex,
        entry: {
          date: editingRow.date,
          title: editingRow.title.trim(),
          type: editingRow.type,
          amount: editingRow.amount === '' ? '' : Number(editingRow.amount),
          scheduled: editingRow.date > today ? true : false,
          status: editingRow.status,
        },
      },
      '已更新並寫回中國信託帳本'
    );
    if (res) setEditingRow(null);
  };

  const handleDeleteRow = async (row) => {
    if (!window.confirm(`確定要從試算表刪除「${row.date} ${row.title}」嗎？`)) return;
    await callLedgerApi(
      { action: 'ledger_delete', rowIndex: row.rowIndex },
      '已刪除該列並自動重算結餘公式'
    );
  };

  const handleToggleRule = async (rule) => {
    await callLedgerApi(
      { action: 'recurring_toggle', ruleId: rule.id, enabled: !rule.enabled },
      !rule.enabled ? `已啟用「${rule.title}」每月自動生成` : `已停用「${rule.title}」循環生成`
    );
  };

  const handleDeleteRule = async (rule) => {
    if (!window.confirm(`確定要刪除循環規則「${rule.title}」嗎？`)) return;
    await callLedgerApi(
      { action: 'recurring_delete', ruleId: rule.id },
      `已刪除循環規則「${rule.title}」`
    );
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!newRule.title.trim()) return;
    const res = await callLedgerApi(
      {
        action: 'recurring_save',
        rule: {
          title: newRule.title.trim(),
          dayOfMonth: Number(newRule.dayOfMonth) || 1,
          type: newRule.type,
          amount: newRule.amount === '' ? '' : Number(newRule.amount),
          enabled: true,
          note: newRule.note.trim(),
        },
      },
      `已新增循環規則「${newRule.title.trim()}」`
    );
    if (res) {
      setNewRule({ title: '', dayOfMonth: 5, type: 'withdraw', amount: '', note: '' });
    }
  };

  const handleGenerateNext = async () => {
    const res = await callLedgerApi(
      { action: 'recurring_generate' },
      '已檢查並補齊次 2 期循環項目'
    );
    if (res) {
      showNotice(
        'ok',
        res.generatedCount > 0
          ? `已自動生成 ${res.generatedCount} 筆次期 / 次次期循環預約！`
          : '次 2 期循環項目皆已齊全，無須補建'
      );
    }
  };

  const handleSyncDividends = async () => {
    const res = await callLedgerApi(
      { action: 'ledger_sync_dividends' },
      '已同步證券配息預告'
    );
    if (res) {
      showNotice(
        'ok',
        res.generatedCount > 0
          ? `已自動從配息表匯入 ${res.generatedCount} 筆中信初估配息！`
          : '目前中信未來配息皆已在帳上，無新增項目'
      );
    }
  };

  const handleRepairFormulas = async () => {
    await callLedgerApi(
      { action: 'ledger_repair' },
      '已全表修復 E 欄結餘公式！'
    );
  };

  const netFuture = (ledger.futureDepositSum || 0) - (ledger.futureWithdrawSum || 0);

  return (
    <div className="space-y-4">
      {/* Bank Account Tabs (Ready for future expansion) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {(ledger.accounts || [{ id: 'ctbc', name: '中國信託', bankCode: '822' }]).map((acc) => (
            <button
              key={acc.id}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              {acc.name}
              <span className="opacity-80 num-mono text-[11px]">({acc.bankCode})</span>
            </button>
          ))}
          <span className="text-[11px] px-2 py-1 rounded-lg" style={{ color: 'var(--text-muted)', background: 'var(--bg-elevated)' }}>
            由早至今排序｜預設顯示近 1 個月＋未來預約
          </span>
        </div>

        {toast && (
          <div
            className="text-xs font-semibold px-3 py-1.5 rounded-xl border flex items-center gap-1.5"
            style={{
              background: toast.type === 'err' ? 'var(--down-bg)' : 'var(--up-bg)',
              color: toast.type === 'err' ? 'var(--down)' : 'var(--up)',
              borderColor: 'var(--border-strong)',
            }}
          >
            {toast.type === 'err' ? <AlertCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            {toast.text}
          </div>
        )}
      </div>

      {/* Top 3 Balance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>中國信託目前實際結餘</div>
          <div className="text-2xl font-extrabold num-mono mt-1">
            {fmtMoney(ledger.currentBalance, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            與試算表「中」G2 即時同步
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>已排程未來淨變動 ({futureCount} 筆)</div>
          <div
            className="text-2xl font-extrabold num-mono mt-1"
            style={{ color: netFuture >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {fmtMoney(netFuture, { unit: 'full', privacy, signed: true })}
          </div>
          <div className="text-[11px] num-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            入帳 +{fmtMoney(ledger.futureDepositSum, { unit, privacy })} ｜ 扣款 -{fmtMoney(ledger.futureWithdrawSum, { unit, privacy })}
          </div>
        </div>
        <div className="fin-card rounded-2xl p-4">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>預計預約完成後結餘</div>
          <div className="text-2xl font-extrabold num-mono mt-1" style={{ color: 'var(--accent)' }}>
            {fmtMoney(ledger.projectedBalance, { unit: 'full', privacy })}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: pendingOrEstCount > 0 ? 'var(--warn)' : 'var(--text-muted)' }}>
            {pendingOrEstCount > 0 ? `另有 ${pendingOrEstCount} 筆待填金額或初估配息` : '所有已排程項目皆已確認實際金額'}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="fin-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowAddForm((v) => !v)}
            disabled={busy}
            className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            <Plus className="w-3.5 h-3.5" />
            新增記帳 / 插列
          </button>
          <button
            onClick={() => setShowRecurring((v) => !v)}
            disabled={busy}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition"
            style={{
              background: showRecurring ? 'var(--accent-soft)' : 'var(--bg-elevated)',
              borderColor: showRecurring ? 'var(--accent)' : 'var(--border-subtle)',
              color: showRecurring ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Repeat className="w-3.5 h-3.5" />
            定期循環規則 ({(ledger.recurringRules || []).filter((r) => r.enabled).length}/{(ledger.recurringRules || []).length})
          </button>
          <button
            onClick={handleGenerateNext}
            disabled={busy}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="依已啟用的循環規則，自動確保帳上同時有次期與次次期預約"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            補齊次 2 期循環
          </button>
          <button
            onClick={handleSyncDividends}
            disabled={busy}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--up)' }}
            title="自動從「證券資料總表 / 配息」抓取帳戶為中國信託的未來配息，以初估狀態寫入"
          >
            <Download className="w-3.5 h-3.5" />
            匯入中信配息
          </button>
          <button
            onClick={handleRepairFormulas}
            disabled={busy}
            className="px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 border transition"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            title="重新修正試算表 E 欄所有結餘公式，消除插列跳號"
          >
            <Wrench className="w-3 h-3" />
            修復結餘公式
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 p-0.5 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
            {[
              { id: '1m', label: '近 1 月' },
              { id: '3m', label: '近 3 月' },
              { id: '1y', label: `近 1 年 (${entries.length})` },
              { id: 'future', label: `未來 (${futureCount})` },
              { id: 'pending', label: `待確認/初估 (${pendingOrEstCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition"
                style={{
                  background: filterMode === tab.id ? 'var(--accent)' : 'transparent',
                  color: filterMode === tab.id ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋科目或日期..."
              className="pl-8 pr-3 py-1.5 rounded-xl text-xs border outline-none w-40"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>
      </div>

      {/* Add Entry Form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="fin-card rounded-2xl p-4 border" style={{ borderColor: 'var(--accent)' }}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              新增帳務（自動依日期插入正確列，未來日期自動套用對沖公式）
            </div>
            <button type="button" onClick={() => setShowAddForm(false)} className="text-xs" style={{ color: 'var(--text-muted)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-secondary)' }}>日期</label>
              <input
                type="date"
                value={addForm.date}
                onChange={(e) => setAddForm({ ...addForm, date: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                required
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-secondary)' }}>科目名稱</label>
              <input
                type="text"
                value={addForm.title}
                onChange={(e) => setAddForm({ ...addForm, title: e.target.value })}
                placeholder="例如：信用卡費、薪資入帳、00919 配息..."
                className="w-full px-2.5 py-1.5 rounded-xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-secondary)' }}>方向</label>
              <select
                value={addForm.type}
                onChange={(e) => setAddForm({ ...addForm, type: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="withdraw">提款 (支出)</option>
                <option value="deposit">存款 (入帳)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] mb-1" style={{ color: 'var(--text-secondary)' }}>金額（不確定可留空）</label>
              <input
                type="number"
                value={addForm.amount}
                onChange={(e) => setAddForm({ ...addForm, amount: e.target.value })}
                placeholder="留空 = 待確認"
                className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="sm:col-span-2 flex gap-1.5">
              <button
                type="submit"
                disabled={busy}
                className="w-full py-1.5 rounded-xl font-bold flex items-center justify-center gap-1"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                寫入試算表
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Recurring Rules Manager */}
      {showRecurring && (
        <div className="fin-card rounded-2xl p-4 space-y-3 border" style={{ borderColor: 'var(--border-strong)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Repeat className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                中國信託每月自動循環規則
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                本期扣款日一過，系統自動確保帳上同時有「次期＋次次期」共 2 期預約；若貸款還清或基金停扣，關閉右側開關即可停止自動生成。
              </p>
            </div>
            <button onClick={() => setShowRecurring(false)} style={{ color: 'var(--text-muted)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(ledger.recurringRules || []).map((r) => (
              <div
                key={r.id}
                className="rounded-xl p-3 border flex items-center justify-between gap-3 text-xs"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  opacity: r.enabled ? 1 : 0.55,
                }}
              >
                <div className="min-w-0">
                  <div className="font-bold flex items-center gap-1.5">
                    <span className="truncate">{r.title}</span>
                    <span className="text-[10px] num-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
                      每月 {r.dayOfMonth} 日
                    </span>
                  </div>
                  <div className="text-[11px] num-mono mt-1" style={{ color: 'var(--text-muted)' }}>
                    {r.type === 'deposit' ? '存款' : '提款'}：
                    {r.amount !== null ? fmtMoney(r.amount, { unit: 'full', privacy }) : '金額待確認（生成時留空）'}
                    {r.note ? ` ｜ ${r.note}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleRule(r)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold transition"
                    style={{
                      background: r.enabled ? 'var(--up-bg)' : 'var(--bg-card)',
                      color: r.enabled ? 'var(--up)' : 'var(--text-muted)',
                    }}
                  >
                    {r.enabled ? '循環中' : '已停用'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteRule(r)}
                    className="p-1 rounded-lg hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                    title="刪除規則"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add new recurring rule */}
          <form onSubmit={handleAddRule} className="pt-3 border-t grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="sm:col-span-3">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>新增固定科目</label>
              <input
                type="text"
                value={newRule.title}
                onChange={(e) => setNewRule({ ...newRule, title: e.target.value })}
                placeholder="例如：水電費、房貸..."
                className="w-full px-2.5 py-1.5 rounded-xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>每月幾日</label>
              <input
                type="number"
                min={1}
                max={28}
                value={newRule.dayOfMonth}
                onChange={(e) => setNewRule({ ...newRule, dayOfMonth: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>方向</label>
              <select
                value={newRule.type}
                onChange={(e) => setNewRule({ ...newRule, type: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="withdraw">提款</option>
                <option value="deposit">存款</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] mb-1" style={{ color: 'var(--text-muted)' }}>固定金額（不固定可留空）</label>
              <input
                type="number"
                value={newRule.amount}
                onChange={(e) => setNewRule({ ...newRule, amount: e.target.value })}
                placeholder="留空 = 每月待確認"
                className="w-full px-2.5 py-1.5 rounded-xl border num-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="w-full py-1.5 rounded-xl font-bold"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                + 加入循環
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ledger Table */}
      <div className="fin-card rounded-2xl p-4 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
              <th className="py-2 text-left w-28">日期</th>
              <th className="py-2 text-left">科目</th>
              <th className="py-2 text-right w-28">提款</th>
              <th className="py-2 text-right w-28">存款</th>
              <th className="py-2 text-right w-28">試算表結餘</th>
              <th className="py-2 text-right w-24">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredEntries.map((row) => {
              const isEdit = editingRow && editingRow.rowIndex === row.rowIndex;
              if (isEdit) {
                return (
                  <tr key={row.rowIndex} style={{ background: 'var(--bg-elevated)' }}>
                    <td className="py-2 pr-2">
                      <input
                        type="date"
                        value={editingRow.date}
                        onChange={(e) => setEditingRow({ ...editingRow, date: e.target.value })}
                        className="px-2 py-1 rounded-lg border num-mono text-xs w-full"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="text"
                        value={editingRow.title}
                        onChange={(e) => setEditingRow({ ...editingRow, title: e.target.value })}
                        className="px-2 py-1 rounded-lg border text-xs w-full"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                    </td>
                    <td className="py-2 pr-2" colSpan={2}>
                      <div className="flex flex-wrap items-center gap-1.5 justify-end">
                        <select
                          value={editingRow.type}
                          onChange={(e) => setEditingRow({ ...editingRow, type: e.target.value })}
                          className="px-2 py-1 rounded-lg border text-xs"
                          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <option value="withdraw">提款</option>
                          <option value="deposit">存款</option>
                        </select>
                        <input
                          type="number"
                          value={editingRow.amount}
                          onChange={(e) => setEditingRow({ ...editingRow, amount: e.target.value })}
                          placeholder="留空=待確認"
                          className="px-2 py-1 rounded-lg border num-mono text-xs w-28 text-right"
                          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(); }}
                        />
                        <select
                          value={editingRow.status || 'normal'}
                          onChange={(e) => setEditingRow({ ...editingRow, status: e.target.value })}
                          className="px-2 py-1 rounded-lg border text-xs"
                          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <option value="normal">一般</option>
                          <option value="estimated">初估金額</option>
                          <option value="confirmed">實際已確認</option>
                        </select>
                      </div>
                    </td>
                    <td className="py-2 text-right num-mono" style={{ color: 'var(--text-muted)' }}>—</td>
                    <td className="py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={handleSaveEdit}
                          disabled={busy}
                          className="p-1.5 rounded-lg"
                          style={{ background: 'var(--accent)', color: '#fff' }}
                          title="儲存並寫回"
                        >
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => setEditingRow(null)}
                          className="p-1.5 rounded-lg"
                          style={{ background: 'var(--bg-card)', color: 'var(--text-muted)' }}
                          title="取消"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                <tr
                  key={row.rowIndex}
                  className="hover:opacity-95 transition"
                  style={{
                    background: row.isPendingAmount
                      ? 'rgba(245, 158, 11, 0.06)'
                      : row.isFuture
                      ? 'rgba(56, 189, 248, 0.04)'
                      : 'transparent',
                  }}
                >
                  <td className="py-2.5 num-mono" style={{ color: row.isFuture ? 'var(--accent)' : 'var(--text-secondary)' }}>
                    {row.date}
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{row.title}</span>
                      {row.isFuture && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                          <Clock className="w-2.5 h-2.5" /> 預約
                        </span>
                      )}
                      {row.status === 'estimated' && !row.isPendingAmount && (
                        <button
                          onClick={() =>
                            setEditingRow({
                              rowIndex: row.rowIndex,
                              date: row.date,
                              title: row.title,
                              type: row.type,
                              amount: row.amount !== null ? String(row.amount) : '',
                              status: 'confirmed',
                            })
                          }
                          className="text-[10px] px-1.5 py-0.5 rounded font-bold cursor-pointer"
                          style={{ background: 'rgba(245, 158, 11, 0.18)', color: 'var(--warn)' }}
                          title="此為配息初估金額；收到分配書後點擊填入實際金額並確認"
                        >
                          初估（點此填入實領）
                        </button>
                      )}
                      {row.status === 'confirmed' && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold" style={{ background: 'var(--up-bg)', color: 'var(--up)' }}>
                          <CheckCircle2 className="w-2.5 h-2.5" /> 實際
                        </span>
                      )}
                      {row.isPendingAmount && (
                        <button
                          onClick={() =>
                            setEditingRow({
                              rowIndex: row.rowIndex,
                              date: row.date,
                              title: row.title,
                              type: row.type,
                              amount: '',
                              status: 'confirmed',
                            })
                          }
                          className="text-[10px] px-1.5 py-0.5 rounded font-bold cursor-pointer"
                          style={{ background: 'rgba(245, 158, 11, 0.18)', color: 'var(--warn)' }}
                        >
                          待填金額（點擊輸入）
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 text-right num-mono font-semibold" style={{ color: 'var(--down)' }}>
                    {row.type === 'withdraw' && row.amount !== null
                      ? fmtMoney(row.amount, { unit: 'full', privacy })
                      : ''}
                  </td>
                  <td className="py-2.5 text-right num-mono font-semibold" style={{ color: 'var(--up)' }}>
                    {row.type === 'deposit' && row.amount !== null
                      ? fmtMoney(row.amount, { unit: 'full', privacy })
                      : ''}
                  </td>
                  <td className="py-2.5 text-right num-mono" style={{ color: 'var(--text-secondary)' }}>
                    {fmtMoney(row.balance, { unit: 'full', privacy })}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() =>
                          setEditingRow({
                            rowIndex: row.rowIndex,
                            date: row.date,
                            title: row.title,
                            type: row.type,
                            amount: row.amount !== null ? String(row.amount) : '',
                            status: row.status || 'normal',
                          })
                        }
                        disabled={busy}
                        className="p-1 rounded-lg hover:opacity-80"
                        style={{ color: 'var(--text-secondary)' }}
                        title="編輯此列"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteRow(row)}
                        disabled={busy}
                        className="p-1 rounded-lg hover:opacity-80"
                        style={{ color: 'var(--text-muted)' }}
                        title="刪除此列"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredEntries.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                  找不到符合條件的帳務紀錄
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
