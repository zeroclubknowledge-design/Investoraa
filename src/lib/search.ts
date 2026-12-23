import { DEMO } from './demo-data'
import {
  type Company, type Entity, type EntityType, type Filters, type Investor, type Person, type SortState, type Smartlist,
  INVESTOR_TYPES, REGIONS, SECTORS, STAGES, PERSON_ROLES, EMPTY_FILTERS,
} from './types'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Text indexed for keyword search on each entity. */
export function haystack(e: Entity, entity: EntityType): string {
  if (entity === 'investors') {
    const i = e as Investor
    return norm([i.name, i.type, i.city, i.country, i.region, i.description, i.thesis ?? '', i.sectors.join(' '), i.stages.join(' '),
      i.portfolio.map((p) => p.companyName).join(' ')].join(' '))
  }
  if (entity === 'companies') {
    const c = e as Company
    return norm([c.name, c.sector, c.city, c.country, c.region, c.description, c.stage].join(' '))
  }
  const p = e as Person
  return norm([p.name, p.title, p.role, p.orgName, p.city, p.country, p.region, p.bio].join(' '))
}

/** Matches every term; a "quoted phrase" must appear exactly. */
export function matchesQuery(text: string, query: string): boolean {
  const q = norm(query.trim())
  if (!q) return true
  const phrases = [...q.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim()).filter(Boolean)
  const rest = q.replace(/"[^"]*"/g, ' ').split(/\s+/).filter(Boolean)
  return phrases.every((p) => text.includes(p)) && rest.every((t) => text.includes(t))
}

export function monthsBetween(dateIso: string, now: Date): number {
  const d = new Date(dateIso)
  return (now.getTime() - d.getTime()) / (864e5 * 30.44)
}

export function applyFilters(entity: EntityType, rows: Entity[], query: string, f: Filters, ctx: { now: Date; smartlists: Smartlist[]; excluded: string[] }): Entity[] {
  const list = f.smartlistId ? ctx.smartlists.find((s) => s.id === f.smartlistId) : null
  const inList = list ? new Set(list.items.map((i) => i.entityId)) : null
  const include = f.include.map(norm)
  return rows.filter((row) => {
    if (inList && !inList.has(row.id)) return false
    if (!matchesQuery(haystack(row, entity), query)) return false
    if (f.regions.length && (!row.region || !f.regions.includes(row.region))) return false
    if (entity === 'investors') {
      const i = row as Investor
      if (ctx.excluded.includes(i.id) || f.exclude.includes(i.id)) return false
      if (include.length && !include.some((n) => norm(i.name).includes(n))) return false
      if (f.investorTypes.length && (!i.type || !f.investorTypes.includes(i.type))) return false
      if (f.stages.length && !f.stages.some((s) => i.stages.includes(s))) return false
      if (f.sectors.length && !f.sectors.some((s) => i.sectors.includes(s))) return false
      // Cheque range overlap: the investor's range must intersect the requested range.
      if (f.chequeMin != null && (i.chequeMax ?? i.chequeMin ?? -1) < f.chequeMin) return false
      if (f.chequeMax != null && (i.chequeMin ?? i.chequeMax ?? Infinity) > f.chequeMax) return false
      if (f.portfolio.trim() && !i.portfolio.some((p) => norm(p.companyName).includes(norm(f.portfolio.trim())))) return false
      if (f.hasWebsite && !i.website) return false
      if (f.hasThesis && !i.thesis) return false
      if (f.hasPortfolio && i.portfolio.length === 0) return false
      if (f.lastFunding !== 'any') {
        if (!i.lastFundingDate) return false
        if (f.lastFunding === 'custom') {
          if (f.fundedFrom && i.lastFundingDate < f.fundedFrom) return false
          if (f.fundedTo && i.lastFundingDate > f.fundedTo) return false
        } else {
          const m = monthsBetween(i.lastFundingDate, ctx.now)
          const [lo, hi] = f.lastFunding === '4-12' ? [4, 12] : [12, 24]
          if (m < lo || m > hi) return false
        }
      }
    }
    if (entity === 'companies') {
      const c = row as Company
      if (f.sectors.length && !f.sectors.includes(c.sector)) return false
      if (f.stages.length && !f.stages.includes(c.stage)) return false
      if (f.hasWebsite && !c.website) return false
    }
    if (entity === 'people') {
      const p = row as Person
      if (f.roles.length && !f.roles.includes(p.role)) return false
      if (f.hasWebsite && !p.profileUrl) return false
    }
    return true
  })
}

export function sortRows(entity: EntityType, rows: Entity[], sort: SortState): Entity[] {
  if (!sort) return rows
  const get = (r: Entity): string | number => {
    const v = (r as Record<string, unknown>)[sort.key]
    if (entity === 'investors' && sort.key === 'cheque') return (r as Investor).chequeMax ?? -1
    if (sort.key === 'location') return `${r.country} ${r.city}`
    if (Array.isArray(v)) return v.length
    if (v == null) return sort.dir === 'asc' ? '￿' : ''
    return typeof v === 'number' ? v : String(v).toLowerCase()
  }
  const dir = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = get(a); const y = get(b)
    return x < y ? -dir : x > y ? dir : 0
  })
}

export function datasetFor(entity: EntityType): Entity[] {
  return DEMO[entity]
}

export function activeFilterCount(f: Filters): number {
  let n = f.regions.length + f.investorTypes.length + f.stages.length + f.sectors.length + f.roles.length + f.include.length + f.exclude.length
  if (f.chequeMin != null) n++
  if (f.chequeMax != null) n++
  if (f.lastFunding !== 'any') n++
  if (f.portfolio.trim()) n++
  if (f.hasWebsite) n++
  if (f.hasThesis) n++
  if (f.hasPortfolio) n++
  if (f.smartlistId) n++
  return n
}

/**
 * Turns a plain-English request into filters with fixed keyword rules.
 * This is NOT an AI model: it only recognises the listed vocabulary, and the
 * UI says so. It exists so the "suggest filters" journey works before an AI
 * provider is configured.
 */
export function parseRequest(text: string): { entity: EntityType; filters: Filters; query: string; matched: string[] } {
  const t = norm(text)
  const f: Filters = structuredClone(EMPTY_FILTERS)
  const matched: string[] = []
  let entity: EntityType = 'investors'
  if (/\b(compan(y|ies)|startups?)\b/.test(t) && !/\binvestors?\b/.test(t)) entity = 'companies'
  if (/\b(people|partners?|associates?|founders?|person)\b/.test(t) && !/\binvestors?\b/.test(t)) entity = 'people'

  for (const r of REGIONS) if (t.includes(norm(r))) { f.regions.push(r); matched.push(r) }
  const regionAlias: Record<string, (typeof REGIONS)[number]> = { us: 'North America', usa: 'North America', america: 'North America', latam: 'Latin America', eu: 'Europe', european: 'Europe', african: 'Africa', asian: 'Asia', australia: 'Oceania' }
  for (const [k, v] of Object.entries(regionAlias)) if (new RegExp(`\\b${k}\\b`).test(t) && !f.regions.includes(v)) { f.regions.push(v); matched.push(v) }

  for (const s of STAGES) if (t.includes(norm(s))) { f.stages.push(s); matched.push(s) }
  if (/\bpreseed\b/.test(t) && !f.stages.includes('Pre-seed')) { f.stages.push('Pre-seed'); matched.push('Pre-seed') }
  if (f.stages.includes('Pre-seed') && f.stages.includes('Seed') && !/\bseed\b/.test(t.replace(/pre-?seed/g, ''))) f.stages = f.stages.filter((s) => s !== 'Seed')

  const sectorAlias: Record<string, (typeof SECTORS)[number]> = { fintech: 'Fintech', payments: 'Fintech', health: 'Health', healthtech: 'Health', climate: 'Climate', energy: 'Climate', consumer: 'Consumer', b2b: 'Enterprise SaaS', saas: 'Enterprise SaaS', enterprise: 'Enterprise SaaS', edtech: 'Education', education: 'Education', ai: 'AI & Data', data: 'AI & Data', logistics: 'Logistics', agritech: 'Agritech', agriculture: 'Agritech' }
  for (const [k, v] of Object.entries(sectorAlias)) if (new RegExp(`\\b${k}\\b`).test(t) && !f.sectors.includes(v)) { f.sectors.push(v); matched.push(v) }

  const typeAlias: Record<string, (typeof INVESTOR_TYPES)[number]> = { vc: 'Venture Capital', 'venture capital': 'Venture Capital', angel: 'Angel', angels: 'Angel', accelerator: 'Accelerator', 'micro vc': 'Micro VC', 'family office': 'Family Office', corporate: 'Corporate Venture', grant: 'Grant Provider', grants: 'Grant Provider', 'private equity': 'Private Equity' }
  for (const [k, v] of Object.entries(typeAlias)) if (new RegExp(`\\b${k}\\b`).test(t) && !f.investorTypes.includes(v)) { f.investorTypes.push(v); matched.push(v) }
  if (f.investorTypes.includes('Micro VC')) f.investorTypes = f.investorTypes.filter((x) => x !== 'Venture Capital')

  for (const r of PERSON_ROLES) if (new RegExp(`\\b${norm(r)}s?\\b`).test(t)) { f.roles.push(r); matched.push(r) }

  const money = t.match(/(?:under|below|up to|max(?:imum)?)\s*\$?\s*(\d+(?:\.\d+)?)\s*(k|m|million)?/)
  if (money) { f.chequeMax = toAmount(money[1], money[2]); matched.push(`≤ ${money[0].replace(/^\D+/, '$')}`) }
  const minMoney = t.match(/(?:over|above|at least|min(?:imum)?)\s*\$?\s*(\d+(?:\.\d+)?)\s*(k|m|million)?/)
  if (minMoney) { f.chequeMin = toAmount(minMoney[1], minMoney[2]); matched.push(`≥ ${minMoney[0].replace(/^\D+/, '$')}`) }
  if (/\brecent(ly)?\b|last year|past year/.test(t)) { f.lastFunding = '4-12'; matched.push('Funded 4–12 months ago') }
  if (entity !== 'investors') { f.investorTypes = []; f.chequeMin = null; f.chequeMax = null; f.lastFunding = 'any' }
  if (entity !== 'people') f.roles = []
  if (entity === 'people') { f.stages = []; f.sectors = [] }
  // Summarise from the final filters so dropped or duplicate keywords never show.
  const summary: string[] = [...f.regions, ...f.investorTypes, ...f.stages, ...f.sectors, ...f.roles]
  if (f.chequeMin != null) summary.push(`Cheque ≥ ${fmtAmount(f.chequeMin)}`)
  if (f.chequeMax != null) summary.push(`Cheque ≤ ${fmtAmount(f.chequeMax)}`)
  if (f.lastFunding === '4-12') summary.push('Invested 4–12 months ago')
  return { entity, filters: f, query: '', matched: matched.length ? summary : [] }
}

const fmtAmount = (n: number) => (n >= 1e6 ? `$${n / 1e6}M` : n >= 1e3 ? `$${n / 1e3}K` : `$${n}`)

function toAmount(n: string, unit?: string) {
  const v = parseFloat(n)
  return unit === 'k' ? v * 1e3 : unit === 'm' || unit === 'million' ? v * 1e6 : v
}
