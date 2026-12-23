/**
 * POST /api/investors/search  → live investor results from Exa (signed-in users only)
 * GET  /api/investors/search  → { configured } so the app knows whether live search is on
 * Runs on Vercel (and in `npm run dev` through vite.config.ts). EXA_API_KEY stays here.
 */
import { EMPTY_FILTERS, type Filters } from '../../src/lib/types'
import { ExaError, searchInvestors } from '../../server/exa'

const env = (k: string) => (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[k]
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

// Per-instance limit to stop accidental loops from burning Exa credits.
const recent = new Map<string, number[]>()
const LIMIT = 20 // searches per user per 10 minutes
function allow(user: string) {
  const now = Date.now()
  const hits = (recent.get(user) ?? []).filter((t) => now - t < 600_000)
  if (hits.length >= LIMIT) return false
  hits.push(now); recent.set(user, hits)
  return true
}

/** Confirms the caller is signed in to this Supabase project. */
async function userFrom(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const url = env('VITE_SUPABASE_URL') ?? env('SUPABASE_URL')
  const anon = env('VITE_SUPABASE_ANON_KEY') ?? env('SUPABASE_ANON_KEY')
  if (!token || !url || !anon) return null
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, authorization: `Bearer ${token}` } }).catch(() => null)
  if (!r?.ok) return null
  const u = (await r.json()) as { id?: string }
  return u.id ?? null
}

const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12) : [])
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

function parse(body: unknown): { query: string; filters: Filters } | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { query?: unknown; filters?: Record<string, unknown> }
  const f = b.filters ?? {}
  const query = typeof b.query === 'string' ? b.query.slice(0, 300) : ''
  const filters: Filters = {
    ...EMPTY_FILTERS,
    regions: list(f.regions) as Filters['regions'], investorTypes: list(f.investorTypes) as Filters['investorTypes'],
    stages: list(f.stages) as Filters['stages'], sectors: list(f.sectors) as Filters['sectors'],
    chequeMin: num(f.chequeMin), chequeMax: num(f.chequeMax),
    portfolio: typeof f.portfolio === 'string' ? f.portfolio.slice(0, 80) : '', include: list(f.include).map((s) => s.slice(0, 80)),
  }
  return { query, filters }
}

export async function GET() {
  return json({ configured: !!env('EXA_API_KEY') })
}

export async function POST(req: Request) {
  const key = env('EXA_API_KEY')
  if (!key) return json({ error: 'Live investor search isn’t configured: EXA_API_KEY is missing on the server.' }, 503)
  const user = await userFrom(req)
  if (!user) return json({ error: 'Sign in to search live investor data.' }, 401)
  const input = parse(await req.json().catch(() => null))
  if (!input) return json({ error: 'Invalid request.' }, 400)
  const f = input.filters
  if (!input.query.trim() && !f.regions.length && !f.investorTypes.length && !f.stages.length && !f.sectors.length && f.chequeMin == null && f.chequeMax == null && !f.portfolio && !f.include.length) {
    return json({ error: 'Describe the investors you’re looking for, or add a filter.' }, 400)
  }
  if (!allow(user)) return json({ error: 'You’ve run a lot of searches in the last few minutes. Wait a little and try again.' }, 429)
  try {
    return json(await searchInvestors(input, key))
  } catch (e) {
    if (e instanceof ExaError) return json({ error: e.message }, e.status)
    return json({ error: 'Live search failed unexpectedly. Try again.' }, 500)
  }
}
