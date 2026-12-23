/**
 * Workspace store. User-created records (company profile, smartlists, saved
 * searches, pipeline, tasks, decks, data rooms) for each business.
 *  - Cloud mode (signed in with Supabase): one `workspaces` row per business,
 *    saved shortly after each change. Screens don't know which mode is on.
 *  - Local mode (no Supabase configured): this browser's localStorage.
 */
import { useRef, useSyncExternalStore } from 'react'
import type {
  Activity, ActivityType, CompanyProfile, DataRoom, Deck, InteractionLog, Notification, Opportunity, PipelineStage,
  SavedSearch, Smartlist, SmartlistItem, Task, EntityType, Priority, Investor,
} from './types'
import { findEntity, setWebLookup } from './demo-data'
import { supabase } from './supabase'

export type WorkspaceState = {
  version: 1
  profile: CompanyProfile | null
  savedSearches: SavedSearch[]
  smartlists: Smartlist[]
  opportunities: Opportunity[]
  activities: Activity[]
  tasks: Task[]
  notifications: Notification[]
  decks: Deck[]
  dataRooms: DataRoom[]
  interactions: InteractionLog[]
  excluded: string[]
  columns: Record<string, string[]>
  /** Investors found by live web search, kept so smartlists, pipeline and profiles can show them. */
  webInvestors: Record<string, Investor>
}

const LEGACY_KEY = 'investoraa.workspace.v1'
const KEY = 'investoraa.businesses.v2'

export const initialState = (): WorkspaceState => ({
  version: 1, profile: null, savedSearches: [], smartlists: [], opportunities: [], activities: [], tasks: [],
  notifications: [], decks: [], dataRooms: [], interactions: [], excluded: [], columns: {}, webInvestors: {},
})

/**
 * Every business the user runs gets its own workspace. `state` is always the active
 * business's workspace, so screens read and write it without knowing others exist.
 */
export type Book = { version: 2; activeId: string; order: string[]; workspaces: Record<string, WorkspaceState> }

const bid = () => `biz_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`

function freshBook(): Book {
  const id = bid()
  return { version: 2, activeId: id, order: [id], workspaces: { [id]: initialState() } }
}

function loadBook(): Book {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const b = JSON.parse(raw) as Book
      for (const id of b.order) b.workspaces[id] = { ...initialState(), ...b.workspaces[id] }
      if (!b.workspaces[b.activeId]) b.activeId = b.order[0]
      if (b.order.length) return b
    }
    // Migrate the single-business workspace from v1.
    const legacy = localStorage.getItem(LEGACY_KEY)
    const b = freshBook()
    if (legacy) b.workspaces[b.activeId] = { ...initialState(), ...JSON.parse(legacy) }
    return b
  } catch {
    return freshBook()
  }
}

let book: Book = typeof localStorage === 'undefined' ? freshBook() : loadBook()
let state: WorkspaceState = book.workspaces[book.activeId]
const listeners = new Set<() => void>()
export let saveError: string | null = null

function emit() { listeners.forEach((l) => l()) }

export function setState(fn: (s: WorkspaceState) => WorkspaceState) {
  state = fn(state)
  book = { ...book, workspaces: { ...book.workspaces, [book.activeId]: state } }
  persist([book.activeId])
  emit()
}

// ---------- persistence ----------
export type SyncStatus = 'local' | 'saved' | 'saving' | 'error'
let mode: 'local' | 'cloud' = 'local'
let userId: string | null = null
let sync: SyncStatus = 'local'
const dirty = new Set<string>()
const removed = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let chain: Promise<void> = Promise.resolve()
const activeKey = (uid: string) => `investoraa.active.${uid}`

function setSync(v: SyncStatus) { if (sync !== v) { sync = v; emit() } }
export function useSync(): SyncStatus { return useSyncExternalStore(subscribe, () => sync) }

function persist(changed: string[] = []) {
  if (mode === 'cloud') {
    try { if (userId) localStorage.setItem(activeKey(userId), book.activeId) } catch { /* ignore */ }
    changed.forEach((id) => dirty.add(id))
    if (dirty.size || removed.size) { setSync('saving'); clearTimeout(timer); timer = setTimeout(() => { chain = chain.then(flush) }, 600) }
    return
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(book))
    localStorage.removeItem(LEGACY_KEY)
    saveError = null
  } catch (e) {
    saveError = e instanceof Error ? e.message : 'Could not save'
  }
}

async function flush() {
  if (!supabase || mode !== 'cloud' || (!dirty.size && !removed.size)) return
  const ups = [...dirty].filter((id) => book.workspaces[id]?.profile).map((id) => ({ id, position: book.order.indexOf(id), data: book.workspaces[id] }))
  const dels = [...removed]
  dirty.clear(); removed.clear()
  try {
    if (ups.length) { const { error } = await supabase.from('workspaces').upsert(ups); if (error) throw error }
    if (dels.length) { const { error } = await supabase.from('workspaces').delete().in('id', dels); if (error) throw error }
    saveError = null
    setSync(dirty.size || removed.size ? 'saving' : 'saved')
  } catch (e) {
    ups.forEach((u) => { if (!removed.has(u.id)) dirty.add(u.id) })
    dels.forEach((id) => removed.add(id))
    saveError = e instanceof Error ? e.message : (e as { message?: string })?.message ?? 'Could not save'
    setSync('error')
  }
}

/** Saves pending changes now (before sign-out, or from a Retry button). */
export function flushNow(): Promise<void> { clearTimeout(timer); chain = chain.then(flush); return chain }

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => { if (mode === 'cloud' && (dirty.size || removed.size)) { void flushNow(); e.preventDefault() } })
}

type Row = { id: string; position: number; data: WorkspaceState }

/**
 * Signs the store into a Supabase account: loads that user's businesses. If the
 * account has none yet, businesses created in this browser before signing in
 * are moved into it. Returns how many were moved.
 */
export async function startCloud(uid: string): Promise<{ imported: number; fileIds: string[] }> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.from('workspaces').select('id, position, data').order('position')
  if (error) throw error
  mode = 'cloud'; userId = uid; dirty.clear(); removed.clear()
  let imported = 0
  let fileIds: string[] = []
  const rows = (data ?? []) as Row[]
  if (rows.length) {
    const workspaces: Record<string, WorkspaceState> = {}
    rows.forEach((r) => { workspaces[r.id] = { ...initialState(), ...r.data } })
    const order = rows.map((r) => r.id)
    let saved: string | null = null
    try { saved = localStorage.getItem(activeKey(uid)) } catch { /* ignore */ }
    book = { version: 2, activeId: saved && workspaces[saved] ? saved : order[0], order, workspaces }
  } else {
    const local = typeof localStorage === 'undefined' ? freshBook() : loadBook()
    const keep = local.order.filter((id) => local.workspaces[id]?.profile)
    if (keep.length) {
      const workspaces: Record<string, WorkspaceState> = {}
      keep.forEach((id) => { workspaces[id] = local.workspaces[id] })
      book = { version: 2, activeId: keep.includes(local.activeId) ? local.activeId : keep[0], order: keep, workspaces }
      keep.forEach((id) => dirty.add(id))
      await flushNow()
      if (sync === 'error') throw new Error(saveError ?? 'Could not copy your businesses to your account')
      imported = keep.length
      fileIds = keep.flatMap((id) => workspaces[id].dataRooms.flatMap((r) => r.files.map((f) => f.id)))
      try { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY) } catch { /* ignore */ }
    } else {
      book = freshBook()
    }
  }
  state = book.workspaces[book.activeId]
  setSync('saved')
  switchHooks.forEach((f) => f())
  emit()
  return { imported, fileIds }
}

/** Clears the signed-in user's data from memory (after sign-out). */
export function stopCloud() {
  clearTimeout(timer); dirty.clear(); removed.clear()
  userId = null
  book = freshBook()
  state = book.workspaces[book.activeId]
  setSync('saved')
  switchHooks.forEach((f) => f())
  emit()
}

export const isCloud = () => mode === 'cloud'

export function getState() { return state }
export function getBook() { return book }

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (mode === 'local' && e.key === KEY) { book = loadBook(); state = book.workspaces[book.activeId]; emit() } })
}

// ---------- businesses ----------
export type BusinessSummary = { id: string; name: string; sector: string; stage: string; active: boolean }

let summaryCache: { b: Book; v: BusinessSummary[] } | null = null
function summaries(): BusinessSummary[] {
  if (summaryCache?.b !== book) {
    summaryCache = {
      b: book,
      v: book.order.filter((id) => book.workspaces[id]?.profile).map((id) => {
        const p = book.workspaces[id].profile!
        return { id, name: p.companyName, sector: p.sector, stage: p.stage, active: id === book.activeId }
      }),
    }
  }
  return summaryCache.v
}
export function useBusinesses(): BusinessSummary[] {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb) } }, summaries)
}

/** Listeners that must reset per-business UI memory (e.g. search filters pointing at another business's smartlists). */
const switchHooks = new Set<() => void>()
export function onBusinessSwitch(fn: () => void) { switchHooks.add(fn); return () => switchHooks.delete(fn) }

export function switchBusiness(id: string) {
  if (!book.workspaces[id] || id === book.activeId) return
  book = { ...book, activeId: id }
  state = book.workspaces[id]
  persist()
  switchHooks.forEach((f) => f())
  emit()
}

/** Adds another business with its own empty workspace and switches to it. */
export function addBusiness(profile: CompanyProfile): string {
  const id = bid()
  const owner = state.profile?.ownerName || profile.ownerName
  book = { ...book, activeId: id, order: [...book.order, id], workspaces: { ...book.workspaces, [id]: initialState() } }
  state = book.workspaces[id]
  switchHooks.forEach((f) => f())
  saveProfile({ ...profile, ownerName: profile.ownerName || owner })
  return id
}

/** Deletes the active business. Returns the data-room file ids it held so their contents can be removed too. */
export function deleteActiveBusiness(): string[] {
  const gone = book.activeId
  const fileIds = book.workspaces[gone].dataRooms.flatMap((r) => r.files.map((f) => f.id))
  removed.add(gone); dirty.delete(gone)
  const order = book.order.filter((id) => id !== gone)
  const workspaces = { ...book.workspaces }; delete workspaces[gone]
  if (!order.length) { const f = freshBook(); book = f } else book = { version: 2, activeId: order[0], order, workspaces }
  state = book.workspaces[book.activeId]
  persist()
  switchHooks.forEach((f) => f())
  emit()
  return fileIds
}

// ---------- live web records ----------
const WEB_CAP = 600
/** Keeps web-search investors in the active business. Records on a list or in the pipeline are never dropped. */
export function rememberInvestors(list: Investor[]) {
  if (!list.length) return
  setState((s) => {
    const all = { ...s.webInvestors }
    list.forEach((i) => { all[i.id] = i })
    const ids = Object.keys(all)
    if (ids.length > WEB_CAP) {
      const keep = new Set([...s.smartlists.flatMap((l) => l.items.map((x) => x.entityId)), ...s.opportunities.map((o) => o.investorId), ...list.map((i) => i.id)])
      const drop = ids.filter((id) => !keep.has(id)).sort((a, b) => (all[a].provenance as { retrievedAt?: string }).retrievedAt!.localeCompare((all[b].provenance as { retrievedAt?: string }).retrievedAt!))
      drop.slice(0, ids.length - WEB_CAP).forEach((id) => { delete all[id] })
    }
    return { ...s, webInvestors: all }
  })
}
setWebLookup((id) => state.webInvestors[id])

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }

/** Selects from the store. The result is cached per state snapshot, so selectors may build new arrays. */
export function useStore<T>(select: (s: WorkspaceState) => T): T {
  const cache = useRef<{ s: WorkspaceState; f: typeof select; v: T } | null>(null)
  return useSyncExternalStore(subscribe, () => {
    const c = cache.current
    if (!c || c.s !== state || c.f !== select) cache.current = { s: state, f: select, v: select(state) }
    return cache.current!.v
  })
}

export const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
const now = () => new Date().toISOString()

// ---------- activity & notifications ----------
export function logActivity(type: ActivityType, text: string, link?: string) {
  setState((s) => ({ ...s, activities: [{ id: uid('act'), type, text, at: now(), link }, ...s.activities].slice(0, 500) }))
}
export function notify(text: string, link?: string) {
  setState((s) => ({ ...s, notifications: [{ id: uid('ntf'), text, at: now(), read: false, link }, ...s.notifications].slice(0, 200) }))
}
export function markNotification(id: string, read = true) {
  setState((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id ? { ...n, read } : n)) }))
}
export function markAllRead() {
  setState((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) }))
}
export function clearNotification(id: string) {
  setState((s) => ({ ...s, notifications: s.notifications.filter((n) => n.id !== id) }))
}

// ---------- workspace ----------
export function saveProfile(profile: CompanyProfile) {
  const first = !state.profile
  setState((s) => ({ ...s, profile }))
  logActivity('workspace', first ? `Workspace “${profile.workspaceName}” created` : 'Company profile updated', '#/settings')
  if (first) notify('Workspace ready. Start with Advanced Search to find investors that fit.', '#/search')
}
// ---------- saved searches ----------
export function saveSearch(s: Omit<SavedSearch, 'id' | 'createdAt' | 'pinned'>) {
  const rec: SavedSearch = { ...s, id: uid('ss'), createdAt: now(), pinned: false }
  setState((st) => ({ ...st, savedSearches: [rec, ...st.savedSearches] }))
  logActivity('search', `Saved search “${s.name}”`, '#/saved-searches')
  return rec
}
export function updateSavedSearch(id: string, patch: Partial<SavedSearch>) {
  setState((s) => ({ ...s, savedSearches: s.savedSearches.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))
}
export function duplicateSavedSearch(id: string) {
  const src = state.savedSearches.find((x) => x.id === id); if (!src) return
  setState((s) => ({ ...s, savedSearches: [{ ...structuredClone(src), id: uid('ss'), name: `${src.name} (copy)`, pinned: false, createdAt: now() }, ...s.savedSearches] }))
}
export function deleteSavedSearch(id: string) {
  setState((s) => ({ ...s, savedSearches: s.savedSearches.filter((x) => x.id !== id) }))
}

// ---------- smartlists ----------
export function createSmartlist(name: string, description = '', visibility: Smartlist['visibility'] = 'Private') {
  const list: Smartlist = { id: uid('sl'), name, description, visibility, createdAt: now(), items: [] }
  setState((s) => ({ ...s, smartlists: [list, ...s.smartlists] }))
  logActivity('smartlist', `Created smartlist “${name}”`, `#/smartlists/${list.id}`)
  return list
}
export function updateSmartlist(id: string, patch: Partial<Smartlist>) {
  setState((s) => ({ ...s, smartlists: s.smartlists.map((l) => (l.id === id ? { ...l, ...patch } : l)) }))
}
export function deleteSmartlist(id: string) {
  setState((s) => ({ ...s, smartlists: s.smartlists.filter((l) => l.id !== id) }))
}
/** Adds records, skipping ones already on the list (stable ids prevent duplicates). Returns how many were new. */
export function addToSmartlist(listId: string, entity: EntityType, ids: string[]): { added: number; skipped: number } {
  const list = state.smartlists.find((l) => l.id === listId)
  if (!list) return { added: 0, skipped: ids.length }
  const have = new Set(list.items.map((i) => i.entityId))
  const fresh = ids.filter((id) => !have.has(id))
  const items: SmartlistItem[] = fresh.map((entityId) => ({ entity, entityId, fitReason: '', notes: '', priority: 'Medium', addedAt: now() }))
  setState((s) => ({ ...s, smartlists: s.smartlists.map((l) => (l.id === listId ? { ...l, items: [...l.items, ...items] } : l)) }))
  if (fresh.length) logActivity('smartlist', `Added ${fresh.length} record${fresh.length > 1 ? 's' : ''} to “${list.name}”`, `#/smartlists/${listId}`)
  return { added: fresh.length, skipped: ids.length - fresh.length }
}
export function updateSmartlistItem(listId: string, entityId: string, patch: Partial<SmartlistItem>) {
  setState((s) => ({ ...s, smartlists: s.smartlists.map((l) => (l.id !== listId ? l : { ...l, items: l.items.map((i) => (i.entityId === entityId ? { ...i, ...patch } : i)) })) }))
}
export function removeFromSmartlist(listId: string, entityIds: string[]) {
  setState((s) => ({ ...s, smartlists: s.smartlists.map((l) => (l.id !== listId ? l : { ...l, items: l.items.filter((i) => !entityIds.includes(i.entityId)) })) }))
}

// ---------- exclusions ----------
export function excludeInvestors(ids: string[]) {
  setState((s) => ({ ...s, excluded: [...new Set([...s.excluded, ...ids])] }))
}
export function restoreExcluded(ids: string[]) {
  setState((s) => ({ ...s, excluded: s.excluded.filter((x) => !ids.includes(x)) }))
}

// ---------- pipeline ----------
export function addToPipeline(investorIds: string[], stage: PipelineStage = 'Researching'): { added: number; skipped: number } {
  const have = new Set(state.opportunities.map((o) => o.investorId))
  const fresh = investorIds.filter((id) => !have.has(id) && findEntity(id)?.entity === 'investors')
  const owner = state.profile?.ownerName || 'You'
  const opps: Opportunity[] = fresh.map((investorId) => ({
    id: uid('opp'), investorId, stage, priority: 'Medium', owner, nextAction: '', nextActionAt: '', notes: [], createdAt: now(), updatedAt: now(),
  }))
  setState((s) => ({ ...s, opportunities: [...opps, ...s.opportunities] }))
  for (const o of opps) logActivity('stage', `${investorName(o.investorId)} added to pipeline as ${stage}`, `#/pipeline/${o.id}`)
  return { added: fresh.length, skipped: investorIds.length - fresh.length }
}
export function moveOpportunity(id: string, stage: PipelineStage) {
  const o = state.opportunities.find((x) => x.id === id); if (!o || o.stage === stage) return
  setState((s) => ({ ...s, opportunities: s.opportunities.map((x) => (x.id === id ? { ...x, stage, updatedAt: now() } : x)) }))
  logActivity('stage', `${investorName(o.investorId)} moved from ${o.stage} to ${stage}`, `#/pipeline/${id}`)
}
export function updateOpportunity(id: string, patch: Partial<Opportunity>) {
  setState((s) => ({ ...s, opportunities: s.opportunities.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now() } : x)) }))
}
export function addOpportunityNote(id: string, text: string) {
  const o = state.opportunities.find((x) => x.id === id); if (!o) return
  updateOpportunity(id, { notes: [{ id: uid('note'), text, at: now() }, ...o.notes] })
  logActivity('note', `Note added on ${investorName(o.investorId)}`, `#/pipeline/${id}`)
}
export function deleteOpportunity(id: string) {
  setState((s) => ({ ...s, opportunities: s.opportunities.filter((x) => x.id !== id) }))
}

export function investorName(id: string) {
  const f = findEntity(id); return f ? f.record.name : 'Unknown investor'
}

// ---------- tasks ----------
export function createTask(t: { title: string; due: string; priority: Priority; related?: Task['related'] }) {
  const task: Task = { ...t, id: uid('task'), done: false, createdAt: now() }
  setState((s) => ({ ...s, tasks: [task, ...s.tasks] }))
  logActivity('task', `Task created: ${t.title}`, '#/tasks')
  notify(`Task assigned to you: ${t.title}${t.due ? ` (due ${t.due})` : ''}`, '#/tasks')
  return task
}
export function toggleTask(id: string) {
  const t = state.tasks.find((x) => x.id === id); if (!t) return
  setState((s) => ({ ...s, tasks: s.tasks.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) }))
  if (!t.done) logActivity('task', `Task completed: ${t.title}`, '#/tasks')
}
export function updateTask(id: string, patch: Partial<Task>) {
  setState((s) => ({ ...s, tasks: s.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))
}
export function deleteTask(id: string) {
  setState((s) => ({ ...s, tasks: s.tasks.filter((x) => x.id !== id) }))
}

// ---------- interactions (manual log; no email provider connected) ----------
export function logInteraction(i: Omit<InteractionLog, 'id'>) {
  setState((s) => ({ ...s, interactions: [{ ...i, id: uid('int') }, ...s.interactions] }))
  logActivity('interaction', `${i.channel} logged${i.investorId ? ` with ${investorName(i.investorId)}` : ''}: ${i.summary}`, '#/inbox')
}
export function deleteInteraction(id: string) {
  setState((s) => ({ ...s, interactions: s.interactions.filter((x) => x.id !== id) }))
}

// ---------- decks ----------
export function saveDeck(deck: Deck) {
  setState((s) => ({ ...s, decks: s.decks.some((d) => d.id === deck.id) ? s.decks.map((d) => (d.id === deck.id ? deck : d)) : [deck, ...s.decks] }))
}
export function deleteDeck(id: string) {
  setState((s) => ({ ...s, decks: s.decks.filter((d) => d.id !== id) }))
}

// ---------- data rooms ----------
export function saveRoom(room: DataRoom) {
  setState((s) => ({ ...s, dataRooms: s.dataRooms.some((d) => d.id === room.id) ? s.dataRooms.map((d) => (d.id === room.id ? room : d)) : [room, ...s.dataRooms] }))
}
export function deleteRoom(id: string) {
  setState((s) => ({ ...s, dataRooms: s.dataRooms.filter((d) => d.id !== id) }))
}

export function setColumns(entity: EntityType, cols: string[]) {
  setState((s) => ({ ...s, columns: { ...s.columns, [entity]: cols } }))
}
