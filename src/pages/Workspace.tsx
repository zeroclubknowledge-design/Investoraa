import { lazy, Suspense, useState } from 'react'
import { Select } from '../components/Select'
import { Badge, Button, Confirm, Empty, Icon, Menu, MenuItem, Modal, Notice, toast } from '../components/ui'
import { TaskModal } from '../components/entity'
import {
  clearNotification, deleteInteraction, deleteTask, logInteraction, markAllRead, markNotification, toggleTask, updateTask, useStore,
} from '../lib/store'
import { date, relative, today } from '../lib/format'
import { navigate } from '../lib/router'
import { findEntity } from '../lib/demo-data'
import { StatNumber } from '../motion/StatNumber'
import { PIPELINE_STAGES, type ActivityType, type InteractionLog, type Priority } from '../lib/types'
import type { IconName } from '../components/icons.generated'

const PipelineFlow = lazy(() => import('../motion/PipelineFlow'))
const SectorBubbles = lazy(() => import('../motion/SectorBubbles'))
const LottieIcon = lazy(() => import('../motion/LottieIcon'))

export const ACT_ICON: Record<ActivityType, IconName> = {
  stage: 'Pipeline', note: 'Pen', task: 'Checklist', smartlist: 'Smartlist', search: 'Bookmark', deck: 'Deck', dataroom: 'DataRoom', interaction: 'Chat', workspace: 'Case',
}

// ================= Overview =================
export function OverviewPage() {
  const s = useStore((x) => x)
  const p = s.profile!
  const prospects = new Set(s.smartlists.flatMap((l) => l.items.map((i) => i.entityId))).size
  const openTasks = s.tasks.filter((t) => !t.done)
  const overdue = openTasks.filter((t) => t.due && t.due < today())
  const active = s.opportunities.filter((o) => o.stage !== 'Passed / inactive' && o.stage !== 'Committed / closed')
  const byStage = PIPELINE_STAGES.map((st) => ({ st, n: s.opportunities.filter((o) => o.stage === st).length }))
  const maxStage = Math.max(1, ...byStage.map((b) => b.n))
  const passed = byStage[byStage.length - 1].n
  // Everyone at a stage or beyond it has got that far.
  const flow = byStage.slice(0, -1).map((b, i, all) => ({ label: b.st, now: b.n, reached: all.slice(i).reduce((n, x) => n + x.n, 0) }))
  const sectorMap = new Map<string, string[]>()
  new Set([...s.smartlists.flatMap((l) => l.items.map((i) => i.entityId)), ...s.opportunities.map((o) => o.investorId)]).forEach((id) => {
    const f = findEntity(id)
    if (f?.entity === 'investors') f.record.sectors.forEach((x) => sectorMap.set(x, [...(sectorMap.get(x) ?? []), f.record.name]))
  })
  const sectors = [...sectorMap].map(([name, investors]) => ({ name, investors })).sort((a, b) => b.investors.length - a.investors.length)

  const readiness: { label: string; done: boolean; href: string }[] = [
    { label: 'Complete your company profile', done: !!(p.description && p.sector && p.stage && p.fundingTarget), href: '#/settings' },
    { label: 'Save an investor search', done: s.savedSearches.length > 0, href: '#/search?tab=investors' },
    { label: 'Save investors to a smartlist', done: prospects > 0, href: '#/search?tab=investors' },
    { label: 'Add investors to your pipeline', done: s.opportunities.length > 0, href: '#/pipeline' },
    { label: 'Create a pitch deck', done: s.decks.length > 0, href: '#/decks' },
    { label: 'Set up a data room', done: s.dataRooms.length > 0, href: '#/data-rooms' },
  ]
  const doneCount = readiness.filter((r) => r.done).length

  return (
    <div className="page">
      <div className="hero">
        <div>
          <h1>Welcome back{p.ownerName ? `, ${p.ownerName.split(' ')[0]}` : ''}</h1>
          <p>{p.companyName} · {p.stage || 'Stage not set'}{p.fundingTarget ? ` · raising $${p.fundingTarget.toLocaleString()}` : ''}. Discover capital, connect with investors, raise smarter.</p>
        </div>
        <div className="hero__actions">
          <Button icon="Search" onClick={() => navigate('/search?tab=investors')}>Find investors</Button>
          <Button variant="ghost" icon="Deck" onClick={() => navigate('/decks')}>Pitch deck</Button>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginTop: 14 }}>
        {[
          { label: 'Saved prospects', v: prospects, icon: 'Smartlist' as IconName, href: '#/smartlists' },
          { label: 'Active in pipeline', v: active.length, icon: 'Pipeline' as IconName, href: '#/pipeline' },
          { label: 'Open tasks', v: openTasks.length, icon: 'Checklist' as IconName, href: '#/tasks', sub: overdue.length ? `${overdue.length} overdue` : undefined },
          { label: 'Pitch decks', v: s.decks.length, icon: 'Deck' as IconName, href: '#/decks' },
        ].map((c) => (
          <a key={c.label} href={c.href} className="card stat" style={{ color: 'inherit', textDecoration: 'none' }}>
            <div className="stat__label"><Icon name={c.icon} size={16} />{c.label}</div>
            <div className="stat__value"><StatNumber id={`${p.companyName}/${c.label}`} value={c.v} /></div>
            {c.sub && <Badge tone="error" icon="Danger">{c.sub}</Badge>}
          </a>
        ))}
      </div>

      <section className="card" style={{ marginTop: 14 }}>
        <div className="card__head"><h2>Pipeline by stage</h2><span className="muted">{passed > 0 && `${passed} passed · `}<a href="#/pipeline">Open pipeline</a></span></div>
        <div className="card__body">
          {s.opportunities.length === 0 ? <Empty icon="Pipeline" title="No opportunities yet" action={<Button size="sm" onClick={() => navigate('/search?tab=investors')}>Find investors</Button>}>Add investors from search to start tracking conversations.</Empty> : (
            <>
              <div className="flow-wide"><Suspense fallback={<div style={{ height: 196 }} />}><PipelineFlow stages={flow} /></Suspense></div>
              <div className="flow-narrow">{byStage.map((b) => <div className="bar-row" key={b.st}><span>{b.st}</span><span className="bar"><i style={{ width: `${(b.n / maxStage) * 100}%` }} /></span><span className="num">{b.n}</span></div>)}</div>
            </>
          )}
        </div>
      </section>

      <div className="grid grid-3" style={{ marginTop: 14, alignItems: 'start' }}>
        <section className="card">
          <div className="card__head"><h2>Fundraising readiness</h2><span className="muted num">{doneCount}/{readiness.length}</span></div>
          <div className="card__body checklist">
            {readiness.map((r) => (
              <a key={r.label} href={r.href}><Icon name="Check" size={18} className={r.done ? 'done' : 'todo'} /><span style={{ textDecoration: r.done ? 'line-through' : undefined, color: r.done ? 'var(--text-3)' : undefined }}>{r.label}</span><Icon name="ChevronRight" size={15} className="todo" /></a>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="card__head"><h2>What your investors back</h2><a className="muted" href="#/smartlists">Smartlists</a></div>
          <div className="card__body">
            {sectors.length === 0 ? <Empty icon="Smartlist" title="No saved investors yet">Save investors to a smartlist or your pipeline to see which sectors you’re covering.</Empty>
              : <Suspense fallback={<div style={{ height: 270 }} />}><SectorBubbles sectors={sectors} /></Suspense>}
          </div>
        </section>
        <section className="card">
          <div className="card__head"><h2>Recent activity</h2><a className="muted" href="#/inbox">All</a></div>
          <div className="card__body feed">
            {s.activities.length === 0 ? <p className="muted">Activity from searches, lists, pipeline and tasks shows here.</p> : s.activities.slice(0, 7).map((a) => (
              <div className="feed__item" key={a.id}>
                <span className="feed__dot"><Icon name={ACT_ICON[a.type]} size={14} /></span>
                <span className="feed__text">{a.link ? <a href={a.link} style={{ color: 'inherit' }}>{a.text}</a> : a.text}</span>
                <span className="feed__time">{relative(a.at)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 14 }}>
        <div className="card__head"><h2>Upcoming tasks</h2><Button size="sm" variant="ghost" style={{ marginLeft: 'auto' }} onClick={() => navigate('/tasks')}>View all</Button></div>
        <div className="card__body">
          {openTasks.length === 0 ? <p className="muted">No open tasks.</p> : (
            <div className="feed">{[...openTasks].sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 5).map((t) => (
              <div className="feed__item" key={t.id}>
                <input type="checkbox" aria-label={`Complete ${t.title}`} checked={t.done} onChange={() => toggleTask(t.id)} style={{ accentColor: 'var(--brand-electric)', width: 16, height: 16 }} />
                <span className="feed__text">{t.title}</span>
                <PriorityBadge p={t.priority} />
                <span className="feed__time" style={{ color: t.due && t.due < today() ? 'var(--status-error)' : undefined }}>{t.due ? date(t.due) : 'No date'}</span>
              </div>
            ))}</div>
          )}
        </div>
      </section>
    </div>
  )
}

export function PriorityBadge({ p }: { p: Priority }) {
  return <Badge tone={p === 'High' ? 'error' : p === 'Medium' ? 'warning' : undefined}>{p}</Badge>
}

// ================= Tasks =================
export function TasksPage() {
  const tasks = useStore((s) => s.tasks)
  const [view, setView] = useState<'open' | 'done' | 'all'>('open')
  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const list = tasks.filter((t) => (view === 'all' ? true : view === 'open' ? !t.done : t.done)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Tasks</h1><div className="page-head__sub">Follow-ups for investors, decks and data rooms. In-app reminders only — email reminders need an email provider.</div></div>
        <div className="page-head__actions"><Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New task</Button></div>
      </div>
      <div className="seg" role="group" aria-label="Show" style={{ marginBottom: 12 }}>
        {(['open', 'done', 'all'] as const).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v === 'open' ? `Open (${tasks.filter((t) => !t.done).length})` : v === 'done' ? 'Completed' : 'All'}</button>)}
      </div>
      <div className="table-wrap" style={{ maxHeight: 'none', minHeight: 0 }}>
        {list.length === 0 && view === 'open' && tasks.length > 0 ? (
          <div className="empty"><Suspense fallback={<div style={{ height: 72 }} />}><LottieIcon name="done" size={72} /></Suspense><h3>All done</h3><p>Every task is completed.</p><Button icon="Plus" onClick={() => setCreating(true)}>New task</Button></div>
        ) : list.length === 0 ? <Empty icon="Checklist" title={view === 'done' ? 'Nothing completed yet' : 'No open tasks'} action={<Button icon="Plus" onClick={() => setCreating(true)}>New task</Button>}>Create tasks from here or from any investor profile.</Empty> : (
          <table className="table">
            <thead><tr><th className="col-check"><span className="sr-only">Done</span></th><th>Task</th><th>Related</th><th>Priority</th><th>Due</th><th className="col-actions"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{list.map((t) => (
              <tr key={t.id} style={{ cursor: 'default' }}>
                <td className="col-check"><input type="checkbox" aria-label={`Mark ${t.title} ${t.done ? 'open' : 'done'}`} checked={t.done} onChange={() => toggleTask(t.id)} style={{ accentColor: 'var(--brand-electric)', width: 16, height: 16 }} /></td>
                <td className="col-name" style={{ textDecoration: t.done ? 'line-through' : undefined, color: t.done ? 'var(--text-3)' : undefined }}>{t.title}</td>
                <td>{t.related ? <a href={t.related.link}>{t.related.label}</a> : <span className="na">—</span>}</td>
                <td>
                  <Select className="select" style={{ height: 28, width: 100 }} aria-label="Priority" value={t.priority} onChange={(e) => updateTask(t.id, { priority: e.target.value as Priority })}>{['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}</Select>
                </td>
                <td className="num" style={{ color: !t.done && t.due && t.due < today() ? 'var(--status-error)' : undefined }}>
                  <input className="input" type="date" style={{ height: 28, width: 150 }} aria-label="Due date" value={t.due} onChange={(e) => updateTask(t.id, { due: e.target.value })} />
                  {!t.done && t.due && t.due < today() && <span className="sr-only">Overdue</span>}
                </td>
                <td className="col-actions"><Button size="sm" variant="ghost" iconOnly icon="Trash" aria-label={`Delete ${t.title}`} onClick={() => setConfirm(t.id)} /></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {creating && <TaskModal onClose={() => setCreating(false)} />}
      {confirm && <Confirm title="Delete task?" onClose={() => setConfirm(null)} onConfirm={() => { deleteTask(confirm); toast('Task deleted') }}>This task will be removed permanently.</Confirm>}
    </div>
  )
}

// ================= Notifications =================
export function NotificationsPage() {
  const items = useStore((s) => s.notifications)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const list = filter === 'unread' ? items.filter((n) => !n.read) : items
  const unread = items.filter((n) => !n.read).length
  return (
    <div className="page" style={{ maxWidth: 880 }}>
      <div className="page-head">
        <div><h1>Notifications</h1><div className="page-head__sub">In-app only. Email notifications switch on once an email delivery provider is verified.</div></div>
        <div className="page-head__actions"><Button icon="Check" disabled={!unread} onClick={() => { markAllRead(); toast('All marked as read') }}>Mark all read</Button></div>
      </div>
      <div className="seg" role="group" aria-label="Show" style={{ marginBottom: 12 }}>
        <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
        <button aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread ({unread})</button>
      </div>
      <div className="card">
        {list.length === 0 ? <Empty icon="Bell" title={filter === 'unread' ? 'You’re all caught up' : 'No notifications yet'}>Task assignments and workspace events appear here.</Empty> : (
          <div className="card__body feed">{list.map((n) => (
            <div className="feed__item" key={n.id} style={{ alignItems: 'center' }}>
              <span className="feed__dot" style={{ background: n.read ? 'var(--surface-secondary)' : undefined }}><Icon name="Bell" size={14} /></span>
              <span className="feed__text" style={{ fontWeight: n.read ? 400 : 500 }}>
                {!n.read && <span className="sr-only">Unread: </span>}
                {n.link ? <a href={n.link} style={{ color: 'inherit' }} onClick={() => markNotification(n.id)}>{n.text}</a> : n.text}
              </span>
              <span className="feed__time">{relative(n.at)}</span>
              <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} size="sm" variant="ghost" iconOnly icon="Dots" aria-label="Notification actions" aria-expanded={open} onClick={toggle} />}>
                {(close) => <>
                  <MenuItem icon={n.read ? 'Bell' : 'Check'} onClick={() => { markNotification(n.id, !n.read); close() }}>Mark as {n.read ? 'unread' : 'read'}</MenuItem>
                  <MenuItem icon="Trash" danger onClick={() => { clearNotification(n.id); close() }}>Remove</MenuItem>
                </>}
              </Menu>
            </div>
          ))}</div>
        )}
      </div>
    </div>
  )
}

// ================= Inbox (activity + manual interaction log) =================
export function InboxPage() {
  const activities = useStore((s) => s.activities)
  const interactions = useStore((s) => s.interactions)
  const opps = useStore((s) => s.opportunities)
  const [tab, setTab] = useState<'activity' | 'log'>('activity')
  const [logging, setLogging] = useState(false)
  const [type, setType] = useState<'all' | ActivityType>('all')
  const acts = type === 'all' ? activities : activities.filter((a) => a.type === type)
  return (
    <div className="page" style={{ maxWidth: 980 }}>
      <div className="page-head">
        <div><h1>Inbox</h1><div className="page-head__sub">Workspace activity and interactions you log by hand.</div></div>
        <div className="page-head__actions"><Button variant="primary" icon="Plus" onClick={() => setLogging(true)}>Log interaction</Button></div>
      </div>
      <Notice icon="Letter"><strong>Email isn’t connected.</strong> A synced inbox needs a Gmail or Microsoft connection with your explicit authorisation. Until then, log calls, emails and meetings manually — nothing here claims an email was sent.</Notice>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '14px 0 12px', flexWrap: 'wrap' }}>
        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={tab === 'activity'} onClick={() => setTab('activity')}>Activity</button>
          <button aria-pressed={tab === 'log'} onClick={() => setTab('log')}>Interaction log ({interactions.length})</button>
        </div>
        {tab === 'activity' && (
          <Select className="select" style={{ width: 180 }} value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Activity type">
            <option value="all">All activity</option>
            {Object.keys(ACT_ICON).map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
          </Select>
        )}
      </div>
      <div className="card"><div className="card__body feed">
        {tab === 'activity' ? (acts.length === 0 ? <Empty icon="Inbox" title="No activity yet">Stage changes, notes, tasks and list updates appear here.</Empty> : acts.map((a) => (
          <div className="feed__item" key={a.id}><span className="feed__dot"><Icon name={ACT_ICON[a.type]} size={14} /></span><span className="feed__text">{a.link ? <a href={a.link} style={{ color: 'inherit' }}>{a.text}</a> : a.text}</span><span className="feed__time">{relative(a.at)}</span></div>
        ))) : (interactions.length === 0 ? <Empty icon="Chat" title="No interactions logged" action={<Button icon="Plus" onClick={() => setLogging(true)}>Log interaction</Button>}>Record an email, call or meeting with an investor.</Empty> : interactions.map((i) => (
          <div className="feed__item" key={i.id}>
            <span className="feed__dot"><Icon name={i.channel === 'Email' ? 'Letter' : i.channel === 'Meeting' ? 'Calendar' : 'Chat'} size={14} /></span>
            <span className="feed__text"><strong>{i.channel}</strong>{i.investorId && <> · {findEntity(i.investorId)?.record.name}</>}<br /><span style={{ color: 'var(--text-2)' }}>{i.summary}</span></span>
            <span className="feed__time">{date(i.at)}</span>
            <Button size="sm" variant="ghost" iconOnly icon="Trash" aria-label="Delete interaction" onClick={() => { deleteInteraction(i.id); toast('Interaction removed') }} />
          </div>
        )))}
      </div></div>
      {logging && <LogModal investorIds={[...new Set(opps.map((o) => o.investorId))]} onClose={() => setLogging(false)} />}
    </div>
  )
}

function LogModal({ investorIds, onClose }: { investorIds: string[]; onClose: () => void }) {
  const [channel, setChannel] = useState<InteractionLog['channel']>('Email')
  const [investorId, setInvestorId] = useState(investorIds[0] ?? '')
  const [summary, setSummary] = useState('')
  const [at, setAt] = useState(today())
  const [err, setErr] = useState('')
  const go = () => {
    if (!summary.trim()) { setErr('Add a short summary'); return }
    logInteraction({ channel, investorId: investorId || null, summary: summary.trim(), at }); toast('Interaction logged'); onClose()
  }
  return (
    <Modal title="Log interaction" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Save</Button></>}>
      <div className="form-row">
        <label className="field"><span>Channel</span><Select className="select" value={channel} onChange={(e) => setChannel(e.target.value as InteractionLog['channel'])}>{['Email', 'Call', 'Meeting', 'Other'].map((c) => <option key={c}>{c}</option>)}</Select></label>
        <label className="field"><span>Date</span><input className="input" type="date" value={at} onChange={(e) => setAt(e.target.value)} /></label>
      </div>
      <label className="field"><span>Investor</span>
        <Select className="select" value={investorId} onChange={(e) => setInvestorId(e.target.value)}>
          <option value="">Not linked</option>
          {investorIds.map((id) => <option key={id} value={id}>{findEntity(id)?.record.name}</option>)}
        </Select>
        <small>Only investors in your pipeline are listed.</small>
      </label>
      <label className="field"><span>Summary</span><textarea className="textarea" value={summary} aria-invalid={!!err} onChange={(e) => { setSummary(e.target.value); setErr('') }} placeholder="What happened, and what’s next?" />{err && <span className="err"><Icon name="Danger" size={13} />{err}</span>}</label>
    </Modal>
  )
}
