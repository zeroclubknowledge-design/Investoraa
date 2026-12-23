import { useEffect, useRef, useState } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { useSmoothScroll } from './motion/util'
import { Sidebar } from './components/Sidebar'
import { Button, Empty, Toasts } from './components/ui'
import { useRoute, navigate } from './lib/router'
import { useStore } from './lib/store'
import { SearchPage } from './pages/Search'
import { InboxPage, NotificationsPage, OverviewPage, TasksPage } from './pages/Workspace'
import { SavedSearchesPage, SmartlistDetail, SmartlistsPage } from './pages/Lists'
import { PipelinePage } from './pages/Pipeline'
import { DeckEditor, DecksPage } from './pages/Decks'
import { RoomDetail, RoomsPage } from './pages/Rooms'
import { BillingPage, IntegrationsPage, Onboarding, SettingsPage } from './pages/Settings'
import { AccountLoading, AuthPage, NewPasswordPage } from './pages/Auth'
import { useAuth } from './lib/auth'

const TITLES: Record<string, string> = {
  overview: 'Overview', tasks: 'Tasks', notifications: 'Notifications', inbox: 'Inbox', search: 'Advanced search', smartlists: 'Smartlists',
  'saved-searches': 'Saved searches', pipeline: 'Pipeline', 'data-rooms': 'Data rooms', decks: 'Pitch decks', integrations: 'Integrations',
  billing: 'Billing', settings: 'Settings',
}

export default function App() {
  return <MotionConfig reducedMotion="user"><Gate /></MotionConfig>
}

function Gate() {
  const auth = useAuth()
  if (auth.status === 'signed-out') return <><AuthPage notice={auth.notice} /><Toasts /></>
  if (auth.status === 'recovery') return <><NewPasswordPage /><Toasts /></>
  if (auth.status === 'checking' || auth.status === 'loading' || auth.status === 'error') return <><AccountLoading auth={auth} /><Toasts /></>
  return <Shell />
}

function Shell() {
  const route = useRoute()
  const hasProfile = useStore((s) => !!s.profile)
  const [expanded, setExpanded] = useState(false)
  const [p0, p1] = route.path

  useEffect(() => { document.title = `${TITLES[p0] ?? 'Investoraa'} · Investoraa` }, [p0])

  if (!hasProfile) return <><Onboarding /><Toasts /></>

  let page
  switch (p0) {
    case 'overview': page = <OverviewPage />; break
    case 'tasks': page = <TasksPage />; break
    case 'notifications': page = <NotificationsPage />; break
    case 'inbox': page = <InboxPage />; break
    case 'search': page = <SearchPage route={route} />; break
    case 'smartlists': page = p1 ? <SmartlistDetail id={p1} /> : <SmartlistsPage />; break
    case 'saved-searches': page = <SavedSearchesPage />; break
    case 'pipeline': page = <PipelinePage openId={p1} />; break
    case 'decks': page = p1 ? <DeckEditor key={p1} id={p1} /> : <DecksPage />; break
    case 'data-rooms': page = p1 ? <RoomDetail id={p1} /> : <RoomsPage />; break
    case 'integrations': page = <IntegrationsPage />; break
    case 'billing': page = <BillingPage />; break
    case 'settings': page = <SettingsPage route={route} />; break
    default: page = <div className="page"><Empty icon="Danger" title="Page not found" action={<Button onClick={() => navigate('/overview')}>Go to overview</Button>}>That address doesn’t match a page in Investoraa.</Empty></div>
  }

  return (
    <div className="app" data-expanded={expanded}>
      <Sidebar route={route} onNavigate={() => setExpanded(false)} />
      {expanded && <div className="scrim" onClick={() => setExpanded(false)} />}
      <main className="main">
        <div className="mobile-bar">
          <Button iconOnly icon="Menu" aria-label="Open navigation" onClick={() => setExpanded(true)} />
          <img src="/brand/investoraa-logo-white.png" alt="investoraa" />
        </div>
        <PageArea page={page} area={p0} view={`${p0}/${p1 ?? ''}`} />
      </main>
      <TabletToggle expanded={expanded} onToggle={() => setExpanded((e) => !e)} />
      <Toasts />
    </div>
  )
}

/** Scroll area. Moving to another section settles in quickly; filters and drawers never re-trigger it. */
function PageArea({ page, area, view }: { page: React.ReactNode; area: string; view: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  // Pipeline keeps its place when a card's drawer opens over it.
  useSmoothScroll(scroller, content, area === 'pipeline' ? area : view)
  const first = useRef(true)
  useEffect(() => { first.current = false }, [])
  return (
    <div className="main__scroll" ref={scroller}>
      <div ref={content}>
        <motion.div key={area} initial={first.current ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}>{page}</motion.div>
      </div>
    </div>
  )
}

/** On tablet widths the sidebar collapses to icons; this button expands it. */
function TabletToggle({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const [tablet, setTablet] = useState(() => matchMedia('(min-width: 761px) and (max-width: 1024px)').matches)
  useEffect(() => {
    const m = matchMedia('(min-width: 761px) and (max-width: 1024px)')
    const h = () => setTablet(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h)
  }, [])
  if (!tablet) return null
  return (
    <Button iconOnly icon="Sidebar" aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'} aria-expanded={expanded} onClick={onToggle}
      style={{ position: 'fixed', left: expanded ? 216 : 48, bottom: 18, zIndex: 50, borderRadius: '50%', width: 30, height: 30, boxShadow: 'var(--shadow-pop)' }} />
  )
}
