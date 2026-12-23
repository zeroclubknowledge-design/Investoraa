import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Select } from '../components/Select'
import { Badge, Button, DemoBadge, Drawer, Empty, Icon, Menu, MenuItem, Modal, Mono, Notice, toast, useDebounced } from '../components/ui'
import { AddToListModal, ENTITY_LABEL, ProfileDrawer, pipelineToast } from '../components/entity'
import { activeFilterCount, applyFilters, datasetFor, parseRequest, sortRows } from '../lib/search'
import { excludeInvestors, onBusinessSwitch, rememberInvestors, restoreExcluded, saveSearch, setColumns, useStore } from '../lib/store'
import { liveAvailable, searchLive } from '../lib/live'
import { navigate, type Route } from '../lib/router'
import { chequeRange, date, download, money, toCsv } from '../lib/format'
import {
  EMPTY_FILTERS, INVESTOR_TYPES, PERSON_ROLES, REGIONS, SECTORS, STAGES,
  type Company, type Entity, type EntityType, type Filters, type Investor, type Person, type Region, type SortState,
} from '../lib/types'
import { DEMO, findEntity } from '../lib/demo-data'
import type { IconName } from '../components/icons.generated'

// ---------- columns ----------
type Col = { key: string; label: string; sort?: string; render: (r: Entity) => ReactNode; csv: (r: Entity) => string | number | null; num?: boolean }
const loc = (r: Entity) => [r.city, r.country].filter(Boolean).join(', ') || '—'
const tags = (a: string[], max = 2) => <span className="tag-list" style={{ flexWrap: 'nowrap' }}>{a.slice(0, max).map((x) => <span className="tag" key={x}>{x}</span>)}{a.length > max && <span className="muted">+{a.length - max}</span>}</span>
const web = (u: string | null) => u ? <a href={u} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{u.replace(/^https?:\/\//, '')}</a> : <span className="na">—</span>
const source = (r: Entity) => {
  const p = r.provenance
  if (p.source === 'Demo seed') return <span className="muted">Demo seed · not verified</span>
  let host = p.sourceUrl; try { host = new URL(p.sourceUrl).hostname.replace(/^www\./, '') } catch { /* keep url */ }
  return <span className="muted">Web via Exa · <a href={p.sourceUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{host}</a> · {date(p.retrievedAt)}</span>
}
const sourceCsv = (r: Entity) => r.provenance.source === 'Demo seed' ? 'Demo seed (unverified)' : `Exa web search (unverified): ${r.provenance.sourceUrl}, retrieved ${r.provenance.retrievedAt.slice(0, 10)}`

const COLUMNS: Record<EntityType, Col[]> = {
  investors: [
    { key: 'type', label: 'Investor type', sort: 'type', render: (r) => (r as Investor).type ?? <span className="na">—</span>, csv: (r) => (r as Investor).type },
    { key: 'location', label: 'Location', sort: 'location', render: loc, csv: loc },
    { key: 'stages', label: 'Stages', render: (r) => tags((r as Investor).stages), csv: (r) => (r as Investor).stages.join('; ') },
    { key: 'sectors', label: 'Sectors', render: (r) => tags((r as Investor).sectors), csv: (r) => (r as Investor).sectors.join('; ') },
    { key: 'cheque', label: 'Cheque range', sort: 'cheque', num: true, render: (r) => chequeRange((r as Investor).chequeMin, (r as Investor).chequeMax), csv: (r) => chequeRange((r as Investor).chequeMin, (r as Investor).chequeMax) },
    { key: 'portfolio', label: 'Portfolio', sort: 'portfolio', render: (r) => { const p = (r as Investor).portfolio; return p.length ? `${p.length} · ${p.slice(0, 2).map((x) => x.companyName).join(', ')}` : <span className="na">—</span> }, csv: (r) => (r as Investor).portfolio.map((p) => p.companyName).join('; ') },
    { key: 'lastFundingDate', label: 'Last investment', sort: 'lastFundingDate', num: true, render: (r) => (r as Investor).lastFundingDate ? date((r as Investor).lastFundingDate) : <span className="na">—</span>, csv: (r) => (r as Investor).lastFundingDate },
    { key: 'website', label: 'Website', render: (r) => web((r as Investor).website), csv: (r) => (r as Investor).website },
    { key: 'source', label: 'Source / verified', render: source, csv: sourceCsv },
  ],
  companies: [
    { key: 'sector', label: 'Sector', sort: 'sector', render: (r) => (r as Company).sector, csv: (r) => (r as Company).sector },
    { key: 'location', label: 'Location', sort: 'location', render: loc, csv: loc },
    { key: 'stage', label: 'Stage', sort: 'stage', render: (r) => (r as Company).stage, csv: (r) => (r as Company).stage },
    { key: 'founded', label: 'Founded', sort: 'founded', num: true, render: (r) => (r as Company).founded, csv: (r) => (r as Company).founded },
    { key: 'description', label: 'Description', render: (r) => (r as Company).description, csv: (r) => (r as Company).description },
    { key: 'investors', label: 'Known investors', render: (r) => { const n = new Set((r as Company).funding.flatMap((f) => f.investorIds)).size; return n || <span className="na">—</span> }, csv: (r) => new Set((r as Company).funding.flatMap((f) => f.investorIds)).size },
    { key: 'website', label: 'Website', render: (r) => web((r as Company).website), csv: (r) => (r as Company).website },
    { key: 'source', label: 'Source / verified', render: source, csv: sourceCsv },
  ],
  people: [
    { key: 'title', label: 'Title', sort: 'title', render: (r) => (r as Person).title, csv: (r) => (r as Person).title },
    { key: 'orgName', label: 'Organisation', sort: 'orgName', render: (r) => (r as Person).orgName, csv: (r) => (r as Person).orgName },
    { key: 'role', label: 'Role type', sort: 'role', render: (r) => (r as Person).role, csv: (r) => (r as Person).role },
    { key: 'location', label: 'Location', sort: 'location', render: loc, csv: loc },
    { key: 'profileUrl', label: 'Public profile', render: (r) => web((r as Person).profileUrl), csv: (r) => (r as Person).profileUrl },
    { key: 'contact', label: 'Business contact', render: () => <span className="na">Unverified</span>, csv: () => '' },
    { key: 'source', label: 'Source / verified', render: source, csv: sourceCsv },
  ],
}

// ---------- per-tab search state (survives navigating to a profile or away) ----------
type LiveRun = { key: string; ids: string[]; at: string }
type TabState = { query: string; filters: Filters; draft: Filters | null; sort: SortState; page: number; size: number; source?: 'live' | 'demo'; live?: LiveRun | null }
/** The part of a search that Exa sees. Smartlist and exclusion filters apply afterwards, locally. */
const liveKey = (q: string, f: Filters) => JSON.stringify([q.trim(), f.regions, f.investorTypes, f.stages, f.sectors, f.chequeMin, f.chequeMax, f.portfolio.trim(), f.include])
const hasCriteria = (q: string, f: Filters) => !!(q.trim() || f.regions.length || f.investorTypes.length || f.stages.length || f.sectors.length || f.chequeMin != null || f.chequeMax != null || f.portfolio.trim() || f.include.length)
const fresh = (): TabState => ({ query: '', filters: structuredClone(EMPTY_FILTERS), draft: null, sort: null, page: 1, size: 25 })
const SS_KEY = 'investoraa.search.v1'
const memory: Record<EntityType, TabState> = (() => {
  try { const r = sessionStorage.getItem(SS_KEY); if (r) return JSON.parse(r) } catch { /* fresh */ }
  return { investors: fresh(), companies: fresh(), people: fresh() }
})()

// Each business starts with a clean search: its smartlists and exclusions differ.
onBusinessSwitch(() => {
  memory.investors = fresh(); memory.companies = fresh(); memory.people = fresh()
  try { sessionStorage.removeItem(SS_KEY) } catch { /* ignore */ }
})

const REGION_ICON: Record<Region, IconName> = { 'North America': 'Globe', 'Latin America': 'Earth', Europe: 'Globe', Africa: 'Earth', Asia: 'Globe', Oceania: 'Earth' }

export function SearchPage({ route }: { route: Route }) {
  const tab = (['investors', 'companies', 'people'].includes(route.query.get('tab') ?? '') ? route.query.get('tab') : 'investors') as EntityType
  const openId = route.query.get('open')
  const savedId = route.query.get('saved')
  const [st, setSt] = useState<TabState>(memory[tab])
  const smartlists = useStore((s) => s.smartlists)
  const excluded = useStore((s) => s.excluded)
  const savedSearches = useStore((s) => s.savedSearches)
  const colPrefs = useStore((s) => s.columns[tab])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filterOpen, setFilterOpen] = useState<null | string>(null)
  const [listModal, setListModal] = useState<string[] | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState(st.query)
  const [liveOn, setLiveOn] = useState(false)
  useEffect(() => { void liveAvailable().then(setLiveOn) }, [])
  const isLive = tab === 'investors' && liveOn && st.source !== 'demo'
  const webInvestors = useStore((s) => s.webInvestors)
  const [liveBusy, setLiveBusy] = useState(false)
  const [liveError, setLiveError] = useState<string | null>(null)
  const liveSeq = useRef(0)

  // Switch tabs: restore that tab's state.
  useEffect(() => { setSt(memory[tab]); setTyped(memory[tab].query); setSelected(new Set()); setFilterOpen(null) }, [tab])
  useEffect(() => { memory[tab] = st; try { sessionStorage.setItem(SS_KEY, JSON.stringify(memory)) } catch { /* ignore */ } }, [st, tab])

  // Open a saved search from the URL and restore its exact criteria.
  useEffect(() => {
    if (!savedId) return
    const s = savedSearches.find((x) => x.id === savedId)
    if (s && s.entity === tab) {
      const next = { ...fresh(), query: s.query, filters: structuredClone(s.filters), sort: s.sort }
      memory[tab] = next; setSt(next); setTyped(s.query)
      toast(`Opened saved search “${s.name}”`, 'info')
    }
    navigate(`/search?tab=${tab}`, { replace: true })
  }, [savedId]) // eslint-disable-line react-hooks/exhaustive-deps

  const debounced = useDebounced(typed, 250)
  // Demo data filters as you type. Live search costs a request, so it runs only on Search / Enter / Apply.
  useEffect(() => { if (!isLive && debounced !== st.query) setSt((s) => ({ ...s, query: debounced, page: 1 })) }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps
  const runNow = () => { if (isLive && typed === st.query) setSt((s) => ({ ...s, live: null })); setSt((s) => ({ ...s, query: typed, page: 1 })) }
  const loading = isLive ? liveBusy : typed !== st.query

  // Run a live search whenever the Exa-facing criteria change.
  const wantKey = liveKey(st.query, st.filters)
  useEffect(() => {
    if (!isLive || !hasCriteria(st.query, st.filters) || st.live?.key === wantKey) return
    const seq = ++liveSeq.current
    setLiveBusy(true); setLiveError(null); setSelected(new Set())
    searchLive(st.query, st.filters).then((r) => {
      if (seq !== liveSeq.current) return
      rememberInvestors(r.results)
      setSt((s) => ({ ...s, page: 1, live: { key: wantKey, ids: r.results.map((x) => x.id), at: r.retrievedAt } }))
    }).catch((e: Error) => { if (seq === liveSeq.current) setLiveError(e.message) })
      .finally(() => { if (seq === liveSeq.current) setLiveBusy(false) })
  }, [isLive, wantKey, st.live?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const setSource = (src: 'live' | 'demo') => { liveSeq.current++; setLiveBusy(false); setLiveError(null); setSelected(new Set()); setSt((s) => ({ ...s, source: src, query: typed, page: 1 })) }

  const liveRows = useMemo(() => (st.live?.ids ?? []).map((id) => webInvestors[id]).filter(Boolean) as Investor[], [st.live, webInvestors])
  const all = isLive ? liveRows : datasetFor(tab)
  const [retry, setRetry] = useState(0)
  const { results, error } = useMemo(() => {
    try {
      // Live rows were already matched by Exa: only smartlist and exclusions apply here.
      const f = isLive ? { ...structuredClone(EMPTY_FILTERS), smartlistId: st.filters.smartlistId, exclude: st.filters.exclude } : st.filters
      return { results: sortRows(tab, applyFilters(tab, all, isLive ? '' : st.query, f, { now: new Date(), smartlists, excluded }), st.sort), error: null as string | null }
    } catch (e) {
      return { results: [] as Entity[], error: e instanceof Error ? e.message : 'Search failed' }
    }
  }, [tab, all, isLive, st.query, st.filters, st.sort, smartlists, excluded, retry])

  const pages = Math.max(1, Math.ceil(results.length / st.size))
  const page = Math.min(st.page, pages)
  const rows = results.slice((page - 1) * st.size, page * st.size)
  const cols = COLUMNS[tab].filter((c) => !colPrefs || colPrefs.includes(c.key))
  const nFilters = activeFilterCount(st.filters)
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id))

  const setFilters = (filters: Filters) => setSt((s) => ({ ...s, filters, draft: null, page: 1 }))
  const toggleSort = (key: string) => setSt((s) => ({ ...s, sort: s.sort?.key !== key ? { key, dir: 'asc' } : s.sort.dir === 'asc' ? { key, dir: 'desc' } : null }))
  const toggleRow = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const togglePage = () => setSelected((s) => { const n = new Set(s); rows.forEach((r) => (allOnPage ? n.delete(r.id) : n.add(r.id))); return n })
  const openProfile = (id: string) => navigate(`/search?tab=${tab}&open=${id}`)

  const exportCsv = (ids: string[]) => {
    const recs = results.filter((r) => ids.includes(r.id))
    const csv = toCsv(recs.map((r) => ({ name: r.name, ...Object.fromEntries(COLUMNS[tab].map((c) => [c.label, c.csv(r)])) })))
    download(`investoraa-${tab}-${new Date().toISOString().slice(0, 10)}.csv`, csv)
    toast(`Exported ${recs.length} ${isLive ? 'web' : 'demo'} record${recs.length === 1 ? '' : 's'} to CSV`)
  }
  const exclude = (ids: string[]) => {
    excludeInvestors(ids); setSelected(new Set())
    toast(`Excluded ${ids.length} from future searches`, 'success', { label: 'Undo', run: () => restoreExcluded(ids) })
  }

  const counts = { investors: DEMO.investors.length, companies: DEMO.companies.length, people: DEMO.people.length }

  return (
    <div className="page page--wide">
      <div className="page-head">
        <button className="back" aria-label="Back" onClick={() => (history.length > 1 ? history.back() : navigate('/overview'))}><Icon name="ChevronLeft" /></button>
        <div>
          <h1>Advanced search</h1>
        </div>
        <div className="page-head__actions">
          <Button variant="ai" icon="Sparkles" onClick={() => setAiOpen(true)}>Investoraa AI</Button>
        </div>
      </div>

      <div className="search-head">
        <div className="tabs" role="tablist" aria-label="Entity">
          {(['investors', 'companies', 'people'] as EntityType[]).map((t) => (
            <button key={t} role="tab" className="tab" aria-selected={t === tab} onClick={() => navigate(`/search?tab=${t}`)}>
              {t === tab && <motion.span layoutId="search-tab" className="tab-pill" aria-hidden style={{ borderRadius: 999 }} transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
              <Icon name={t === 'investors' ? 'Investors' : t === 'companies' ? 'Buildings' : 'Users'} size={15} />
              {ENTITY_LABEL[t].many}<span className="tab__count num">{t === 'investors' && liveOn && (t === tab ? st.source : memory.investors.source) !== 'demo' ? 'Live' : `${counts[t]} demo`}</span>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <form className="search-box" role="search" onSubmit={(e) => { e.preventDefault(); runNow() }}>
            <Icon name="Search" size={16} />
            <input ref={inputRef} className="input" type="search" value={typed} onChange={(e) => setTyped(e.target.value)}
              placeholder={isLive ? 'Describe investors, e.g. “climate funds backing African startups”' : tab === 'investors' ? 'Search names, sectors, portfolio, locations…' : tab === 'companies' ? 'Search companies, sectors, locations…' : 'Search names, titles, organisations…'}
              aria-label={`Search ${tab}`} />
            {typed && <Button className="search-box__clear" variant="ghost" size="sm" iconOnly icon="Close" aria-label="Clear search" onClick={() => { setTyped(''); setSt((s) => ({ ...s, query: '', page: 1 })) }} />}
          </form>
          <Button variant="primary" onClick={runNow}>Search</Button>

          <div className="toolbar__right">
            <span className="toolbar__label">Filter:</span>
            <Button icon="Tuning" aria-pressed={filterOpen === 'profile'} onClick={() => setFilterOpen(filterOpen ? null : 'profile')} aria-haspopup="dialog" aria-expanded={!!filterOpen}>
              Profile{nFilters > 0 && <Badge tone="blue">{nFilters}</Badge>}{st.draft && <span className="dot" title="Unapplied changes" />}
            </Button>
            {tab === 'investors' && <Button icon="Graph" aria-pressed={filterOpen === 'investments'} onClick={() => setFilterOpen(filterOpen === 'investments' ? null : 'investments')}>Investments</Button>}
            <Menu trigger={({ toggle, ref, open }) => (
              <Button ref={ref} icon="Smartlist" aria-pressed={!!st.filters.smartlistId} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>Smartlists</Button>
            )} width={240}>
              {(close) => (
                <>
                  <div className="menu__label">Only show records on a smartlist</div>
                  {smartlists.length === 0 && <div className="menu__label" style={{ fontWeight: 400 }}>No smartlists yet. Select rows and choose “Add to smartlist”.</div>}
                  {smartlists.map((l) => (
                    <MenuItem key={l.id} icon={st.filters.smartlistId === l.id ? 'Check' : 'Smartlist'} onClick={() => { setFilters({ ...st.filters, smartlistId: st.filters.smartlistId === l.id ? null : l.id }); close() }}>{l.name} <span className="muted" style={{ marginLeft: 'auto' }}>{l.items.length}</span></MenuItem>
                  ))}
                  {st.filters.smartlistId && <><div className="menu__sep" /><MenuItem icon="Close" onClick={() => { setFilters({ ...st.filters, smartlistId: null }); close() }}>Clear smartlist filter</MenuItem></>}
                </>
              )}
            </Menu>
            <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} icon="Eye" onClick={toggle} aria-haspopup="menu" aria-expanded={open}>Columns</Button>} width={220}>
              {() => (
                <>
                  <div className="menu__label">Visible columns</div>
                  {COLUMNS[tab].map((c) => {
                    const on = !colPrefs || colPrefs.includes(c.key)
                    return (
                      <label key={c.key} className="menu__item check">
                        <input type="checkbox" checked={on} onChange={() => {
                          const cur = colPrefs ?? COLUMNS[tab].map((x) => x.key)
                          setColumns(tab, on ? cur.filter((k) => k !== c.key) : COLUMNS[tab].map((x) => x.key).filter((k) => k === c.key || cur.includes(k)))
                        }} />{c.label}
                      </label>
                    )
                  })}
                </>
              )}
            </Menu>
            <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} icon="Bookmark" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label="Saved searches"><Icon name="ChevronDown" size={14} /></Button>} width={260}>
              {(close) => {
                const mine = savedSearches.filter((s) => s.entity === tab)
                return (
                  <>
                    <MenuItem icon="Plus" onClick={() => { close(); setSaveOpen(true) }}>Save current search…</MenuItem>
                    <div className="menu__sep" />
                    <div className="menu__label">Saved {ENTITY_LABEL[tab].one} searches</div>
                    {mine.length === 0 && <div className="menu__label" style={{ fontWeight: 400 }}>None yet</div>}
                    {mine.sort((a, b) => Number(b.pinned) - Number(a.pinned)).map((s) => (
                      <MenuItem key={s.id} icon={s.pinned ? 'Pin' : 'Bookmark'} onClick={() => { close(); navigate(`/search?tab=${tab}&saved=${s.id}`) }}>{s.name}</MenuItem>
                    ))}
                    <div className="menu__sep" />
                    <MenuItem icon="ArrowLeft" onClick={() => { close(); navigate('/saved-searches') }}>Manage saved searches</MenuItem>
                  </>
                )
              }}
            </Menu>
          </div>

          {filterOpen && (
            <FilterPanel
              entity={tab}
              applied={st.filters}
              draft={st.draft ?? st.filters}
              focus={filterOpen}
              query={st.query}
              onDraft={(d) => setSt((s) => ({ ...s, draft: d }))}
              onApply={(f) => { setFilters(f); setFilterOpen(null); toast('Filters applied') }}
              onClose={() => setFilterOpen(null)}
              onSave={() => setSaveOpen(true)}
            />
          )}
        </div>

        {(nFilters > 0 || st.query) && <ActiveChips entity={tab} query={st.query} filters={st.filters} smartlists={smartlists}
          onQueryClear={() => { setTyped(''); setSt((s) => ({ ...s, query: '', page: 1 })) }} onChange={setFilters}
          onClearAll={() => { setTyped(''); setSt((s) => ({ ...s, query: '', filters: structuredClone(EMPTY_FILTERS), draft: null, page: 1 })) }} />}
      </div>

      {selected.size > 0 ? (
        <div className="bulk-bar" role="region" aria-label="Bulk actions">
          <strong>{selected.size} selected</strong>
          <Button size="sm" icon="Smartlist" onClick={() => setListModal([...selected])}>Add to smartlist</Button>
          {tab === 'investors' && <Button size="sm" icon="Pipeline" onClick={() => { pipelineToast([...selected]); setSelected(new Set()) }}>Add to pipeline</Button>}
          <Button size="sm" icon="Download" onClick={() => exportCsv([...selected])}>Export CSV</Button>
          {tab === 'investors' && <Button size="sm" icon="EyeClosed" onClick={() => exclude([...selected])}>Exclude</Button>}
          <Button size="sm" variant="ghost" style={{ marginLeft: 'auto', color: '#fff' }} onClick={() => setSelected(new Set())}>Clear selection</Button>
        </div>
      ) : (
        <div className="results-bar" aria-live="polite">
          {loading ? <span>{isLive ? 'Searching the web…' : 'Searching…'}</span> : <span className="num">{results.length === 0 ? 'No results' : `Showing ${(page - 1) * st.size + 1}–${Math.min(page * st.size, results.length)} of ${results.length} ${isLive ? 'found' : ENTITY_LABEL[tab].many}`}</span>}
          {isLive ? <Badge tone="blue" icon="Globe">Live web · via Exa · not verified</Badge> : <DemoBadge />}
          {tab === 'investors' && liveOn && (
            <div className="seg" role="group" aria-label="Data source">
              <button type="button" aria-pressed={isLive} onClick={() => setSource('live')}><Icon name="Globe" size={14} />Live web</button>
              <button type="button" aria-pressed={!isLive} onClick={() => setSource('demo')}><Icon name="Documents" size={14} />Demo data</button>
            </div>
          )}
          {tab === 'investors' && excluded.length > 0 && <Button size="sm" variant="ghost" icon="Eye" onClick={() => { restoreExcluded(excluded); toast('Excluded investors restored') }}>Show {excluded.length} excluded</Button>}
          <Button size="sm" variant="ghost" icon="Bookmark" style={{ marginLeft: 'auto' }} onClick={() => setSaveOpen(true)}>Save search</Button>
        </div>
      )}

      <div className="table-wrap" style={{ marginTop: 8 }}>
        {isLive && liveError && !liveBusy ? (
          <Empty icon="Danger" title="Live search didn’t work" action={<Button icon="Refresh" onClick={() => setSt((s) => ({ ...s, live: null }))}>Retry</Button>}>{liveError}</Empty>
        ) : isLive && !liveBusy && !st.live && !hasCriteria(st.query, st.filters) ? (
          <Empty icon="Globe" title="Search the web for investors" action={<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {['Seed fintech funds in Nigeria', 'Climate pre-seed investors in Europe', 'Angel networks for healthtech'].map((ex) => (
              <Button key={ex} size="sm" onClick={() => { setTyped(ex); setSt((s) => ({ ...s, query: ex, page: 1 })) }}>{ex}</Button>
            ))}
          </div>}>Describe who you’re looking for, or set filters, then press Search. Investoraa finds investors’ own public pages through Exa and pulls out their focus, stages, cheque sizes and portfolio. Fields a page doesn’t state are left blank.</Empty>
        ) : error ? (
          <Empty icon="Danger" title="Search failed" action={<Button icon="Refresh" onClick={() => setRetry((n) => n + 1)}>Retry</Button>}>{error}</Empty>
        ) : (
          <table className="table" aria-busy={loading}>
            <thead>
              <tr>
                <th className="col-check"><input type="checkbox" className="check" aria-label="Select all on this page" checked={allOnPage} onChange={togglePage} style={{ accentColor: 'var(--brand-electric)' }} /></th>
                <th><SortHead label="Name" k="name" sort={st.sort} onSort={toggleSort} /></th>
                {cols.map((c) => <th key={c.key}>{c.sort ? <SortHead label={c.label} k={c.sort} sort={st.sort} onSort={toggleSort} /> : c.label}</th>)}
                <th className="col-actions"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} style={{ cursor: 'default' }}><td className="col-check" /><td><div className="skeleton" style={{ width: 140 }} /></td>{cols.map((c) => <td key={c.key}><div className="skeleton" style={{ width: 80 }} /></td>)}<td className="col-actions" /></tr>
              )) : rows.map((r) => (
                <tr key={r.id} aria-selected={selected.has(r.id)} onClick={() => openProfile(r.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') openProfile(r.id); if (e.key === ' ') { e.preventDefault(); toggleRow(r.id) } }}>
                  <td className="col-check" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.has(r.id)} onChange={() => toggleRow(r.id)} style={{ accentColor: 'var(--brand-electric)', width: 16, height: 16 }} /></td>
                  <td className="col-name"><span className="name-cell"><Mono id={r.id} name={r.name} /><span>{r.name}</span></span></td>
                  {cols.map((c) => <td key={c.key} className={c.num ? 'num' : undefined}>{c.render(r)}</td>)}
                  <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                    <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} size="sm" variant="ghost" iconOnly icon="Dots" aria-label={`Actions for ${r.name}`} aria-haspopup="menu" aria-expanded={open} onClick={toggle} />}>
                      {(close) => (
                        <>
                          <MenuItem icon="Eye" onClick={() => { close(); openProfile(r.id) }}>Open profile</MenuItem>
                          <MenuItem icon="Smartlist" onClick={() => { close(); setListModal([r.id]) }}>Add to smartlist</MenuItem>
                          {tab === 'investors' && <MenuItem icon="Pipeline" onClick={() => { close(); pipelineToast([r.id]) }}>Add to pipeline</MenuItem>}
                          {tab === 'investors' && <MenuItem icon="EyeClosed" danger onClick={() => { close(); exclude([r.id]) }}>Exclude from searches</MenuItem>}
                        </>
                      )}
                    </Menu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && !error && results.length === 0 && isLive && st.live && !liveError && (
          <Empty title="No investors found" action={<Button onClick={() => { setTyped(''); setSt((s) => ({ ...s, query: '', filters: structuredClone(EMPTY_FILTERS), page: 1, live: null })) }}>Start a new search</Button>}>
            Exa didn’t find investor pages matching this. Try broader wording or fewer filters.
          </Empty>
        )}
        {!loading && !error && results.length === 0 && !isLive && (
          <Empty title={`No ${ENTITY_LABEL[tab].many} match`} action={<Button onClick={() => { setTyped(''); setSt((s) => ({ ...s, query: '', filters: structuredClone(EMPTY_FILTERS), page: 1 })) }}>Clear search and filters</Button>}>
            Try fewer filters or a broader keyword. Only {counts[tab]} demo records are loaded until a data provider is connected.
          </Empty>
        )}
      </div>

      <div className="pager">
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Rows per page
          <Select className="select" value={st.size} onChange={(e) => setSt((s) => ({ ...s, size: Number(e.target.value), page: 1 }))}>{[10, 25, 50].map((n) => <option key={n}>{n}</option>)}</Select>
        </label>
        <div className="pager__right">
          <span className="num">Page {page} of {pages}</span>
          <Button size="sm" iconOnly icon="ChevronLeft" aria-label="Previous page" disabled={page <= 1} onClick={() => setSt((s) => ({ ...s, page: page - 1 }))} />
          <Button size="sm" iconOnly icon="ChevronRight" aria-label="Next page" disabled={page >= pages} onClick={() => setSt((s) => ({ ...s, page: page + 1 }))} />
        </div>
      </div>

      {openId && <ProfileDrawer id={openId} onClose={() => navigate(`/search?tab=${tab}`, { replace: true })} />}
      {listModal && <AddToListModal entity={tab} ids={listModal} onClose={() => setListModal(null)} onDone={() => setSelected(new Set())} />}
      {saveOpen && <SaveSearchModal onClose={() => setSaveOpen(false)} onSave={(name) => { saveSearch({ name, entity: tab, query: st.query, filters: st.filters, sort: st.sort }); toast(`Saved “${name}”`, 'success', { label: 'View', run: () => navigate('/saved-searches') }) }} />}
      {aiOpen && <AiPanel onClose={() => setAiOpen(false)} onApply={(entity, filters) => {
        memory[entity] = { ...fresh(), filters }
        if (entity === tab) setSt(memory[entity]); else navigate(`/search?tab=${entity}`)
        setAiOpen(false); toast('Suggested filters applied')
      }} />}
    </div>
  )
}

function SortHead({ label, k, sort, onSort }: { label: string; k: string; sort: SortState; onSort: (k: string) => void }) {
  const active = sort?.key === k
  return (
    <button className="sort-btn" data-active={active} onClick={() => onSort(k)} aria-label={`Sort by ${label}${active ? (sort!.dir === 'asc' ? ', ascending' : ', descending') : ''}`}>
      {label}<Icon name={active ? (sort!.dir === 'asc' ? 'SortUp' : 'SortDown') : 'Sort'} size={13} />
    </button>
  )
}

function SaveSearchModal({ onClose, onSave }: { onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const go = () => { if (!name.trim()) { setErr('Name is required'); return } onSave(name.trim()); onClose() }
  return (
    <Modal title="Save search" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Save</Button></>}>
      <label className="field"><span>Name</span>
        <input className="input" autoFocus value={name} placeholder="e.g. Europe seed fintech" aria-invalid={!!err} onChange={(e) => { setName(e.target.value); setErr('') }} onKeyDown={(e) => e.key === 'Enter' && go()} />
        {err && <span className="err"><Icon name="Danger" size={13} />{err}</span>}
      </label>
      <p className="muted">Saves the keyword, entity tab, every filter and the sort order.</p>
    </Modal>
  )
}

// ---------- Active filter chips ----------
function ActiveChips({ entity, query, filters: f, smartlists, onChange, onClearAll, onQueryClear }: {
  entity: EntityType; query: string; filters: Filters; smartlists: { id: string; name: string }[]
  onChange: (f: Filters) => void; onClearAll: () => void; onQueryClear: () => void
}) {
  const chips: { label: string; remove: () => void }[] = []
  if (query) chips.push({ label: `“${query}”`, remove: onQueryClear })
  const arr = <K extends 'regions' | 'investorTypes' | 'stages' | 'sectors' | 'roles'>(k: K) =>
    (f[k] as string[]).forEach((v) => chips.push({ label: v, remove: () => onChange({ ...f, [k]: (f[k] as string[]).filter((x) => x !== v) }) }))
  arr('regions'); arr('investorTypes'); arr('stages'); arr('sectors'); arr('roles')
  if (f.chequeMin != null) chips.push({ label: `Cheque ≥ ${money(f.chequeMin)}`, remove: () => onChange({ ...f, chequeMin: null }) })
  if (f.chequeMax != null) chips.push({ label: `Cheque ≤ ${money(f.chequeMax)}`, remove: () => onChange({ ...f, chequeMax: null }) })
  if (f.lastFunding !== 'any') chips.push({ label: f.lastFunding === 'custom' ? `Invested ${f.fundedFrom || '…'} → ${f.fundedTo || '…'}` : `Invested ${f.lastFunding.replace('-', '–')} months ago`, remove: () => onChange({ ...f, lastFunding: 'any', fundedFrom: '', fundedTo: '' }) })
  if (f.portfolio.trim()) chips.push({ label: `Portfolio: ${f.portfolio}`, remove: () => onChange({ ...f, portfolio: '' }) })
  f.include.forEach((n) => chips.push({ label: `Include: ${n}`, remove: () => onChange({ ...f, include: f.include.filter((x) => x !== n) }) }))
  f.exclude.forEach((id) => chips.push({ label: `Exclude: ${findEntity(id)?.record.name ?? id}`, remove: () => onChange({ ...f, exclude: f.exclude.filter((x) => x !== id) }) }))
  if (f.hasWebsite) chips.push({ label: entity === 'people' ? 'Has public profile' : 'Has website', remove: () => onChange({ ...f, hasWebsite: false }) })
  if (f.hasThesis) chips.push({ label: 'Has public thesis', remove: () => onChange({ ...f, hasThesis: false }) })
  if (f.hasPortfolio) chips.push({ label: 'Has portfolio', remove: () => onChange({ ...f, hasPortfolio: false }) })
  if (f.smartlistId) chips.push({ label: `Smartlist: ${smartlists.find((s) => s.id === f.smartlistId)?.name ?? 'deleted list'}`, remove: () => onChange({ ...f, smartlistId: null }) })
  return (
    <div className="chips" aria-label="Active filters">
      {chips.map((c, i) => <span className="chip" key={i}>{c.label}<button aria-label={`Remove ${c.label}`} onClick={c.remove}><Icon name="Close" size={14} /></button></span>)}
      <Button size="sm" variant="ghost" onClick={onClearAll}>Clear all</Button>
    </div>
  )
}

// ---------- Filter popover ----------
function FilterPanel({ entity, applied, draft, focus, query, onDraft, onApply, onClose, onSave }: {
  entity: EntityType; applied: Filters; draft: Filters; focus: string; query: string
  onDraft: (f: Filters | null) => void; onApply: (f: Filters) => void; onClose: () => void; onSave: () => void
}) {
  const smartlists = useStore((s) => s.smartlists)
  const excluded = useStore((s) => s.excluded)
  const [open, setOpen] = useState<Record<string, boolean>>({ location: focus === 'profile', type: focus === 'profile', stage: focus === 'profile', sector: false, funding: focus === 'investments', portfolio: focus === 'investments', include: false, quality: false, role: focus === 'profile' })
  const ref = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied)
  const set = (patch: Partial<Filters>) => onDraft({ ...draft, ...patch })
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  const preview = useMemo(() => applyFilters(entity, datasetFor(entity), query, draft, { now: new Date(), smartlists, excluded }).length, [entity, draft, query, smartlists, excluded])
  const [includeText, setIncludeText] = useState('')
  const [excludeText, setExcludeText] = useState('')

  useEffect(() => { ref.current?.querySelector<HTMLElement>(focus === 'investments' ? '[data-sec="funding"] button' : 'button.fsec__toggle')?.focus() }, [focus])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const investorMatches = (t: string) => t.trim() ? DEMO.investors.filter((i) => i.name.toLowerCase().includes(t.toLowerCase())).slice(0, 5) : []

  return (
    <div className="popover filter-pop" role="dialog" aria-label="Advanced filters" ref={ref}>
      <div className="filter-pop__head">
        <Icon name="Tuning" /><h2>Filters</h2>
        {dirty && <Badge tone="warning">Unapplied changes</Badge>}
        <Button variant="ghost" size="sm" iconOnly icon="Close" aria-label="Close filters (keeps your unapplied changes)" onClick={onClose} style={{ marginLeft: 'auto' }} />
      </div>
      <div className="filter-pop__body">
        <FSec open={open} setOpen={setOpen} id="location" title="Location" count={draft.regions.length}>
          <div className="region-grid">
            {REGIONS.map((r) => (
              <button key={r} className="region" aria-pressed={draft.regions.includes(r)} onClick={() => set({ regions: toggleIn(draft.regions, r) })}>
                <Icon name={REGION_ICON[r]} size={20} />{r}
              </button>
            ))}
          </div>
        </FSec>
        {entity === 'investors' && <FSec open={open} setOpen={setOpen} id="type" title="Investor type" count={draft.investorTypes.length}><Opts all={INVESTOR_TYPES} value={draft.investorTypes} onToggle={(v) => set({ investorTypes: toggleIn(draft.investorTypes, v) })} /></FSec>}
        {entity === 'people' && <FSec open={open} setOpen={setOpen} id="role" title="Role" count={draft.roles.length}><Opts all={PERSON_ROLES} value={draft.roles} onToggle={(v) => set({ roles: toggleIn(draft.roles, v) })} /></FSec>}
        {entity !== 'people' && <FSec open={open} setOpen={setOpen} id="stage" title={entity === 'investors' ? 'Investment stage' : 'Company stage'} count={draft.stages.length}><Opts all={STAGES} value={draft.stages} onToggle={(v) => set({ stages: toggleIn(draft.stages, v) })} /></FSec>}
        {entity !== 'people' && <FSec open={open} setOpen={setOpen} id="sector" title="Sector / industry" count={draft.sectors.length}><Opts all={SECTORS} value={draft.sectors} onToggle={(v) => set({ sectors: toggleIn(draft.sectors, v) })} /></FSec>}
        {entity === 'investors' && (
          <>
            <FSec open={open} setOpen={setOpen} id="include" title="Include / exclude investors" count={draft.include.length + draft.exclude.length}>
              <label className="field"><span>Include investors named</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="input" value={includeText} placeholder="Name or part of a name" onChange={(e) => setIncludeText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && includeText.trim()) { set({ include: [...new Set([...draft.include, includeText.trim()])] }); setIncludeText('') } }} />
                  <Button size="sm" icon="Plus" disabled={!includeText.trim()} onClick={() => { set({ include: [...new Set([...draft.include, includeText.trim()])] }); setIncludeText('') }}>Add</Button>
                </div>
              </label>
              {draft.include.length > 0 && <div className="chips">{draft.include.map((n) => <span className="chip" key={n}>{n}<button aria-label={`Remove ${n}`} onClick={() => set({ include: draft.include.filter((x) => x !== n) })}><Icon name="Close" size={14} /></button></span>)}</div>}
              <label className="field"><span>Exclude investor</span>
                <input className="input" value={excludeText} placeholder="Start typing a name…" onChange={(e) => setExcludeText(e.target.value)} />
              </label>
              {investorMatches(excludeText).map((i) => (
                <button key={i.id} className="menu__item" onClick={() => { set({ exclude: [...new Set([...draft.exclude, i.id])] }); setExcludeText('') }}><Icon name="EyeClosed" size={15} />{i.name}</button>
              ))}
              {draft.exclude.length > 0 && <div className="chips">{draft.exclude.map((id) => <span className="chip" key={id}>{findEntity(id)?.record.name ?? id}<button aria-label="Remove exclusion" onClick={() => set({ exclude: draft.exclude.filter((x) => x !== id) })}><Icon name="Close" size={14} /></button></span>)}</div>}
              <small className="muted">Exclusions win when a name is both included and excluded.</small>
            </FSec>
            <FSec open={open} setOpen={setOpen} id="funding" title="Funding" count={(draft.chequeMin != null ? 1 : 0) + (draft.chequeMax != null ? 1 : 0) + (draft.lastFunding !== 'any' ? 1 : 0)}>
              <span className="label">Cheque size (USD)</span>
              <div className="range">
                <label className="field"><small>Min</small><input className="input num" type="number" min={0} placeholder="$ 0" value={draft.chequeMin ?? ''} onChange={(e) => set({ chequeMin: e.target.value === '' ? null : Number(e.target.value) })} /></label>
                <span>–</span>
                <label className="field"><small>Max</small><input className="input num" type="number" min={0} placeholder="$ any" value={draft.chequeMax ?? ''} onChange={(e) => set({ chequeMax: e.target.value === '' ? null : Number(e.target.value) })} /></label>
              </div>
              {draft.chequeMin != null && draft.chequeMax != null && draft.chequeMin > draft.chequeMax && <span className="err"><Icon name="Danger" size={13} />Minimum is above maximum — no investor can match.</span>}
              <span className="label">Last investment date</span>
              <div className="opt-grid">
                {([['any', 'Any'], ['4-12', 'Past 4–12 months'], ['12-24', 'Past 12–24 months'], ['custom', 'Custom range']] as const).map(([v, l]) => (
                  <button key={v} className="opt" aria-pressed={draft.lastFunding === v} onClick={() => set({ lastFunding: v })}>{l}</button>
                ))}
              </div>
              {draft.lastFunding === 'custom' && (
                <div className="range">
                  <label className="field"><small>From</small><input className="input" type="date" value={draft.fundedFrom} onChange={(e) => set({ fundedFrom: e.target.value })} /></label>
                  <span>–</span>
                  <label className="field"><small>To</small><input className="input" type="date" value={draft.fundedTo} onChange={(e) => set({ fundedTo: e.target.value })} /></label>
                </div>
              )}
              <small className="muted">Investors with no dated investment are left out when a date filter is set.</small>
            </FSec>
            <FSec open={open} setOpen={setOpen} id="portfolio" title="Portfolio / investments" count={draft.portfolio.trim() ? 1 : 0}>
              <label className="field"><span>Invested in a company named</span><input className="input" value={draft.portfolio} placeholder="e.g. Payly" onChange={(e) => set({ portfolio: e.target.value })} /></label>
            </FSec>
          </>
        )}
        <FSec open={open} setOpen={setOpen} id="quality" title="Profile quality" count={[draft.hasWebsite, draft.hasThesis, draft.hasPortfolio].filter(Boolean).length}>
          <label className="check"><input type="checkbox" checked={draft.hasWebsite} onChange={(e) => set({ hasWebsite: e.target.checked })} />{entity === 'people' ? 'Has public profile' : 'Has website'}</label>
          {entity === 'investors' && <label className="check"><input type="checkbox" checked={draft.hasThesis} onChange={(e) => set({ hasThesis: e.target.checked })} />Has public thesis</label>}
          {entity === 'investors' && <label className="check"><input type="checkbox" checked={draft.hasPortfolio} onChange={(e) => set({ hasPortfolio: e.target.checked })} />Has portfolio</label>}
          <label className="check" style={{ opacity: 0.55 }} title="Needs a contact-enrichment provider"><input type="checkbox" disabled />Has verified contact <Badge>Needs provider</Badge></label>
          <small className="muted">Completeness is not the same as investment fit.</small>
        </FSec>
      </div>
      <div className="filter-pop__foot">
        <Button size="sm" variant="ghost" onClick={() => onDraft(structuredClone({ ...EMPTY_FILTERS, smartlistId: draft.smartlistId }))}>Clear all</Button>
        {dirty && <Button size="sm" variant="ghost" onClick={() => onDraft(null)}>Discard</Button>}
        <Button size="sm" variant="ghost" icon="Bookmark" onClick={onSave} disabled={dirty} title={dirty ? 'Apply filters first' : undefined}>Save</Button>
        <Button size="sm" variant="primary" style={{ marginLeft: 'auto' }} onClick={() => onApply(draft)}>
          <span className="num">See {preview} result{preview === 1 ? '' : 's'}</span>
        </Button>
      </div>
    </div>
  )
}

function FSec({ id, title, count, children, open, setOpen }: { id: string; title: string; count?: number; children: ReactNode; open: Record<string, boolean>; setOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>> }) {
  return (
    <div className="fsec" data-sec={id}>
      <button className="fsec__toggle" aria-expanded={!!open[id]} aria-controls={`fsec-${id}`} onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))}>
        {title}{!!count && <Badge tone="blue">{count}</Badge>}<Icon name="ChevronDown" size={16} />
      </button>
      {open[id] && <div className="fsec__body" id={`fsec-${id}`}>{children}</div>}
    </div>
  )
}

function Opts<T extends string>({ all, value, onToggle }: { all: readonly T[]; value: T[]; onToggle: (v: T) => void }) {
  return <div className="opt-grid">{all.map((v) => <button key={v} className="opt" aria-pressed={value.includes(v)} onClick={() => onToggle(v)}>{v}</button>)}</div>
}

// ---------- Investoraa AI ----------
function AiPanel({ onClose, onApply }: { onClose: () => void; onApply: (e: EntityType, f: Filters) => void }) {
  const [text, setText] = useState('')
  const [res, setRes] = useState<ReturnType<typeof parseRequest> | null>(null)
  const examples = ['Seed investors in Europe interested in B2B fintech', 'Angels in Africa backing pre-seed health under $100k', 'Partners at climate funds in North America']
  return (
    <Drawer label="Investoraa AI" onClose={onClose} head={<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="empty__icon" style={{ margin: 0, width: 36, height: 36, background: 'var(--brand-gradient)', color: '#fff' }}><Icon name="Sparkles" /></span><div><h2 style={{ fontSize: 17 }}>Investoraa AI</h2><div className="muted">Research and fundraising assistant</div></div></div>}>
      <Notice tone="warning" icon="Plug"><strong>AI provider not connected.</strong> Profile summaries, fit explanations, outreach drafts and deck writing switch on once an AI model provider is configured on the server (see Integrations). Nothing below is generated by a model.</Notice>
      <div className="section-title" style={{ marginTop: 18 }}>Turn a request into filters</div>
      <p className="muted" style={{ marginBottom: 8 }}>Works now with fixed keyword rules: it recognises regions, stages, sectors, investor types, roles, cheque limits (“under $500k”) and “recent”.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) setRes(parseRequest(text)) }} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find seed investors in Europe interested in B2B fintech" aria-label="Describe what you are looking for" />
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {examples.map((x) => <button type="button" key={x} className="opt" onClick={() => { setText(x); setRes(parseRequest(x)) }}>{x}</button>)}
        </div>
        <Button type="submit" variant="primary" icon="Magic" disabled={!text.trim()} style={{ alignSelf: 'flex-start' }}>Suggest filters</Button>
      </form>
      {res && (
        <div className="ai-result" style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Badge tone="blue">Rule-based suggestion</Badge><span className="muted">Search {ENTITY_LABEL[res.entity].many}</span></div>
          {res.matched.length ? <div className="chips">{res.matched.map((m) => <span className="chip" key={m} style={{ paddingRight: 10 }}>{m}</span>)}</div> : <p className="muted">No known keywords found. Try naming a region, stage, sector or investor type.</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="primary" size="sm" disabled={!res.matched.length} onClick={() => onApply(res.entity, res.filters)}>Apply filters</Button>
            <Button size="sm" variant="ghost" onClick={() => setRes(null)}>Dismiss</Button>
          </div>
        </div>
      )}
    </Drawer>
  )
}
