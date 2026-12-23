import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_FILTERS, type Filters } from '../src/lib/types'
import { buildQuery, ExaError, searchInvestors, toInvestor } from './exa'

const f = (p: Partial<Filters>): Filters => ({ ...structuredClone(EMPTY_FILTERS), ...p })
const page = (summary: Record<string, unknown>, url = 'https://www.example-ventures.com/about') => ({ url, title: 'Example', summary: JSON.stringify(summary) })
const at = '2026-12-14T00:00:00.000Z'

describe('buildQuery', () => {
  it('turns filters and keywords into one request', () => {
    const q = buildQuery({ query: 'women founders', filters: f({ stages: ['Seed'], sectors: ['Fintech'], regions: ['Africa'], chequeMin: 100_000, chequeMax: 1_000_000 }) })
    expect(q).toContain('Seed stage')
    expect(q).toContain('Fintech startups')
    expect(q).toContain('in Africa')
    expect(q).toContain('$100K and $1M')
    expect(q.endsWith('women founders')).toBe(true)
  })
})

describe('toInvestor', () => {
  it('keeps only stated fields and never invents values', () => {
    const i = toInvestor(page({ isInvestor: true, name: 'Example Ventures', investorType: 'Unknown', country: 'Kenya', stages: ['Seed', 'Mega'], sectors: [], chequeMinUsd: 0, chequeMaxUsd: 500000, publicEmail: 'not an email', portfolioCompanies: ['Payly'] }), at)!
    expect(i.id).toBe('web_example-ventures-com')
    expect(i.type).toBeNull()
    expect(i.region).toBe('Africa')
    expect(i.stages).toEqual(['Seed'])
    expect(i.chequeMin).toBeNull()
    expect(i.chequeMax).toBe(500000)
    expect(i.publicEmail).toBeNull()
    expect(i.portfolio[0]).toMatchObject({ companyName: 'Payly', round: null, date: null })
    expect(i.website).toBe('https://example-ventures.com')
    expect(i.provenance).toMatchObject({ source: 'Exa web search', sourceUrl: 'https://www.example-ventures.com/about', retrievedAt: at, verified: false })
  })

  it('keeps a published email and drops pages that are not an investor', () => {
    expect(toInvestor(page({ isInvestor: true, name: 'X', investorType: 'Angel', publicEmail: 'pitch@x.vc' }), at)!.publicEmail).toBe('pitch@x.vc')
    expect(toInvestor(page({ isInvestor: false, name: 'Top 50 VCs' }), at)).toBeNull()
    expect(toInvestor({ url: 'https://a.com', summary: 'not json' }, at)).toBeNull()
  })
})

describe('searchInvestors', () => {
  it('sends the schema with x-api-key and de-duplicates sites', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      results: [page({ isInvestor: true, name: 'A', investorType: 'Venture Capital' }), page({ isInvestor: true, name: 'A again', investorType: 'Venture Capital' }, 'https://example-ventures.com/team')],
      costDollars: { total: 0.03 },
    })))
    const out = await searchInvestors({ query: 'fintech', filters: f({}) }, 'k', fetchMock as unknown as typeof fetch)
    expect(out.results).toHaveLength(1)
    expect(out.costDollars).toBe(0.03)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.exa.ai/search')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('k')
    const body = JSON.parse(init.body as string)
    expect(body.contents.summary.schema.properties.isInvestor.type).toBe('boolean')
    expect(body.numResults).toBe(25)
  })

  it('explains Exa errors plainly', async () => {
    const out = searchInvestors({ query: 'x', filters: f({}) }, 'k', (async () => new Response('', { status: 402 })) as unknown as typeof fetch)
    await expect(out).rejects.toThrow(ExaError)
    await expect(out).rejects.toThrow(/out of credits/)
  })
})

describe('API route', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

  it('reports whether Exa is configured', async () => {
    const { GET } = await import('../api/investors/search')
    vi.stubEnv('EXA_API_KEY', '')
    expect(await (await GET()).json()).toEqual({ configured: false })
    vi.stubEnv('EXA_API_KEY', 'k')
    expect(await (await GET()).json()).toEqual({ configured: true })
  })

  it('refuses callers who are not signed in', async () => {
    const { POST } = await import('../api/investors/search')
    vi.stubEnv('EXA_API_KEY', 'k')
    const res = await POST(new Request('http://x/api/investors/search', { method: 'POST', body: JSON.stringify({ query: 'fintech' }) }))
    expect(res.status).toBe(401)
  })
})
