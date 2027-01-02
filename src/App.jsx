import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Briefcase,
  ArrowLeftRight,
  CalendarDays,
  Flame,
  Database,
  BookOpen,
  Users,
  Sparkles,
  Bell,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Receipt,
  ImagePlus,
  Loader2,
  CheckCircle2,
  Lock,
  Menu,
  X,
} from 'lucide-react';
import { THEMES } from './themes';
import { daysBetween, fmtMoney, detectOverdrafts } from './utils/format';
import { isGasEnv, gasGet, gasPost } from './utils/gasApi';
import OverviewView from './components/OverviewView';
import PortfolioView from './components/PortfolioView';
import CashflowView from './components/CashflowView';
import DividendCalendarView from './components/DividendCalendarView';
import FireView from './components/FireView';
import LedgerView from './components/LedgerView';
import ManagedFundsView from './components/ManagedFundsView';
import TisaView from './components/TisaView';
import PledgeView from './components/PledgeView';
import BillsView from './components/BillsView';
import SettingsView from './components/SettingsView';
import StressTestModal from './components/StressTestModal';
import DeltaAttributionModal from './components/DeltaAttributionModal';
import FinHubLogo from './components/FinHubLogo';

const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbz52Cl8Q0roiT3KAXB2k4euJh7mg997gWw-dpYvsWyLxVk2RQvwzNptxxWd1ERW_OOvYg/exec';

const NAV_ITEMS = [
  { id: 'overview', label: '總覽戰情', icon: LayoutDashboard },
  { id: 'portfolio', label: '投資戰情', icon: Briefcase },
  { id: 'cashflow', label: '現金流負債', icon: ArrowLeftRight },
  { id: 'pledge', label: '質押管理', icon: ShieldCheck },
  { id: 'ledger', label: '帳務管理', icon: BookOpen },
  { id: 'bills', label: '帳單待繳', icon: Receipt },
  { id: 'managed', label: '代操管理', icon: Users },
  { id: 'tisa', label: 'TISA 專區', icon: Sparkles },
  { id: 'calendar', label: '除息日曆', icon: CalendarDays },
  { id: 'fire', label: 'FIRE 與規劃', icon: Flame },
  { id: 'settings', label: '資料中心', icon: Database },
];

const normCode = (c) => {
  const s = String(c ?? '').trim();
  return /^\d{2,3}$/.test(s) ? `00${s}` : s;
};

function normalizePayload(raw) {
  const holdings = (raw.holdings || []).map((h) => ({ ...h, code: normCode(h.code) }));
  const holdMap = Object.fromEntries(holdings.map((h) => [h.code, h]));
  const allocations = (raw.allocations || []).map((a) => {
    const code = normCode(a.code);
    const h = holdMap[code];
    const shares = a.shares || (h ? h.shares : 0);
    return {
      ...a,
      code,
      shares,
      lots: +(shares / 1000).toFixed(1),
      pnl: a.pnl ? a.pnl : h ? h.cumPnl : 0,
      monthlyCashflow: a.monthlyCashflow || 0,
    };
  });

  const latest = {
    netWorth: 0,
    totalAssets: 0,
    cash: 0,
    stocks: 0,
    mutualFunds: 0,
    insurance: 0,
    dcaAccount: 0,
    totalLiabilities: 0,
    mortgage: 0,
    personalLoan: 0,
    managedFunds: 0,
    pledge: 0,
    debtRatio: 0,
    fireRatio: 0,
    portfolioYield: 6.82,
    coreYield: 9.86,
    avgLoanRate: 4.0,
    monthlyDividend: 0,
    monthlyExpense: 0,
    monthlyArbitrage: 0,
    monthlyDisposable: 0,
    safetyMonths: 0,
    maintenanceRatio: 186.12,
    capitalMaintenanceRatio: 182.6,
    yuantaMaintenanceRatio: 189.78,
    realizedDividend: 0,
    realizedGain: 0,
    stockCategories: {},
    exDividendByMonth: [],
    fixedExpenses: {},
    ...(raw.latest || {}),
  };

  return {
    meta: {
      lastSynced: '',
      dataDate: latest.date || '',
      taiex: { index: 36814, change: 0, changePct: 0 },
      ...(raw.meta || {}),
    },
    latest,
    previous: { ...latest, ...(raw.previous || {}) },
    dailyDelta: {
      netWorth: 0,
      netWorthPct: 0,
      totalAssets: 0,
      cash: 0,
      stocks: 0,
      mutualFunds: 0,
      totalLiabilities: 0,
      maintenanceRatio: 0,
      monthlyDividend: 0,
      ...(raw.dailyDelta || {}),
    },
    stockSummary: {
      todayPnl: 0,
      todayPnlPct: 0,
      totalMarketValue: 0,
      totalCost: 0,
      totalCumPnl: 0,
      totalCumPnlPct: 0,
      winnersCount: 0,
      losersCount: 0,
      totalCount: holdings.length,
      ...(raw.stockSummary || {}),
    },
    holdings,
    brokerHoldings: raw.brokerHoldings || { brokers: [], positions: [] },
    allocations,
    bankAccounts: raw.bankAccounts || [],
    debtItems: raw.debtItems || [],
    annualRealized: raw.annualRealized || [],
    pension: {
      birthDate: '1984-07-22',
      retireAge: 60,
      retireDate: '2044-07-22',
      labor25YearDate: '2029-07-13',
      company25YearDate: '2033-05-01',
      highestAvgSalary: 45800,
      estimatedLaborMonthly: 22731,
      pensionAccountBalance: 0,
      estimatedPensionMonthly: 0,
      lastUpdated: latest.date || '2026-12-11',
      bliPortalUrl: 'https://edesk.bli.gov.tw/me/#/home',
      ...(raw.pension || {}),
    },
    ctbcVip: raw.ctbcVip || null,
    dividendCalendar: raw.dividendCalendar || { exEvents: [], payEvents: [], pendingTotal: 0 },
    futureExpenses: raw.futureExpenses || null,
    loanSchedule: raw.loanSchedule || null,
    dcaReserve: (() => {
      const dr = raw.dcaReserve;
      if (!dr) return null;
      const cathayAccs = (dr.accounts || []).filter((a) => String(a.name || '').includes('國泰'));
      const accounts = cathayAccs.length > 0
        ? cathayAccs.map((a) => ({ ...a, name: '國泰世華銀行' }))
        : dr.accounts || [];
      const totalReserve = accounts.reduce((s, a) => s + (a.balance || 0), 0);
      const monthlyBudget = dr.monthlyBudget || 0;
      const monthsCovered = monthlyBudget > 0 ? +(totalReserve / monthlyBudget).toFixed(1) : 0;
      return { ...dr, accounts, totalReserve, monthsCovered };
    })(),
    ledger: raw.ledger || null,
    ledgers: raw.ledgers || (raw.ledger ? { [raw.ledger.account?.id || 'ctbc']: raw.ledger } : null),
    ledgerSummaries: raw.ledgerSummaries || {},
    ledgerAccounts: raw.ledgerAccounts || (raw.ledger?.accounts) || [],
    managedFunds: raw.managedFunds || null,
    cathayManaged: raw.cathayManaged || null,
    tisa: raw.tisa || null,
    pledge: raw.pledge || null,
    bills: raw.bills || null,
    cardGoal: raw.cardGoal || null,
    upcomingLedgerEvents: raw.upcomingLedgerEvents || [],
    events: raw.events || [],
    history: raw.history || [],
  };
}

export default function App() {
  const [authToken, setAuthToken] = useState(() => {
    if (isGasEnv()) return 'GAS_EMBEDDED';
    return localStorage.getItem('finhub_auth_token') || '';
  });
  const [data, setData] = useState(() => {
    try {
      if (!isGasEnv() && !localStorage.getItem('finhub_auth_token')) return null;
      const cached = localStorage.getItem('finhub_cached_data');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [ledgerFocusId, setLedgerFocusId] = useState(null);
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('finhub_theme');
    return !saved || saved === 'dark' ? 'obsidian' : saved;
  });
  const [unit, setUnit] = useState(() => localStorage.getItem('finhub_unit') || 'wan');
  const [privacy, setPrivacy] = useState(false);
  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem('finhub_gas_url') || DEFAULT_GAS_URL);
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [showStressModal, setShowStressModal] = useState(false);
  const [showDeltaModal, setShowDeltaModal] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const alertsContainerRef = useRef(null);
  const alertsPanelRef = useRef(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const inboxFileRef = useRef(null);
  const [inboxUploading, setInboxUploading] = useState('');
  const [inboxToast, setInboxToast] = useState(null);
  const [tgSending, setTgSending] = useState(false);

  const handleSendTgAlerts = async () => {
    if (tgSending) return;
    setTgSending(true);
    try {
      const json = await gasPost(apiUrl, authToken, { action: 'telegram_send_daily_alerts' });
      if (json && json.ok) {
        setInboxToast({ type: 'ok', msg: '已將今日智慧監控提醒推播至 Telegram！' });
      } else {
        setInboxToast({ type: 'err', msg: `TG 推播失敗：${json?.error || '未知錯誤'}` });
      }
    } catch (err) {
      setInboxToast({ type: 'err', msg: `TG 推播失敗：${err?.message || String(err)}` });
    } finally {
      setTgSending(false);
      setTimeout(() => setInboxToast(null), 4500);
    }
  };

  const handleInboxUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    let okCount = 0;
    let lastErr = '';
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setInboxUploading(`${i + 1}/${files.length}`);
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || '');
            const idx = str.indexOf(',');
            resolve(idx >= 0 ? str.slice(idx + 1) : str);
          };
          reader.onerror = () => reject(new Error('讀取檔案失敗'));
          reader.readAsDataURL(f);
        });
        const json = await gasPost(apiUrl, authToken, {
          action: 'drive_upload_inbox',
          fileName: f.name,
          mimeType: f.type || 'image/png',
          base64,
        });
        if (json && json.ok) okCount++;
        else lastErr = json?.error || '上傳失敗';
      } catch (err) {
        lastErr = err?.message || String(err);
      }
    }
    setInboxUploading('');
    if (okCount > 0) {
      setInboxToast({
        type: 'ok',
        msg: `已上傳 ${okCount} 個檔案至「1-收件匣」${lastErr ? `（部分失敗：${lastErr}）` : ''}`,
      });
    } else {
      setInboxToast({ type: 'err', msg: `上傳失敗：${lastErr || '請確認 GAS 已授權 Drive 權限'}` });
    }
    setTimeout(() => setInboxToast(null), 5000);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('finhub_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('finhub_unit', unit);
  }, [unit]);

  // Close Smart Alerts popover on outside click / Escape, and block wheel scroll chaining to background page
  useEffect(() => {
    if (!showAlerts) return;
    const onPointerDown = (e) => {
      if (alertsContainerRef.current && !alertsContainerRef.current.contains(e.target)) {
        setShowAlerts(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowAlerts(false);
    };
    const panel = alertsPanelRef.current;
    const onWheel = (e) => {
      if (!panel) return;
      let el = e.target;
      while (el && el !== panel.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1) {
          const atTop = el.scrollTop <= 0 && e.deltaY < 0;
          const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && e.deltaY > 0;
          if (!atTop && !atBottom) return;
        }
        el = el.parentElement;
      }
      e.preventDefault();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    if (panel) panel.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      if (panel) panel.removeEventListener('wheel', onWheel);
    };
  }, [showAlerts]);

  // Lock background page scroll & allow Esc close whenever a fullscreen modal is open
  useEffect(() => {
    if (!showStressModal && !showDeltaModal) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowStressModal(false);
        setShowDeltaModal(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showStressModal, showDeltaModal]);

  const loadData = async (tokenToUse = authToken, customUrl = apiUrl, forceSync = false) => {
    if (!tokenToUse) return false;
    setSyncing(true);
    setAuthError('');
    try {
      const json = await gasGet(customUrl, tokenToUse, forceSync ? { action: 'sync' } : {});

      if (json && json.error === 'Unauthorized') {
        localStorage.removeItem('finhub_auth_token');
        localStorage.removeItem('finhub_cached_data');
        setAuthToken('');
        setData(null);
        setAuthError('密碼錯誤，請重新輸入');
        return false;
      }

      if (json && json.latest && json.history) {
        const normalized = normalizePayload(json);
        localStorage.setItem('finhub_auth_token', tokenToUse);
        try { localStorage.setItem('finhub_cached_data', JSON.stringify(normalized)); } catch {}
        setAuthToken(tokenToUse);
        setData(normalized);
        return true;
      }
      setAuthError('雲端資料格式異常，請確認 GAS 已發布最新正式版');
      return false;
    } catch (err) {
      console.error('Failed to sync from GAS:', err);
      setAuthError('無法連線至雲端資料庫，請稍後再試或檢查網路');
      return false;
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (authToken) {
      // If we already have cached data on this unlocked device, open immediately (0ms) and refresh silently!
      if (!data) setLoading(true);
      loadData(authToken, apiUrl, false);
    }
  }, []);

  const handleUnlock = async (e) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) {
      setAuthError('請輸入密碼');
      return;
    }
    setLoading(true);
    const ok = await loadData(cleaned, apiUrl, false);
    if (ok) setPinInput('');
  };

  const handleLock = () => {
    localStorage.removeItem('finhub_auth_token');
    localStorage.removeItem('finhub_cached_data');
    setAuthToken('');
    setData(null);
    setPinInput('');
    setAuthError('');
  };

  const handleSaveApiUrl = (url) => {
    const nextUrl = url || DEFAULT_GAS_URL;
    setApiUrl(nextUrl);
    localStorage.setItem('finhub_gas_url', nextUrl);
    if (authToken) loadData(authToken, nextUrl, false);
  };

  // Next 4 days (Today + next 3 days) all-account upcoming cashflow items for Smart Alerts Bell
  const next4DaysCashflow = useMemo(() => {
    if (!data) return { items: [], totalIn: 0, totalOut: 0 };
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const pad2 = (n) => String(n).padStart(2, '0');
    const toIso = (dt) => `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    const startIso = toIso(todayMid);
    const endIso = toIso(new Date(todayMid.getTime() + 3 * 86400000));
    const INTERNAL_RE = /^(中國信託|群益證券|群益一戶通|國泰世華|LINE\s*BANK|台新\s*Richart|Richart|RICHAT|永豐大戶|台北富邦|聯邦銀行|日盛銀行|台新銀行|台灣銀行|彰化銀行|中華郵局|中華郵政|口袋帳戶|元大證金)$/i;

    const items = [];
    const seenWithdraws = [];
    const seenDeposits = new Set();

    (data.upcomingLedgerEvents || []).forEach((ev) => {
      const iso = String(ev.date || '').slice(0, 10);
      if (!iso || iso < startIso || iso > endIso || !(ev.amount > 0)) return;
      const title = String(ev.title || '').trim();
      if (INTERNAL_RE.test(title)) return;
      const amt = Math.round(ev.amount);
      items.push({
        date: iso,
        accountId: ev.accountId || '',
        accountName: ev.accountName || '',
        title,
        type: ev.type === 'deposit' ? 'deposit' : 'withdraw',
        amount: amt,
        reserved: typeof ev.reserved === 'boolean' ? ev.reserved : iso > startIso,
      });
      if (ev.type === 'deposit') {
        seenDeposits.add(`${iso}:${amt}`);
        const cm = title.match(/\b(00\d{2,4}[A-Z]?|\d{4})\b/);
        if (cm) seenDeposits.add(`${iso}:code:${cm[1]}`);
      } else {
        seenWithdraws.push({ ms: new Date(`${iso}T00:00:00`).getTime(), amt, title: title.replace(/\s+/g, '') });
      }
    });

    (data.dividendCalendar?.payEvents || []).forEach((ev) => {
      const iso = String(ev.date || '').slice(0, 10);
      if (!iso || iso < startIso || iso > endIso || !(ev.amount > 0)) return;
      const amt = Math.round(ev.amount);
      const code = String(ev.code || '').trim();
      if (seenDeposits.has(`${iso}:${amt}`) || (code && seenDeposits.has(`${iso}:code:${code}`))) return;
      items.push({
        date: iso,
        accountName: '配息入帳',
        title: `${code} ${ev.name || ''}`.trim(),
        type: 'deposit',
        amount: amt,
      });
    });

    (data.bills?.items || []).forEach((b) => {
      const iso = String(b.payDate || b.dueDate || '').slice(0, 10);
      if (!iso || iso < startIso || iso > endIso || !(b.amount > 0)) return;
      const amt = Math.round(b.amount);
      const bMs = new Date(`${iso}T00:00:00`).getTime();
      const bTitle = String(b.title || '').replace(/\s+/g, '');
      const dup = seenWithdraws.some(
        (w) =>
          Math.abs(w.ms - bMs) <= 7 * 86400000 &&
          (w.amt === amt || (bTitle && w.title && (w.title.includes(bTitle) || bTitle.includes(w.title))))
      );
      if (dup) return;
      items.push({
        date: iso,
        accountName: '帳單待繳',
        title: b.title,
        type: 'withdraw',
        amount: amt,
      });
    });

    items.sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'withdraw' ? -1 : 1));

    // Calculate running post-transaction account balance for each item
    const nameToId = {};
    (data.ledgerAccounts || []).forEach((a) => {
      if (a.name && a.id) nameToId[a.name] = a.id;
    });
    const runningBal = {};
    Object.keys(data.ledgerSummaries || {}).forEach((k) => {
      const v = Number(data.ledgerSummaries[k]);
      if (Number.isFinite(v)) runningBal[k] = Math.round(v);
    });
    items.forEach((it) => {
      const accId = it.accountId || nameToId[it.accountName] || '';
      if (accId && Object.prototype.hasOwnProperty.call(runningBal, accId)) {
        if (it.reserved) {
          runningBal[accId] += it.type === 'deposit' ? it.amount : -it.amount;
        }
        it.afterBalance = runningBal[accId];
      } else {
        it.afterBalance = null;
      }
    });

    const totalIn = items.filter((i) => i.type === 'deposit').reduce((s, i) => s + i.amount, 0);
    const totalOut = items.filter((i) => i.type === 'withdraw').reduce((s, i) => s + i.amount, 0);
    return { items, totalIn, totalOut };
  }, [data]);

  // Upcoming ex-dividend & dividend payout events (next 14 days + 3-day urgent subset) for Smart Alerts Bell
  const upcomingDividends = useMemo(() => {
    if (!data?.dividendCalendar) {
      return { items: [], exCount: 0, exTotal: 0, payCount: 0, payTotal: 0, urgent3d: [], nextBeyond: null };
    }
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const pad2 = (n) => String(n).padStart(2, '0');
    const toIso = (dt) => `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    const startIso = toIso(todayMid);
    const end14Iso = toIso(new Date(todayMid.getTime() + 14 * 86400000));
    const end3Iso = toIso(new Date(todayMid.getTime() + 3 * 86400000));

    const allFuture = [];
    (data.dividendCalendar.exEvents || []).forEach((ev) => {
      const iso = String(ev.date || '').slice(0, 10);
      if (!iso || iso < startIso || !(ev.amount > 0)) return;
      allFuture.push({
        kind: 'ex',
        date: iso,
        code: String(ev.code || '').trim(),
        name: String(ev.name || '').trim(),
        amount: Math.round(ev.amount),
        daysLeft: Math.round((new Date(`${iso}T00:00:00`).getTime() - todayMid.getTime()) / 86400000),
      });
    });
    (data.dividendCalendar.payEvents || []).forEach((ev) => {
      const iso = String(ev.date || '').slice(0, 10);
      if (!iso || iso < startIso || !(ev.amount > 0)) return;
      allFuture.push({
        kind: 'pay',
        date: iso,
        code: String(ev.code || '').trim(),
        name: String(ev.name || '').trim(),
        amount: Math.round(ev.amount),
        daysLeft: Math.round((new Date(`${iso}T00:00:00`).getTime() - todayMid.getTime()) / 86400000),
      });
    });

    allFuture.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'ex' ? -1 : 1) || b.amount - a.amount);
    const items = allFuture.filter((x) => x.date <= end14Iso);
    const urgent3d = items.filter((x) => x.date <= end3Iso);
    const nextBeyond = items.length === 0 ? allFuture[0] || null : null;

    const exItems = items.filter((x) => x.kind === 'ex');
    const payItems = items.filter((x) => x.kind === 'pay');
    return {
      items,
      exCount: exItems.length,
      exTotal: exItems.reduce((s, x) => s + x.amount, 0),
      payCount: payItems.length,
      payTotal: payItems.reduce((s, x) => s + x.amount, 0),
      urgent3d,
      nextBeyond,
    };
  }, [data]);

  // Smart dynamic alerts
  const alerts = useMemo(() => {
    if (!data) return [];
    const list = [];
    const today = new Date();
    const penDays = daysBetween(data.pension.lastUpdated, today);
    if (penDays >= 90) {
      list.push({
        id: 'pension-stale',
        level: 'warn',
        title: `勞退專戶已 ${penDays} 天未更新`,
        desc: `上次更新 ${data.pension.lastUpdated}，建議至勞保局 e 化服務更新餘額`,
        action: () => {
          setActiveTab('fire');
          setShowAlerts(false);
        },
      });
    }
    const capR = data.latest.capitalMaintenanceRatio || 182.6;
    const yuaR = data.latest.yuantaMaintenanceRatio || 189.78;
    const actualMaint = +(((capR * 4777825) + (yuaR * 4600000)) / (4777825 + 4600000)).toFixed(1);
    if (actualMaint < 190) {
      list.push({
        id: 'ratio-warn',
        level: 'warn',
        title: `整體質押維持率 ${actualMaint}% 接近 180% 警戒線`,
        desc: `群益 ${capR.toFixed(1)}% / 元大 ${yuaR.toFixed(1)}%，點擊開啟大盤點位反推試算`,
        action: () => {
          setShowStressModal(true);
          setShowAlerts(false);
        },
      });
    } else {
      list.push({
        id: 'ratio-ok',
        level: 'info',
        title: `整體質押維持率 ${actualMaint}%（防禦充裕）`,
        desc: `群益 ${capR.toFixed(1)}% / 元大 ${yuaR.toFixed(1)}%，點擊可隨時壓力測試`,
        action: () => {
          setShowStressModal(true);
          setShowAlerts(false);
        },
      });
    }
    if (data.latest.safetyMonths < 6) {
      list.push({
        id: 'cash-low',
        level: 'warn',
        title: `現金安全緩衝偏低 (${data.latest.safetyMonths.toFixed(1)} 個月)`,
        desc: '建議逐步補充現金水位至 6 個月以上固定支出',
        action: () => {
          setActiveTab('cashflow');
          setShowAlerts(false);
        },
      });
    }
    if (data.dcaReserve && data.dcaReserve.monthlyBudget > 0 && data.dcaReserve.monthsCovered < 3) {
      list.push({
        id: 'dca-low',
        level: 'warn',
        title: `定期定額彈藥庫存偏低 (${data.dcaReserve.monthsCovered.toFixed(1)} 個月)`,
        desc: `目前定扣儲備金僅夠支撐不到 3 個月（月扣 ${Math.round(data.dcaReserve.monthlyBudget / 10000 * 10) / 10} 萬），建議適時補水`,
        action: () => {
          setActiveTab('cashflow');
          setShowAlerts(false);
        },
      });
    }
    const unpaidFloorContribs = (data.managedFunds?.contributions || []).filter((c) => !c.floorPaid);
    if (unpaidFloorContribs.length > 0) {
      const unpaidSum = unpaidFloorContribs.reduce((s, c) => s + (c.floorAmount || 0), 0);
      list.push({
        id: 'managed-unpaid',
        level: 'warn',
        title: `代操資金尚有 ${unpaidFloorContribs.length} 筆期中 2% 保底息未發放`,
        desc: `合計待補發 $${unpaidSum.toLocaleString()}，點擊前往「代操管理」核對發放`,
        action: () => {
          setActiveTab('managed');
          setShowAlerts(false);
        },
      });
    }
    if (data.pledge) {
      const capUrgent = (data.pledge.capital?.loans || []).filter((l) => l.needsAction);
      const ytLoanUrgent = (data.pledge.yuanta?.lots || []).filter(
        (l) => l.status === '借款中' && l.daysUntilDue !== null && l.daysUntilDue <= 20 && !l.isHandled
      );
      const ytExtraUrgent = (data.pledge.yuanta?.lots || []).filter(
        (l) => l.status === '額外擔保' && l.daysUntilDue !== null && l.daysUntilDue <= 20 && !l.isHandled
      );
      const totalPledgeUrgent = capUrgent.length + ytLoanUrgent.length + ytExtraUrgent.length;
      if (totalPledgeUrgent > 0) {
        const parts = [];
        if (capUrgent.length > 0) parts.push(`群益 ${capUrgent.length} 筆展延/到期`);
        if (ytLoanUrgent.length > 0) parts.push(`元大 ${ytLoanUrgent.length} 筆 18M 到期`);
        if (ytExtraUrgent.length > 0) parts.push(`元大額外擔保 ${ytExtraUrgent.length} 筆 18M 到期`);
        list.push({
          id: 'pledge-due-20d',
          level: 'warn',
          title: `質押 20 日內有 ${totalPledgeUrgent} 筆到期/重押待處理`,
          desc: `${parts.join('、')}，點擊前往「質押管理」一鍵註記或展延`,
          action: () => {
            setActiveTab('pledge');
            setShowAlerts(false);
          },
        });
      }
    }
    if (data.bills && Array.isArray(data.bills.items)) {
      const manualSoon = data.bills.items.filter((b) => !b.isAutoDebit && b.daysLeft >= 0 && b.daysLeft <= 14);
      const checkBill = data.bills.items.filter((b) => b.shouldCheckBill);
      if (manualSoon.length > 0 || checkBill.length > 0) {
        const parts = [];
        if (manualSoon.length > 0) {
          const names = manualSoon.slice(0, 2).map((b) => b.title).join('、');
          parts.push(`${manualSoon.length} 筆手動繳費將到期（${names}${manualSoon.length > 2 ? '…' : ''}）`);
        }
        if (checkBill.length > 0) parts.push(`${checkBill.length} 筆應出帳待確認`);
        list.push({
          id: 'bills-due-soon',
          level: 'warn',
          title: `帳單提醒：${parts.join('、')}`,
          desc: '點擊前往「帳單待繳」查看明細與繳費管道',
          action: () => {
            setActiveTab('bills');
            setShowAlerts(false);
          },
        });
      }
    }
    const overdrafts = detectOverdrafts(data.ledgers, 7);
    overdrafts.forEach((od) => {
      list.unshift({
        id: `overdraft-${od.accountId}`,
        level: 'warn',
        title: `⚠️ ${od.accountName} 7 日內餘額將翻負 (${fmtMoney(od.minBalance, { unit: 'full', privacy })})`,
        desc: `預計 ${od.firstNegDate}「${od.firstNegTitle}」扣款後不足 $${od.shortfall.toLocaleString()}，請提前調度資金`,
        action: () => {
          setLedgerFocusId(od.accountId);
          setActiveTab('ledger');
          setShowAlerts(false);
        },
      });
    });
    if (upcomingDividends.urgent3d.length > 0) {
      const preview = upcomingDividends.urgent3d
        .slice(0, 3)
        .map((x) => `${x.date.slice(5)} ${x.code} ${x.kind === 'ex' ? '除息' : '配息'} ${fmtMoney(x.amount, { unit: 'full', privacy })}`)
        .join('、');
      list.push({
        id: 'dividends-3d',
        level: 'info',
        title: `近期除息／配息（3 日內 ${upcomingDividends.urgent3d.length} 筆）`,
        desc: `${preview}${upcomingDividends.urgent3d.length > 3 ? '…' : ''}`,
        action: () => {
          setActiveTab('calendar');
          setShowAlerts(false);
        },
      });
    }
    const upcoming = (data.events || []).find((ev) => {
      const d = daysBetween(today, ev.date);
      return d >= 0 && d <= 365;
    });
    if (upcoming) {
      const d = daysBetween(today, upcoming.date);
      list.push({
        id: 'upcoming-event',
        level: 'info',
        title: `即將到來：${upcoming.title}`,
        desc: `${upcoming.date}（倒數 ${d} 天）`,
        action: () => {
          setActiveTab('fire');
          setShowAlerts(false);
        },
      });
    }
    return list;
  }, [data, upcomingDividends, privacy]);

  // Passcode Lock Screen (Zero static personal data loaded before auth)
  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div
          className="w-full max-w-sm rounded-2xl p-6 border shadow-2xl"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
        >
          <div className="flex flex-col items-center text-center mb-6">
            <div className="mb-3">
              <FinHubLogo size={56} showText={false} />
            </div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-lg font-extrabold tracking-tight">FinHub</h1>
              <span
                className="text-[10px] font-extrabold tracking-widest px-1.5 py-0.5 rounded border"
                style={{
                  background: 'linear-gradient(135deg, rgba(37,99,235,0.22), rgba(214,185,140,0.2))',
                  borderColor: 'rgba(214,185,140,0.45)',
                  color: '#e8d5b7',
                }}
              >
                PRO
              </span>
            </div>
            <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              個人財務戰情中樞・請輸入密碼解鎖雲端資料
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="輸入存取密碼..."
              disabled={loading || syncing}
              className="w-full px-4 py-3 rounded-xl text-center text-base tracking-[0.35em] num-mono outline-none border"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: authError ? 'var(--up)' : 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />

            {authError && (
              <div className="text-xs text-center font-semibold" style={{ color: 'var(--up)' }}>
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || syncing}
              className="w-full py-3 rounded-xl text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-60"
              style={{ background: 'var(--accent)' }}
            >
              {loading || syncing ? '驗證並同步雲端資料中...' : '解鎖進入'}
            </button>
          </form>

          <p className="text-[11px] text-center mt-4" style={{ color: 'var(--text-muted)' }}>
            本裝置驗證成功後將自動記住，可隨時一鍵重新鎖定
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* Left Sidebar (Desktop) */}
      <aside
        className="hidden md:flex flex-col w-56 shrink-0 border-r p-4 justify-between sticky top-0 h-screen"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <div className="px-1.5 mb-7">
            <FinHubLogo size={38} showText />
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition"
                  style={{
                    background: active ? 'var(--accent)' : 'transparent',
                    color: active ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom quick stress test & status */}
        <div className="space-y-3">
          <button
            onClick={() => setShowStressModal(true)}
            className="w-full rounded-xl p-3 text-left border transition hover:opacity-95"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--border-strong)' }}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent)' }}>
              <ShieldAlert className="w-4 h-4" />
              大盤反推壓力測試
            </div>
            <div className="text-[10px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              推估 180% / 167% / 140% 點位
            </div>
          </button>

          <div className="px-2 pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
            <span className="flex items-center gap-1.5 num-mono" title={`完整同步時間：${data.meta.lastSynced}`}>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              {data.meta.lastSynced ? data.meta.lastSynced.slice(5, 16) : data.meta.dataDate}
            </span>
            <button onClick={() => loadData(authToken, apiUrl, true)} className="hover:opacity-80" style={{ color: 'var(--text-secondary)' }} title="立即觸發中樞試算表完整同步">
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div className="fixed inset-0 z-50 bg-black/80 md:hidden" onClick={() => setMobileMenu(false)}>
          <div
            className="w-60 h-full px-4 pb-6 flex flex-col justify-between"
            style={{ background: 'var(--bg-sidebar)', paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between mb-6">
                <FinHubLogo size={32} showText />
                <button onClick={() => setMobileMenu(false)}><X className="w-5 h-5" /></button>
              </div>
              <nav className="space-y-1.5">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold"
                      style={{
                        background: active ? 'var(--accent)' : 'transparent',
                        color: active ? '#fff' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={() => {
                setMobileMenu(false);
                handleLock();
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Lock className="w-3.5 h-3.5" /> 鎖定登出
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Global Header Bar */}
        <header
          className="sticky top-0 z-30 border-b px-4 md:px-6 pb-3 flex items-center justify-between gap-3"
          style={{
            background: 'var(--bg-app)',
            borderColor: 'var(--border-subtle)',
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button className="md:hidden p-1.5 rounded-lg" onClick={() => setMobileMenu(true)}>
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base font-extrabold tracking-tight truncate">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </h1>
              <div className="text-[11px] num-mono hidden sm:block" style={{ color: 'var(--text-muted)' }}>
                淨資產 {fmtMoney(data.latest.netWorth, { unit, privacy })} ｜ 基準日 {data.meta.dataDate}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {/* Theme Swatches */}
            <div className="flex items-center gap-1 p-1 rounded-xl border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  title={t.label}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition"
                  style={{
                    background: theme === t.id ? 'var(--bg-sidebar)' : 'transparent',
                    color: theme === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.swatch }} />
                  <span className="hidden lg:inline">{t.label}</span>
                </button>
              ))}
            </div>

            {/* 1-Click Upload Image to Coupon Inbox (Google Drive 1-收件匣) */}
            <input
              ref={inboxFileRef}
              type="file"
              accept="image/*,.pdf"
              multiple
              className="hidden"
              onChange={handleInboxUpload}
            />
            <button
              onClick={() => inboxFileRef.current?.click()}
              disabled={Boolean(inboxUploading)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 hover:opacity-90"
              style={{
                background: inboxUploading ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                borderColor: inboxUploading ? 'var(--border-strong)' : 'var(--border-subtle)',
                color: inboxUploading ? 'var(--accent)' : 'var(--text-primary)',
              }}
              title="點擊直接選取圖片或票券截圖，自動上傳至 Google Drive「1-收件匣」"
            >
              {inboxUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{inboxUploading ? `上傳 ${inboxUploading}` : '上傳收件匣'}</span>
            </button>

            {/* Unit Toggle */}
            <button
              onClick={() => setUnit((u) => (u === 'wan' ? 'full' : 'wan'))}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              title="切換金額顯示單位"
            >
              {unit === 'wan' ? '萬' : '元'}
            </button>

            {/* Privacy Toggle */}
            <button
              onClick={() => setPrivacy((p) => !p)}
              className="p-2 rounded-xl border transition"
              style={{
                background: privacy ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                borderColor: privacy ? 'var(--border-strong)' : 'var(--border-subtle)',
                color: privacy ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title={privacy ? '顯示金額' : '隱藏金額 (隱私模式)'}
            >
              {privacy ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            {/* Quick Lock Button */}
            <button
              onClick={handleLock}
              className="p-2 rounded-xl border transition"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              title="立即鎖定畫面"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Smart Alerts Bell */}
            <div ref={alertsContainerRef} className="relative">
              <button
                onClick={() => setShowAlerts((s) => !s)}
                className="p-2 rounded-xl border relative transition"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                title="智慧提醒"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                    style={{ background: 'var(--up)' }}
                  >
                    {alerts.length}
                  </span>
                )}
              </button>

              {showAlerts && (
                <div
                  ref={alertsPanelRef}
                  className="absolute right-0 mt-2 w-96 max-w-[92vw] max-h-[80vh] overflow-y-auto overscroll-contain rounded-2xl p-3 border shadow-2xl z-50 space-y-2"
                  style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex items-center justify-between px-1 pb-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span className="text-xs font-bold">智慧監控提醒 ({alerts.length})</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleSendTgAlerts}
                        disabled={tgSending}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-lg border transition hover:opacity-90"
                        style={{
                          background: 'rgba(56, 189, 248, 0.14)',
                          borderColor: 'rgba(56, 189, 248, 0.45)',
                          color: '#38bdf8',
                        }}
                        title="立即將今日智慧監控提醒推播至 Telegram（每日 07:30 也會自動發送）"
                      >
                        {tgSending ? '傳送中…' : '✈️ 推播 TG'}
                      </button>
                      <button onClick={() => setShowAlerts(false)} className="text-xs" style={{ color: 'var(--text-muted)' }}>關閉</button>
                    </div>
                  </div>

                  {/* Next 4 Days (Today + 3 Days) All-Account Cashflow Summary */}
                  <div
                    className="rounded-xl p-2.5 border space-y-1.5"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold" style={{ color: 'var(--accent)' }}>
                        📅 今起 4 日全帳戶待收付 ({next4DaysCashflow.items.length} 筆)
                      </span>
                      <button
                        onClick={() => {
                          setActiveTab('cashflow');
                          setShowAlerts(false);
                        }}
                        className="text-[10px] font-semibold hover:underline"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        看 30 日預報 →
                      </button>
                    </div>
                    {next4DaysCashflow.items.length === 0 ? (
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        今起 4 日內無待收付項目
                      </div>
                    ) : (
                      <>
                        <div className="text-[11px] num-mono flex items-center gap-3" style={{ color: 'var(--text-secondary)' }}>
                          <span>入帳 <b style={{ color: 'var(--up)' }}>+{fmtMoney(next4DaysCashflow.totalIn, { unit: 'full', privacy })}</b></span>
                          <span>支出 <b style={{ color: 'var(--down)' }}>-{fmtMoney(next4DaysCashflow.totalOut, { unit: 'full', privacy })}</b></span>
                        </div>
                        <div className="space-y-1.5 pt-1 border-t max-h-48 overflow-y-auto overscroll-contain" style={{ borderColor: 'var(--border-subtle)' }}>
                          {next4DaysCashflow.items.map((it, idx) => (
                            <div key={idx} className="flex items-start justify-between gap-2 text-[11px]">
                              <div className="min-w-0 truncate pt-0.5">
                                <span className="num-mono font-semibold mr-1.5" style={{ color: 'var(--text-muted)' }}>
                                  {it.date.slice(5)}
                                </span>
                                <span className="mr-1 px-1 py-0.5 rounded text-[10px]" style={{ background: 'var(--bg-sidebar)', color: 'var(--text-secondary)' }}>
                                  {it.accountName}
                                </span>
                                <span style={{ color: 'var(--text-primary)' }}>{it.title}</span>
                              </div>
                              <div className="text-right shrink-0 leading-tight">
                                <div
                                  className="num-mono font-bold"
                                  style={{ color: it.type === 'deposit' ? 'var(--up)' : 'var(--down)' }}
                                >
                                  {it.type === 'deposit' ? '+' : '-'}{fmtMoney(it.amount, { unit: 'full', privacy })}
                                </div>
                                {it.afterBalance !== null && it.afterBalance !== undefined && (
                                  <div
                                    className="num-mono text-[10px]"
                                    style={{
                                      color: it.afterBalance < 0 ? '#f87171' : 'var(--text-muted)',
                                      fontWeight: it.afterBalance < 0 ? 700 : 400,
                                    }}
                                  >
                                    {it.afterBalance < 0 ? '⚠️ ' : ''}餘 {fmtMoney(it.afterBalance, { unit: 'full', privacy })}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                  {/* Upcoming Ex-Dividend & Dividend Payouts (Next 14 Days) */}
                  <div
                    className="rounded-xl p-2.5 border space-y-1.5"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold" style={{ color: '#d4af6a' }}>
                        💰 近期除息與配息（未來 14 日・{upcomingDividends.items.length} 筆）
                      </span>
                      <button
                        onClick={() => {
                          setActiveTab('calendar');
                          setShowAlerts(false);
                        }}
                        className="text-[10px] font-semibold hover:underline"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        看除息日曆 →
                      </button>
                    </div>
                    {upcomingDividends.items.length === 0 ? (
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        未來 14 日內無除息或配息預告
                        {upcomingDividends.nextBeyond && (
                          <span className="block mt-0.5 num-mono" style={{ color: 'var(--text-secondary)' }}>
                            下一筆：{upcomingDividends.nextBeyond.date.slice(5)}{' '}
                            {upcomingDividends.nextBeyond.code}{' '}
                            {upcomingDividends.nextBeyond.kind === 'ex' ? '除息' : '配息'}{' '}
                            {fmtMoney(upcomingDividends.nextBeyond.amount, { unit: 'full', privacy })}
                          </span>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="text-[11px] num-mono flex flex-wrap items-center gap-3" style={{ color: 'var(--text-secondary)' }}>
                          {upcomingDividends.exCount > 0 && (
                            <span>
                              除息 {upcomingDividends.exCount} 筆{' '}
                              <b style={{ color: '#38bdf8' }}>{fmtMoney(upcomingDividends.exTotal, { unit: 'full', privacy })}</b>
                            </span>
                          )}
                          {upcomingDividends.payCount > 0 && (
                            <span>
                              配息 {upcomingDividends.payCount} 筆{' '}
                              <b style={{ color: 'var(--up)' }}>+{fmtMoney(upcomingDividends.payTotal, { unit: 'full', privacy })}</b>
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 pt-1 border-t max-h-40 overflow-y-auto overscroll-contain" style={{ borderColor: 'var(--border-subtle)' }}>
                          {upcomingDividends.items.map((it, idx) => (
                            <div key={`${it.kind}-${it.date}-${it.code}-${idx}`} className="flex items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0 truncate flex items-center gap-1">
                                <span className="num-mono font-semibold shrink-0" style={{ color: it.daysLeft <= 1 ? 'var(--warn)' : 'var(--text-muted)' }}>
                                  {it.daysLeft === 0 ? '今日' : it.daysLeft === 1 ? '明日' : it.date.slice(5)}
                                </span>
                                <span
                                  className="px-1 py-0.5 rounded text-[10px] font-bold shrink-0"
                                  style={{
                                    background: it.kind === 'ex' ? 'rgba(56, 189, 248, 0.16)' : 'var(--up-bg)',
                                    color: it.kind === 'ex' ? '#38bdf8' : 'var(--up)',
                                  }}
                                >
                                  {it.kind === 'ex' ? '除息' : '配息'}
                                </span>
                                <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                                  <span className="num-mono font-semibold mr-1">{it.code}</span>
                                  {it.name}
                                </span>
                              </div>
                              <span
                                className="num-mono font-bold shrink-0"
                                style={{ color: it.kind === 'ex' ? '#38bdf8' : 'var(--up)' }}
                              >
                                {it.kind === 'pay' ? '+' : ''}{fmtMoney(it.amount, { unit: 'full', privacy })}
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                  {alerts.map((a) => (
                    <button
                      key={a.id}
                      onClick={a.action}
                      className="w-full text-left rounded-xl p-2.5 text-xs transition hover:opacity-90"
                      style={{ background: a.level === 'warn' ? 'var(--warn-bg)' : 'var(--bg-elevated)' }}
                    >
                      <div className="font-bold" style={{ color: a.level === 'warn' ? 'var(--warn)' : 'var(--text-primary)' }}>
                        {a.title}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {a.desc}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active View Content */}
        <main className="p-4 md:p-6 w-full flex-1">
          {activeTab === 'overview' && (
            <OverviewView
              data={data}
              unit={unit}
              privacy={privacy}
              alerts={alerts}
              onOpenStressTest={() => setShowStressModal(true)}
              onOpenDeltaModal={() => setShowDeltaModal(true)}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'portfolio' && <PortfolioView data={data} unit={unit} privacy={privacy} />}
          {activeTab === 'cashflow' && <CashflowView data={data} unit={unit} privacy={privacy} />}
          {activeTab === 'pledge' && (
            <PledgeView
              data={data}
              unit={unit}
              privacy={privacy}
              apiUrl={apiUrl}
              authToken={authToken}
              syncing={syncing}
              onRefresh={() => loadData(authToken, apiUrl, false)}
              onPledgeUpdated={(nextPledge, nextSec) =>
                setData((prev) => {
                  if (!prev) return prev;
                  const nextLatest = nextSec
                    ? {
                        ...prev.latest,
                        maintenanceRatio: nextSec.totalMaint || prev.latest.maintenanceRatio,
                        capitalMaintenanceRatio: nextSec.capitalMaint || prev.latest.capitalMaintenanceRatio,
                        yuantaMaintenanceRatio: nextSec.yuantaMaint || prev.latest.yuantaMaintenanceRatio,
                      }
                    : prev.latest;
                  return { ...prev, pledge: nextPledge || prev.pledge, latest: nextLatest };
                })
              }
            />
          )}
          {activeTab === 'ledger' && (
            <LedgerView
              data={data}
              unit={unit}
              privacy={privacy}
              apiUrl={apiUrl}
              authToken={authToken}
              focusAccountId={ledgerFocusId}
              onClearFocus={() => setLedgerFocusId(null)}
              onLedgerUpdated={(accountId, nextLedger, nextSummaries) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        ledger: accountId === 'ctbc' ? nextLedger : prev.ledger,
                        ledgers: { ...(prev.ledgers || {}), [accountId]: nextLedger },
                        ledgerSummaries: nextSummaries ? { ...(prev.ledgerSummaries || {}), ...nextSummaries } : prev.ledgerSummaries,
                      }
                    : prev
                )
              }
            />
          )}
          {activeTab === 'bills' && (
            <BillsView
              data={data}
              unit={unit}
              privacy={privacy}
              apiUrl={apiUrl}
              authToken={authToken}
              syncing={syncing}
              onRefresh={() => loadData(authToken, apiUrl, false)}
              onCardGoalUpdated={(nextCardGoal) =>
                setData((prev) => (prev ? { ...prev, cardGoal: nextCardGoal } : prev))
              }
            />
          )}
          {activeTab === 'managed' && (
            <ManagedFundsView
              data={data}
              unit={unit}
              privacy={privacy}
              apiUrl={apiUrl}
              authToken={authToken}
              onCathayUpdated={(nextCathay) =>
                setData((prev) => (prev ? { ...prev, cathayManaged: nextCathay } : prev))
              }
              onManagedUpdated={(nextManaged, nextUpcoming) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        managedFunds: nextManaged,
                        upcomingLedgerEvents: nextUpcoming || prev.upcomingLedgerEvents,
                      }
                    : prev
                )
              }
            />
          )}
          {activeTab === 'tisa' && (
            <TisaView
              data={data}
              unit={unit}
              privacy={privacy}
              apiUrl={apiUrl}
              authToken={authToken}
              syncing={syncing}
              onRefresh={() => loadData(authToken, apiUrl, false)}
              onTisaUpdated={(nextTisa, nextVip, nextCtbcLedger) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        tisa: nextTisa || prev.tisa,
                        ctbcVip: nextVip || prev.ctbcVip,
                        ledger: nextCtbcLedger || prev.ledger,
                        ledgers: nextCtbcLedger
                          ? { ...(prev.ledgers || {}), ctbc: nextCtbcLedger }
                          : prev.ledgers,
                      }
                    : prev
                )
              }
            />
          )}
          {activeTab === 'calendar' && <DividendCalendarView data={data} unit={unit} privacy={privacy} />}
          {activeTab === 'fire' && <FireView data={data} unit={unit} privacy={privacy} />}
          {activeTab === 'settings' && (
            <SettingsView
              data={data}
              apiUrl={apiUrl}
              onSaveApiUrl={handleSaveApiUrl}
              onSyncNow={() => loadData(authToken, apiUrl, true)}
              syncing={syncing}
              onLock={handleLock}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {inboxToast && (
        <div
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border flex items-center gap-2.5"
          style={{
            background: inboxToast.type === 'err' ? '#7f1d1d' : '#064e3b',
            borderColor: inboxToast.type === 'err' ? '#ef4444' : '#10b981',
            color: '#fff',
          }}
        >
          {inboxToast.type === 'err' ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{inboxToast.msg}</span>
        </div>
      )}
      <StressTestModal
        open={showStressModal}
        onClose={() => setShowStressModal(false)}
        latest={data.latest}
        taiexMeta={data.meta.taiex}
        unit={unit}
        privacy={privacy}
      />
      <DeltaAttributionModal
        open={showDeltaModal}
        onClose={() => setShowDeltaModal(false)}
        latest={data.latest}
        previous={data.previous}
        delta={data.dailyDelta}
        unit={unit}
        privacy={privacy}
      />
    </div>
  );
}
