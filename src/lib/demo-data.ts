/**
 * Demo dataset. Every record here is FICTIONAL and generated from a fixed seed so
 * the search, filter and CRM flows can be exercised before a licensed investor
 * data provider is connected. Nothing in it is a real firm, company or person,
 * and the UI labels it "Demo data — unverified" wherever it appears.
 */
import {
  type Company, type Investor, type Person, type Provenance, type Region, type Sector, type Stage,
  type InvestorType, type PersonRole, INVESTOR_TYPES, SECTORS, STAGES,
} from './types'

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = rng(20261214)
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rand() * a.length)]
const some = <T,>(a: readonly T[], min: number, max: number): T[] => {
  const n = min + Math.floor(rand() * (max - min + 1))
  const copy = [...a]; const out: T[] = []
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0])
  return out
}

const PROV: Provenance = { source: 'Demo seed', verified: false, lastVerified: null }
/** Fixed reference date for the seeded timeline, so the dataset never shifts. */
export const DEMO_REFERENCE_DATE = new Date('2026-12-01T00:00:00Z')
const daysAgo = (d: number) => new Date(DEMO_REFERENCE_DATE.getTime() - d * 864e5).toISOString().slice(0, 10)

const CITIES: { city: string; country: string; region: Region }[] = [
  { city: 'San Francisco', country: 'United States', region: 'North America' },
  { city: 'New York', country: 'United States', region: 'North America' },
  { city: 'Austin', country: 'United States', region: 'North America' },
  { city: 'Toronto', country: 'Canada', region: 'North America' },
  { city: 'São Paulo', country: 'Brazil', region: 'Latin America' },
  { city: 'Mexico City', country: 'Mexico', region: 'Latin America' },
  { city: 'Bogotá', country: 'Colombia', region: 'Latin America' },
  { city: 'London', country: 'United Kingdom', region: 'Europe' },
  { city: 'Berlin', country: 'Germany', region: 'Europe' },
  { city: 'Paris', country: 'France', region: 'Europe' },
  { city: 'Stockholm', country: 'Sweden', region: 'Europe' },
  { city: 'Lagos', country: 'Nigeria', region: 'Africa' },
  { city: 'Nairobi', country: 'Kenya', region: 'Africa' },
  { city: 'Cape Town', country: 'South Africa', region: 'Africa' },
  { city: 'Cairo', country: 'Egypt', region: 'Africa' },
  { city: 'Singapore', country: 'Singapore', region: 'Asia' },
  { city: 'Bengaluru', country: 'India', region: 'Asia' },
  { city: 'Tokyo', country: 'Japan', region: 'Asia' },
  { city: 'Sydney', country: 'Australia', region: 'Oceania' },
  { city: 'Auckland', country: 'New Zealand', region: 'Oceania' },
]

const FIRM_A = ['Northwind', 'Bluefield', 'Halcyon', 'Ironbark', 'Lumen', 'Meridian', 'Kestrel', 'Tidewater', 'Solstice', 'Granite',
  'Cobalt Peak', 'Arbor', 'Harbourline', 'Juniper', 'Vantage Hill', 'Quarry', 'Elmstead', 'Sablewood', 'Brightwater', 'Westmark',
  'Orchid', 'Redwing', 'Silverline', 'Atlas Bay', 'Ember', 'Foxglove', 'Saltmarsh', 'Copperleaf', 'Highgate', 'Riverstone']
const FIRM_B: Record<InvestorType, string[]> = {
  'Venture Capital': ['Ventures', 'Capital', 'Partners'],
  Angel: ['Angels', 'Angel Network', 'Syndicate'],
  Accelerator: ['Labs', 'Accelerator', 'Launchpad'],
  'Micro VC': ['Seed Fund', 'Micro Fund', 'Early'],
  'Family Office': ['Family Office', 'Holdings', 'Family Capital'],
  'Corporate Venture': ['Corporate Ventures', 'CVC', 'Innovation Fund'],
  'Grant Provider': ['Foundation', 'Innovation Grants', 'Trust'],
  'Private Equity': ['Equity', 'Growth Equity', 'Capital Group'],
}
const CO_A = ['Pay', 'Med', 'Grid', 'Leaf', 'Cargo', 'Learn', 'Loop', 'Nova', 'Bolt', 'Kite', 'Harvest', 'Signal', 'Pulse', 'Vault', 'Orbit', 'Sprout', 'Relay', 'Ledger', 'Crate', 'Beacon']
const CO_B = ['ly', 'stack', 'wise', 'hub', 'base', 'flow', 'nest', 'works', 'ify', 'io', 'mint', 'path', 'line', 'craft', 'field']
const FIRST = ['Amara', 'Kofi', 'Lena', 'Mateo', 'Priya', 'Jonas', 'Chloé', 'Tunde', 'Aiko', 'Diego', 'Nadia', 'Felix', 'Zara', 'Omar', 'Ingrid',
  'Rafael', 'Mei', 'Samuel', 'Leila', 'Hugo', 'Ama', 'Ravi', 'Sofia', 'Ethan', 'Yara', 'Noah', 'Imani', 'Lucas', 'Hana', 'Kwame']
const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Hartmann', 'Mensah', 'Rao', 'Silva', 'Tanaka', 'Haddad', 'Novak', 'Adeyemi', 'Costa', 'Walsh',
  'Kimani', 'Fischer', 'Nakamura', 'Ibrahim', 'Duarte', 'Bennett', 'Osei', 'Kaur', 'Larsen', 'Petrov', 'Achebe', 'Romero']

const SECTOR_LINES: Record<Sector, string> = {
  Fintech: 'payments, lending and financial infrastructure',
  Health: 'digital health, care delivery and diagnostics',
  Climate: 'energy transition, carbon and resource efficiency',
  Consumer: 'consumer brands, marketplaces and commerce',
  'Enterprise SaaS': 'B2B software and workflow automation',
  Education: 'learning platforms and workforce skills',
  'AI & Data': 'applied AI, data infrastructure and developer tools',
  Logistics: 'supply chain, mobility and last-mile delivery',
  Agritech: 'food systems and agricultural technology',
}

const CHEQUES: Record<InvestorType, [number, number][]> = {
  'Venture Capital': [[500_000, 3_000_000], [1_000_000, 8_000_000], [2_000_000, 15_000_000]],
  Angel: [[10_000, 100_000], [25_000, 250_000]],
  Accelerator: [[50_000, 150_000], [100_000, 500_000]],
  'Micro VC': [[100_000, 750_000], [250_000, 1_500_000]],
  'Family Office': [[250_000, 2_000_000], [1_000_000, 10_000_000]],
  'Corporate Venture': [[500_000, 5_000_000], [2_000_000, 20_000_000]],
  'Grant Provider': [[20_000, 250_000], [50_000, 500_000]],
  'Private Equity': [[10_000_000, 50_000_000], [20_000_000, 100_000_000]],
}

const STAGE_FOR: Record<InvestorType, Stage[]> = {
  'Venture Capital': ['Seed', 'Series A', 'Series B'],
  Angel: ['Pre-seed', 'Seed'],
  Accelerator: ['Pre-seed', 'Seed'],
  'Micro VC': ['Pre-seed', 'Seed', 'Series A'],
  'Family Office': ['Seed', 'Series A', 'Series B', 'Growth'],
  'Corporate Venture': ['Series A', 'Series B', 'Growth'],
  'Grant Provider': ['Pre-seed', 'Seed'],
  'Private Equity': ['Series B', 'Growth'],
}

function slug(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '') }

// Companies first, so investor portfolios can point at them.
const companies: Company[] = []
const usedCo = new Set<string>()
while (companies.length < 54) {
  const name = pick(CO_A) + pick(CO_B)
  if (usedCo.has(name)) continue
  usedCo.add(name)
  const loc = pick(CITIES); const sector = pick(SECTORS); const stage = pick(STAGES)
  companies.push({
    id: `co_${companies.length + 1}`, name, sector, ...loc,
    founded: 2014 + Math.floor(rand() * 12), stage,
    description: `${name} builds ${SECTOR_LINES[sector].split(',')[0]} products for customers in ${loc.country}.`,
    website: rand() > 0.12 ? `https://${slug(name)}.example` : null,
    funding: [], provenance: PROV,
  })
}

const investors: Investor[] = []
const usedInv = new Set<string>()
while (investors.length < 64) {
  const type = pick(INVESTOR_TYPES)
  const name = `${pick(FIRM_A)} ${pick(FIRM_B[type])}`
  if (usedInv.has(name)) continue
  usedInv.add(name)
  const loc = pick(CITIES); const sectors = some(SECTORS, 1, 3); const [chequeMin, chequeMax] = pick(CHEQUES[type])
  const stages = some(STAGE_FOR[type], 1, STAGE_FOR[type].length)
  const portfolio = some(companies, 0, 5).map((c) => ({
    companyId: c.id, companyName: c.name, round: pick(stages), date: daysAgo(30 + Math.floor(rand() * 1000)),
  })).sort((a, b) => b.date.localeCompare(a.date))
  const hasThesis = rand() > 0.25
  investors.push({
    id: `inv_${investors.length + 1}`, name, type, ...loc, stages, sectors, chequeMin, chequeMax, currency: 'USD',
    description: `${type} investor based in ${loc.city}, backing ${stages.join(', ').toLowerCase()} companies in ${sectors.map((s) => SECTOR_LINES[s].split(',')[0]).join(' and ')}.`,
    thesis: hasThesis ? `Backs founders building ${SECTOR_LINES[sectors[0]]} with a focus on ${loc.region}.` : null,
    website: rand() > 0.1 ? `https://${slug(name)}.example` : null,
    portfolio, lastFundingDate: portfolio[0]?.date ?? null,
    fundSize: type === 'Angel' || type === 'Grant Provider' ? null : rand() > 0.4 ? Math.round(chequeMax * (8 + rand() * 20) / 1e6) * 1e6 : null,
    hasVerifiedContact: false, provenance: PROV,
  })
}

for (const inv of investors) for (const p of inv.portfolio) {
  const co = companies.find((c) => c.id === p.companyId)!
  const existing = co.funding.find((f) => f.round === p.round)
  if (existing) existing.investorIds.push(inv.id)
  else co.funding.push({ round: p.round!, amount: Math.round((inv.chequeMin! + rand() * (inv.chequeMax! - inv.chequeMin!)) / 1e4) * 1e4, date: p.date!, investorIds: [inv.id] }) // seeded portfolio items always have both
}
for (const c of companies) c.funding.sort((a, b) => b.date.localeCompare(a.date))

const people: Person[] = []
const usedPeople = new Set<string>()
while (people.length < 72) {
  const name = `${pick(FIRST)} ${pick(LAST)}`
  if (usedPeople.has(name)) continue
  usedPeople.add(name)
  const atInvestor = rand() > 0.4
  let role: PersonRole; let orgId: string | null; let orgName: string; let loc
  if (atInvestor) {
    const inv = pick(investors); orgId = inv.id; orgName = inv.name
    role = inv.type === 'Angel' ? 'Angel' : pick(['Partner', 'Principal', 'Associate'] as PersonRole[])
    loc = { city: inv.city, country: inv.country, region: inv.region! } // seeded investors always have a region
  } else {
    const co = pick(companies); orgId = co.id; orgName = co.name
    role = pick(['Founder', 'Operator'] as PersonRole[])
    loc = { city: co.city, country: co.country, region: co.region }
  }
  const title = role === 'Founder' ? pick(['Co-founder & CEO', 'Co-founder & CTO', 'Founder']) : role === 'Operator' ? pick(['Head of Growth', 'VP Engineering', 'CFO']) : role === 'Angel' ? 'Angel investor' : `${role}`
  people.push({
    id: `per_${people.length + 1}`, name, role, title, orgId, orgName, orgType: atInvestor ? 'investor' : 'company', ...loc,
    bio: `${title} at ${orgName}, based in ${loc.city}.`,
    profileUrl: rand() > 0.3 ? `https://profiles.example/${slug(name)}` : null,
    provenance: PROV,
  })
}

export const DEMO = { investors, companies, people }

let webLookup: (id: string) => Investor | undefined = () => undefined
/** The store registers how to find investors that came from live web search. */
export function setWebLookup(fn: (id: string) => Investor | undefined) { webLookup = fn }

export function findEntity(id: string): { entity: 'investors'; record: Investor } | { entity: 'companies'; record: Company } | { entity: 'people'; record: Person } | null {
  if (id.startsWith('web_')) { const w = webLookup(id); return w ? { entity: 'investors', record: w } : null }
  const i = investors.find((x) => x.id === id); if (i) return { entity: 'investors', record: i }
  const c = companies.find((x) => x.id === id); if (c) return { entity: 'companies', record: c }
  const p = people.find((x) => x.id === id); if (p) return { entity: 'people', record: p }
  return null
}
