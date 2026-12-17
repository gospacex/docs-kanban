// Small display helpers for the doc rows: bytes and mtimes are not panel-legible as raw numbers.

/** "3023 B" / "12.4 KB" / "1.2 MB" for one file. */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** "2026-03-18 14:20" for one mtime (epoch milliseconds). */
export function formatTime(ms: number): string {
  if (!ms) return '—'
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** A docx/xlsx/pdf badge tone: binary files read as neutral, text as accent. */
export function typeTone(ext: string): 'neutral' | 'accent' | 'warning' {
  if (ext === 'txt' || ext === 'md') return 'accent'
  return 'neutral'
}
