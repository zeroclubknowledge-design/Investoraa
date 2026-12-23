import { useState, type FormEvent } from 'react'
import { Select } from '../components/Select'
import { Badge, Button, Confirm, Icon, Notice, toast } from '../components/ui'
import { deleteActiveBusiness, getState, saveProfile, useBusinesses, useStore } from '../lib/store'
import { motion } from 'motion/react'
import { BrandPanel } from '../motion/BrandPanel'
import { Reveal } from '../motion/Reveal'
import { deleteFile } from '../lib/files'
import { accountName, getAuth } from '../lib/auth'
import { isCloud } from '../lib/store'
import { download } from '../lib/format'
import type { Route } from '../lib/router'
import { SECTORS, STAGES, type CompanyProfile, type Sector, type Stage } from '../lib/types'
import type { IconName } from '../components/icons.generated'

// ================= Company profile form (shared by onboarding & settings) =================
export function ProfileForm({ initial, submitLabel, onSaved, step }: { initial: CompanyProfile; submitLabel: string; onSaved?: () => void; step?: 1 | 2 }) {
  const [p, setP] = useState(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<CompanyProfile>) => { setP((x) => ({ ...x, ...patch })); setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n }) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!p.workspaceName.trim()) errs.workspaceName = 'Workspace name is required'
    if (!p.ownerName.trim()) errs.ownerName = 'Your name is required'
    if (!p.companyName.trim()) errs.companyName = 'Company name is required'
    if (p.website && !/^https?:\/\/\S+\.\S+/.test(p.website)) errs.website = 'Use a full address, e.g. https://example.com'
    if (p.fundingTarget != null && p.fundingTarget < 0) errs.fundingTarget = 'Must be a positive amount'
    setErrors(errs)
    if (Object.keys(errs).length) return
    saveProfile({ ...p, workspaceName: p.workspaceName.trim(), ownerName: p.ownerName.trim(), companyName: p.companyName.trim() })
    onSaved?.()
  }
  const err = (k: string) => errors[k] && <span className="err" id={`${k}-err`}><Icon name="Danger" size={13} />{errors[k]}</span>
  const show = (s: 1 | 2) => !step || step === s
  return (
    <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {show(1) && <>
        <div className="form-row">
          <label className="field"><span>Your name</span><input className="input" value={p.ownerName} aria-invalid={!!errors.ownerName} onChange={(e) => set({ ownerName: e.target.value })} autoComplete="name" />{err('ownerName')}</label>
          <label className="field"><span>Workspace name</span><input className="input" value={p.workspaceName} aria-invalid={!!errors.workspaceName} onChange={(e) => set({ workspaceName: e.target.value })} />{err('workspaceName')}</label>
        </div>
        <div className="form-row">
          <label className="field"><span>Company name</span><input className="input" value={p.companyName} aria-invalid={!!errors.companyName} onChange={(e) => set({ companyName: e.target.value })} autoComplete="organization" />{err('companyName')}</label>
          <label className="field"><span>Website</span><input className="input" value={p.website} placeholder="https://" aria-invalid={!!errors.website} onChange={(e) => set({ website: e.target.value })} />{err('website')}</label>
        </div>
        <div className="form-row">
          <label className="field"><span>Country</span><input className="input" value={p.country} onChange={(e) => set({ country: e.target.value })} autoComplete="country-name" /></label>
          <label className="field"><span>Sector</span><Select className="select" value={p.sector} onChange={(e) => set({ sector: e.target.value as Sector })}><option value="">Select…</option>{SECTORS.map((s) => <option key={s}>{s}</option>)}</Select></label>
        </div>
      </>}
      {show(2) && <>
        <div className="form-row">
          <label className="field"><span>Stage</span><Select className="select" value={p.stage} onChange={(e) => set({ stage: e.target.value as Stage })}><option value="">Select…</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</Select></label>
          <label className="field"><span>Funding target (USD)</span><input className="input num" type="number" min={0} value={p.fundingTarget ?? ''} aria-invalid={!!errors.fundingTarget} onChange={(e) => set({ fundingTarget: e.target.value === '' ? null : Number(e.target.value) })} />{err('fundingTarget')}</label>
        </div>
        <label className="field"><span>One-line description</span><input className="input" value={p.description} placeholder="What you do, for whom" onChange={(e) => set({ description: e.target.value })} /></label>
        <label className="field"><span>Business model</span><input className="input" value={p.businessModel} placeholder="e.g. B2B subscription, per-seat pricing" onChange={(e) => set({ businessModel: e.target.value })} /></label>
        <label className="field"><span>Traction</span><textarea className="textarea" value={p.traction} placeholder="Only verified figures — revenue, users, pilots, partnerships" onChange={(e) => set({ traction: e.target.value })} /><small>Used to pre-fill your pitch deck. Leave blank rather than estimate.</small></label>
      </>}
      <div style={{ display: 'flex', gap: 8 }}><Button type="submit" variant="primary">{submitLabel}</Button></div>
    </form>
  )
}

export const blankProfile = (): CompanyProfile => ({
  workspaceName: '', ownerName: '', companyName: '', website: '', country: '', sector: '', stage: '', businessModel: '', traction: '', fundingTarget: null, description: '',
})

// ================= Onboarding =================
export function Onboarding() {
  const [step, setStep] = useState<1 | 2>(1)
  const [draft, setDraft] = useState<CompanyProfile>(() => { const a = getAuth(); return { ...blankProfile(), ownerName: a.status === 'ready' ? accountName(a.user) : '' } })
  return (
    <div className="onboard">
      <BrandPanel energy={step === 2 ? 1 : 0}>Set up your workspace so search, pitch decks and your pipeline start from your company’s real details.</BrandPanel>
      <div className="onboard__form">
        <motion.div key={step} initial={step === 1 && !draft.companyName && !draft.workspaceName ? false : { opacity: 0, x: step === 2 ? 24 : -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }} style={{ maxWidth: 520 }}>
          <div className="steps" aria-hidden><i data-on="true" /><i data-on={step === 2} /></div>
          <p className="muted">Step {step} of 2</p>
          <h2 style={{ fontSize: 22, margin: '4px 0 6px' }}>{step === 1 ? 'Create your workspace' : 'Tell us about the raise'}</h2>
          <p className="muted" style={{ marginBottom: 18 }}>{step === 1 ? (isCloud() ? 'Saved to your account, so it’s there on any device you sign in from.' : 'Saved in this browser only (accounts aren’t configured on this copy).') : 'Every field is optional — you can finish it later in Settings.'}</p>
          {step === 1 ? (
            <StepOne initial={draft} onNext={(p) => { setDraft(p); setStep(2) }} />
          ) : (
            <>
              <ProfileForm key="s2" initial={draft} submitLabel="Finish setup" step={2} onSaved={() => { location.hash = '#/overview' }} />
              <Button variant="ghost" icon="ChevronLeft" style={{ marginTop: 8 }} onClick={() => setStep(1)}>Back</Button>
            </>
          )}
        </motion.div>
      </div>
    </div>
  )
}

function StepOne({ initial, onNext }: { initial: CompanyProfile; onNext: (p: CompanyProfile) => void }) {
  const [p, setP] = useState(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<CompanyProfile>) => { setP((x) => ({ ...x, ...patch })); setErrors({}) }
  const next = (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!p.ownerName.trim()) errs.ownerName = 'Your name is required'
    if (!p.companyName.trim()) errs.companyName = 'Company name is required'
    if (p.website && !/^https?:\/\/\S+\.\S+/.test(p.website)) errs.website = 'Use a full address, e.g. https://example.com'
    setErrors(errs)
    if (!Object.keys(errs).length) onNext({ ...p, workspaceName: p.workspaceName.trim() || `${p.companyName.trim()} fundraising` })
  }
  const err = (k: string) => errors[k] && <span className="err"><Icon name="Danger" size={13} />{errors[k]}</span>
  return (
    <form onSubmit={next} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="field"><span>Your name</span><input className="input" autoFocus value={p.ownerName} aria-invalid={!!errors.ownerName} onChange={(e) => set({ ownerName: e.target.value })} autoComplete="name" />{err('ownerName')}</label>
      <div className="form-row">
        <label className="field"><span>Company name</span><input className="input" value={p.companyName} aria-invalid={!!errors.companyName} onChange={(e) => set({ companyName: e.target.value })} />{err('companyName')}</label>
        <label className="field"><span>Website</span><input className="input" value={p.website} placeholder="https://" aria-invalid={!!errors.website} onChange={(e) => set({ website: e.target.value })} />{err('website')}</label>
      </div>
      <div className="form-row">
        <label className="field"><span>Country</span><input className="input" value={p.country} onChange={(e) => set({ country: e.target.value })} /></label>
        <label className="field"><span>Sector</span><Select className="select" value={p.sector} onChange={(e) => set({ sector: e.target.value as Sector })}><option value="">Select…</option>{SECTORS.map((s) => <option key={s}>{s}</option>)}</Select></label>
      </div>
      <label className="field"><span>Workspace name</span><input className="input" value={p.workspaceName} placeholder={p.companyName ? `${p.companyName} fundraising` : 'Optional'} onChange={(e) => set({ workspaceName: e.target.value })} /></label>
      <div><Button type="submit" variant="primary" icon="ChevronRight">Continue</Button></div>
    </form>
  )
}

// ================= Settings =================
export function SettingsPage({ route }: { route: Route }) {
  const profile = useStore((s) => s.profile)!
  const section = route.query.get('section') ?? 'company'
  const [confirm, setConfirm] = useState(false)
  const businesses = useBusinesses()
  const others = businesses.filter((b) => !b.active)
  const exportData = () => { download(`investoraa-workspace-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(getState(), null, 2), 'application/json'); toast('Workspace data exported') }
  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <div className="page-head"><div><h1>Settings</h1><div className="page-head__sub">{profile.workspaceName}</div></div></div>
      <div className="seg" role="tablist" style={{ marginBottom: 16 }}>
        {[['company', 'Company profile'], ['team', 'Team & roles'], ['data', 'Data & privacy']].map(([k, l]) => <button key={k} role="tab" aria-selected={section === k} aria-pressed={section === k} onClick={() => { location.hash = `#/settings?section=${k}` }}>{l}</button>)}
      </div>
      {section === 'company' && <div className="card"><div className="card__body"><ProfileForm initial={profile} submitLabel="Save changes" onSaved={() => toast('Company profile saved')} /></div></div>}
      {section === 'team' && (
        <div className="card"><div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <table className="table" style={{ border: '1px solid var(--border-default)', borderRadius: 8 }}>
            <thead><tr><th>Member</th><th>Role</th><th>Status</th></tr></thead>
            <tbody><tr style={{ cursor: 'default' }}><td className="col-name">{profile.ownerName}</td><td>Owner</td><td><Badge tone="success" icon="Check">Active</Badge></td></tr></tbody>
          </table>
          <Notice icon="Users"><strong>Team invites aren’t built yet.</strong> {isCloud() ? 'Each person signs in with their own account. Sharing a business with teammates needs team membership, roles (owner, admin, member, external viewer) and invite emails, which come next.' : 'Inviting members, roles (owner, admin, member, external viewer) and tenant isolation need accounts, which aren’t configured on this copy.'}</Notice>
          <div><Button icon="Plus" disabled>Invite member</Button></div>
        </div></div>
      )}
      {section === 'data' && (
        <div className="card"><div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ color: 'var(--text-2)' }}>{isCloud() ? `${profile.companyName}’s workspace (profile, lists, pipeline, tasks, decks) is saved to your Investoraa account, and its data-room files to private cloud storage only you can open. Each of your businesses keeps its own separate data.` : `${profile.companyName}’s workspace (profile, lists, pipeline, tasks, decks) is stored in this browser’s local storage, and its data-room files in IndexedDB. Each of your businesses keeps its own separate data. Clearing browser data removes it.`}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button icon="Download" onClick={exportData}>Export {profile.companyName} data (JSON)</Button>
            <Button variant="danger" icon="Trash" onClick={() => setConfirm(true)}>Delete {profile.companyName}</Button>
          </div>
        </div></div>
      )}
      {confirm && <Confirm title={`Delete ${profile.companyName}?`} confirmLabel="Delete business" onClose={() => setConfirm(false)} onConfirm={() => {
        const name = profile.companyName
        deleteActiveBusiness().forEach((id) => { deleteFile(id).catch(() => undefined) })
        location.hash = '#/overview'
        if (others.length) toast(`${name} deleted. Switched to ${others[0].name}`)
      }}>{profile.companyName}’s profile, smartlists, saved searches, pipeline, tasks, decks and data-room files will be permanently deleted. {others.length ? `Your other ${others.length === 1 ? 'business' : `${others.length} businesses`} (${others.map((b) => b.name).join(', ')}) won’t be touched.` : 'This is your only business, so you’ll go back to setup.'} This can’t be undone.</Confirm>}
    </div>
  )
}

// ================= Integrations =================
const PROVIDERS: { name: string; cat: string; icon: IconName; use: string }[] = [
  { name: 'Exa', cat: 'Web discovery', icon: 'Globe', use: 'Semantic search of public investor, company and portfolio information.' },
  { name: 'Investor & company database', cat: 'Structured data', icon: 'Investors', use: 'Licensed investor profiles, funding history and portfolios — replaces the demo dataset.' },
  { name: 'Contact enrichment', cat: 'e.g. Apollo or similar', icon: 'User', use: 'Permitted business contacts with verification status and provenance.' },
  { name: 'Gmail / Microsoft 365', cat: 'Email', icon: 'Letter', use: 'Send approved outreach and sync replies into Inbox (OAuth, least-privilege scopes).' },
  { name: 'AI model provider', cat: 'AI', icon: 'Sparkles', use: 'Profile summaries, fit explanations, outreach drafts and deck generation.' },
  { name: 'Private file storage', cat: 'S3-compatible', icon: 'DataRoom', use: 'Data-room uploads with signed URLs and revocable share links.' },
  { name: 'Payments', cat: 'e.g. Stripe or regional', icon: 'Card', use: 'Subscriptions, invoices and plan entitlements via verified webhooks.' },
]
export function IntegrationsPage() {
  return (
    <div className="page" style={{ maxWidth: 1000 }}>
      <div className="page-head"><div><h1>Integrations</h1><div className="page-head__sub">Providers are connected on the server, never in the browser. None are configured yet.</div></div></div>
      <Reveal className="grid grid-2">
        {PROVIDERS.map((p) => (
          <div key={p.name} className="card" style={{ padding: 16, display: 'flex', gap: 12 }}>
            <span className="empty__icon" style={{ margin: 0, width: 40, height: 40 }}><Icon name={p.icon} /></span>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><strong>{p.name}</strong><span className="muted">{p.cat}</span></div>
              <p className="muted">{p.use}</p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Badge icon="Close">Not connected</Badge><Button size="sm" disabled title="Add server-side credentials first">Connect</Button></div>
            </div>
          </div>
        ))}
      </Reveal>
      <div style={{ marginTop: 14 }}><Notice icon="Shield">To connect a provider, add its keys to the server environment (see <code>.env.example</code>). Keys must never be placed in browser code.</Notice></div>
    </div>
  )
}

// ================= Billing =================
export function BillingPage() {
  const s = useStore((x) => x)
  const usage = [
    ['Smartlists', s.smartlists.length], ['Saved prospects', new Set(s.smartlists.flatMap((l) => l.items.map((i) => i.entityId))).size],
    ['Saved searches', s.savedSearches.length], ['Pipeline opportunities', s.opportunities.length], ['Pitch decks', s.decks.length],
    ['Data-room files', s.dataRooms.reduce((n, r) => n + r.files.length, 0)],
  ] as const
  return (
    <div className="page" style={{ maxWidth: 1000 }}>
      <div className="page-head"><div><h1>Billing</h1><div className="page-head__sub">Plans and prices haven’t been approved, so none are shown.</div></div></div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card"><div className="card__head"><h2>Current plan</h2></div><div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><strong style={{ fontSize: 18 }}>Demo workspace</strong><Badge tone="demo">No billing provider</Badge></div>
          <p className="muted">No subscription, renewal date or invoices exist. Upgrades will use provider-hosted checkout once payments are connected.</p>
          <div><Button disabled icon="Card">Change plan</Button></div>
        </div></div>
        <div className="card"><div className="card__head"><h2>Workspace usage</h2><span className="muted">counted from your records</span></div><div className="card__body">
          {usage.map(([l, n]) => <div key={l} className="bar-row" style={{ gridTemplateColumns: '1fr auto' }}><span>{l}</span><span className="num">{n}</span></div>)}
        </div></div>
      </div>
      <Reveal className="grid grid-4" style={{ marginTop: 14 }}>
        {[['Starter', 'Limited searches and saved prospects, one workspace, basic decks.'], ['Founder', 'Higher search and AI quotas, CRM, deck exports, data rooms.'], ['Team', 'Multiple members, shared lists, roles and collaboration.'], ['Organisation', 'Custom seats, advanced permissions, negotiated data terms.']].map(([n, d]) => (
          <div key={n} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}><strong>{n}</strong><p className="muted">{d}</p><span className="muted" style={{ marginTop: 'auto' }}>Pricing to be confirmed</span></div>
        ))}
      </Reveal>
    </div>
  )
}
