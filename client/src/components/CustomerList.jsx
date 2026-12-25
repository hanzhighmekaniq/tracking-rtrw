import { ChevronRight, MapPin, Pencil, Search, Wifi, WifiOff, X } from 'lucide-react';
import { formatRelativeTime } from '../utils/format.js';

export function CustomerList({
  customers,
  summary,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  onSelectCustomer,
  nowMs,
}) {
  const normalizedSearch = search.trim().toLowerCase();

  const filtered = customers.filter((c) => {
    if (filter === 'offline' && c.status !== 'offline') return false;
    if (filter === 'online' && c.status !== 'online') return false;
    if (!normalizedSearch) return true;
    const haystack = [
      c.username,
      c.display_name,
      c.current_ip,
      c.address,
      c.node_name,
      c.comment,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const tabs = [
    { id: 'all', label: 'Semua', count: summary.total },
    { id: 'offline', label: 'Offline', count: summary.offline },
    { id: 'online', label: 'Online', count: summary.online },
  ];

  return (
    <section
      aria-label="Daftar Pelanggan PPPoE"
      className="rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="border-b border-slate-200 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Filter status pelanggan"
            className="inline-grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 sm:w-auto"
          >
            {tabs.map((tab) => {
              const active = filter === tab.id;
              const isOfflineAlert = tab.id === 'offline' && tab.count > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onFilterChange(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                      isOfflineAlert
                        ? 'bg-rose-100 text-rose-700'
                        : active
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari nama, IP, atau ODP..."
              aria-label="Cari pelanggan"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {search ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Hapus pencarian"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-4 py-10 text-center">
          {filter === 'offline' && summary.total > 0 && !normalizedSearch ? (
            <div className="mx-auto max-w-sm space-y-1.5">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Wifi className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Semua {summary.online} pelanggan sedang online
              </p>
              <p className="text-xs text-slate-500">
                Tidak ada koneksi PPPoE yang terputus saat ini.
              </p>
            </div>
          ) : customers.length === 0 ? (
            <div className="mx-auto max-w-sm space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">
                Belum ada data pelanggan PPPoE
              </p>
              <p className="text-xs text-slate-500">
                Pasang script MikroTik di router Anda, lalu tunggu sinkronisasi pertama (maksimal 1 menit).
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-sm space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">
                Tidak ada hasil yang cocok
              </p>
              <p className="text-xs text-slate-500">
                Coba ubah kata kunci pencarian atau pilih tab filter lain.
              </p>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Mobile compact list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {filtered.map((c) => {
              const isOffline = c.status === 'offline';
              const primaryName = c.display_name || c.username;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCustomer(c)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-slate-100 ${
                      isOffline ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            isOffline ? 'bg-rose-600' : 'bg-emerald-600'
                          }`}
                        />
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {primaryName}
                        </span>
                        {c.display_name ? (
                          <span className="truncate text-xs text-slate-500">
                            ({c.username})
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-4.5 text-xs text-slate-600 tabular-nums">
                        {isOffline ? (
                          <span className="font-medium text-rose-700">
                            Mati {formatRelativeTime(c.last_offline_at, nowMs)}
                          </span>
                        ) : (
                          <span className="text-emerald-700">
                            Up {c.uptime_str || 'aktif'}
                          </span>
                        )}
                        <span>{c.current_ip || '-'}</span>
                        {c.node_name ? (
                          <span className="inline-flex items-center gap-0.5 text-slate-500">
                            <MapPin className="h-3 w-3" />
                            {c.node_name}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Desktop / Tablet full table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Uptime / Putus</th>
                  <th className="px-4 py-3">ODP &amp; Alamat</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const isOffline = c.status === 'offline';
                  return (
                    <tr
                      key={c.id}
                      className={
                        isOffline
                          ? 'bg-rose-50/40 hover:bg-rose-50/70'
                          : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isOffline ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                            <WifiOff className="h-3 w-3" />
                            Offline
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <Wifi className="h-3 w-3" />
                            Online
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {c.display_name || c.username}
                        </div>
                        {c.display_name ? (
                          <div className="text-xs text-slate-500">Secret: {c.username}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                        {c.current_ip || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {isOffline ? (
                          <span className="font-medium text-rose-700">
                            Putus {formatRelativeTime(c.last_offline_at, nowMs)}
                          </span>
                        ) : (
                          <span className="text-slate-700">{c.uptime_str || '-'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {c.node_name ? (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                              <MapPin className="h-3 w-3" />
                              {c.node_name}
                            </span>
                          ) : null}
                          <span>{c.address || (c.node_name ? '' : '-')}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectCustomer(c)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
