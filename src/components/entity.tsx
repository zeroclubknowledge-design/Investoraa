import { useState } from 'react'
import { Select } from './Select'
import { Badge, Button, DemoBadge, Drawer, Icon, Modal, Mono, Notice, toast } from './ui'
import { DEMO, findEntity } from '../lib/demo-data'
import { addToPipeline, addToSmartlist, createSmartlist, createTask, useStore } from '../lib/store'
import { chequeRange, date, money, today } from '../lib/format'
import type { Company, EntityType, Investor, Person, Priority } from '../lib/types'
import { navigate } from '../lib/router'

export const ENTITY_LABEL: Record<EntityType, { one: string; many: string }> = {
  investors: { one: 'investor', many: 'investors' },
  companies: { one: 'company', many: 'companies' },
  people: { one: 'person', many: 'people' },
}

const NA = () => <span className="na">Not available</span>

// ---------- Add to smartlist ----------
export function AddToListModal({ entity, ids, onClose, onDone }: { entity: EntityType; ids: string[]; onClose: () => void; onDone?: () => void }) {
  const lists = useStore((s) => s.smartlists)
  const [listId, setListId] = useState(lists[0]?.id ?? 'new')
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const submit = () => {
    let id = listId
    if (listId === 'new') {
      if (!name.trim()) { setErr('Give the smartlist a name'); return }
      id = createSmartlist(name.trim()).id
    }
    const { added, skipped } = addToSmartlist(id, entity, ids)
    const list = (listId === 'new' ? name.trim() : lists.find((l) => l.id === id)?.name) ?? 'smartlist'
    toast(added ? `Added ${added} to “${list}”${skipped ? ` · ${skipped} already there` : ''}` : `Already on “${list}” — nothing added`, added ? 'success' : 'warning',
      { label: 'Open list', run: () => navigate(`/smartlists/${id}`) })
    onDone?.(); onClose()
  }
  return (
    <Modal title={`Add ${ids.length} ${ids.length === 1 ? ENTITY_LABEL[entity].one : ENTITY_LABEL[entity].many} to a smartlist`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>Add to smartlist</Button></>}>
      <label className="field"><span>Smartlist</span>
        <Select className="select" value={listId} onChange={(e) => { setListId(e.target.value); setErr('') }}>
          {lists.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.items.length})</option>)}
          <option value="new">+ New smartlist…</option>
        </Select>
      </label>
      {listId === 'new' && (
        <label className="field"><span>New list name</span>
          <input className="input" autoFocus value={name} placeholder="e.g. African Fintech Seed Funds" aria-invalid={!!err} onChange={(e) => { setName(e.target.value); setErr('') }} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          {err && <span className="err"><Icon name="Danger" size={13} />{err}</span>}
        </label>
      )}
      <p className="muted">Records already on the list are skipped, so nothing is added twice.</p>
    </Modal>
  )
}

export function pipelineToast(ids: string[]) {
  const { added, skipped } = addToPipeline(ids)
  toast(added ? `Added ${added} to pipeline${skipped ? ` · ${skipped} already tracked` : ''}` : 'Already in your pipeline', added ? 'success' : 'warning',
    { label: 'View pipeline', run: () => navigate('/pipeline') })
}

// ---------- Create task ----------
export function TaskModal({ related, onClose }: { related?: { label: string; link: string }; onClose: () => void }) {
  const [title, setTitle] = useState(related ? `Follow up with ${related.label}` : '')
  const [due, setDue] = useState(today())
  const [priority, setPriority] = useState<Priority>('Medium')
  const [err, setErr] = useState('')
  const submit = () => {
    if (!title.trim()) { setErr('Task title is required'); return }
    createTask({ title: title.trim(), due, priority, related })
    toast('Task created'); onClose()
  }
  return (
    <Modal title="New task" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>Create task</Button></>}>
      <label className="field"><span>Title</span>
        <input className="input" autoFocus value={title} aria-invalid={!!err} onChange={(e) => { setTitle(e.target.value); setErr('') }} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        {err && <span className="err"><Icon name="Danger" size={13} />{err}</span>}
      </label>
      <div className="form-row">
        <label className="field"><span>Due date</span><input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label className="field"><span>Priority</span>
          <Select className="select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>{['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}</Select>
        </label>
      </div>
      {related && <p className="muted">Linked to {related.label}</p>}
    </Modal>
  )
}

// ---------- Profile drawer ----------
export function ProfileDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const found = findEntity(id)
  const [listOpen, setListOpen] = useState(false)
  const [taskOpen, setTaskOpen] = useState(false)
  const inPipeline = useStore((s) => s.opportunities.some((o) => o.investorId === id))
  const onLists = useStore((s) => s.smartlists.filter((l) => l.items.some((i) => i.entityId === id)).map((l) => l.name))
  if (!found) {
    return <Drawer label="Profile" onClose={onClose} head={<h2>Record not found</h2>}><Notice tone="warning" icon="Danger">This record is no longer in the dataset.</Notice></Drawer>
  }
  const { entity, record } = found
  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}#/search?tab=${entity}&open=${id}`
    try { await navigator.clipboard.writeText(url); toast('Profile link copied') } catch { toast('Could not copy — your browser blocked clipboard access', 'error') }
  }
  const sub = entity === 'investors' ? (record as Investor).type ?? 'Investor' : entity === 'companies' ? (record as Company).sector : (record as Person).title
  return (
    <>
      <Drawer label={`${record.name} profile`} onClose={onClose}
        head={<div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
          <Mono id={record.id} name={record.name} large />
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: 18 }}>{record.name}</h2>
            <div className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 3, flexWrap: 'wrap' }}>
              <span>{sub}</span><span aria-hidden>·</span><Icon name="MapPoint" size={13} /><span>{[record.city, record.country].filter(Boolean).join(', ') || 'Location not stated'}</span>
            </div>
          </div>
        </div>}
        footer={<>
          <Button variant="primary" icon="Smartlist" onClick={() => setListOpen(true)}>Add to smartlist</Button>
          {entity === 'investors' && <Button icon="Pipeline" disabled={inPipeline} onClick={() => pipelineToast([id])}>{inPipeline ? 'In pipeline' : 'Add to pipeline'}</Button>}
          <Button icon="Checklist" onClick={() => setTaskOpen(true)}>Task</Button>
          <Button icon="Link" variant="ghost" onClick={copyLink}>Copy link</Button>
        </>}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {record.provenance.source === 'Demo seed' ? <DemoBadge /> : <Badge tone="blue" icon="Globe">Web via Exa · not verified</Badge>}
          {onLists.map((n) => <Badge key={n} tone="blue" icon="Smartlist">{n}</Badge>)}
          {inPipeline && <Badge tone="blue" icon="Pipeline">In pipeline</Badge>}
        </div>
        {entity === 'investors' && <InvestorBody i={record as Investor} />}
        {entity === 'companies' && <CompanyBody c={record as Company} />}
        {entity === 'people' && <PersonBody p={record as Person} />}
        <div className="section-title">Source</div>
        <dl className="kv">
          {record.provenance.source === 'Demo seed' ? (
            <><dt>Source</dt><dd>Demo seed (fictional sample record)</dd></>
          ) : (
            <>
              <dt>Source</dt><dd>Exa web search · <a href={record.provenance.sourceUrl} target="_blank" rel="noreferrer">{record.provenance.sourceUrl.replace(/^https?:\/\//, '')} <Icon name="ExternalLink" size={13} /></a></dd>
              <dt>Retrieved</dt><dd>{date(record.provenance.retrievedAt)}</dd>
              {record.provenance.publishedDate && <><dt>Page dated</dt><dd>{date(record.provenance.publishedDate)}</dd></>}
              <dt>How it was made</dt><dd className="muted">Fields were read from the page above automatically. Check them on the source before relying on them.</dd>
            </>
          )}
          <dt>Last verified</dt><dd><NA /></dd>
        </dl>
      </Drawer>
      {listOpen && <AddToListModal entity={entity} ids={[id]} onClose={() => setListOpen(false)} />}
      {taskOpen && <TaskModal related={{ label: record.name, link: `#/search?tab=${entity}&open=${id}` }} onClose={() => setTaskOpen(false)} />}
    </>
  )
}

const Link = ({ href }: { href: string | null }) => href ? <a href={href} target="_blank" rel="noreferrer">{href.replace(/^https?:\/\//, '')} <Icon name="ExternalLink" size={13} /></a> : <NA />

function InvestorBody({ i }: { i: Investor }) {
  const team = DEMO.people.filter((p) => p.orgId === i.id)
  return (
    <>
      <p style={{ color: 'var(--text-2)' }}>{i.description}</p>
      <div className="section-title">Investment thesis</div>
      <dl className="kv">
        <dt>Stated thesis</dt><dd>{i.thesis ?? <NA />}</dd>
        <dt>Stages</dt><dd className="tag-list">{i.stages.length ? i.stages.map((s) => <span className="tag" key={s}>{s}</span>) : <NA />}</dd>
        <dt>Sectors</dt><dd className="tag-list">{i.sectors.length ? i.sectors.map((s) => <span className="tag" key={s}>{s}</span>) : <NA />}</dd>
        <dt>Geography</dt><dd>{i.region ?? <NA />}</dd>
        <dt>Cheque range</dt><dd className="num">{i.chequeMin == null && i.chequeMax == null ? <NA /> : `${chequeRange(i.chequeMin, i.chequeMax)} ${i.currency}`}</dd>
      </dl>
      <div className="section-title">Fund</div>
      <dl className="kv">
        <dt>Fund size</dt><dd className="num">{i.fundSize ? money(i.fundSize) : <NA />}</dd>
        <dt>Last investment</dt><dd>{i.lastFundingDate ? date(i.lastFundingDate) : <NA />}</dd>
        <dt>Website</dt><dd><Link href={i.website} /></dd>
        {i.publicEmail && <><dt>Published email</dt><dd><a href={`mailto:${i.publicEmail}`}>{i.publicEmail}</a> <span className="muted">— as printed on their page</span></dd></>}
        <dt>Verified contact</dt><dd><NA /> <span className="muted">— needs a contact-enrichment provider</span></dd>
      </dl>
      <div className="section-title">Portfolio ({i.portfolio.length})</div>
      {i.portfolio.length ? (
        <table className="table" style={{ border: '1px solid var(--border-default)', borderRadius: 8 }}>
          <thead><tr><th>Company</th><th>Round</th><th>Date</th></tr></thead>
          <tbody>{i.portfolio.map((p) => {
            const known = !p.companyId.startsWith('web_')
            return <tr key={p.companyId} style={known ? undefined : { cursor: 'default' }} onClick={known ? () => navigate(`/search?tab=companies&open=${p.companyId}`) : undefined}><td className="col-name">{p.companyName}</td><td>{p.round ?? <NA />}</td><td className="num">{p.date ? date(p.date) : <NA />}</td></tr>
          })}</tbody>
        </table>
      ) : <p className="na">No portfolio investments on record.</p>}
      <div className="section-title">Team ({team.length})</div>
      {team.length ? <div className="tag-list">{team.map((p) => <a key={p.id} className="tag" href={`#/search?tab=people&open=${p.id}`}>{p.name} · {p.title}</a>)}</div> : <p className="na">No team members on record.</p>}
    </>
  )
}

function CompanyBody({ c }: { c: Company }) {
  return (
    <>
      <p style={{ color: 'var(--text-2)' }}>{c.description}</p>
      <div className="section-title">Overview</div>
      <dl className="kv">
        <dt>Sector</dt><dd>{c.sector}</dd>
        <dt>Stage</dt><dd>{c.stage}</dd>
        <dt>Founded</dt><dd className="num">{c.founded}</dd>
        <dt>Website</dt><dd><Link href={c.website} /></dd>
        <dt>Business model</dt><dd><NA /></dd>
      </dl>
      <div className="section-title">Funding history</div>
      {c.funding.length ? (
        <table className="table" style={{ border: '1px solid var(--border-default)', borderRadius: 8 }}>
          <thead><tr><th>Round</th><th>Amount</th><th>Date</th><th>Investors</th></tr></thead>
          <tbody>{c.funding.map((f) => (
            <tr key={f.round + f.date} style={{ cursor: 'default' }}>
              <td>{f.round}</td><td className="num">{money(f.amount)}</td><td className="num">{date(f.date)}</td>
              <td>{f.investorIds.map((id, n) => <span key={id}>{n > 0 && ', '}<a href={`#/search?tab=investors&open=${id}`}>{findEntity(id)?.record.name}</a></span>)}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <p className="na">No funding rounds on record.</p>}
    </>
  )
}

function PersonBody({ p }: { p: Person }) {
  return (
    <>
      <p style={{ color: 'var(--text-2)' }}>{p.bio}</p>
      <div className="section-title">Details</div>
      <dl className="kv">
        <dt>Role</dt><dd>{p.title}</dd>
        <dt>Organisation</dt><dd>{p.orgId ? <a href={`#/search?tab=${p.orgType === 'investor' ? 'investors' : 'companies'}&open=${p.orgId}`}>{p.orgName}</a> : p.orgName}</dd>
        <dt>Profile</dt><dd><Link href={p.profileUrl} /></dd>
        <dt>Business contact</dt><dd><NA /> <span className="muted">— unverified; needs a permitted enrichment provider</span></dd>
      </dl>
    </>
  )
}
