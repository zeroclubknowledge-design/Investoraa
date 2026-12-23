/**
 * Exa investor search (server only: it needs EXA_API_KEY).
 * Exa finds public pages about investors, then extracts Investoraa's fields from
 * each page with a JSON schema. Fields a page doesn't state stay empty; nothing is guessed.
 */
import { INVESTOR_TYPES, SECTORS, STAGES, type Filters, type Investor, type InvestorType, type Region, type Sector, type Stage } from '../src/lib/types'

export const EXA_URL = 'https://api.exa.ai/search'
export const MAX_RESULTS = 25

export type SearchInput = { query: string; filters: Filters }
export type SearchOutput = { results: Investor[]; query: string; costDollars: number | null; retrievedAt: string }
export class ExaError extends Error { constructor(message: string, readonly status: number) { super(message) } }

const fmt = (n: number) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${n}`)

/** Turns the keyword and filters into one natural-language request for Exa. */
export function buildQuery({ query, filters: f }: SearchInput): string {
  const who = f.investorTypes.length ? f.investorTypes.map((t) => (t === 'Angel' ? 'angel investor networks' : `${t.toLowerCase()} firms`)).join(' or ') : 'venture capital firms, angel networks, accelerators and other startup investors'
  const parts = [who]
  if (f.stages.length) parts.push(`investing at ${f.stages.join(' or ')} stage`)
  if (f.sectors.length) parts.push(`in ${f.sectors.join(' or ')} startups`)
  if (f.regions.length) parts.push(`in ${f.regions.join(' or ')}`)
  if (f.chequeMin != null && f.chequeMax != null) parts.push(`with cheque sizes between ${fmt(f.chequeMin)} and ${fmt(f.chequeMax)}`)
  else if (f.chequeMin != null) parts.push(`with cheques of at least ${fmt(f.chequeMin)}`)
  else if (f.chequeMax != null) parts.push(`with cheques up to ${fmt(f.chequeMax)}`)
  if (f.portfolio.trim()) parts.push(`that have invested in ${f.portfolio.trim()}`)
  if (f.include.length) parts.push(`such as ${f.include.join(', ')}`)
  const q = query.trim()
  return `${parts.join(' ')}${q ? `. ${q}` : ''}`.slice(0, 900)
}

/** The fields Exa extracts from each page. */
export const SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Investor',
  type: 'object',
  properties: {
    isInvestor: { type: 'boolean', description: 'True only if this page is the own site or profile of one organisation or individual that invests in startups (fund, angel network, accelerator, family office, corporate venture arm, grant provider). False for news articles, lists of many investors, or startups.' },
    name: { type: 'string', description: 'The investor’s name' },
    investorType: { type: 'string', enum: [...INVESTOR_TYPES, 'Unknown'] },
    city: { type: 'string', description: 'Headquarters city, or empty if not stated' },
    country: { type: 'string', description: 'Headquarters country in English, or empty if not stated' },
    stages: { type: 'array', items: { type: 'string', enum: [...STAGES] }, description: 'Stages it invests at, only if stated' },
    sectors: { type: 'array', items: { type: 'string', enum: [...SECTORS] }, description: 'Sectors it invests in, only if stated' },
    chequeMinUsd: { type: 'number', description: 'Smallest typical cheque in USD, or 0 if not stated' },
    chequeMaxUsd: { type: 'number', description: 'Largest typical cheque in USD, or 0 if not stated' },
    fundSizeUsd: { type: 'number', description: 'Current fund size in USD, or 0 if not stated' },
    description: { type: 'string', description: 'One factual sentence on who they are' },
    thesis: { type: 'string', description: 'Their stated investment thesis in one or two sentences, or empty' },
    portfolioCompanies: { type: 'array', items: { type: 'string' }, description: 'Up to 8 portfolio company names listed on the page' },
    publicEmail: { type: 'string', description: 'A general contact email address printed on this page (e.g. hello@ or pitch@), exactly as written, or empty. Never guess or construct one.' },
  },
  required: ['isInvestor', 'name', 'investorType'],
} as const

const COUNTRY_REGION: Record<string, Region> = {}
const add = (r: Region, list: string) => list.split(',').forEach((c) => { COUNTRY_REGION[c.trim().toLowerCase()] = r })
add('North America', 'united states,usa,us,canada,mexico')
add('Latin America', 'brazil,argentina,chile,colombia,peru,uruguay,costa rica,ecuador,guatemala,panama,dominican republic,venezuela,bolivia,paraguay')
add('Europe', 'united kingdom,uk,england,scotland,ireland,france,germany,spain,portugal,italy,netherlands,belgium,luxembourg,switzerland,austria,sweden,norway,denmark,finland,iceland,estonia,latvia,lithuania,poland,czech republic,czechia,slovakia,hungary,romania,bulgaria,greece,croatia,slovenia,serbia,ukraine,cyprus,malta')
add('Africa', 'nigeria,kenya,south africa,egypt,ghana,morocco,rwanda,ethiopia,tanzania,uganda,senegal,côte d’ivoire,ivory coast,tunisia,cameroon,zambia,zimbabwe,botswana,mauritius,namibia,algeria,benin,togo,mozambique,angola,malawi,democratic republic of the congo')
add('Asia', 'india,china,japan,south korea,korea,singapore,indonesia,vietnam,philippines,thailand,malaysia,pakistan,bangladesh,sri lanka,hong kong,taiwan,united arab emirates,uae,saudi arabia,qatar,israel,turkey,türkiye,jordan,bahrain,kuwait,oman,kazakhstan,nepal')
add('Oceania', 'australia,new zealand,fiji,papua new guinea')

const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null)
const pickAll = <T extends string>(v: unknown, allowed: readonly T[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is T => allowed.includes(x as T)))] : [])
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

type ExaResult = { id?: string; url: string; title?: string; publishedDate?: string | null; summary?: string | Record<string, unknown> }

/** Turns one Exa result into an Investor, or null when the page isn't a single investor. */
export function toInvestor(r: ExaResult, retrievedAt: string): Investor | null {
  let d: Record<string, unknown>
  try { d = typeof r.summary === 'string' ? JSON.parse(r.summary) : (r.summary ?? {}) } catch { return null }
  if (d.isInvestor !== true) return null
  const name = str(d.name, 120) || str(r.title, 120)
  if (!name) return null
  let host = ''
  try { host = new URL(r.url).hostname.replace(/^www\./, '') } catch { return null }
  const country = str(d.country, 60)
  const type = INVESTOR_TYPES.includes(d.investorType as InvestorType) ? (d.investorType as InvestorType) : null
  let chequeMin = amount(d.chequeMinUsd); let chequeMax = amount(d.chequeMaxUsd)
  if (chequeMin != null && chequeMax != null && chequeMin > chequeMax) [chequeMin, chequeMax] = [chequeMax, chequeMin]
  const email = str(d.publicEmail, 120)
  const portfolio = (Array.isArray(d.portfolioCompanies) ? d.portfolioCompanies : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 8)
  return {
    id: `web_${host.replace(/[^a-z0-9]+/gi, '-')}`,
    name,
    type,
    city: str(d.city, 60),
    country,
    region: COUNTRY_REGION[country.toLowerCase()] ?? null,
    stages: pickAll<Stage>(d.stages, STAGES),
    sectors: pickAll<Sector>(d.sectors, SECTORS),
    chequeMin, chequeMax,
    currency: 'USD',
    description: str(d.description) || `Found on ${host}.`,
    thesis: str(d.thesis, 600) || null,
    website: `https://${host}`,
    portfolio: portfolio.map((companyName, i) => ({ companyId: `web_co_${host}_${i}`, companyName, round: null, date: null })),
    lastFundingDate: null,
    fundSize: amount(d.fundSizeUsd),
    hasVerifiedContact: false,
    publicEmail: EMAIL.test(email) ? email : null,
    provenance: { source: 'Exa web search', verified: false, lastVerified: null, sourceUrl: r.url, retrievedAt, publishedDate: r.publishedDate ?? null },
  }
}

/** Calls Exa and returns normalised investors. `fetchImpl` is injectable for tests. */
export async function searchInvestors(input: SearchInput, apiKey: string, fetchImpl: typeof fetch = fetch): Promise<SearchOutput> {
  const query = buildQuery(input)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 45_000)
  let res: Response
  try {
    res = await fetchImpl(EXA_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({
        query,
        type: 'auto',
        category: 'company',
        numResults: MAX_RESULTS,
        contents: { summary: { query: 'Extract the details of this startup investor', schema: SCHEMA } },
      }),
    })
  } catch (e) {
    throw new ExaError((e as Error).name === 'AbortError' ? 'Exa took too long to respond. Try again.' : 'Couldn’t reach Exa. Try again.', 504)
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    const map: Record<number, [string, number]> = {
      401: ['The Exa API key is invalid. Check EXA_API_KEY in the server settings.', 502],
      402: ['The Exa account is out of credits. Top it up in the Exa dashboard.', 502],
      429: ['Exa’s rate limit was reached. Wait a moment and try again.', 429],
    }
    const [msg, status] = map[res.status] ?? [`Exa returned an error (${res.status}).`, 502]
    throw new ExaError(msg, status)
  }
  const body = (await res.json()) as { results?: ExaResult[]; costDollars?: { total?: number } }
  const retrievedAt = new Date().toISOString()
  const seen = new Set<string>()
  const results = (body.results ?? []).map((r) => toInvestor(r, retrievedAt)).filter((x): x is Investor => !!x && !seen.has(x.id) && !!seen.add(x.id))
  return { results, query, costDollars: body.costDollars?.total ?? null, retrievedAt }
}
