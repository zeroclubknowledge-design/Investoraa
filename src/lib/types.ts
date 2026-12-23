export type EntityType = 'investors' | 'companies' | 'people'

export type Region = 'North America' | 'Latin America' | 'Europe' | 'Africa' | 'Asia' | 'Oceania'
export const REGIONS: Region[] = ['North America', 'Latin America', 'Europe', 'Africa', 'Asia', 'Oceania']

export const INVESTOR_TYPES = [
  'Venture Capital', 'Angel', 'Accelerator', 'Micro VC', 'Family Office',
  'Corporate Venture', 'Grant Provider', 'Private Equity',
] as const
export type InvestorType = (typeof INVESTOR_TYPES)[number]

export const STAGES = ['Pre-seed', 'Seed', 'Series A', 'Series B', 'Growth'] as const
export type Stage = (typeof STAGES)[number]

export const SECTORS = [
  'Fintech', 'Health', 'Climate', 'Consumer', 'Enterprise SaaS', 'Education', 'AI & Data', 'Logistics', 'Agritech',
] as const
export type Sector = (typeof SECTORS)[number]

export const PERSON_ROLES = ['Partner', 'Principal', 'Associate', 'Angel', 'Founder', 'Operator'] as const
export type PersonRole = (typeof PERSON_ROLES)[number]

/**
 * Where a record came from. Seeded records are demo data. Web records were found by
 * Exa on a public page and their fields extracted from it: useful, but not verified.
 */
export type Provenance =
  | { source: 'Demo seed'; verified: false; lastVerified: null }
  | { source: 'Exa web search'; verified: false; lastVerified: null; sourceUrl: string; retrievedAt: string; publishedDate: string | null }

/** round and date are null when the source doesn't say. */
export type PortfolioItem = { companyId: string; companyName: string; round: Stage | null; date: string | null }

export type Investor = {
  id: string
  name: string
  /** null when the source page doesn't say. */
  type: InvestorType | null
  city: string
  country: string
  region: Region | null
  stages: Stage[]
  sectors: Sector[]
  chequeMin: number | null
  chequeMax: number | null
  currency: 'USD'
  description: string
  thesis: string | null
  website: string | null
  portfolio: PortfolioItem[]
  lastFundingDate: string | null
  fundSize: number | null
  hasVerifiedContact: false
  /** A general contact email the investor publishes on its own page. Never guessed. */
  publicEmail?: string | null
  provenance: Provenance
}

export type FundingRound = { round: Stage; amount: number; date: string; investorIds: string[] }

export type Company = {
  id: string
  name: string
  sector: Sector
  city: string
  country: string
  region: Region
  founded: number
  stage: Stage
  description: string
  website: string | null
  funding: FundingRound[]
  provenance: Provenance
}

export type Person = {
  id: string
  name: string
  role: PersonRole
  title: string
  orgId: string | null
  orgName: string
  orgType: 'investor' | 'company'
  city: string
  country: string
  region: Region
  bio: string
  profileUrl: string | null
  provenance: Provenance
}

export type Entity = Investor | Company | Person

export type LastFunding = 'any' | '4-12' | '12-24' | 'custom'

export type Filters = {
  regions: Region[]
  investorTypes: InvestorType[]
  stages: Stage[]
  sectors: Sector[]
  roles: PersonRole[]
  chequeMin: number | null
  chequeMax: number | null
  lastFunding: LastFunding
  fundedFrom: string
  fundedTo: string
  portfolio: string
  include: string[]
  exclude: string[]
  hasWebsite: boolean
  hasThesis: boolean
  hasPortfolio: boolean
  smartlistId: string | null
}

export const EMPTY_FILTERS: Filters = {
  regions: [], investorTypes: [], stages: [], sectors: [], roles: [],
  chequeMin: null, chequeMax: null, lastFunding: 'any', fundedFrom: '', fundedTo: '',
  portfolio: '', include: [], exclude: [], hasWebsite: false, hasThesis: false, hasPortfolio: false,
  smartlistId: null,
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null

export type SavedSearch = {
  id: string
  name: string
  entity: EntityType
  query: string
  filters: Filters
  sort: SortState
  pinned: boolean
  createdAt: string
}

export type Priority = 'High' | 'Medium' | 'Low'

export type SmartlistItem = {
  entity: EntityType
  entityId: string
  fitReason: string
  notes: string
  priority: Priority
  addedAt: string
}

export type Smartlist = {
  id: string
  name: string
  description: string
  visibility: 'Private' | 'Workspace'
  createdAt: string
  items: SmartlistItem[]
}

export const PIPELINE_STAGES = [
  'Researching', 'Shortlisted', 'Ready to contact', 'Contacted', 'In conversation',
  'Meeting scheduled', 'Due diligence', 'Committed / closed', 'Passed / inactive',
] as const
export type PipelineStage = (typeof PIPELINE_STAGES)[number]

export type Note = { id: string; text: string; at: string }

export type Opportunity = {
  id: string
  investorId: string
  stage: PipelineStage
  priority: Priority
  owner: string
  nextAction: string
  nextActionAt: string
  notes: Note[]
  createdAt: string
  updatedAt: string
}

export type ActivityType = 'stage' | 'note' | 'task' | 'smartlist' | 'search' | 'deck' | 'dataroom' | 'interaction' | 'workspace'

export type Activity = { id: string; type: ActivityType; text: string; at: string; link?: string }

export type Task = {
  id: string
  title: string
  due: string
  priority: Priority
  done: boolean
  related?: { label: string; link: string }
  createdAt: string
}

export type Notification = { id: string; text: string; at: string; read: boolean; link?: string }

export const SLIDE_TYPES = [
  'Cover', 'Problem', 'Solution', 'Product', 'Market', 'Business model', 'Traction',
  'Go-to-market', 'Competition', 'Team', 'Financials', 'The ask',
] as const
export type SlideType = (typeof SLIDE_TYPES)[number] | 'Custom'

export type Slide = { id: string; type: SlideType; title: string; body: string; notes: string }

export type DeckTheme = 'Electric' | 'Light' | 'Midnight'

export type Deck = {
  id: string
  title: string
  audience: string
  status: 'Draft' | 'Ready'
  theme: DeckTheme
  slides: Slide[]
  createdAt: string
  updatedAt: string
}

export const ROOM_FOLDERS = ['Company', 'Product', 'Market', 'Financials', 'Legal', 'Team', 'Other'] as const
export type RoomFolder = (typeof ROOM_FOLDERS)[number]

export type RoomFile = {
  id: string
  name: string
  folder: RoomFolder
  size: number
  mime: string
  uploadedAt: string
}

export type DataRoom = { id: string; name: string; description: string; createdAt: string; files: RoomFile[] }

export type CompanyProfile = {
  workspaceName: string
  ownerName: string
  companyName: string
  website: string
  country: string
  sector: Sector | ''
  stage: Stage | ''
  businessModel: string
  traction: string
  fundingTarget: number | null
  description: string
}

export type InteractionLog = { id: string; investorId: string | null; channel: 'Email' | 'Call' | 'Meeting' | 'Other'; summary: string; at: string }
