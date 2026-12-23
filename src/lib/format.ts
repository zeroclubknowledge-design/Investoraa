export function money(n: number | null | undefined, currency = 'USD'): string {
  if (n == null) return 'Not available'
  const sym = currency === 'USD' ? '$' : `${currency} `
  if (n >= 1e9) return `${sym}${trim(n / 1e9)}B`
  if (n >= 1e6) return `${sym}${trim(n / 1e6)}M`
  if (n >= 1e3) return `${sym}${trim(n / 1e3)}K`
  return `${sym}${n}`
}
const trim = (v: number) => (Math.round(v * 10) / 10).toString()

export const chequeRange = (min: number | null, max: number | null) =>
  min != null && max != null ? `${money(min)} – ${money(max)}` : min != null ? `From ${money(min)}` : max != null ? `Up to ${money(max)}` : 'Not available'

export function date(iso: string | null | undefined): string {
  if (!iso) return 'Not available'
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function relative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.round(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  if (d < 30) return `${d}d ago`
  return date(iso)
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 ** 2).toFixed(1)} MB`
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

/** Stable hue for a record's monogram, kept inside the blue family. */
export function monoTone(id: string): number {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % 4
}

export function toCsv(rows: Record<string, string | number | null>[]): string {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
}

export function download(name: string, content: Blob | string, type = 'text/csv') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const today = () => new Date().toISOString().slice(0, 10)
