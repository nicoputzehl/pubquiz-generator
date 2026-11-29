const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** 1536 → "1,5 KB" (deutsches Zahlenformat). */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '–';
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < UNITS.length - 1) {
    n /= 1024;
    i++;
  }
  const digits = i === 0 ? 0 : 1;
  return `${n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${UNITS[i]}`;
}
