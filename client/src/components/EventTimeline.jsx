import { ArrowDownLeft, ArrowUpRight, History } from 'lucide-react';
import { formatDurationSec, formatTimestamp } from '../utils/format.js';

export function EventTimeline({ events }) {
  return (
    <section
      aria-label="Riwayat Koneksi"
      className="rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-semibold text-slate-900">Riwayat Putus / Nyambung</h2>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">{events.length} terbaru</span>
      </div>

      {events.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-900">Belum ada riwayat kejadian</p>
          <p className="mt-1 text-xs text-slate-500">
            Saat ada pelanggan PPPoE putus atau terhubung kembali, catatannya akan muncul di sini.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {events.map((evt) => {
            const isOnline = evt.event_type === 'online';
            const label = evt.display_name || evt.customer_username;
            return (
              <li key={evt.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      isOnline
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {isOnline ? (
                      <ArrowUpRight className="h-4 w-4" />
                    ) : (
                      <ArrowDownLeft className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {label}{' '}
                      <span className={isOnline ? 'text-emerald-700' : 'text-rose-700'}>
                        {isOnline ? 'kembali online' : 'terputus (offline)'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {evt.ip ? `IP ${evt.ip} · ` : ''}
                      {evt.duration_sec !== null && evt.duration_sec !== undefined
                        ? isOnline
                          ? `Sempat mati ${formatDurationSec(evt.duration_sec)}`
                          : `Aktif selama ${formatDurationSec(evt.duration_sec)}`
                        : evt.source === 'sync'
                          ? 'Terdeteksi saat sinkronisasi'
                          : 'Event real-time router'}
                    </p>
                  </div>
                </div>

                <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                  {formatTimestamp(evt.created_at)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
