import { useCallback, useEffect, useState } from 'react';
import { History, LogOut, Radio, RefreshCw, Users, Wifi, WifiOff } from 'lucide-react';
import { api, subscribeDashboardStream } from '../api.js';
import { CustomerEditSheet } from '../components/CustomerEditSheet.jsx';
import { CustomerList } from '../components/CustomerList.jsx';
import { EventTimeline } from '../components/EventTimeline.jsx';
import { RouterStatusBar } from '../components/RouterStatusBar.jsx';

export function DashboardPage({ user, onLoggedOut }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [streamStatus, setStreamStatus] = useState('connecting');
  const [activeView, setActiveView] = useState('monitor'); // 'monitor' | 'history'
  const [filter, setFilter] = useState('all'); // 'all' | 'offline' | 'online'
  const [search, setSearch] = useState('');
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadSnapshot = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setRefreshing(true);
      try {
        const data = await api.getDashboard();
        setSnapshot(data);
        setError('');
      } catch (err) {
        if (err.status === 401) {
          onLoggedOut();
          return;
        }
        setError(err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onLoggedOut],
  );

  useEffect(() => {
    loadSnapshot({ silent: true });
    const unsubscribe = subscribeDashboardStream({
      onUpdate: (data) => {
        setSnapshot(data);
        setError('');
        setLoading(false);
      },
      onStatusChange: setStreamStatus,
    });

    const clockTimer = setInterval(() => {
      setNowMs(Date.now());
    }, 10000);

    return () => {
      unsubscribe();
      clearInterval(clockTimer);
    };
  }, [loadSnapshot]);

  async function handleLogout() {
    await api.logout().catch(() => {});
    onLoggedOut();
  }

  function handleCustomerSaved(updated) {
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
      };
    });
  }

  function handleNodeCreated(newNode) {
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        nodes: [...(prev.nodes || []), newNode].sort((a, b) => a.name.localeCompare(b.name)),
      };
    });
  }

  const summary = snapshot?.summary || { total: 0, online: 0, offline: 0 };

  return (
    <div className="min-h-dvh bg-slate-50 pb-20 sm:pb-8">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">Monitor RTRW</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700"
              title="Status koneksi live ke server"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  streamStatus === 'connected' ? 'bg-emerald-600' : 'bg-amber-500'
                }`}
              />
              <span className="hidden sm:inline">
                {streamStatus === 'connected' ? 'Live' : 'Menghubungkan...'}
              </span>
            </span>

            <button
              type="button"
              onClick={() => loadSnapshot()}
              disabled={refreshing}
              aria-label="Muat ulang data"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label={`Keluar (${user.username})`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 pt-4">
        {error ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadSnapshot()}
              className="shrink-0 font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        ) : null}

        {loading && !snapshot ? (
          <div className="space-y-4" aria-busy="true">
            <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="grid grid-cols-3 gap-3">
              <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        ) : (
          <>
            <RouterStatusBar router={snapshot?.router} nowMs={nowMs} />

            {/* Summary KPI Strip */}
            <section aria-label="Ringkasan PPPoE" className="grid grid-cols-3 gap-2.5 sm:gap-4">
              <button
                type="button"
                onClick={() => {
                  setActiveView('monitor');
                  setFilter('offline');
                }}
                className={`rounded-xl border p-3 text-left transition-colors sm:p-4 ${
                  summary.offline > 0
                    ? 'border-rose-200 bg-rose-50 hover:bg-rose-100/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-medium ${
                      summary.offline > 0 ? 'text-rose-700' : 'text-slate-500'
                    }`}
                  >
                    Offline
                  </span>
                  <WifiOff
                    className={`h-4 w-4 ${
                      summary.offline > 0 ? 'text-rose-600' : 'text-slate-400'
                    }`}
                  />
                </div>
                <p
                  className={`mt-1 text-2xl font-bold tabular-nums sm:text-3xl ${
                    summary.offline > 0 ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {summary.offline}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveView('monitor');
                  setFilter('online');
                }}
                className="rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:bg-slate-50 sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-emerald-700">Online</span>
                  <Wifi className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums sm:text-3xl">
                  {summary.online}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveView('monitor');
                  setFilter('all');
                }}
                className="rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:bg-slate-50 sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Total</span>
                  <Users className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums sm:text-3xl">
                  {summary.total}
                </p>
              </button>
            </section>

            {/* Desktop view switcher */}
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => setActiveView('monitor')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  activeView === 'monitor'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900'
                }`}
              >
                <Users className="h-4 w-4" />
                Daftar Pelanggan
              </button>
              <button
                type="button"
                onClick={() => setActiveView('history')}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  activeView === 'history'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900'
                }`}
              >
                <History className="h-4 w-4" />
                Riwayat Kejadian
              </button>
            </div>

            {activeView === 'monitor' ? (
              <CustomerList
                customers={snapshot?.customers || []}
                summary={summary}
                filter={filter}
                onFilterChange={setFilter}
                search={search}
                onSearchChange={setSearch}
                onSelectCustomer={setEditingCustomer}
                nowMs={nowMs}
              />
            ) : (
              <EventTimeline events={snapshot?.events || []} />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t border-slate-200 bg-white/95 backdrop-blur-xs sm:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveView('monitor')}
          className={`flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
            activeView === 'monitor' ? 'text-blue-600' : 'text-slate-500'
          }`}
        >
          <Users className="h-5 w-5" />
          <span>Pantau</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('history')}
          className={`flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
            activeView === 'history' ? 'text-blue-600' : 'text-slate-500'
          }`}
        >
          <History className="h-5 w-5" />
          <span>Riwayat</span>
        </button>
      </nav>

      <CustomerEditSheet
        customer={editingCustomer}
        nodes={snapshot?.nodes || []}
        onClose={() => setEditingCustomer(null)}
        onSaved={handleCustomerSaved}
        onNodeCreated={handleNodeCreated}
      />
    </div>
  );
}
