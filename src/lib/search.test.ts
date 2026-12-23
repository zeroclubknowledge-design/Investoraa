import { describe, expect, it } from 'vitest'
import { activeFilterCount, applyFilters, matchesQuery, parseRequest, sortRows } from './search'
import { DEMO } from './demo-data'
import { EMPTY_FILTERS, type Filters, type Investor } from './types'

const ctx = { now: new Date('2026-12-14'), smartlists: [], excluded: [] as string[] }
const f = (p: Partial<Filters>): Filters => ({ ...structuredClone(EMPTY_FILTERS), ...p })

describe('demo dataset', () => {
  it('is deterministic and labelled unverified', () => {
    expect(DEMO.investors.length).toBe(64)
    expect(DEMO.investors.every((i) => i.provenance.verified === false && i.provenance.lastVerified === null)).toBe(true)
    expect(new Set(DEMO.investors.map((i) => i.id)).size).toBe(64)
  })
})

describe('keyword search', () => {
  it('requires every term and supports exact phrases', () => {
    expect(matchesQuery('seed fintech london', 'fintech london')).toBe(true)
    expect(matchesQuery('seed fintech london', 'fintech paris')).toBe(false)
    expect(matchesQuery('series a fintech', '"series a"')).toBe(true)
    expect(matchesQuery('series b and a', '"series a"')).toBe(false)
    expect(matchesQuery('sao paulo', 'São')).toBe(true)
  })
})

describe('filters', () => {
  it('regions and types narrow the result set', () => {
    const all = applyFilters('investors', DEMO.investors, '', f({}), ctx)
    const eu = applyFilters('investors', DEMO.investors, '', f({ regions: ['Europe'] }), ctx) as Investor[]
    expect(all.length).toBe(64)
    expect(eu.length).toBeGreaterThan(0)
    expect(eu.every((i) => i.region === 'Europe')).toBe(true)
    const angels = applyFilters('investors', DEMO.investors, '', f({ investorTypes: ['Angel'] }), ctx) as Investor[]
    expect(angels.every((i) => i.type === 'Angel')).toBe(true)
  })
  it('cheque range uses overlap', () => {
    const r = applyFilters('investors', DEMO.investors, '', f({ chequeMin: 1_000_000, chequeMax: 2_000_000 }), ctx) as Investor[]
    expect(r.every((i) => i.chequeMax! >= 1_000_000 && i.chequeMin! <= 2_000_000)).toBe(true)
  })
  it('exclusions beat inclusions', () => {
    const target = DEMO.investors[0]
    const r = applyFilters('investors', DEMO.investors, '', f({ include: [target.name], exclude: [target.id] }), ctx)
    expect(r.find((x) => x.id === target.id)).toBeUndefined()
  })
  it('workspace exclusions hide investors', () => {
    const r = applyFilters('investors', DEMO.investors, '', f({}), { ...ctx, excluded: [DEMO.investors[1].id] })
    expect(r.length).toBe(63)
  })
  it('date filter drops undated investors', () => {
    const r = applyFilters('investors', DEMO.investors, '', f({ lastFunding: '12-24' }), ctx) as Investor[]
    expect(r.every((i) => i.lastFundingDate !== null)).toBe(true)
  })
  it('smartlist filter keeps only listed records', () => {
    const list = { id: 'l', name: 'x', description: '', visibility: 'Private' as const, createdAt: '', items: [{ entity: 'investors' as const, entityId: DEMO.investors[2].id, fitReason: '', notes: '', priority: 'Medium' as const, addedAt: '' }] }
    const r = applyFilters('investors', DEMO.investors, '', f({ smartlistId: 'l' }), { ...ctx, smartlists: [list] })
    expect(r.map((x) => x.id)).toEqual([DEMO.investors[2].id])
  })
  it('counts active filters', () => {
    expect(activeFilterCount(f({}))).toBe(0)
    expect(activeFilterCount(f({ regions: ['Asia', 'Europe'], chequeMin: 5, hasThesis: true }))).toBe(4)
  })
})

describe('sorting', () => {
  it('sorts by name both ways', () => {
    const asc = sortRows('investors', DEMO.investors, { key: 'name', dir: 'asc' })
    const desc = sortRows('investors', DEMO.investors, { key: 'name', dir: 'desc' })
    expect(asc[0].name.localeCompare(asc[1].name)).toBeLessThanOrEqual(0)
    expect(desc[0].name).toBe(asc[asc.length - 1].name)
  })
})

describe('rule-based request parsing', () => {
  it('maps the PRD example to filters', () => {
    const r = parseRequest('Find seed investors in Europe interested in B2B fintech')
    expect(r.entity).toBe('investors')
    expect(r.filters.stages).toEqual(['Seed'])
    expect(r.filters.regions).toEqual(['Europe'])
    expect(r.filters.sectors).toEqual(expect.arrayContaining(['Fintech', 'Enterprise SaaS']))
  })
  it('reads cheque limits and pre-seed', () => {
    const r = parseRequest('Angels in Africa backing pre-seed health under $100k')
    expect(r.filters.stages).toEqual(['Pre-seed'])
    expect(r.filters.chequeMax).toBe(100_000)
    expect(r.filters.investorTypes).toEqual(['Angel'])
  })
  it('summarises each final filter once', () => {
    const r = parseRequest('Angels in Africa backing pre-seed health under $100k')
    expect(r.matched).toEqual(['Africa', 'Angel', 'Pre-seed', 'Health', 'Cheque ≤ $100K'])
  })
  it('detects people searches', () => {
    expect(parseRequest('Partners at climate funds in North America').entity).toBe('people')
  })
})
