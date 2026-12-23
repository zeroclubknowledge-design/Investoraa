import { useState } from 'react'
import { LayoutGroup, motion } from 'motion/react'
import { Select } from '../components/Select'
import { moveStage } from '../motion/celebrate'
import { Badge, Button, Confirm, Drawer, Empty, Icon, Mono, Notice, toast } from '../components/ui'
import { TaskModal } from '../components/entity'
import { PriorityBadge } from './Workspace'
import { addOpportunityNote, deleteOpportunity, investorName, updateOpportunity, useStore } from '../lib/store'
import { findEntity } from '../lib/demo-data'
import { chequeRange, date, relative, today } from '../lib/format'
import { navigate } from '../lib/router'
import { PIPELINE_STAGES, type Investor, type Opportunity, type PipelineStage, type Priority } from '../lib/types'

export function PipelinePage({ openId }: { openId?: string }) {
  const opps = useStore((s) => s.opportunities)
  const lists = useStore((s) => s.smartlists)
  const [view, setView] = useState<'board' | 'table'>('board')
  const [prio, setPrio] = useState<'all' | Priority>('all')
  const [listId, setListId] = useState('')
  const [q, setQ] = useState('')
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)

  const listIds = listId ? new Set(lists.find((l) => l.id === listId)?.items.map((i) => i.entityId)) : null
  const shown = opps.filter((o) => (prio === 'all' || o.priority === prio) && (!listIds || listIds.has(o.investorId)) && (!q || investorName(o.investorId).toLowerCase().includes(q.toLowerCase())))
  const open = (id: string) => navigate(`/pipeline/${id}`)

  return (
    <div className="page page--wide">
      <div className="page-head">
        <div><h1>Pipeline</h1><div className="page-head__sub">Track each investor from research to a recorded outcome. Drag cards between stages, or change the stage in the card’s detail.</div></div>
        <div className="page-head__actions">
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === 'board'} onClick={() => setView('board')}><Icon name="Pipeline" size={15} />Board</button>
            <button aria-pressed={view === 'table'} onClick={() => setView('table')}><Icon name="Smartlist" size={15} />Table</button>
          </div>
          <Button variant="primary" icon="Plus" onClick={() => navigate('/search?tab=investors')}>Add investors</Button>
        </div>
      </div>
      <div className="toolbar" style={{ marginBottom: 12 }}>
        <div className="search-box"><Icon name="Search" size={16} /><input className="input" type="search" placeholder="Filter by investor" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter by investor" /></div>
        <Select className="select" style={{ width: 150 }} value={prio} onChange={(e) => setPrio(e.target.value as typeof prio)} aria-label="Priority"><option value="all">All priorities</option>{['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}</Select>
        <Select className="select" style={{ width: 200 }} value={listId} onChange={(e) => setListId(e.target.value)} aria-label="Smartlist"><option value="">All smartlists</option>{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
        <span className="muted num">{shown.length} of {opps.length}</span>
      </div>

      {opps.length === 0 ? (
        <div className="card"><Empty icon="Pipeline" title="Your pipeline is empty" action={<Button variant="primary" onClick={() => navigate('/search?tab=investors')}>Find investors</Button>}>Add investors from Advanced Search or a smartlist. Each one starts in “Researching”.</Empty></div>
      ) : view === 'board' ? (
        <LayoutGroup><motion.div layoutScroll className="kanban">
          {PIPELINE_STAGES.map((stage) => {
            const cards = shown.filter((o) => o.stage === stage)
            return (
              <section key={stage} className="kcol" data-over={over === stage} aria-label={stage}
                onDragOver={(e) => { e.preventDefault(); setOver(stage) }} onDragLeave={() => setOver((o) => (o === stage ? null : o))}
                onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id && moveStage(id, stage)) toast(`Moved to ${stage}`); setOver(null); setDragging(null) }}>
                <div className="kcol__head">{stage}<Badge>{cards.length}</Badge></div>
                <div className="kcol__body">
                  {cards.length === 0 && <div className="kcol__empty">Drop here</div>}
                  {cards.map((o) => {
                    const inv = findEntity(o.investorId)?.record as Investor | undefined
                    return (
                      <motion.div key={o.id} layoutId={o.id} layout="position" className="kcard-slot" transition={{ type: 'spring', stiffness: 480, damping: 40 }}>
                      <button className="kcard" draggable data-dragging={dragging === o.id}
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', o.id); setDragging(o.id) }} onDragEnd={() => setDragging(null)}
                        onClick={() => open(o.id)} aria-label={`${inv?.name}, ${stage}. Open details`}>
                        <span className="kcard__top">{inv && <Mono id={inv.id} name={inv.name} />}<span>{inv?.name ?? 'Unknown'}</span></span>
                        <span className="kcard__meta"><PriorityBadge p={o.priority} />{inv && <span>{inv.type}</span>}</span>
                        {o.nextAction && <span className="kcard__meta" style={{ color: o.nextActionAt && o.nextActionAt < today() ? 'var(--status-error)' : undefined }}><Icon name="Clock" size={13} />{o.nextAction}{o.nextActionAt && ` · ${date(o.nextActionAt)}`}</span>}
                      </button>
                      </motion.div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </motion.div></LayoutGroup>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 'none', minHeight: 0 }}>
          <table className="table">
            <thead><tr><th>Investor</th><th>Stage</th><th>Priority</th><th>Owner</th><th>Next action</th><th>Updated</th></tr></thead>
            <tbody>{shown.map((o) => (
              <tr key={o.id} onClick={() => open(o.id)}>
                <td className="col-name"><span className="name-cell"><Mono id={o.investorId} name={investorName(o.investorId)} /><span>{investorName(o.investorId)}</span></span></td>
                <td onClick={(e) => e.stopPropagation()}><Select className="select" style={{ height: 28, width: 170 }} aria-label="Stage" value={o.stage} onChange={(e) => moveStage(o.id, e.target.value as PipelineStage)}>{PIPELINE_STAGES.map((s) => <option key={s}>{s}</option>)}</Select></td>
                <td><PriorityBadge p={o.priority} /></td>
                <td>{o.owner}</td>
                <td>{o.nextAction ? `${o.nextAction}${o.nextActionAt ? ` · ${date(o.nextActionAt)}` : ''}` : <span className="na">—</span>}</td>
                <td>{relative(o.updatedAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {openId && <OpportunityDrawer id={openId} onClose={() => navigate('/pipeline', { replace: true })} />}
    </div>
  )
}

function OpportunityDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const o = useStore((s) => s.opportunities.find((x) => x.id === id))
  const acts = useStore((s) => s.activities.filter((a) => a.link === `#/pipeline/${id}`))
  const [note, setNote] = useState('')
  const [task, setTask] = useState(false)
  const [confirm, setConfirm] = useState(false)
  if (!o) return <Drawer label="Opportunity" onClose={onClose} head={<h2>Opportunity not found</h2>}><Notice tone="warning" icon="Danger">It may have been removed.</Notice></Drawer>
  const inv = findEntity(o.investorId)?.record as Investor | undefined
  const patch = (p: Partial<Opportunity>) => updateOpportunity(o.id, p)
  return (
    <>
      <Drawer label={`${inv?.name} opportunity`} onClose={onClose}
        head={<div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>{inv && <Mono id={inv.id} name={inv.name} large />}<div><h2 style={{ fontSize: 18 }}>{inv?.name}</h2><div className="muted">{inv?.type} · {inv && chequeRange(inv.chequeMin, inv.chequeMax)}</div></div></div>}
        footer={<>
          <Button icon="Eye" onClick={() => navigate(`/search?tab=investors&open=${o.investorId}`)}>Investor profile</Button>
          <Button icon="Checklist" onClick={() => setTask(true)}>Task</Button>
          <Button variant="danger" icon="Trash" style={{ marginLeft: 'auto' }} onClick={() => setConfirm(true)}>Remove</Button>
        </>}>
        <div className="form-row">
          <label className="field"><span>Stage</span><Select className="select" value={o.stage} onChange={(e) => { if (moveStage(o.id, e.target.value as PipelineStage)) toast(`Moved to ${e.target.value}`) }}>{PIPELINE_STAGES.map((s) => <option key={s}>{s}</option>)}</Select></label>
          <label className="field"><span>Priority</span><Select className="select" value={o.priority} onChange={(e) => patch({ priority: e.target.value as Priority })}>{['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}</Select></label>
        </div>
        <div className="form-row" style={{ marginTop: 12 }}>
          <label className="field"><span>Next action</span><input className="input" value={o.nextAction} placeholder="e.g. Send deck" onChange={(e) => patch({ nextAction: e.target.value })} /></label>
          <label className="field"><span>Due</span><input className="input" type="date" value={o.nextActionAt} onChange={(e) => patch({ nextActionAt: e.target.value })} /></label>
        </div>
        <label className="field" style={{ marginTop: 12 }}><span>Owner</span><input className="input" value={o.owner} onChange={(e) => patch({ owner: e.target.value })} /></label>
        {o.stage === 'Contacted' && <div style={{ marginTop: 12 }}><Notice icon="Letter">“Contacted” is a status you record. Investoraa hasn’t sent anything — no email provider is connected.</Notice></div>}

        <div className="section-title" style={{ marginTop: 20 }}>Notes</div>
        <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) { addOpportunityNote(o.id, note.trim()); setNote(''); toast('Note added') } }} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Meeting notes, feedback, follow-ups…" aria-label="New note" />
          <Button type="submit" size="sm" variant="primary" disabled={!note.trim()} style={{ alignSelf: 'flex-start' }}>Add note</Button>
        </form>
        <div className="feed" style={{ marginTop: 8 }}>
          {o.notes.map((n) => <div className="feed__item" key={n.id}><span className="feed__dot"><Icon name="Pen" size={14} /></span><span className="feed__text" style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span><span className="feed__time">{relative(n.at)}</span></div>)}
        </div>

        <div className="section-title" style={{ marginTop: 20 }}>History</div>
        <div className="feed">
          {acts.map((a) => <div className="feed__item" key={a.id}><span className="feed__dot"><Icon name="History" size={14} /></span><span className="feed__text">{a.text}</span><span className="feed__time">{relative(a.at)}</span></div>)}
          <div className="feed__item"><span className="feed__dot"><Icon name="Plus" size={14} /></span><span className="feed__text">Opportunity created</span><span className="feed__time">{relative(o.createdAt)}</span></div>
        </div>
      </Drawer>
      {task && <TaskModal related={{ label: inv?.name ?? 'Investor', link: `#/pipeline/${o.id}` }} onClose={() => setTask(false)} />}
      {confirm && <Confirm title="Remove from pipeline?" confirmLabel="Remove" onClose={() => setConfirm(false)} onConfirm={() => { deleteOpportunity(o.id); toast('Removed from pipeline'); onClose() }}>Notes and next actions for this opportunity will be deleted.</Confirm>}
    </>
  )
}
