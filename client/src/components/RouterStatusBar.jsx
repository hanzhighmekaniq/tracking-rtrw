import { AlertTriangle, CheckCircle2, Clock, Cpu, MemoryStick, Router } from 'lucide-react';
import { formatRelativeTime } from '../utils/format.js';

export function RouterStatusBar({ router, nowMs }) {
  const hasHeartbeat = Boolean(router?.last_heartbeat_at);
  const isStale = Boolean(router?.isStale);
  const cpu = router?.cpu_load;
  const freeRam = router?.free_ram_mb;

  const cpuTone =
    cpu === null || cpu === undefined
      ? 'bg-slate-200'
      : cpu >= 85
        ? 'bg-rose-600'
        : cpu >= 65
          ? 'bg-amber-500'
          : 'bg-emerald-600';

  return (
    <section
      aria-label="Status Router"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Router className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                {router?.name || 'MikroTik'}
              </h2>
              {router?.version ? (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                  v{router.version}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              Update terakhir: {formatRelativeTime(router?.last_heartbeat_at, nowMs)}
            </p>
          </div>
        </div>

        {hasHeartbeat ? (
          isStale ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              Sinyal Terputus
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Router Aktif
            </span>
          )
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            Menunggu Data Router
          </span>
        )}
      </div>

      {hasHeartbeat && isStale ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          MikroTik tidak mengirim heartbeat lebih dari 2 menit. Periksa listrik pusat atau koneksi internet ISP.
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 sm:p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Cpu className="h-3.5 w-3.5" />
            <span>CPU</span>
          </div>
          <div className="mt-1 text-base font-semibold text-slate-900 tabular-nums sm:text-lg">
            {cpu !== null && cpu !== undefined ? `${Math.round(cpu)}%` : '-'}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-200 ${cpuTone}`}
              style={{ width: `${Math.min(100, Math.max(0, Number(cpu || 0)))}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 sm:p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <MemoryStick className="h-3.5 w-3.5" />
            <span>RAM Bebas</span>
          </div>
          <div className="mt-1 text-base font-semibold text-slate-900 tabular-nums sm:text-lg">
            {freeRam !== null && freeRam !== undefined ? `${Math.round(freeRam)} MB` : '-'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {router?.total_ram_mb ? `dari ${Math.round(router.total_ram_mb)} MB` : 'Memori tersisa'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 sm:p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            <span>Uptime</span>
          </div>
          <div className="mt-1 truncate text-base font-semibold text-slate-900 tabular-nums sm:text-lg">
            {router?.uptime || '-'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Waktu nyala router</div>
        </div>
      </div>
    </section>
  );
}
