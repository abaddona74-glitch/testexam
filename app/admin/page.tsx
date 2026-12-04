'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import JsonImageUploader from '@/components/JsonImageUploader';
import dynamic from 'next/dynamic';

let _leafletPreloaded = false;
// Preload Leaflet in advance (not waiting for map tab to open)
if (typeof window !== 'undefined' && !_leafletPreloaded) {
  _leafletPreloaded = true;
  import('leaflet').catch(() => {});
}
const DynamicUserMap = dynamic(() => import('@/components/user-map'), { ssr: false, loading: () => <div className="flex items-center justify-center h-[400px] bg-gray-100 dark:bg-gray-800 rounded-xl"><p className="text-gray-400">🗺️ Map yuklanmoqda...</p></div> });

const ADMIN_CSRF_KEY = 'admin_csrf_token';
const TABS = [
  { id: 'overview', label: '📊 Overview', icon: '📊' },
  { id: 'live', label: '👥 Live Monitor', icon: '👥' },
  { id: 'logs', label: '📋 Logs', icon: '📋' },
  { id: 'security', label: '🛡️ Security', icon: '🛡️' },
  { id: 'ai', label: '🤖 AI Requests', icon: '🤖' },
  { id: 'content', label: '📝 Content', icon: '📝' },
  { id: 'promocodes', label: '🎁 Promo Codes', icon: '🎁' },
  { id: 'blocklist', label: '🚫 Block List', icon: '🚫' },
  { id: 'profanity', label: '🤬 So\'z filtr', icon: '🤬' },
  { id: 'insane-cam', label: '🤳 Insane/Impossible', icon: '🤳' },
  { id: 'users', label: '👥 Users', icon: '👥' },
];

// ─── Utility Components ────────────────────────────────────────

function StatCard({ label, value, icon, color = 'blue', sub, onClick }: { label: string; value: any; icon: any; color?: string; sub?: any; onClick?: () => void }) {
  const colors = {
    blue: 'from-blue-500 to-blue-600',
    green: 'from-green-500 to-green-600',
    red: 'from-red-500 to-red-600',
    orange: 'from-orange-500 to-orange-600',
    purple: 'from-purple-500 to-purple-600',
    pink: 'from-pink-500 to-pink-600',
    cyan: 'from-cyan-500 to-cyan-600',
    yellow: 'from-yellow-500 to-yellow-600',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left bg-gradient-to-br ${colors[color]} rounded-xl p-4 text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:shadow-xl ${onClick ? 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/60' : 'cursor-default'}`}
      title={onClick ? `${label} details` : label}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm opacity-80">{label}</p>
          <p className="text-2xl font-bold mt-1">{typeof value === 'number' ? value.toLocaleString() : value}</p>
          {sub && <p className="text-xs opacity-70 mt-1">{sub}</p>}
        </div>
        <span className="text-3xl opacity-70">{icon}</span>
      </div>
    </button>
  );
}

function BarChart({ data, labelKey = '_id', valueKey = 'count', title, maxItems = 10 }) {
  if (!data || data.length === 0) return <p className="text-gray-500 text-sm p-4">No data</p>;
  const sorted = [...data].sort((a, b) => b[valueKey] - a[valueKey]).slice(0, maxItems);
  const max = Math.max(...sorted.map(d => d[valueKey]), 1);
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
      {title && <h3 className="font-semibold text-sm mb-3 text-gray-700 dark:text-gray-300">{title}</h3>}
      <div className="space-y-2">
        {sorted.map((item, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="w-28 truncate text-gray-600 dark:text-gray-400" title={item[labelKey] || 'N/A'}>
              {item[labelKey] || 'N/A'}
            </span>
            <div className="flex-1 h-5 bg-gray-100 dark:bg-gray-700 rounded overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-400 to-blue-600 rounded transition-all duration-500"
                style={{ width: `${(item[valueKey] / max) * 100}%` }}
              />
            </div>
            <span className="w-10 text-right font-mono text-gray-700 dark:text-gray-300">{item[valueKey]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TimeChart({ data, title }) {
  const [zoom, setZoom] = useState(1);

  if (!Array.isArray(data) || data.length === 0) {
    return <p className="text-gray-500 text-sm p-4">No data</p>;
  }

  const normalized = data
    .map((d) => ({
      ...d,
      count: Number(d?.count) || 0,
      uniqueVisitors: Number(d?.uniqueVisitors) || 0,
    }))
    .filter((d) => d && d._id !== undefined && d._id !== null);

  if (normalized.length === 0) {
    return <p className="text-gray-500 text-sm p-4">No data</p>;
  }

  const parseHourLabel = (label) => {
    if (typeof label !== 'string' || !label.includes(':')) return null;
    const iso = label.includes(' ') ? label.replace(' ', 'T') : label;
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? null : dt;
  };

  const formatHourLabel = (dt) => {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const h = String(dt.getHours()).padStart(2, '0');
    return `${y}-${m}-${d} ${h}:00`;
  };

  const hasHourlyLabels = normalized.every((item) => parseHourLabel(item._id));

  // 24h mode: fill missing hours with zero values so chart always represents full activity window.
  const baseSeries = hasHourlyLabels
    ? (() => {
        const byHour = new Map(normalized.map((item) => [item._id, item]));
        const parsedDates = normalized.map((item) => parseHourLabel(item._id)).filter(Boolean);
        const latest = parsedDates.length > 0 ? new Date(Math.max(...parsedDates.map((d) => d.getTime()))) : new Date();
        latest.setMinutes(0, 0, 0);

        const filled = [];
        for (let i = 23; i >= 0; i--) {
          const dt = new Date(latest);
          dt.setHours(latest.getHours() - i);
          const key = formatHourLabel(dt);
          const existing = byHour.get(key);
          filled.push(existing || { _id: key, count: 0, uniqueVisitors: 0 });
        }
        return filled;
      })()
    : normalized;

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const minZoom = 0.6;
  const maxZoom = 6;

  const onWheelZoom = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom((prev) => clamp(prev * factor, minZoom, maxZoom));
  };

  const onSliderZoom = (e) => {
    const next = Number(e.target.value);
    if (!Number.isNaN(next)) {
      setZoom(clamp(next, minZoom, maxZoom));
    }
  };

  const sampleSeries = (series, targetCount) => {
    if (targetCount >= series.length) return series;
    if (targetCount <= 2) return [series[0], series[series.length - 1]];

    const picked = [];
    for (let i = 0; i < targetCount; i++) {
      const idx = Math.round((i * (series.length - 1)) / (targetCount - 1));
      picked.push(series[idx]);
    }

    return picked;
  };

  // Zoom-in => fewer points; Zoom-out => more points.
  const targetPoints = clamp(Math.round(baseSeries.length / zoom), 4, baseSeries.length);
  const displaySeries = sampleSeries(baseSeries, targetPoints);

  const maxRaw = Math.max(...baseSeries.map((d) => d.count), 1);
  const yScaleMax = maxRaw <= 100 ? 100 : Math.pow(10, Math.ceil(Math.log10(maxRaw)));
  const yTicks = 6;
  const yTickLabels = Array.from({ length: yTicks }).map((_, idx) => {
    const ratio = (yTicks - 1 - idx) / (yTicks - 1);
    return Math.round(yScaleMax * ratio);
  });
  const width = 480;
  const height = 100;
  const points = displaySeries.map((item, i) => {
    const x = displaySeries.length === 1 ? width / 2 : (i / (displaySeries.length - 1)) * width;
    const y = height - ((item.count / yScaleMax) * (height - 8) + 4);
    return { ...item, x, y };
  });
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  const labelCount = Math.min(7, displaySeries.length);
  const xLabels = Array.from({ length: labelCount }).map((_, i) => {
    const idx = labelCount === 1 ? 0 : Math.round((i * (displaySeries.length - 1)) / (labelCount - 1));
    const raw = displaySeries[idx]?._id;
    const pretty = typeof raw === 'string' && raw.includes(' ')
      ? raw.split(' ')[1]
      : raw;
    return pretty || '-';
  });

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
      <div className="flex items-center justify-between mb-3">
        {title && <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-300">{title}</h3>}
        <span className="text-[10px] text-gray-400">Zoom: {zoom.toFixed(1)}x | Points: {displaySeries.length}</span>
      </div>
      <div className="h-32 w-full relative flex items-stretch gap-3">
        <div className="w-12 flex flex-col justify-between text-[10px] text-gray-400 pr-1">
          {yTickLabels.map((label, idx) => (
            <span key={idx} className="leading-none text-right tabular-nums">
              {label}
            </span>
          ))}
          <span className="text-[9px] text-gray-500 text-right mt-1">Users</span>
        </div>

        <div className="flex-1 relative" onWheel={onWheelZoom}>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
          {Array.from({ length: yTicks }).map((_, idx) => {
            const y = (idx * height) / (yTicks - 1);
            return (
            <line
              key={`h-${idx}`}
              x1="0"
              x2={width}
              y1={y}
              y2={y}
              stroke="rgba(148,163,184,0.35)"
              strokeWidth="0.4"
            />
            );
          })}

          {Array.from({ length: 25 }).map((_, idx) => {
            const x = (idx * width) / 24;
            return (
              <line
                key={`v-${idx}`}
                x1={x}
                x2={x}
                y1="0"
                y2={height}
                stroke="rgba(148,163,184,0.22)"
                strokeWidth="0.3"
              />
            );
          })}

          <path d={pathD} fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />

          {points.map((p, i) => (
            <g key={i}>
              <title>{`${p._id}: ${p.count} (${p.uniqueVisitors || 0} unique)`}</title>
              <circle cx={p.x} cy={p.y} r="2.3" fill="#60a5fa" />
            </g>
          ))}
        </svg>
        </div>

        <div className="w-8 flex flex-col items-center justify-center select-none">
          <span className="text-[10px] text-gray-400 leading-none mb-1">+</span>
          <input
            type="range"
            min={minZoom}
            max={maxZoom}
            step="0.05"
            value={zoom}
            onChange={onSliderZoom}
            className="w-24 h-2 -rotate-90 accent-cyan-500 cursor-pointer"
            aria-label="Zoom slider"
            title="Zoom"
          />
          <span className="text-[10px] text-gray-400 leading-none mt-1">-</span>
        </div>
      </div>
      <div className="grid mt-1 text-[9px] text-gray-400" style={{ gridTemplateColumns: `repeat(${labelCount}, minmax(0, 1fr))` }}>
        {xLabels.map((label, i) => (
          <span
            key={i}
            className={i === 0 ? 'text-left' : i === xLabels.length - 1 ? 'text-right' : 'text-center'}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ConfirmModal({ open, onClose, onConfirm, title, message }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-bold text-lg text-gray-800 dark:text-white">{title}</h3>
        <p className="text-gray-600 dark:text-gray-400 mt-2 text-sm">{message}</p>
        <div className="flex gap-3 mt-4">
          <button onClick={onClose} className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 rounded-lg text-sm">Bekor qilish</button>
          <button onClick={onConfirm} className="flex-1 px-4 py-2 bg-red-500 text-white rounded-lg text-sm hover:bg-red-600">Tasdiqlash</button>
        </div>
      </div>
    </div>
  );
}

function formatDuration(ms) {
  if (!ms) return '-';
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between mt-4 text-sm">
      <span className="text-gray-500">
        {pagination.total} ta natija, {pagination.page}/{pagination.totalPages} sahifa
      </span>
      <div className="flex gap-2">
        <button
          onClick={() => onPageChange(pagination.page - 1)}
          disabled={pagination.page <= 1}
          className="px-3 py-1 bg-gray-200 dark:bg-gray-700 rounded disabled:opacity-50"
        >
          ←
        </button>
        <button
          onClick={() => onPageChange(pagination.page + 1)}
          disabled={pagination.page >= pagination.totalPages}
          className="px-3 py-1 bg-gray-200 dark:bg-gray-700 rounded disabled:opacity-50"
        >
          →
        </button>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────

export default function AdminPage() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [csrfToken, setCsrfToken] = useState('');
  const [isAuthed, setIsAuthed] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('24h');

  // Dashboard data
  const [dashboard, setDashboard] = useState(null);

  // Logs state
  const [logs, setLogs] = useState([]);
  const [logsPagination, setLogsPagination] = useState(null);
  const [logsFilter, setLogsFilter] = useState({ type: '', ip: '', suspicious: '', search: '', page: 1 });

  // Messages state
  const [messages, setMessages] = useState([]);
  const [msgPagination, setMsgPagination] = useState(null);
  const [msgSource, setMsgSource] = useState('chat');
  const [msgSearch, setMsgSearch] = useState('');
  const [msgPage, setMsgPage] = useState(1);

  // Block state
  const [blocklist, setBlocklist] = useState([]);
  const [blockForm, setBlockForm] = useState({ ip: '', deviceId: '', userName: '', reason: '', duration: 'permanent' });

  // User detail modal
  const [selectedUser, setSelectedUser] = useState(null);
  const [userDetail, setUserDetail] = useState(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);

  // PromoCodes state
  const [promoCodes, setPromoCodes] = useState([]);
  const [promoForm, setPromoForm] = useState({ code: '', action: '', description: '' });

  // Tests state
  const [tests, setTests] = useState([]);
  const [editingTest, setEditingTest] = useState(null);
  const [editTestJson, setEditTestJson] = useState('');
  const [showJsonGuideModal, setShowJsonGuideModal] = useState(false);

  // Profanity state
  const [profanityData, setProfanityData] = useState({ defaults: [], custom: [], total: 0 });
  const [newBadWord, setNewBadWord] = useState('');
  const [bulkBadWords, setBulkBadWords] = useState('');

  // Real-time event feed
  const [realtimeEvents, setRealtimeEvents] = useState([]);
  const [lastEventId, setLastEventId] = useState(0);
  const [realtimeActive, setRealtimeActive] = useState(0);
  const [realtimeSessions, setRealtimeSessions] = useState([]);
  const [fullscreenSessionKey, setFullscreenSessionKey] = useState(null);

  // Insane/Impossible history state
  const [insaneHistory, setInsaneHistory] = useState([]);
  const [insaneHistoryLoading, setInsaneHistoryLoading] = useState(false);

  // Insane/Impossible filter state
  const [insaneFilter, setInsaneFilter] = useState({ cameraOnly: false, testSearch: '', difficulty: 'all' });

  const openTab = useCallback((tabId) => {
    setActiveTab(tabId);
  }, []);

  // Confirm modal
  const [confirmModal, setConfirmModal] = useState<any>({ open: false, title: '', message: '', onConfirm: null });

  const autoRefreshRef = useRef(null);
  const realtimeRef = useRef(null);

  const getSessionKey = useCallback((session) => {
    return session?.sessionId || session?.userId || 'anon';
  }, []);

  // Restore authenticated session (cookie-based) on mount.
  useEffect(() => {
    const bootstrapSession = async () => {
      try {
        const res = await fetch('/api/admin/auth/session');
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.authenticated) {
          setIsAuthed(true);
          if (data.csrfToken) {
            setCsrfToken(data.csrfToken);
            sessionStorage.setItem(ADMIN_CSRF_KEY, data.csrfToken);
          }
          return;
        }
      } catch {
        // Ignore bootstrap failures and show login form.
      }

      setIsAuthed(false);
      const cachedCsrf = sessionStorage.getItem(ADMIN_CSRF_KEY) || '';
      setCsrfToken(cachedCsrf);
    };

    bootstrapSession();
  }, []);

  // ─── API Helpers ──────────────────────────────────────────

  const api = useCallback(async (url: string, opts: any = {}) => {
    const method = (opts.method || 'GET').toUpperCase();
    const requiresCsrf = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    const res = await fetch(url, {
      ...opts,
      headers: {
        ...(opts.headers || {}),
        ...(requiresCsrf && csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      },
    });

    if (res.status === 401) {
      setIsAuthed(false);
      sessionStorage.removeItem(ADMIN_CSRF_KEY);
      throw new Error('Unauthorized');
    }

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.error || `Request failed (${res.status})`);
    }

    return payload;
  }, [csrfToken]);

  // ─── User Detail Fetcher ─────────────────────────────────

  const fetchUserDetail = useCallback(async (userName) => {
    if (!userName) return;
    setUserDetailLoading(true);
    setUserDetail(null);
    try {
      const data = await api(`/api/admin/users/detail?userName=${encodeURIComponent(userName)}`);
      setUserDetail(data);
    } catch (err) {
      console.error(err);
    } finally {
      setUserDetailLoading(false);
    }
  }, [api]);

  // ─── Data Fetchers ────────────────────────────────────────

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api(`/api/admin/dashboard?period=${period}`);
      setDashboard(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }, [api, period]);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set('page', String(logsFilter.page));
      if (logsFilter.type) params.set('type', logsFilter.type);
      if (logsFilter.ip) params.set('ip', logsFilter.ip);
      if (logsFilter.suspicious) params.set('suspicious', logsFilter.suspicious);
      if (logsFilter.search) params.set('search', logsFilter.search);
      const data = await api(`/api/admin/logs?${params}`);
      setLogs(data.logs);
      setLogsPagination(data.pagination);
    } catch (err) {
      console.error(err);
    }
  }, [api, logsFilter]);

  const fetchMessages = useCallback(async () => {
    try {
      const params = new URLSearchParams({ source: msgSource, page: String(msgPage) });
      if (msgSearch) params.set('search', msgSearch);
      const data = await api(`/api/admin/messages?${params}`);
      setMessages(data.items);
      setMsgPagination(data.pagination);
    } catch (err) {
      console.error(err);
    }
  }, [api, msgSource, msgPage, msgSearch]);

  const fetchBlocklist = useCallback(async () => {
    try {
      const data = await api('/api/admin/block');
      setBlocklist(data.blocked || []);
    } catch (err) {
      console.error(err);
    }
  }, [api]);

  const fetchTests = useCallback(async () => {
    try {
      const data = await api('/api/admin/tests');
      setTests(data.tests || []);
    } catch (err) {
      console.error(err);
    }
  }, [api]);

  const fetchProfanity = useCallback(async () => {
    try {
      const data = await api('/api/admin/profanity');
      setProfanityData(data);
    } catch (err) {
      console.error(err);
    }
  }, [api]);

  const [usersData, setUsersData] = useState(null);
  const [usersSortBy, setUsersSortBy] = useState('lastSeen');
  const [usersSortOrder, setUsersSortOrder] = useState('desc');
  const [usersSearch, setUsersSearch] = useState('');

  const fetchUsers = useCallback(async (searchTerm?: string) => {
    try {
      const params = new URLSearchParams({ sortBy: usersSortBy, sortOrder: usersSortOrder });
      if (searchTerm || usersSearch) params.set('search', searchTerm || usersSearch);
      const data = await api(`/api/admin/users?${params}`);
      setUsersData(data);
    } catch (err) {
      console.error(err);
    }
  }, [api, usersSortBy, usersSortOrder, usersSearch]);

  // ── Fetch insane/impossible completed tests from leaderboard ─
  const fetchInsaneHistory = useCallback(async () => {
    setInsaneHistoryLoading(true);
    try {
      const data = await api('/api/leaderboard?limit=500&period=all');
      const items = data.data || [];
      const filtered = items.filter(i => i.difficulty === 'insane' || i.difficulty === 'impossible');
      setInsaneHistory(filtered);
    } catch (err) {
      console.error(err);
    }
    setInsaneHistoryLoading(false);
  }, [api]);

  // ─── Real-Time Event Polling (every 3 seconds, from memory — instant) ─
  const pollRealtime = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/realtime?since=${lastEventId}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.events && data.events.length > 0) {
        setRealtimeEvents(prev => [...data.events, ...prev].slice(0, 200));
      }
      if (data.lastEventId) setLastEventId(data.lastEventId);
      setRealtimeActive(data.activeUsers || 0);
      setRealtimeSessions(data.activeSessions || []);
    } catch (err) {
      // Silent fail for polling
    }
  }, [lastEventId]);

  // ─── Load Data on Tab Change ──────────────────────────────

  useEffect(() => {
    if (!isAuthed) return;
    if (activeTab === 'overview' || activeTab === 'ai' || activeTab === 'security') fetchDashboard();
    if (activeTab === 'logs') fetchLogs();
    if (activeTab === 'content') { fetchMessages(); fetchTests(); }
    if (activeTab === 'promocodes') fetchPromoCodes();
    if (activeTab === 'blocklist') fetchBlocklist();
    if (activeTab === 'profanity') fetchProfanity();
    if (activeTab === 'insane-cam') fetchInsaneHistory();
    if (activeTab === 'users') fetchUsers();
  }, [isAuthed, activeTab, period]);

  // Real-time polling — runs on ALL tabs, every 3 seconds (reads from memory, not DB)
  useEffect(() => {
    if (!isAuthed) return;
    // Initial poll
    pollRealtime();
    realtimeRef.current = setInterval(pollRealtime, 3000);
    return () => clearInterval(realtimeRef.current);
  }, [isAuthed, pollRealtime]);

  // Auto-refresh full dashboard data every 30s (for charts/aggregated stats)
  useEffect(() => {
    if (isAuthed && (activeTab === 'live' || activeTab === 'overview' || activeTab === 'insane-cam')) {
      autoRefreshRef.current = setInterval(() => {
        fetchDashboard();
        if (activeTab === 'insane-cam') fetchInsaneHistory();
      }, 30000);
      return () => clearInterval(autoRefreshRef.current);
    }
  }, [isAuthed, activeTab, fetchDashboard, fetchInsaneHistory]);

  // ─── Actions ──────────────────────────────────────────────

  const fetchPromoCodes = async () => {
    try {
      setLoading(true);
      const data = await api('/api/admin/promocode');
      if (data.success) setPromoCodes(data.codes);
    } catch(err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddPromoCode = async () => {
    if (!promoForm.code || !promoForm.action) return;
    try {
      await api('/api/admin/promocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(promoForm),
      });
      setPromoForm({ code: '', action: '', description: '' });
      fetchPromoCodes();
    } catch(err) {
      console.error('Failed to add promo code', err);
    }
  };

  const handleDeletePromoCode = async (id) => {
    if (!confirm('Ushbu promo codeni o\'chirmoqchimisiz?')) return;
    try {
      await api(`/api/admin/promocode?id=${id}`, { method: 'DELETE' });
      fetchPromoCodes();
    } catch(err) {
      console.error('Failed to delete promo code', err);
    }
  };

  const handleLogin = async () => {
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          setError("Noto'g'ri parol!");
          return;
        }
        setError(data?.error || 'Server xatoligi');
        return;
      }

      if (data?.csrfToken) {
        setCsrfToken(data.csrfToken);
        sessionStorage.setItem(ADMIN_CSRF_KEY, data.csrfToken);
      }

      setIsAuthed(true);
      setPassword('');
      setError('');
      fetchDashboard();
    } catch (err) {
      setError('Server xatoligi');
    }
  };

  const handleDeleteMessage = async (id) => {
    await api(`/api/admin/messages?source=${msgSource}&id=${id}`, { method: 'DELETE' });
    fetchMessages();
  };

  const handleClearAllMessages = async () => {
    setConfirmModal({
      open: true,
      title: `Barcha ${msgSource === 'chat' ? 'xabarlar' : 'izohlar'}ni o'chirish`,
      message: "Bu amalni qaytarib bo'lmaydi. Davom etasizmi?",
      onConfirm: async () => {
        await api(`/api/admin/messages?source=${msgSource}&clearAll=true`, { method: 'DELETE' });
        fetchMessages();
        setConfirmModal({ open: false });
      },
    });
  };

  const handleDeleteTest = async (id, name) => {
    setConfirmModal({
      open: true,
      title: `"${name}" testini o'chirish`,
      message: "Bu testni o'chirmoqchimisiz? Bu amalni qaytarib bo'lmaydi.",
      onConfirm: async () => {
        await api(`/api/admin/tests?id=${id}`, { method: 'DELETE' });
        fetchTests();
        setConfirmModal({ open: false });
      },
    });
  };

  const handleEditTestOpen = async (test) => {
    try {
      const data = await api(`/api/tests/content?id=${test._id}`);
      setEditingTest(test);
      setEditTestJson(JSON.stringify(data.content, null, 2));
    } catch(e) {
      alert('Failed to load test content: ' + e.message);
    }
  };

  const handleEditTestSave = async () => {
    try {
      JSON.parse(editTestJson); // validate
      await api('/api/admin/tests', {
         method: 'PUT',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ id: editingTest._id, content: editTestJson })
      });
      setEditingTest(null);
      fetchTests();
    } catch(e) {
      alert('Error updating test: ' + e.message);
    }
  };

  const handleBlock = async () => {
    if (!blockForm.ip && !blockForm.deviceId && !blockForm.userName) return;
    await api('/api/admin/block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(blockForm),
    });
    setBlockForm({ ip: '', deviceId: '', userName: '', reason: '', duration: 'permanent' });
    fetchBlocklist();
  };

  const handleQuickBlockCommentUser = async (userName) => {
    if (!userName) return;
    await api('/api/admin/block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userName,
        reason: 'Blocked from comments by admin',
        duration: 'permanent',
      }),
    });
    fetchBlocklist();
  };

  const handleUnblock = async (id) => {
    await api(`/api/admin/block?id=${id}`, { method: 'DELETE' });
    fetchBlocklist();
  };

  const handleClearLogs = async () => {
    setConfirmModal({
      open: true,
      title: "Barcha loglarni tozalash",
      message: "Barcha loglar o'chiriladi. Davom etasizmi?",
      onConfirm: async () => {
        await api('/api/admin/logs?clearAll=true', { method: 'DELETE' });
        fetchLogs();
        setConfirmModal({ open: false });
      },
    });
  };

  const handleLogout = async () => {
    try {
      await api('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // Even if logout request fails, clear local state.
    }
    sessionStorage.removeItem(ADMIN_CSRF_KEY);
    setIsAuthed(false);
    setPassword('');
    setCsrfToken('');
    setDashboard(null);
    clearInterval(realtimeRef.current);
  };

  // ─── Profanity Actions ────────────────────────────────────

  const handleAddBadWord = async () => {
    if (!newBadWord.trim()) return;
    await api('/api/admin/profanity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: newBadWord.trim() }),
    });
    setNewBadWord('');
    fetchProfanity();
  };

  const handleBulkAddWords = async () => {
    if (!bulkBadWords.trim()) return;
    const words = bulkBadWords.split(/[\n,;]+/).map(w => w.trim()).filter(Boolean);
    if (words.length === 0) return;
    await api('/api/admin/profanity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words }),
    });
    setBulkBadWords('');
    fetchProfanity();
  };

  const handleRemoveBadWord = async (word) => {
    await api(`/api/admin/profanity?word=${encodeURIComponent(word)}`, { method: 'DELETE' });
    fetchProfanity();
  };

  // ─── Login Screen ────────────────────────────────────────

  if (!isAuthed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-blue-900 to-gray-900">
        <div className="bg-white/10 backdrop-blur-xl rounded-2xl p-8 w-full max-w-md border border-white/20 shadow-2xl">
          <div className="text-center mb-8">
            <div className="text-5xl mb-4">🔐</div>
            <h1 className="text-2xl font-bold text-white">Admin Panel</h1>
            <p className="text-gray-400 mt-2 text-sm">test-exam.uz boshqaruv paneli</p>
          </div>
          {error && <div className="bg-red-500/20 text-red-300 p-3 rounded-lg text-sm mb-4">{error}</div>}
          <form onSubmit={e => { e.preventDefault(); handleLogin(); }}>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                placeholder="Admin parol..."
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full p-3 pr-10 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
            <button
              type="submit"
              className="w-full mt-4 p-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition"
            >
              Kirish
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ─── Dashboard Layout ─────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🛡️</span>
            <div>
              <h1 className="font-bold text-gray-800 dark:text-white text-lg">Admin Dashboard</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">test-exam.uz</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Period selector */}
            <select
              value={period}
              onChange={e => setPeriod(e.target.value)}
              className="text-sm px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg border-0 text-gray-700 dark:text-gray-300"
            >
              <option value="24h">24 soat</option>
              <option value="7d">7 kun</option>
              <option value="30d">30 kun</option>
            </select>
            <button onClick={fetchDashboard} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-gray-500" title="Yangilash">
              🔄
            </button>
            <button onClick={handleLogout} className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg text-red-500" title="Chiqish">
              🚪
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto pb-1">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-sm rounded-t-lg whitespace-nowrap transition font-medium ${
                activeTab === tab.id
                  ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border-b-2 border-blue-500'
                  : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {loading && !dashboard && (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full" />
          </div>
        )}

        {/* ─── OVERVIEW TAB ─── */}
        {activeTab === 'overview' && dashboard && (
          <div className="space-y-6">
            {/* Real-time indicator */}
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              Real-time (har 3 sekundda yangilanadi) | Son'gi event ID: {lastEventId}
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
              <StatCard label="Active Users" value={realtimeActive} icon="👥" color="green" sub="real-time" onClick={() => openTab('live')} />
              <StatCard label="Unique Visitors" value={dashboard.stats.uniqueVisitors} icon="👁️" color="blue" onClick={() => openTab('logs')} />
              <StatCard label="Total Logs" value={dashboard.stats.totalLogs} icon="📋" color="cyan" onClick={() => openTab('logs')} />
              <StatCard label="AI Requests" value={dashboard.stats.aiRequests} icon="🤖" color="purple" onClick={() => openTab('ai')} />
              <StatCard label="Suspicious" value={dashboard.stats.suspiciousLogs} icon="⚠️" color="red" onClick={() => openTab('security')} />
              <StatCard label="Chat Messages" value={dashboard.stats.chatMessages} icon="💬" color="pink" onClick={() => openTab('content')} />
              <StatCard label="Comments" value={dashboard.stats.comments} icon="📝" color="orange" onClick={() => openTab('content')} />
              <StatCard label="Tests (DB)" value={dashboard.stats.testsCount} icon="📚" color="blue" onClick={() => openTab('content')} />
              <StatCard label="Leaderboard" value={dashboard.stats.leaderboardCount} icon="🏆" color="yellow" onClick={() => openTab('overview')} />
              <StatCard label="Blocked IPs" value={dashboard.stats.blockedIPs} icon="🚫" color="red" onClick={() => openTab('blocklist')} />
            </div>

            {/* Charts Row */}
            <div className="grid md:grid-cols-2 gap-4">
              <TimeChart data={dashboard.charts.visitsOverTime} title="📈 Tashriflar (vaqt bo'yicha)" />
              <BarChart data={dashboard.charts.activityByType} title="📊 Faoliyat turlari" />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <BarChart data={dashboard.charts.topTests} title="🔥 Eng ko'p ochilgan testlar" maxItems={10} />
              <BarChart data={dashboard.charts.difficultyDist} title="⚡ Qiyinlik darajasi" />
            </div>

            {/* Real-time Event Feed */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-semibold text-sm mb-3 text-gray-700 dark:text-gray-300">⚡ Jonli hodisalar (real-time)</h3>
              <div className="space-y-1 max-h-[300px] overflow-y-auto">
                {realtimeEvents.slice(0, 30).map((e, i) => {
                  const eventKey = `${e._eventId ?? 'noid'}-${e._ts ?? e.createdAt ?? 'notime'}-${e.type ?? 'notype'}-${e.userId ?? e.ip ?? i}-${i}`;
                  return (
                  <div key={eventKey} className={`flex items-center gap-2 text-xs p-1.5 rounded ${e.isSuspicious ? 'bg-red-50 dark:bg-red-900/10' : 'hover:bg-gray-50 dark:hover:bg-gray-700/30'}`}>
                    <span className="text-gray-400 w-16">{new Date(e._ts || e.createdAt).toLocaleTimeString('uz')}</span>
                    <span className={`px-1.5 py-0.5 rounded font-medium ${
                      e.type === 'ai_request' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
                      : e.type === 'test_complete' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                      : e.type === 'chat_message' ? 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400'
                      : e.isSuspicious ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                      : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                    }`}>{e.type}</span>
                    <span className="text-gray-600 dark:text-gray-400">{e.userName || e.ip || '-'}</span>
                    {e.details?.testName && <span className="text-blue-500 truncate max-w-[200px]">{e.details.testName}</span>}
                    {e.suspiciousReason && <span className="text-red-500 truncate max-w-[200px]">⚠️ {e.suspiciousReason}</span>}
                  </div>
                )})}
                {realtimeEvents.length === 0 && <p className="text-gray-500 text-center py-4 text-xs">Hodisalar kutilmoqda...</p>}
              </div>
            </div>
          </div>
        )}

        {/* ─── LIVE MONITOR TAB ─── */}
        {activeTab === 'live' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-800 dark:text-white">
                🟢 Hozirgi foydalanuvchilar ({realtimeActive})
              </h2>
              <span className="text-xs text-green-500 flex items-center gap-1">
                <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                Har 3 sekundda yangilanadi (real-time, frame oqimi ham 3s)
              </span>
            </div>

            {realtimeSessions.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <div className="text-4xl mb-2">😴</div>
                <p>Hozir hech kim aktiv emas</p>
              </div>
            ) : (
              <div className="grid gap-3">
                {realtimeSessions.map((session, i) => (
                  <div key={`${session.sessionId || session.userId || 'anon'}-${i}`} className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-3 h-3 rounded-full ${
                        session.status === 'in-test' ? 'bg-green-500 animate-pulse'
                        : session.status === 'browsing' ? 'bg-blue-400'
                        : 'bg-gray-400'
                      }`} />
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 dark:text-white">{session.name || session.userId || 'Anonymous'}</p>
                        <p className="text-xs text-gray-500">
                          {session.status === 'in-test'
                            ? `📝 Test yechmoqda: ${session.testId || 'N/A'} (${session.progress}/${session.total})`
                            : session.status === 'browsing' ? '🔍 Saytda ko\'rmoqda'
                            : session.status === 'registering' ? '🆕 Ro\'yxatdan o\'tmoqda'
                            : '💤 AFK'
                          }
                        </p>
                        <p className="text-[11px] text-gray-400 mt-1 break-all">
                          Session: {session.sessionId || '-'} | IP: {session.ip || '-'}
                        </p>
                        {session.status === 'in-test' && (
                          <p className="text-xs text-gray-500 mt-1">
                            Difficulty: {session.difficulty || 'unknown'}
                          </p>
                        )}
                        {(session.difficulty === 'insane' || session.difficulty === 'impossible') && (
                          <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                            🎥 {session.difficulty.toUpperCase()} | Camera: {session.cameraStatus || 'unknown'}
                          </p>
                        )}
                        {(session.difficulty === 'insane' || session.difficulty === 'impossible') && !session.cameraSnapshot && (
                          <p className="text-xs text-orange-500 mt-1">
                            Snapshot hali kelmadi (camera ishga tushishi yoki guard active bo'lishi kutilmoqda)
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500 flex-shrink-0">
                      <span>{session.device === 'mobile' ? '📱' : '🖥️'} {session.device || 'desktop'}</span>
                      <span>🌍 {session.country || '?'}</span>
                      <span>🆔 {(session.sessionId || session.userId || '-').slice(-8)}</span>
                      <span>⭐ {session.stars || 0}</span>
                      <span>{session.theme === 'dark' ? '🌙' : '☀️'}</span>
                    </div>
                    {(session.difficulty === 'insane' || session.difficulty === 'impossible') && session.cameraSnapshot && (
                      <div className="w-36 h-24 rounded-lg overflow-hidden border border-amber-200 flex-shrink-0 bg-black relative group">
                        <img
                          src={session.cameraSnapshot}
                          alt="Live camera snapshot"
                          className="w-full h-full object-contain"
                        />
                        <button
                          onClick={() => setFullscreenSessionKey(getSessionKey(session))}
                          className="absolute top-1 right-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Fullscreen"
                        >
                          ⛶
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Live Map */}
            <div className="space-y-1">
                <h3 className="font-bold text-gray-800 dark:text-white">🗺️ Jonli xarita</h3>
                <DynamicUserMap users={realtimeSessions} height="400px" />
            </div>

            {fullscreenSessionKey && (
              <div
                className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
                onClick={() => setFullscreenSessionKey(null)}
              >
                <div
                  className="relative max-w-[96vw] max-h-[92vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => setFullscreenSessionKey(null)}
                    className="absolute -top-10 right-0 text-white bg-red-600 hover:bg-red-700 rounded px-3 py-1 text-sm font-bold"
                    title="Close"
                  >
                    X
                  </button>
                  {(() => {
                    const target = realtimeSessions.find((s) => getSessionKey(s) === fullscreenSessionKey);
                    if (!target?.cameraSnapshot) {
                      return (
                        <div className="w-[70vw] h-[60vh] rounded-lg border border-white/20 bg-black text-white flex items-center justify-center">
                          Kadr kutilmoqda...
                        </div>
                      );
                    }
                    return (
                      <img
                        src={target.cameraSnapshot}
                        alt={`Snapshot: ${target.name || target.userId || 'Anonymous'}`}
                        className="max-w-[96vw] max-h-[92vh] w-auto h-auto object-contain rounded-lg border border-white/20 bg-black"
                      />
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── INSANE / IMPOSSIBLE CAMERA MONITOR TAB ─── */}
        {activeTab === 'insane-cam' && (
          <div className="space-y-6">
            {/* Camera snapshot crossfade animation */}
            <style>{`
              @keyframes fadeIn {
                from { opacity: 0; transform: scale(0.97); }
                to { opacity: 1; transform: scale(1); }
              }
            `}</style>
            {/* Header stats */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h2 className="text-lg font-bold text-gray-800 dark:text-white">
                  🤳 Insane / Impossible Live Monitor
                </h2>
                <span className="text-xs text-green-500 flex items-center gap-1">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  Real-time (3s)
                </span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className="px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-lg font-bold">
                  🔴 Live: {realtimeSessions.filter(s => s.difficulty === 'insane' || s.difficulty === 'impossible').length}
                </span>
                <span className="px-3 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 rounded-lg font-bold">
                  📸 With camera: {realtimeSessions.filter(s => (s.difficulty === 'insane' || s.difficulty === 'impossible') && s.cameraSnapshot).length}
                </span>
                <span className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 rounded-lg font-bold">
                  📋 History: {insaneHistory.length}
                </span>
              </div>
            </div>

            {/* ─── FILTERS ─── */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-3 shadow flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Filter:</span>
              
              {/* Difficulty toggle */}
              <div className="flex rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
                {['all', 'insane', 'impossible'].map(d => (
                  <button
                    key={d}
                    onClick={() => setInsaneFilter(f => ({ ...f, difficulty: d }))}
                    className={`px-3 py-1.5 text-xs font-medium transition ${
                      insaneFilter.difficulty === d
                        ? d === 'all'
                          ? 'bg-gray-800 text-white dark:bg-gray-200 dark:text-gray-800'
                          : d === 'insane'
                            ? 'bg-red-600 text-white'
                            : 'bg-purple-600 text-white'
                        : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    {d === 'all' ? 'All' : d === 'insane' ? '💀 Insane' : '👻 Impossible'}
                  </button>
                ))}
              </div>

              <div className="w-px h-6 bg-gray-200 dark:bg-gray-700" />

              {/* Camera only toggle */}
              <button
                onClick={() => setInsaneFilter(f => ({ ...f, cameraOnly: !f.cameraOnly }))}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition ${
                  insaneFilter.cameraOnly
                    ? 'bg-green-100 dark:bg-green-900/30 border-green-300 dark:border-green-700 text-green-700 dark:text-green-400'
                    : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                }`}
              >
                {insaneFilter.cameraOnly ? '📸 Camera: ON' : '📷 Camera: OFF'}
              </button>

              {/* Test search */}
              <div className="flex-1 min-w-[150px] max-w-xs relative">
                <input
                  type="text"
                  placeholder="🔍 Qidirish (test/ism...)"
                  value={insaneFilter.testSearch}
                  onChange={e => setInsaneFilter(f => ({ ...f, testSearch: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-700 dark:text-gray-300 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                {insaneFilter.testSearch && (
                  <button
                    onClick={() => setInsaneFilter(f => ({ ...f, testSearch: '' }))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Results count */}
              <span className="text-xs text-gray-400 ml-auto">
                {(() => {
                  const filtered = realtimeSessions.filter(s => {
                    if (s.difficulty !== 'insane' && s.difficulty !== 'impossible') return false;
                    if (insaneFilter.difficulty !== 'all' && s.difficulty !== insaneFilter.difficulty) return false;
                    if (insaneFilter.cameraOnly && !s.cameraSnapshot) return false;
                    if (insaneFilter.testSearch) {
                      const q = insaneFilter.testSearch.toLowerCase();
                      const matchesTest = s.testId && s.testId.toLowerCase().includes(q);
                      const matchesName = s.name && s.name.toLowerCase().includes(q);
                      if (!matchesTest && !matchesName) return false;
                    }
                    return true;
                  }).length;
                  return `Ko'rsatilmoqda: ${filtered}`;
                })()}
              </span>
            </div>

            {/* ─── LIVE SESSIONS GRID ─── */}
            <div>
              <h3 className="font-bold text-gray-800 dark:text-white mb-3">🟢 Hozir yechayotganlar</h3>
              {realtimeSessions.filter(s => {
                if (s.difficulty !== 'insane' && s.difficulty !== 'impossible') return false;
                if (insaneFilter.difficulty !== 'all' && s.difficulty !== insaneFilter.difficulty) return false;
                if (insaneFilter.cameraOnly && !s.cameraSnapshot) return false;
                if (insaneFilter.testSearch) {
                  const q = insaneFilter.testSearch.toLowerCase();
                  const matchesTest = s.testId && s.testId.toLowerCase().includes(q);
                  const matchesName = s.name && s.name.toLowerCase().includes(q);
                  if (!matchesTest && !matchesName) return false;
                }
                return true;
              }).length === 0 ? (
                <div className="text-center py-12 text-gray-500 bg-white dark:bg-gray-800 rounded-xl shadow">
                  <div className="text-5xl mb-3">😴</div>
                  <p className="text-lg font-medium">Hozir hech kim Insane yoki Impossible yechmayapti</p>
                  <p className="text-sm mt-1 opacity-70">Real-time monitoring... har 3 sekundda yangilanadi</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {realtimeSessions
                    .filter(s => {
                      if (s.difficulty !== 'insane' && s.difficulty !== 'impossible') return false;
                      if (insaneFilter.difficulty !== 'all' && s.difficulty !== insaneFilter.difficulty) return false;
                      if (insaneFilter.cameraOnly && !s.cameraSnapshot) return false;
                      if (insaneFilter.testSearch) {
                      const q = insaneFilter.testSearch.toLowerCase();
                      const matchesTest = s.testId && s.testId.toLowerCase().includes(q);
                      const matchesName = s.name && s.name.toLowerCase().includes(q);
                      if (!matchesTest && !matchesName) return false;
                      }
                      return true;
                    })
                    .map((session, i) => {
                      const isInsane = session.difficulty === 'insane';
                      const hasCamera = !!session.cameraSnapshot;
                      const key = `${session.sessionId || session.userId || 'anon'}-${i}`;
                      return (
                        <div
                          key={key}
                          className={`bg-white dark:bg-gray-800 rounded-xl shadow-lg overflow-hidden border-2 transition-all hover:shadow-xl hover:-translate-y-0.5 ${
                            isInsane
                              ? 'border-red-300 dark:border-red-700'
                              : 'border-purple-300 dark:border-purple-700'
                          }`}
                        >
                          {/* Camera Snapshot */}
                          <div className="relative bg-black w-full aspect-[4/3] overflow-hidden group">
                            {hasCamera ? (
                              <>
                                <img
                                  key={session.cameraSnapshot || session.cameraUpdatedAt || 'init'}
                                  src={session.cameraSnapshot}
                                  alt={`${session.name} camera`}
                                  className="w-full h-full object-contain animate-[fadeIn_0.5s_ease-out]"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                                  <button
                                    onClick={() => setFullscreenSessionKey(getSessionKey(session))}
                                    className="w-full py-1 bg-white/90 text-gray-800 rounded-lg text-xs font-bold hover:bg-white transition text-center"
                                  >
                                    ⛶ Kattalashtirish
                                  </button>
                                </div>
                                {/* Camera indicator */}
                                <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-green-500/80 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                                  <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                                  CAMERA
                                </div>
                              </>
                            ) : (
                              <div key="no-cam" className="w-full h-full flex flex-col items-center justify-center text-gray-500 animate-[fadeIn_0.4s_ease-out]">
                                <div className="text-4xl mb-2">📷</div>
                                <p className="text-sm">Camera snapshot kutilmoqda...</p>
                                <p className="text-[10px] opacity-60 mt-1">
                                  Camera status: {session.cameraStatus || 'waiting'}
                                </p>
                                {/* Blinking red dot for no camera */}
                                <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-orange-500/80 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                                  <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                                  NO CAMERA
                                </div>
                              </div>
                            )}
                            {/* Difficulty badge */}
                            <div className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${
                              isInsane ? 'bg-red-600' : 'bg-purple-600'
                            }`}>
                              {isInsane ? '💀 INSANE' : '👻 IMPOSSIBLE'}
                            </div>
                            {/* Progress bar on bottom of image */}
                            {session.total > 0 && (
                              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-800/50">
                                <div
                                  className={`h-full transition-all duration-1000 ${
                                    isInsane ? 'bg-red-500' : 'bg-purple-500'
                                  }`}
                                  style={{ width: `${Math.round((session.progress / session.total) * 100)}%` }}
                                />
                              </div>
                            )}
                          </div>

                          {/* Session Info */}
                          <div className="p-3 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <p className="font-bold text-gray-800 dark:text-white truncate">
                                {session.name || session.userId || 'Anonymous'}
                              </p>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 font-mono">
                                {(session.sessionId || session.userId || '-').slice(-6)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              <span>{session.device === 'mobile' ? '📱' : '🖥️'} {session.device || 'desktop'}</span>
                              <span>🌍 {session.country || '?'}</span>
                              <span>⭐ {session.stars || 0}</span>
                            </div>

                            <div className="text-xs text-gray-600 dark:text-gray-400">
                              {session.testId ? (
                                <span className="truncate block" title={session.testId}>
                                  📝 {session.testId.split('/').pop() || session.testId}
                                </span>
                              ) : (
                                <span>📝 Test ID: N/A</span>
                              )}
                              {session.total > 0 && (
                                <span className="ml-2 font-mono">
                                  {session.progress}/{session.total}
                                </span>
                              )}
                            </div>

                            {/* Confidence / Bot indicator */}
                            <div className="flex items-center gap-2 text-[10px]">
                              {hasCamera ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-full font-semibold">
                                  ✅ Camera active — real user
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 rounded-full font-semibold">
                                  ⚠️ No camera — possible bot
                                </span>
                              )}
                              {session.cameraStatus === 'denied' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-full font-semibold">
                                  🚫 Camera denied
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* ─── COMPLETED INSANE/IMMPOSSIBLE HISTORY ─── */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
                <h3 className="font-bold text-gray-800 dark:text-white">
                  🏆 Tugatilgan Insane / Impossible testlar ({insaneHistory.filter(e => {
                    if (insaneFilter.difficulty !== 'all' && e.difficulty !== insaneFilter.difficulty) return false;
                    if (insaneFilter.testSearch) {
                    const q = insaneFilter.testSearch.toLowerCase();
                    const matches = e.testName && e.testName.toLowerCase().includes(q);
                    if (!matches) return false;
                    }
                    return true;
                  }).length})
                </h3>
                <button
                  onClick={fetchInsaneHistory}
                  disabled={insaneHistoryLoading}
                  className="px-3 py-1 bg-blue-500 text-white text-xs rounded-lg hover:bg-blue-600 disabled:opacity-50"
                >
                  {insaneHistoryLoading ? '...' : '🔄 Yangilash'}
                </button>
              </div>
              {insaneHistoryLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full" />
                </div>
              ) : insaneHistory.length === 0 ? (
                <div className="text-center py-10 text-gray-500">
                  <div className="text-4xl mb-2">📭</div>
                  <p>Hali hech kim Insane yoki Impossible test tugatmagan</p>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-gray-50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-400 sticky top-0">
                        <th className="px-3 py-2 text-left">Foydalanuvchi</th>
                        <th className="px-3 py-2 text-left">Test</th>
                        <th className="px-3 py-2 text-left">Daraja</th>
                        <th className="px-3 py-2 text-center">Natija</th>
                        <th className="px-3 py-2 text-center">Foiz</th>
                        <th className="px-3 py-2 text-center">Vaqt</th>
                        <th className="px-3 py-2 text-left">Sana</th>
                        <th className="px-3 py-2 text-left">🌍</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {insaneHistory.filter(entry => {
                        if (insaneFilter.difficulty !== 'all' && entry.difficulty !== insaneFilter.difficulty) return false;
                        if (insaneFilter.testSearch) {
                          const q = insaneFilter.testSearch.toLowerCase();
                          const matches = (entry.testName && entry.testName.toLowerCase().includes(q)) || (entry.name && entry.name.toLowerCase().includes(q));
                          if (!matches) return false;
                        }
                        return true;
                      }).map((entry, i) => {
                        const pct = entry.total > 0 ? Math.round((entry.score / entry.total) * 100) : 0;
                        const isPerfect = pct >= 100;
                        const isImpossible = entry.difficulty === 'impossible';
                        return (
                          <tr
                            key={entry._id || i}
                            className={`${
                              isPerfect
                                ? isImpossible
                                  ? 'bg-purple-50 dark:bg-purple-900/20 border-l-4 border-l-purple-500'
                                  : 'bg-red-50 dark:bg-red-900/20 border-l-4 border-l-red-500'
                                : 'hover:bg-gray-50 dark:hover:bg-gray-700/30'
                            }`}
                          >
                            <td className="px-3 py-2 font-medium text-gray-800 dark:text-gray-200">
                              {entry.name}
                            </td>
                            <td className="px-3 py-2 text-gray-600 dark:text-gray-400 max-w-[150px] truncate" title={entry.testName}>
                              {entry.testName || '-'}
                            </td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${
                                isImpossible ? 'bg-purple-600' : 'bg-red-600'
                              }`}>
                                {isImpossible ? 'IMPOSSIBLE' : 'INSANE'}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center font-mono font-bold">
                              <span className={isPerfect ? 'text-green-600' : 'text-gray-700 dark:text-gray-300'}>
                                {entry.score}/{entry.total}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                pct >= 100
                                  ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                  : pct >= 70
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                                  : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-400'
                              }`}>
                                {pct}%
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center text-gray-500">
                              {entry.duration ? formatDuration(entry.duration) : '-'}
                            </td>
                            <td className="px-3 py-2 text-gray-500 whitespace-nowrap">
                              {entry.date ? new Date(entry.date).toLocaleString('uz') : '-'}
                            </td>
                            <td className="px-3 py-2">{entry.country || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Quick stats */}
            {dashboard && dashboard.charts?.difficultyDist && (
              <div className="grid md:grid-cols-2 gap-4">
                <BarChart
                  data={dashboard.charts.difficultyDist}
                  title="⚡ Qiyinlik darajasi bo'yicha taqsimot"
                />
                <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
                  <h3 className="font-semibold text-sm mb-3 text-gray-700 dark:text-gray-300">📊 Statistikalar</h3>
                  <div className="space-y-3">
                    {(() => {
                      const insaneData = dashboard.charts.difficultyDist?.find(d => d._id === 'insane');
                      const impossibleData = dashboard.charts.difficultyDist?.find(d => d._id === 'impossible');
                      return (
                        <>
                          <div className="flex items-center justify-between p-2 bg-red-50 dark:bg-red-900/10 rounded-lg">
                            <span className="text-sm font-medium text-red-700 dark:text-red-400">💀 Insane</span>
                            <span className="text-sm font-bold text-red-600">{insaneData?.count || 0} ta</span>
                          </div>
                          <div className="flex items-center justify-between p-2 bg-purple-50 dark:bg-purple-900/10 rounded-lg">
                            <span className="text-sm font-medium text-purple-700 dark:text-purple-400">👻 Impossible</span>
                            <span className="text-sm font-bold text-purple-600">{impossibleData?.count || 0} ta</span>
                          </div>
                          <div className="flex items-center justify-between p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Jami</span>
                            <span className="text-sm font-bold text-gray-600 dark:text-gray-400">
                              {(insaneData?.count || 0) + (impossibleData?.count || 0)} ta
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* Fullscreen snapshot modal (reused) */}
            {/* Live Map */}
            <div className="space-y-1">
                <h3 className="font-bold text-gray-800 dark:text-white">🗺️ Jonli xarita</h3>
                <DynamicUserMap users={realtimeSessions} height="400px" />
            </div>

            {fullscreenSessionKey && (
              <div
                className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
                onClick={() => setFullscreenSessionKey(null)}
              >
                <div
                  className="relative max-w-[96vw] max-h-[92vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => setFullscreenSessionKey(null)}
                    className="absolute -top-10 right-0 text-white bg-red-600 hover:bg-red-700 rounded px-3 py-1 text-sm font-bold"
                    title="Close"
                  >
                    X
                  </button>
                  {(() => {
                    const target = realtimeSessions.find((s) => getSessionKey(s) === fullscreenSessionKey);
                    if (!target?.cameraSnapshot) {
                      return (
                        <div className="w-[70vw] h-[60vh] rounded-lg border border-white/20 bg-black text-white flex items-center justify-center">
                          Kadr kutilmoqda...
                        </div>
                      );
                    }
                    return (
                      <img
                        key={target.cameraSnapshot}
                        src={target.cameraSnapshot}
                        alt={`Snapshot: ${target.name || target.userId || 'Anonymous'}`}
                        className="max-w-[96vw] max-h-[92vh] w-auto h-auto object-contain rounded-lg border border-white/20 bg-black animate-[fadeIn_0.4s_ease-out]"
                      />
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── LOGS TAB ─── */}
        {activeTab === 'logs' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow flex flex-wrap gap-3 items-center">
              <select
                value={logsFilter.type}
                onChange={e => { setLogsFilter(f => ({ ...f, type: e.target.value, page: 1 })); }}
                className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
              >
                <option value="">Barcha turlar</option>
                <option value="page_visit">Page Visit</option>
                <option value="test_start">Test Start</option>
                <option value="test_complete">Test Complete</option>
                <option value="ai_request">AI Request</option>
                <option value="chat_message">Chat Message</option>
                <option value="comment_post">Comment</option>
                <option value="cheat_violation">Cheat Violation</option>
                <option value="injection_attempt">Injection</option>
                <option value="dos_attempt">DoS</option>
                <option value="suspicious">Suspicious</option>
                <option value="block_action">Block Action</option>
                <option value="admin_action">Admin Action</option>
              </select>
              <input
                placeholder="IP bo'yicha filter..."
                value={logsFilter.ip}
                onChange={e => setLogsFilter(f => ({ ...f, ip: e.target.value, page: 1 }))}
                className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm w-40"
              />
              <input
                placeholder="Qidirish..."
                value={logsFilter.search}
                onChange={e => setLogsFilter(f => ({ ...f, search: e.target.value, page: 1 }))}
                className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm w-40"
              />
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <input
                  type="checkbox"
                  checked={logsFilter.suspicious === 'true'}
                  onChange={e => setLogsFilter(f => ({ ...f, suspicious: e.target.checked ? 'true' : '', page: 1 }))}
                />
                ⚠️ Suspicious only
              </label>
              <button onClick={fetchLogs} className="px-4 py-2 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600">
                🔍 Qidirish
              </button>
              <button onClick={handleClearLogs} className="px-4 py-2 bg-red-500 text-white rounded-lg text-sm hover:bg-red-600 ml-auto">
                🗑️ Barchasini tozalash
              </button>
            </div>

            {/* Logs Table */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-400">
                    <th className="px-3 py-2 text-left">Vaqt</th>
                    <th className="px-3 py-2 text-left">Tur</th>
                    <th className="px-3 py-2 text-left">IP</th>
                    <th className="px-3 py-2 text-left">User</th>
                    <th className="px-3 py-2 text-left">Path</th>
                    <th className="px-3 py-2 text-left">Tafsilotlar</th>
                    <th className="px-3 py-2 text-left">🌍</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {logs.map(log => (
                    <tr key={log._id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/30 ${log.isSuspicious ? 'bg-red-50 dark:bg-red-900/10' : ''}`}>
                      <td className="px-3 py-2 whitespace-nowrap">{new Date(log.createdAt).toLocaleString('uz')}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          log.isSuspicious ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                          : log.type === 'ai_request' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
                          : log.type === 'test_start' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                          : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-400'
                        }`}>
                          {log.type}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono">{log.ip}</td>
                      <td className="px-3 py-2">{log.userName || '-'}</td>
                      <td className="px-3 py-2 max-w-[200px] truncate" title={log.path}>{log.path || '-'}</td>
                      <td className="px-3 py-2 max-w-[300px] truncate" title={JSON.stringify(log.details)}>
                        {log.suspiciousReason || (log.details ? JSON.stringify(log.details).substring(0, 80) : '-')}
                      </td>
                      <td className="px-3 py-2">{log.country || '-'}</td>
                      <td className="px-3 py-2">
                        {log.ip && (
                          <button
                            onClick={() => setBlockForm(f => ({ ...f, ip: log.ip, reason: `Blocked from logs: ${log.type}` }))}
                            className="text-red-500 hover:text-red-700"
                            title="Bu IP ni bloklash"
                          >
                            🚫
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {logs.length === 0 && (
                <div className="text-center py-8 text-gray-500 text-sm">Loglar topilmadi</div>
              )}
            </div>
            <Pagination pagination={logsPagination} onPageChange={p => { setLogsFilter(f => ({ ...f, page: p })); setTimeout(fetchLogs, 100); }} />
          </div>
        )}

        {/* ─── SECURITY TAB ─── */}
        {activeTab === 'security' && dashboard && (
          <div className="space-y-6">
            {/* DDoS Status */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-3">🛡️ DDoS / DoS Monitor</h3>
              {dashboard.security.ddosStatus?.length === 0 ? (
                <div className="text-center py-6 text-green-500">
                  <div className="text-3xl mb-2">✅</div>
                  <p className="text-sm">Hozircha DDoS xavfi yo'q</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {dashboard.security.ddosStatus?.map((item, i) => (
                    <div key={i} className={`flex items-center justify-between p-3 rounded-lg ${
                      item.requestCount > 100 ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'
                      : item.requestCount > 50 ? 'bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800'
                      : 'bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800'
                    }`}>
                      <div>
                        <span className="font-mono text-sm">{item.ip}</span>
                        <span className="ml-2 text-xs text-gray-500">({item.totalRequests} total)</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold">
                          {item.requestCount} req/min
                        </span>
                        <button
                          onClick={() => setBlockForm(f => ({ ...f, ip: item.ip, reason: `DDoS suspect: ${item.requestCount} req/min` }))}
                          className="px-3 py-1 bg-red-500 text-white text-xs rounded-lg hover:bg-red-600"
                        >
                          🚫 Block
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Injection Attempts */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-3">💉 Injection & Suspicious Activity</h3>
              {dashboard.security.recentSuspicious?.length === 0 ? (
                <div className="text-center py-6 text-green-500">
                  <div className="text-3xl mb-2">✅</div>
                  <p className="text-sm">Hech qanday injection urinishi yo'q</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[500px] overflow-y-auto">
                  {dashboard.security.recentSuspicious?.map((log, i) => (
                    <div key={i} className="p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-lg">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-red-500 text-white text-[10px] rounded font-medium">
                            {log.type}
                          </span>
                          <span className="font-mono text-sm">{log.ip}</span>
                        </div>
                        <span className="text-xs text-gray-500">{new Date(log.createdAt).toLocaleString('uz')}</span>
                      </div>
                      <p className="text-xs text-red-700 dark:text-red-400">{log.suspiciousReason}</p>
                      <p className="text-xs text-gray-500 mt-1 truncate">{log.path} | UA: {log.userAgent?.substring(0, 60)}</p>
                      <button
                        onClick={() => {
                          setBlockForm(f => ({ ...f, ip: log.ip, reason: log.suspiciousReason }));
                          setActiveTab('blocklist');
                        }}
                        className="mt-2 px-3 py-1 bg-red-500 text-white text-xs rounded hover:bg-red-600"
                      >
                        🚫 IP ni bloklash
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── AI REQUESTS TAB ─── */}
        {activeTab === 'ai' && dashboard && (
          <div className="space-y-6">
            <div className="grid md:grid-cols-3 gap-4">
              <StatCard label="AI Requests" value={dashboard.stats.aiRequests} icon="🤖" color="purple" sub={`${period} ichida`} />
              <StatCard label="Unique AI Users" value={dashboard.charts.aiByUser?.length || 0} icon="👤" color="cyan" />
              <StatCard label="Study Mode" value={dashboard.charts.studyModeUsage?.length || 0} icon="📖" color="green" sub="foydalanuvchilar" />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {/* AI Usage by User */}
              <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
                <h3 className="font-semibold text-sm mb-3 text-gray-700 dark:text-gray-300">👤 AI foydalanish (user bo'yicha)</h3>
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {dashboard.charts.aiByUser?.map((item, i) => (
                    <div key={i} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700/50 rounded-lg text-sm">
                      <span className="text-gray-800 dark:text-gray-200">{item._id || 'Anonymous'}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-purple-600">{item.count} requests</span>
                        <span className="text-xs text-gray-500">
                          {item.lastUsed ? new Date(item.lastUsed).toLocaleDateString('uz') : ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Study Mode Usage */}
              <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
                <h3 className="font-semibold text-sm mb-3 text-gray-700 dark:text-gray-300">📖 Study Mode foydalanish</h3>
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {dashboard.charts.studyModeUsage?.length === 0 ? (
                    <p className="text-gray-500 text-center py-8 text-sm">Study mode ishlatilmagan</p>
                  ) : (
                    dashboard.charts.studyModeUsage?.map((item, i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-green-50 dark:bg-green-900/20 rounded-lg text-sm">
                        <span className="text-gray-800 dark:text-gray-200">{item._id || 'Anonymous'}</span>
                        <span className="font-bold text-green-600">{item.count} requests</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── CONTENT TAB ─── */}
        {activeTab === 'content' && (
          <div className="space-y-6">
            {/* Messages/Comments Section */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    {msgSource === 'chat' ? '💬 Chat xabarlari' : '📝 Izohlar'}
                  </h3>
                  <select
                    value={msgSource}
                    onChange={e => { setMsgSource(e.target.value); setMsgPage(1); }}
                    className="px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                  >
                    <option value="chat">Chat</option>
                    <option value="comments">Comments</option>
                  </select>
                  <input
                    placeholder="Qidirish..."
                    value={msgSearch}
                    onChange={e => setMsgSearch(e.target.value)}
                    className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm w-40"
                  />
                  <button onClick={fetchMessages} className="px-3 py-1.5 bg-blue-500 text-white rounded-lg text-sm">🔍</button>
                </div>
                <button onClick={handleClearAllMessages} className="px-3 py-1.5 bg-red-500 text-white rounded-lg text-xs hover:bg-red-600">
                  🗑️ Barchasini o'chirish
                </button>
              </div>

              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {messages.map(msg => (
                  <div key={msg._id} className="flex items-start justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg group">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-sm text-gray-800 dark:text-gray-200">
                          {msg.sender || msg.userName}
                        </span>
                        {msgSource === 'comments' && msg.testId && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 rounded">
                            {msg.testId}
                          </span>
                        )}
                        <span className="text-[10px] text-gray-400">
                          {new Date(msg.createdAt).toLocaleString('uz')}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 dark:text-gray-400 break-all">
                        {msg.message || msg.text}
                      </p>
                    </div>
                    <div className="ml-3 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                      {msgSource === 'comments' && (msg.userName || msg.sender) && (
                        <button
                          onClick={() => handleQuickBlockCommentUser(msg.userName || msg.sender)}
                          className="px-2 py-1 text-orange-600 hover:bg-orange-100 dark:hover:bg-orange-900/20 rounded"
                          title="Userni commentdan bloklash"
                        >
                          🚫
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteMessage(msg._id)}
                        className="px-2 py-1 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/20 rounded"
                        title="O'chirish"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
                {messages.length === 0 && <p className="text-center text-gray-500 py-6 text-sm">Xabarlar topilmadi</p>}
              </div>
              <Pagination
                pagination={msgPagination}
                onPageChange={p => { setMsgPage(p); setTimeout(fetchMessages, 100); }}
              />
            </div>

            {/* Tests Section */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-800 dark:text-white">📚 Testlar (Database)</h3>
                <button onClick={fetchTests} className="px-3 py-1.5 bg-blue-500 text-white rounded-lg text-sm">🔄 Yangilash</button>
              </div>
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {tests.map(test => (
                  <div key={test._id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg group">
                    <div>
                      <p className="font-medium text-sm text-gray-800 dark:text-gray-200">{test.name}</p>
                      <p className="text-[10px] text-gray-500">
                        📁 {test.folder || 'General'} | 📅 {new Date(test.createdAt).toLocaleDateString('uz')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEditTestOpen(test)}
                        className="px-3 py-1 bg-yellow-500 text-white text-xs rounded-lg hover:bg-yellow-600 opacity-0 group-hover:opacity-100 transition"
                      >
                        ✏️ Edit JSON
                      </button>
                      <button
                        onClick={() => handleDeleteTest(test._id, test.name)}
                        className="px-3 py-1 bg-red-500 text-white text-xs rounded-lg hover:bg-red-600 opacity-0 group-hover:opacity-100 transition"
                      >
                        🗑️ O'chirish
                      </button>
                    </div>
                  </div>
                ))}
                {tests.length === 0 && <p className="text-center text-gray-500 py-6 text-sm">Testlar topilmadi</p>}
              </div>
            </div>

            {/* Edit Test Modal */}
            {editingTest && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-5xl w-full flex flex-col h-[90vh] max-h-[90vh]">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-bold text-lg text-gray-800 dark:text-white">Edit Test: {editingTest.name}</h3>
                    <button
                      type="button"
                      onClick={() => setShowJsonGuideModal(true)}
                      className="text-xs text-blue-600 hover:text-blue-500 hover:underline"
                    >
                      JSON Guide & Template
                    </button>
                  </div>
                  <JsonImageUploader csrfToken={csrfToken} />
                  <textarea
                    className="flex-1 w-full p-3 font-mono text-xs border dark:border-gray-700 bg-gray-50 dark:bg-gray-900 rounded-lg dark:text-white resize-none"
                    value={editTestJson}
                    onChange={(e) => setEditTestJson(e.target.value)}
                  />
                  <div className="flex justify-end gap-3 mt-4">
                    <button
                      onClick={() => setEditingTest(null)}
                      className="px-4 py-2 bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200 rounded-lg"
                    >
                      Bekor qilish
                    </button>
                    <button
                      onClick={handleEditTestSave}
                      className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
                    >
                      Saqlash
                    </button>
                  </div>
                </div>
              </div>
            )}

            {showJsonGuideModal && (
              <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
                  <div className="p-5 border-b dark:border-gray-700 flex items-center justify-between">
                    <h3 className="font-bold text-lg text-gray-800 dark:text-white">JSON Format Guide</h3>
                    <button
                      onClick={() => setShowJsonGuideModal(false)}
                      className="text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                    >
                      X
                    </button>
                  </div>
                  <div className="p-5 overflow-y-auto space-y-4">
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      Use <code>type: "text_input"</code> for written/code answers. These answers are saved for manual admin review and are not auto-scored yet.
                    </p>
                    <pre className="bg-gray-950 text-blue-200 rounded-lg p-4 overflow-x-auto text-xs font-mono">{`{
  "test_questions": [
    {
      "id": 1,
      "type": "choice",
      "question": "What is 2 + 2?",
      "options": {
        "A": "3",
        "B": "4"
      },
      "correct_answer": "B"
    },
    {
      "id": 2,
      "type": "text_input",
      "question": "WRITE SQL CODE:",
      "image_url": "https://example.com/image.png",
      "placeholder": "SELECT ...",
      "answer_format": "auto",
      "language": "sql",
      "grading": "manual"
    }
  ]
}`}</pre>
                    <div className="text-sm text-gray-700 dark:text-gray-300 space-y-2">
                      <p><b>choice:</b> options object and correct_answer are required.</p>
                      <p><b>multi_choice:</b> put multiple answers in correct_answer, for example "A, C".</p>
                      <p><b>matching/drag-drop:</b> use option text like "left -&gt; right" and correct_answer like "A, B, C". For ordered SQL/code assembly, use labels like "1 -&gt; SELECT *", "2 -&gt; FROM TEACHER".</p>
                      <p><b>text_input:</b> do not add options or correct_answer; use grading: "manual".</p>
                      <p><b>image questions:</b> add image_url to any question type.</p>
                    </div>
                  </div>
                  <div className="p-4 border-t dark:border-gray-700 flex justify-end">
                    <button
                      onClick={() => setShowJsonGuideModal(false)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                      Got it
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── PROMO CODES TAB ─── */}
        {activeTab === 'promocodes' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">🎁 Yangi Promo Code Qo'shish</h3>
              <div className="grid md:grid-cols-3 gap-3">
                <input
                  placeholder="Promo Code (masalan: havluckyday)"
                  className="border dark:border-gray-700 bg-gray-50 dark:bg-gray-900 rounded-lg p-2 dark:text-white"
                  value={promoForm.code}
                  onChange={e => setPromoForm({ ...promoForm, code: e.target.value })}
                />
                <select
                  className="border dark:border-gray-700 bg-gray-50 dark:bg-gray-900 rounded-lg p-2 dark:text-white"
                  value={promoForm.action}
                  onChange={e => setPromoForm({ ...promoForm, action: e.target.value })}
                >
                  <option value="">-- Amalni tanlang --</option>
                  <option value="dontgiveup">Dont Give Up</option>
                  <option value="haveluckyday">Have Lucky Day</option>
                  <option value="godmode">God Mode (Toggle)</option>
                  <option value="showhidden">Show Hidden (Toggle)</option>
                  <option value="admin123">Admin 123</option>
                  <option value="upload_privilege">Upload Privilege</option>
                  <option value="copy_paste_privilege">Copy-Paste Privilege</option>
                  <option value="show_correct">Show Correct Answers</option>
                  <option value="sudo_access">Sudo Access (Edit/Remove Tests)</option>
                </select>
                <input
                  placeholder="Eslatma / Izoh (masalan: Imtihon uchun omad)"
                  className="border dark:border-gray-700 bg-gray-50 dark:bg-gray-900 rounded-lg p-2 dark:text-white"
                  value={promoForm.description}
                  onChange={e => setPromoForm({ ...promoForm, description: e.target.value })}
                />
              </div>
              <button
                onClick={handleAddPromoCode}
                disabled={!promoForm.code || !promoForm.action}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 transition"
              >
                Qo'shish
              </button>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow overflow-x-auto">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">Mavjud Promo Codelar</h3>
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b dark:border-gray-700">
                    <th className="p-2 dark:text-gray-300">Code</th>
                    <th className="p-2 dark:text-gray-300">Action</th>
                    <th className="p-2 dark:text-gray-300">Eslatma</th>
                    <th className="p-2 dark:text-gray-300">Amallar</th>
                  </tr>
                </thead>
                <tbody>
                  {promoCodes.map((p) => (
                    <tr key={p._id} className="border-b dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/20">
                      <td className="p-2 font-mono text-blue-600 dark:text-blue-400 font-bold">{p.code}</td>
                      <td className="p-2 dark:text-gray-300">
                        <span className="bg-gray-200 dark:bg-gray-700 px-2 py-1 rounded text-xs">
                          {p.action}
                        </span>
                      </td>
                      <td className="p-2 text-sm text-gray-600 dark:text-gray-400">{p.description}</td>
                      <td className="p-2">
                        <button
                          onClick={() => handleDeletePromoCode(p._id)}
                          className="text-red-500 hover:text-red-700 text-sm"
                        >
                          🗑️ O'chirish
                        </button>
                      </td>
                    </tr>
                  ))}
                  {promoCodes.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center p-4 text-gray-500">Hech qanday promo code topilmadi.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── BLOCKLIST TAB ─── */}
        {activeTab === 'blocklist' && (
          <div className="space-y-6">
            {/* Block Form */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">🚫 Yangi bloklash</h3>
              <div className="grid md:grid-cols-2 lg:grid-cols-6 gap-3">
                <input
                  placeholder="IP manzil"
                  value={blockForm.ip}
                  onChange={e => setBlockForm(f => ({ ...f, ip: e.target.value }))}
                  className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                />
                <input
                  placeholder="Device ID"
                  value={blockForm.deviceId}
                  onChange={e => setBlockForm(f => ({ ...f, deviceId: e.target.value }))}
                  className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                />
                <input
                  placeholder="User name (comments)"
                  value={blockForm.userName}
                  onChange={e => setBlockForm(f => ({ ...f, userName: e.target.value }))}
                  className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                />
                <input
                  placeholder="Sabab"
                  value={blockForm.reason}
                  onChange={e => setBlockForm(f => ({ ...f, reason: e.target.value }))}
                  className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                />
                <select
                  value={blockForm.duration}
                  onChange={e => setBlockForm(f => ({ ...f, duration: e.target.value }))}
                  className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                >
                  <option value="1h">1 soat</option>
                  <option value="24h">24 soat</option>
                  <option value="7d">7 kun</option>
                  <option value="30d">30 kun</option>
                  <option value="permanent">Doimiy</option>
                </select>
                <button
                  onClick={handleBlock}
                  className="px-4 py-2 bg-red-500 text-white rounded-lg text-sm hover:bg-red-600 font-medium"
                >
                  🚫 Bloklash
                </button>
              </div>
            </div>

            {/* Blocked List */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">📋 Bloklangan ro'yxat</h3>
              <div className="space-y-2">
                {blocklist.filter(b => b.isActive).map(item => (
                  <div key={item._id} className="flex items-center justify-between p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-lg">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {item.ip && <span className="font-mono text-sm bg-red-100 dark:bg-red-900/30 px-2 py-0.5 rounded">IP: {item.ip}</span>}
                        {item.deviceId && <span className="font-mono text-sm bg-orange-100 dark:bg-orange-900/30 px-2 py-0.5 rounded">Device: {item.deviceId}</span>}
                        {item.userName && <span className="font-mono text-sm bg-purple-100 dark:bg-purple-900/30 px-2 py-0.5 rounded">User: {item.userName}</span>}
                      </div>
                      <p className="text-xs text-gray-500">
                        📝 {item.reason} | 📅 {new Date(item.blockedAt).toLocaleString('uz')}
                        {item.expiresAt && ` | ⏳ ${new Date(item.expiresAt).toLocaleString('uz')} gacha`}
                        {!item.expiresAt && ' | ♾️ Doimiy'}
                      </p>
                    </div>
                    <button
                      onClick={() => handleUnblock(item._id)}
                      className="px-3 py-1.5 bg-green-500 text-white text-xs rounded-lg hover:bg-green-600"
                    >
                      ✅ Blokdan chiqarish
                    </button>
                  </div>
                ))}
                {blocklist.filter(b => b.isActive).length === 0 && (
                  <div className="text-center py-8 text-gray-500 text-sm">
                    <div className="text-3xl mb-2">✅</div>
                    <p>Bloklangan IP yoki qurilma yo'q</p>
                  </div>
                )}
              </div>

              {/* Inactive (history) */}
              {blocklist.filter(b => !b.isActive).length > 0 && (
                <details className="mt-4">
                  <summary className="text-sm text-gray-500 cursor-pointer hover:text-gray-700">
                    📜 Blokdan chiqarilganlar tarixi ({blocklist.filter(b => !b.isActive).length})
                  </summary>
                  <div className="space-y-2 mt-2">
                    {blocklist.filter(b => !b.isActive).map(item => (
                      <div key={item._id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/30 rounded-lg opacity-60">
                        <div>
                          {item.ip && <span className="font-mono text-xs">IP: {item.ip}</span>}
                          {item.deviceId && <span className="font-mono text-xs ml-2">Device: {item.deviceId}</span>}
                          <span className="text-xs text-gray-500 ml-2">| {item.reason}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </div>
        )}

        {/* ─── PROFANITY TAB ─── */}
        {activeTab === 'profanity' && (
          <div className="space-y-6">
            {/* Add single word */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">➕ Yangi so'z qo'shish</h3>
              <div className="flex gap-3">
                <input
                  placeholder="Yomon so'z kiriting..."
                  value={newBadWord}
                  onChange={e => setNewBadWord(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddBadWord()}
                  className="flex-1 px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                />
                <button
                  onClick={handleAddBadWord}
                  disabled={!newBadWord.trim()}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600 font-medium disabled:opacity-40"
                >
                  ➕ Qo'shish
                </button>
              </div>
            </div>

            {/* Bulk add */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">📦 Ko'plab qo'shish</h3>
              <textarea
                placeholder="So'zlarni vergul yoki yangi qator bilan ajrating...&#10;masalan: bad1, bad2, bad3&#10;yoki har qatorda bittadan"
                value={bulkBadWords}
                onChange={e => setBulkBadWords(e.target.value)}
                rows={4}
                className="w-full px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm resize-y"
              />
              <button
                onClick={handleBulkAddWords}
                disabled={!bulkBadWords.trim()}
                className="mt-2 px-4 py-2 bg-purple-500 text-white rounded-lg text-sm hover:bg-purple-600 font-medium disabled:opacity-40"
              >
                📦 Barchasini qo'shish
              </button>
            </div>

            {/* Custom words */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <h3 className="font-bold text-gray-800 dark:text-white mb-4">
                🔧 Qo'shimcha so'zlar ({profanityData?.custom?.length || 0})
              </h3>
              {profanityData?.custom?.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profanityData.custom.map(word => (
                    <span key={word} className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-full text-sm">
                      <span className="text-red-700 dark:text-red-400">{word}</span>
                      <button
                        onClick={() => handleRemoveBadWord(word)}
                        className="text-red-400 hover:text-red-600 font-bold ml-1"
                        title="O'chirish"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 text-sm text-center py-4">Qo'shimcha so'zlar yo'q. Yuqorida qo'shing.</p>
              )}
            </div>

            {/* Default words */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <details>
                <summary className="font-bold text-gray-800 dark:text-white cursor-pointer hover:text-blue-600">
                  📋 Standart so'zlar ro'yxati ({profanityData?.defaults?.length || 0}) — ochish uchun bosing
                </summary>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {profanityData?.defaults?.map(word => (
                    <span key={word} className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-xs text-gray-600 dark:text-gray-400">
                      {word}
                    </span>
                  ))}
                </div>
              </details>
            </div>

            {/* Stats */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow text-center">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Jami filtrdagi so'zlar: <span className="font-bold text-lg text-red-500">{profanityData?.total || 0}</span>
              </p>
            </div>
          </div>
        )}

        {/* ─── USERS TAB ─── */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Search & Stats */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <input
                  placeholder="Search by name, ID, or IP..."
                  value={usersSearch}
                  onChange={e => { setUsersSearch(e.target.value); fetchUsers(e.target.value); }}
                  className="flex-1 min-w-[200px] px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                />
                <span className="text-sm text-gray-500">Total: <b>{usersData?.total || 0}</b></span>
                <span className="text-sm text-gray-500">IP groups: <b>{usersData?.ipStats?.length || 0}</b></span>
              </div>

              {!usersData ? (
                <p className="text-center text-gray-400 py-8">Loading...</p>
              ) : usersData.users.length === 0 ? (
                <p className="text-center text-gray-400 py-8">No users found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b dark:border-gray-700">
                        <th className="text-left py-2 px-2 cursor-pointer hover:text-blue-500" onClick={() => { setUsersSortBy('lastSeen'); setUsersSortOrder(usersSortOrder === 'desc' ? 'asc' : 'desc'); }}>
                          User {usersSortBy === 'lastSeen' ? (usersSortOrder === 'desc' ? '↓' : '↑') : ''}
                        </th>
                        <th className="text-left py-2 px-2">IPs</th>
                        <th className="text-left py-2 px-2">Multi-IP</th>
                        <th className="text-center py-2 px-2 cursor-pointer hover:text-blue-500" onClick={() => { setUsersSortBy('stars'); setUsersSortOrder(usersSortOrder === 'desc' ? 'asc' : 'desc'); }}>
                          ★ {usersSortBy === 'stars' ? (usersSortOrder === 'desc' ? '↓' : '↑') : ''}
                        </th>
                        <th className="text-center py-2 px-2 cursor-pointer hover:text-blue-500" onClick={() => { setUsersSortBy('testCompletes'); setUsersSortOrder(usersSortOrder === 'desc' ? 'asc' : 'desc'); }}>
                          Tests {usersSortBy === 'testCompletes' ? (usersSortOrder === 'desc' ? '↓' : '↑') : ''}
                        </th>
                        <th className="text-center py-2 px-2">Activity</th>
                        <th className="text-center py-2 px-2">Cheat</th>
                        <th className="text-left py-2 px-2">Browser / OS</th>
                        <th className="text-left py-2 px-2">Last Seen</th>
                        <th className="text-center py-2 px-2">Online</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usersData.users.map((user, i) => (
                        <tr key={user.userName} className="border-b dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30 cursor-pointer" onClick={() => { setSelectedUser(user.userName); fetchUserDetail(user.userName); }}>
                          <td className="py-2 px-2">
                            <div className="font-medium">{user.userName}</div>
                            {user.userId && <div className="text-[10px] text-gray-400 font-mono">{user.userId}</div>}
                            {user.registeredAt && <div className="text-[10px] text-gray-400">Since: {new Date(user.registeredAt).toLocaleDateString()}</div>}
                          </td>
                          <td className="py-2 px-2">
                            <div className="flex flex-wrap gap-1">
                              {user.ips.slice(0, 3).map(ip => (
                                <span key={ip} className="text-[10px] font-mono bg-gray-100 dark:bg-gray-700 px-1 rounded">{ip}</span>
                              ))}
                              {user.ips.length > 3 && <span className="text-[10px] text-gray-400">+{user.ips.length - 3}</span>}
                            </div>
                          </td>
                          <td className="py-2 px-2">
                            {user.multiAccountIps.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {user.accountCountOnIps.map(a => (
                                  <span key={a.ip} className="text-[10px] font-mono bg-red-100 dark:bg-red-900/30 text-red-600 px-1 rounded" title={`${a.count} accounts: ${a.accounts.join(', ')}`}>
                                    {a.ip}:{a.count}
                                  </span>
                                ))}
                              </div>
                            ) : <span className="text-xs text-gray-400">—</span>}
                          </td>
                          <td className="text-center py-2 px-2">
                            <span className="font-bold text-yellow-500">{user.stars}</span>
                          </td>
                          <td className="text-center py-2 px-2">
                            <div className="font-medium">{user.testCompletes}</div>
                            <div className="text-[10px] text-gray-400">{user.testStarts} started</div>
                          </td>
                          <td className="text-center py-2 px-2">
                            <div className="text-xs">{user.totalActivities}</div>
                            {user.aiRequests > 0 && <div className="text-[10px] text-blue-400">AI: {user.aiRequests}</div>}
                          </td>
                          <td className="text-center py-2 px-2">
                            {user.cheatViolations > 0 ? (
                              <span className="text-red-500 font-bold">{user.cheatViolations} ⚠</span>
                            ) : <span className="text-xs text-gray-400">—</span>}
                          </td>
                          <td className="py-2 px-2">
                            <div className="text-xs">{user.browsers.join(', ') || '—'}</div>
                            <div className="text-[10px] text-gray-400">{user.os.join(', ') || '—'}</div>
                          </td>
                          <td className="py-2 px-2">
                            <div className="text-xs whitespace-nowrap">
                              {user.lastSeen ? new Date(user.lastSeen).toLocaleString() : '—'}
                            </div>
                            {user.countries.length > 0 && <div className="text-[10px] text-gray-400">{user.countries.join(', ')}</div>}
                          </td>
                          <td className="text-center py-2 px-2">
                            {user.isOnline ? (
                              <span className="inline-block w-2 h-2 rounded-full bg-green-500" title="Online" />
                            ) : (
                              <span className="inline-block w-2 h-2 rounded-full bg-gray-300 dark:bg-gray-600" title="Offline" />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* IP Sharing Groups */}
            {usersData?.ipStats?.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
                <h3 className="font-bold text-gray-800 dark:text-white mb-3">🔄 IP Sharing (multi-account)</h3>
                <div className="space-y-2">
                  {usersData.ipStats.map(stat => (
                    <div key={stat.ip} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700/30 rounded-lg">
                      <span className="font-mono text-xs">{stat.ip}</span>
                      <span className="text-xs text-red-500 font-bold">{stat.accountCount} accounts</span>
                      <span className="text-xs text-gray-500">{stat.accounts.join(', ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto" onClick={() => { setSelectedUser(null); setUserDetail(null); }}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-4xl w-full my-8 animate-in fade-in zoom-in duration-200" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                👤 {selectedUser}
                {userDetail?.activeSession ? <span className="w-2 h-2 rounded-full bg-green-500" title="Online" /> : <span className="w-2 h-2 rounded-full bg-gray-400" title="Offline" />}
              </h2>
              <button onClick={() => { setSelectedUser(null); setUserDetail(null); }} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
            </div>

            {userDetailLoading ? (
              <div className="p-8 text-center text-gray-400">Loading user data...</div>
            ) : userDetail ? (
              <div className="p-4 space-y-4 max-h-[80vh] overflow-y-auto">
                {/* Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3 text-center">
                    <div className="text-xs text-gray-500">Stars</div>
                    <div className="text-xl font-bold text-yellow-500">{userDetail.user?.stars ?? '—'}</div>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3 text-center">
                    <div className="text-xs text-gray-500">Tests</div>
                    <div className="text-xl font-bold">{userDetail.stats?.testCompletes ?? 0} / {userDetail.stats?.testStarts ?? 0}</div>
                    <div className="text-[10px] text-gray-400">completed / started</div>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3 text-center">
                    <div className="text-xs text-gray-500">AI Requests</div>
                    <div className="text-xl font-bold text-blue-500">{userDetail.stats?.aiRequests ?? 0}</div>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3 text-center">
                    <div className="text-xs text-gray-500">Cheat Violations</div>
                    <div className={`text-xl font-bold ${userDetail.stats?.cheatViolations > 0 ? 'text-red-500' : 'text-gray-400'}`}>{userDetail.stats?.cheatViolations ?? 0}</div>
                  </div>
                </div>

                {/* IPs */}
                <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                  <h4 className="font-semibold text-sm mb-2">🌐 IP Addresses</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(userDetail.ips || []).map((ip, i) => (
                      <span key={i} className="text-xs font-mono bg-gray-200 dark:bg-gray-600 px-2 py-0.5 rounded" title={`${ip.count} activities`}>
                        {ip._id} <span className="text-gray-400">({ip.count})</span>
                      </span>
                    ))}
                    {(userDetail.ips || []).length === 0 && <span className="text-xs text-gray-400">No IP data</span>}
                  </div>
                </div>

                {/* Active Session (if online) */}
                {userDetail.activeSession && (
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                    <h4 className="font-semibold text-sm mb-2">🟢 Active Session</h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                      <div><span className="text-gray-500">Status:</span> {userDetail.activeSession.status}</div>
                      <div><span className="text-gray-500">Device:</span> {userDetail.activeSession.device}</div>
                      <div><span className="text-gray-500">IP:</span> {userDetail.activeSession.ip}</div>
                      <div><span className="text-gray-500">Location:</span> {[userDetail.activeSession.country, userDetail.activeSession.city].filter(Boolean).join(', ') || '—'}</div>
                      <div><span className="text-gray-500">GPS:</span> {userDetail.activeSession.lat ? `${userDetail.activeSession.lat}, ${userDetail.activeSession.lng} (±${userDetail.activeSession.gpsAccuracy}m)` : '—'}</div>
                      <div><span className="text-gray-500">GPS Source:</span> {userDetail.activeSession.locationSource || '—'}</div>
                      <div><span className="text-gray-500">Camera:</span> {userDetail.activeSession.cameraStatus || '—'}{userDetail.activeSession.hasCameraSnapshot ? ' 📸' : ''}</div>
                      <div><span className="text-gray-500">Theme:</span> {userDetail.activeSession.theme}</div>
                      <div><span className="text-gray-500">Stars:</span> {userDetail.activeSession.stars}</div>
                      {userDetail.activeSession.testId && (
                        <>
                          <div><span className="text-gray-500">Test:</span> {userDetail.activeSession.testId.substring(0, 12)}...</div>
                          <div><span className="text-gray-500">Progress:</span> {userDetail.activeSession.progress}/{userDetail.activeSession.total}</div>
                          <div><span className="text-gray-500">Difficulty:</span> {userDetail.activeSession.difficulty}</div>
                        </>
                      )}
                      <div className="col-span-2"><span className="text-gray-500">Last seen:</span> {new Date(userDetail.activeSession.lastUpdated).toLocaleString()}</div>
                    </div>
                  </div>
                )}

                {/* Browsers / OS */}
                <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                  <h4 className="font-semibold text-sm mb-2">💻 Browsers & Devices</h4>
                  <div className="space-y-1.5">
                    {(userDetail.userAgents || []).map((ua, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span><span className="font-medium">{ua.browser}</span> on <span className="font-medium">{ua.os}</span></span>
                        <span className="text-gray-400 text-[10px]">{ua.count} visits | Last: {new Date(ua.lastSeen).toLocaleDateString()}</span>
                      </div>
                    ))}
                    {(userDetail.userAgents || []).length === 0 && <span className="text-xs text-gray-400">No browser data</span>}
                  </div>
                </div>

                {/* Test History */}
                {(userDetail.leaderboardEntries || []).length > 0 && (
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                    <h4 className="font-semibold text-sm mb-2">📝 Test History</h4>
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {userDetail.leaderboardEntries.map((e, i) => (
                        <div key={i} className="flex items-center justify-between text-xs py-1 border-b dark:border-gray-600/30 last:border-0">
                          <span className="truncate max-w-[250px]">{e.testName}</span>
                          <span className="text-gray-500">{e.score}/{e.total} • {e.difficulty}</span>
                          <span className="text-gray-400 text-[10px]">{new Date(e.date).toLocaleDateString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Activity */}
                <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                  <h4 className="font-semibold text-sm mb-2">📋 Recent Activity (last 50)</h4>
                  <div className="space-y-1 max-h-60 overflow-y-auto">
                    {userDetail.recentActivities.map((a, i) => (
                      <div key={i} className="flex items-center justify-between text-xs py-1 border-b dark:border-gray-600/30 last:border-0">
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded font-mono ${a.isSuspicious ? 'bg-red-100 dark:bg-red-900/30 text-red-600' : 'bg-gray-200 dark:bg-gray-600'}`}>{a.type}</span>
                          {a.path && <span className="text-gray-400">{a.path}</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          {a.country && <span className="text-gray-400">{a.country}</span>}
                          <span className="text-gray-400">{new Date(a.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                    {userDetail.recentActivities.length === 0 && <span className="text-xs text-gray-400">No activity</span>}
                  </div>
                </div>

                {/* Same IP Users */}
                {(userDetail.sameIPUsers || []).length > 0 && (
                  <div className="bg-gray-50 dark:bg-gray-700/30 rounded-lg p-3">
                    <h4 className="font-semibold text-sm mb-2 text-red-600">⚠️ Same IP Users</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {userDetail.sameIPUsers.map((u, i) => (
                        <span key={i} className="text-xs font-mono bg-red-100 dark:bg-red-900/30 text-red-600 px-2 py-0.5 rounded">{u.userName}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-red-400">Failed to load user data</div>
            )}
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      <ConfirmModal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false })}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
      />
    </div>
  );
}
