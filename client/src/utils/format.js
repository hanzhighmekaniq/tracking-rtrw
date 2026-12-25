export function formatDurationSec(totalSec) {
  if (totalSec === null || totalSec === undefined || !Number.isFinite(Number(totalSec))) {
    return '-';
  }
  const sec = Math.max(0, Math.floor(Number(totalSec)));
  if (sec < 60) return `${sec} detik`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} menit`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return remMins > 0 ? `${hours}j ${remMins}m` : `${hours} jam`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}h ${remHours}j` : `${days} hari`;
}

export function formatRelativeTime(timestampMs, nowMs = Date.now()) {
  if (!timestampMs) return 'Belum ada data';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 10) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik lalu`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}

export function formatTimestamp(timestampMs) {
  if (!timestampMs) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestampMs));
}
