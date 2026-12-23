import { useState } from 'react'
import { Select } from '../components/Select'
import { Badge, Button, Confirm, DemoBadge, Empty, Icon, Menu, MenuItem, Modal, Mono, toast } from '../components/ui'
import { ENTITY_LABEL, ProfileDrawer, pipelineToast } from '../components/entity'
import {
  createSmartlist, deleteSavedSearch, deleteSmartlist, duplicateSavedSearch, removeFromSmartlist, updateSavedSearch, updateSmartlist,
  updateSmartlistItem, useStore,
} from '../lib/store'
import { findEntity } from '../lib/demo-data'
import { activeFilterCount } from '../lib/search'
import { date, download, relative, toCsv } from '../lib/format'
import { navigate } from '../lib/router'
import type { Priority, Smartlist, SmartlistItem } from '../lib/types'

// ================= Smartlists index =================
export function SmartlistsPage() {
  const lists = useStore((s) => s.smartlists)
  const [creating, setCreating] = useState(false)
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Smartlists</h1><div className="page-head__sub">Named groups of prospects with fit notes and priority. Private unless you share them with the workspace.</div></div>
        <div className="page-head__actions"><Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New smartlist</Button></div>
      </div>
      {lists.length === 0 ? (
        <div className="card"><Empty icon="Smartlist" title="No smartlists yet" action={<div style={{ display: 'flex', gap: 8 }}><Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New smartlist</Button><Button onClick={() => navigate('/search?tab=investors')}>Search investors</Button></div>}>Create a list such as “African Fintech Seed Funds”, then add investors from search.</Empty></div>
      ) : (
        <div className="grid grid-3">
          {lists.map((l) => (
            <a key={l.id} href={`#/smartlists/${l.id}`} className="card" style={{ color: 'inherit', textDecoration: 'none', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="Smartlist" /><strong style={{ fontSize: 15 }}>{l.name}</strong></div>
              <p className="muted" style={{ minHeight: 18 }}>{l.description || 'No description'}</p>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <Badge tone="blue">{l.items.length} record{l.items.length === 1 ? '' : 's'}</Badge>
                <Badge icon={l.visibility === 'Private' ? 'Lock' : 'Users'}>{l.visibility}</Badge>
                <span className="muted" style={{ marginLeft: 'auto' }}>{relative(l.createdAt)}</span>
              </div>
            </a>
          ))}
        </div>
      )}
      {creating && <ListModal onClose={() => setCreating(false)} />}
    </div>
  )
}

function ListModal({ list, onClose }: { list?: Smartlist; onClose: () => void }) {
  const [name, setName] = useState(list?.name ?? '')
  const [description, setDescription] = useState(list?.description ?? '')
  const [visibility, setVisibility] = useState<Smartlist['visibility']>(list?.visibility ?? 'Private')
  const [err, setErr] = useState('')
  const go = () => {
    if (!name.trim()) { setErr('Name is required'); return }
    if (list) { updateSmartlist(list.id, { name: name.trim(), description, visibility }); toast('Smartlist updated') }
    else { const l = createSmartlist(name.trim(), description, visibility); toast('Smartlist created'); navigate(`/smartlists/${l.id}`) }
    onClose()
  }
  return (
    <Modal title={list ? 'Edit smartlist' : 'New smartlist'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>{list ? 'Save' : 'Create'}</Button></>}>
      <label className="field"><span>Name</span><input className="input" autoFocus value={name} aria-invalid={!!err} placeholder="e.g. Climate Pre-seed Prospects" onChange={(e) => { setName(e.target.value); setErr('') }} />{err && <span className="err"><Icon name="Danger" size={13} />{err}</span>}</label>
      <label className="field"><span>Description</span><textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      <label className="field"><span>Visibility</span>
        <Select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value as Smartlist['visibility'])}><option>Private</option><option>Workspace</option></Select>
        <small>Workspace sharing applies once team members and server accounts exist.</small>
      </label>
    </Modal>
  )
}

// ================= Smartlist detail =================
export function SmartlistDetail({ id }: { id: string }) {
  const list = useStore((s) => s.smartlists.find((l) => l.id === id))
  const [editing, setEditing] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [noteFor, setNoteFor] = useState<SmartlistItem | null>(null)
  const [prio, setPrio] = useState<'all' | Priority>('all')
  const [sel, setSel] = useState<Set<string>>(new Set())
  if (!list) return <div className="page"><Empty icon="Smartlist" title="Smartlist not found" action={<Button onClick={() => navigate('/smartlists')}>Back to smartlists</Button>}>It may have been deleted.</Empty></div>
  const items = list.items.filter((i) => prio === 'all' || i.priority === prio)
  const exportCsv = () => {
    download(`${list.name.replace(/\W+/g, '-').toLowerCase()}.csv`, toCsv(list.items.map((i) => {
      const r = findEntity(i.entityId)?.record
      return { name: r?.name ?? i.entityId, type: ENTITY_LABEL[i.entity].one, location: r ? [r.city, r.country].filter(Boolean).join(", ") : '', priority: i.priority, fit_reason: i.fitReason, notes: i.notes, added: i.addedAt.slice(0, 10), source: 'Demo seed (unverified)' }
    })))
    toast(`Exported ${list.items.length} records`)
  }
  return (
    <div className="page">
      <div className="page-head">
        <button className="back" aria-label="Back to smartlists" onClick={() => navigate('/smartlists')}><Icon name="ChevronLeft" /></button>
        <div><h1>{list.name}</h1><div className="page-head__sub">{list.description || 'No description'} · {list.visibility} · {list.items.length} records</div></div>
        <div className="page-head__actions">
          <Button icon="Search" onClick={() => navigate('/search?tab=investors')}>Add from search</Button>
          <Button icon="Download" disabled={!list.items.length} onClick={exportCsv}>Export</Button>
          <Menu trigger={({ toggle, ref, open: o }) => <Button ref={ref} iconOnly icon="Dots" aria-label="List actions" aria-expanded={o} onClick={toggle} />}>
            {(close) => <>
              <MenuItem icon="Pen" onClick={() => { close(); setEditing(true) }}>Edit details</MenuItem>
              <MenuItem icon="Trash" danger onClick={() => { close(); setConfirmDel(true) }}>Delete smartlist</MenuItem>
            </>}
          </Menu>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
        <div className="seg" role="group" aria-label="Priority filter">
          {(['all', 'High', 'Medium', 'Low'] as const).map((p) => <button key={p} aria-pressed={prio === p} onClick={() => setPrio(p)}>{p === 'all' ? 'All' : p}</button>)}
        </div>
        <DemoBadge />
        {sel.size > 0 && <>
          <Button size="sm" icon="Pipeline" onClick={() => { pipelineToast([...sel].filter((x) => x.startsWith('inv_'))); setSel(new Set()) }}>Add investors to pipeline</Button>
          <Button size="sm" variant="danger" icon="Trash" onClick={() => { removeFromSmartlist(list.id, [...sel]); toast(`Removed ${sel.size}`); setSel(new Set()) }}>Remove {sel.size}</Button>
        </>}
      </div>
      <div className="table-wrap" style={{ maxHeight: 'none', minHeight: 0 }}>
        {items.length === 0 ? <Empty icon="Smartlist" title={list.items.length ? 'No records at this priority' : 'This list is empty'} action={!list.items.length ? <Button onClick={() => navigate('/search?tab=investors')}>Search investors</Button> : undefined}>Select rows in Advanced Search and choose “Add to smartlist”.</Empty> : (
          <table className="table">
            <thead><tr><th className="col-check"><span className="sr-only">Select</span></th><th>Name</th><th>Type</th><th>Location</th><th>Priority</th><th>Fit reason</th><th>Added</th><th className="col-actions"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{items.map((i) => {
              const r = findEntity(i.entityId)?.record
              return (
                <tr key={i.entityId} onClick={() => setOpen(i.entityId)} aria-selected={sel.has(i.entityId)}>
                  <td className="col-check" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r?.name}`} checked={sel.has(i.entityId)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(i.entityId)) n.delete(i.entityId); else n.add(i.entityId); return n })} style={{ accentColor: 'var(--brand-electric)', width: 16, height: 16 }} /></td>
                  <td className="col-name"><span className="name-cell">{r && <Mono id={r.id} name={r.name} />}<span>{r?.name ?? 'Record unavailable'}</span></span></td>
                  <td>{ENTITY_LABEL[i.entity].one}</td>
                  <td>{r ? [r.city, r.country].filter(Boolean).join(", ") || "—" : "—"}</td>
                  <td onClick={(e) => e.stopPropagation()}><Select className="select" style={{ height: 28, width: 100 }} aria-label="Priority" value={i.priority} onChange={(e) => updateSmartlistItem(list.id, i.entityId, { priority: e.target.value as Priority })}>{['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}</Select></td>
                  <td style={{ maxWidth: 280 }}>{i.fitReason || <span className="na">Add a reason</span>}</td>
                  <td className="num">{date(i.addedAt)}</td>
                  <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                    <Menu trigger={({ toggle, ref, open: o }) => <Button ref={ref} size="sm" variant="ghost" iconOnly icon="Dots" aria-label={`Actions for ${r?.name}`} aria-expanded={o} onClick={toggle} />}>
                      {(close) => <>
                        <MenuItem icon="Pen" onClick={() => { close(); setNoteFor(i) }}>Edit fit reason &amp; notes</MenuItem>
                        {i.entity === 'investors' && <MenuItem icon="Pipeline" onClick={() => { close(); pipelineToast([i.entityId]) }}>Add to pipeline</MenuItem>}
                        <MenuItem icon="Trash" danger onClick={() => { close(); removeFromSmartlist(list.id, [i.entityId]); toast('Removed from list') }}>Remove from list</MenuItem>
                      </>}
                    </Menu>
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
        )}
      </div>
      {editing && <ListModal list={list} onClose={() => setEditing(false)} />}
      {confirmDel && <Confirm title={`Delete “${list.name}”?`} onClose={() => setConfirmDel(false)} onConfirm={() => { deleteSmartlist(list.id); toast('Smartlist deleted'); navigate('/smartlists') }}>The list and its {list.items.length} saved notes will be deleted. The records themselves stay searchable.</Confirm>}
      {open && <ProfileDrawer id={open} onClose={() => setOpen(null)} />}
      {noteFor && <ItemNoteModal listId={list.id} item={noteFor} onClose={() => setNoteFor(null)} />}
    </div>
  )
}

function ItemNoteModal({ listId, item, onClose }: { listId: string; item: SmartlistItem; onClose: () => void }) {
  const [fitReason, setFit] = useState(item.fitReason)
  const [notes, setNotes] = useState(item.notes)
  return (
    <Modal title={`Notes · ${findEntity(item.entityId)?.record.name}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => { updateSmartlistItem(listId, item.entityId, { fitReason, notes }); toast('Saved'); onClose() }}>Save</Button></>}>
      <label className="field"><span>Why they fit</span><textarea className="textarea" value={fitReason} onChange={(e) => setFit(e.target.value)} placeholder="Stage, sector and cheque size line up with our seed round…" /></label>
      <label className="field"><span>Notes</span><textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
    </Modal>
  )
}

// ================= Saved searches =================
export function SavedSearchesPage() {
  const searches = useStore((s) => s.savedSearches)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const sorted = [...searches].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Saved searches</h1><div className="page-head__sub">Reopen a search with its exact keyword, filters and sort. Alerts on new matches need scheduled provider refreshes and aren’t offered yet.</div></div>
        <div className="page-head__actions"><Button variant="primary" icon="Search" onClick={() => navigate('/search?tab=investors')}>New search</Button></div>
      </div>
      <div className="table-wrap" style={{ maxHeight: 'none', minHeight: 0 }}>
        {sorted.length === 0 ? <Empty icon="Bookmark" title="No saved searches" action={<Button onClick={() => navigate('/search?tab=investors')}>Open Advanced Search</Button>}>Run a search, then choose “Save search” to keep it here.</Empty> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Entity</th><th>Keyword</th><th>Filters</th><th>Sort</th><th>Saved</th><th className="col-actions"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{sorted.map((s) => (
              <tr key={s.id} onClick={() => navigate(`/search?tab=${s.entity}&saved=${s.id}`)}>
                <td className="col-name"><span className="name-cell">{s.pinned && <Icon name="Pin" size={15} label="Pinned" />}<span>{s.name}</span></span></td>
                <td><Badge>{ENTITY_LABEL[s.entity].many}</Badge></td>
                <td>{s.query ? `“${s.query}”` : <span className="na">—</span>}</td>
                <td className="num">{activeFilterCount(s.filters)}</td>
                <td>{s.sort ? `${s.sort.key} ${s.sort.dir}` : <span className="na">Default</span>}</td>
                <td className="num">{date(s.createdAt)}</td>
                <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                  <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} size="sm" variant="ghost" iconOnly icon="Dots" aria-label={`Actions for ${s.name}`} aria-expanded={open} onClick={toggle} />}>
                    {(close) => <>
                      <MenuItem icon="Search" onClick={() => { close(); navigate(`/search?tab=${s.entity}&saved=${s.id}`) }}>Open</MenuItem>
                      <MenuItem icon="Pin" onClick={() => { close(); updateSavedSearch(s.id, { pinned: !s.pinned }) }}>{s.pinned ? 'Unpin' : 'Pin to top'}</MenuItem>
                      <MenuItem icon="Pen" onClick={() => { close(); setRenaming({ id: s.id, name: s.name }) }}>Rename</MenuItem>
                      <MenuItem icon="Copy" onClick={() => { close(); duplicateSavedSearch(s.id); toast('Duplicated') }}>Duplicate</MenuItem>
                      <MenuItem icon="Trash" danger onClick={() => { close(); setConfirm(s.id) }}>Delete</MenuItem>
                    </>}
                  </Menu>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {renaming && (
        <Modal title="Rename saved search" onClose={() => setRenaming(null)} footer={<><Button onClick={() => setRenaming(null)}>Cancel</Button><Button variant="primary" disabled={!renaming.name.trim()} onClick={() => { updateSavedSearch(renaming.id, { name: renaming.name.trim() }); setRenaming(null); toast('Renamed') }}>Save</Button></>}>
          <label className="field"><span>Name</span><input className="input" autoFocus value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} /></label>
        </Modal>
      )}
      {confirm && <Confirm title="Delete saved search?" onClose={() => setConfirm(null)} onConfirm={() => { deleteSavedSearch(confirm); toast('Saved search deleted') }}>This removes the saved criteria. It doesn’t affect any smartlists.</Confirm>}
    </div>
  )
}

