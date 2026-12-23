import { useState } from 'react'
import { motion } from 'motion/react'
import { Icon, Menu, MenuItem, toast } from './ui'
import { AddBusinessModal } from './AddBusiness'
import type { IconName } from './icons.generated'
import { flushNow, switchBusiness, useBusinesses, useStore, useSync } from '../lib/store'
import { signOut, useAuth } from '../lib/auth'
import { navigate, type Route } from '../lib/router'
import { initials } from '../lib/format'

type Item = { label: string; href: string; icon: IconName; match: (r: Route) => boolean; count?: number }

export function Sidebar({ route, onNavigate }: { route: Route; onNavigate: () => void }) {
  const profile = useStore((s) => s.profile)
  const unread = useStore((s) => s.notifications.filter((n) => !n.read).length)
  const openTasks = useStore((s) => s.tasks.filter((t) => !t.done).length)
  const businesses = useBusinesses()
  const [adding, setAdding] = useState(false)
  const auth = useAuth()
  const user = auth.status === 'ready' ? auth.user : null
  const sync = useSync()
  const p0 = route.path[0]
  const tab = route.query.get('tab') ?? 'investors'

  const groups: { label: string; items: Item[] }[] = [
    {
      label: 'Workspace',
      items: [
        { label: 'Overview', href: '#/overview', icon: 'Home', match: () => p0 === 'overview' },
        { label: 'Tasks', href: '#/tasks', icon: 'Checklist', match: () => p0 === 'tasks', count: openTasks },
        { label: 'Notifications', href: '#/notifications', icon: 'Bell', match: () => p0 === 'notifications', count: unread },
        { label: 'Inbox', href: '#/inbox', icon: 'Inbox', match: () => p0 === 'inbox' },
      ],
    },
    {
      label: 'Discover',
      items: [
        { label: 'Investors', href: '#/search?tab=investors', icon: 'Investors', match: () => p0 === 'search' && tab === 'investors' },
        { label: 'Companies', href: '#/search?tab=companies', icon: 'Buildings', match: () => p0 === 'search' && tab === 'companies' },
        { label: 'People', href: '#/search?tab=people', icon: 'Users', match: () => p0 === 'search' && tab === 'people' },
        { label: 'Smartlists', href: '#/smartlists', icon: 'Smartlist', match: () => p0 === 'smartlists' },
        { label: 'Saved searches', href: '#/saved-searches', icon: 'Bookmark', match: () => p0 === 'saved-searches' },
      ],
    },
    {
      label: 'Fundraising',
      items: [
        { label: 'Pipeline', href: '#/pipeline', icon: 'Pipeline', match: () => p0 === 'pipeline' },
        { label: 'Data rooms', href: '#/data-rooms', icon: 'DataRoom', match: () => p0 === 'data-rooms' },
        { label: 'Pitch decks', href: '#/decks', icon: 'Deck', match: () => p0 === 'decks' },
      ],
    },
  ]
  const bottom: Item[] = [
    { label: 'Integrations', href: '#/integrations', icon: 'Plug', match: () => p0 === 'integrations' },
    { label: 'Billing', href: '#/billing', icon: 'Card', match: () => p0 === 'billing' },
    { label: 'Settings', href: '#/settings', icon: 'Settings', match: () => p0 === 'settings' },
  ]

  const link = (it: Item) => (
    <a key={it.label} href={it.href} className="nav-link" aria-current={it.match(route) ? 'page' : undefined} onClick={onNavigate} title={it.label}>
      {it.match(route) && <motion.span layoutId="nav-pill" className="nav-pill" aria-hidden style={{ borderRadius: 7 }} transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
      <Icon name={it.icon} size={18} />
      <span>{it.label}</span>
      {!!it.count && <span className="count" aria-label={`${it.count} ${it.label === 'Tasks' ? 'open' : 'unread'}`}>{it.count > 99 ? '99+' : it.count}</span>}
    </a>
  )

  return (
    <motion.nav layoutScroll className="sidebar" aria-label="Main">
      <a href="#/overview" className="sidebar__logo" onClick={onNavigate} aria-label="Investoraa home">
        <img className="full" src="/brand/investoraa-logo-white.png" alt="investoraa" />
        <img className="mark" src="/brand/investoraa-mark-white.png" alt="" />
      </a>
      <div className="ws-menu">
        <Menu align="left" trigger={({ toggle, ref, open }) => (
          <button ref={ref} className="ws-switch" onClick={toggle} aria-haspopup="menu" aria-expanded={open} title="Switch or add a business" aria-label={`Business: ${profile?.companyName || "My company"}. Switch or add a business`}>
            <Icon name="Case" size={17} />
            <span className="ws-switch__name">{profile?.companyName || 'My company'}</span>
            <Icon name="ChevronDown" size={15} />
          </button>
        )}>
          {(close) => (
            <>
              <div className="menu__label">Your businesses ({businesses.length})</div>
              {businesses.map((b) => (
                <MenuItem key={b.id} icon={b.active ? 'Check' : 'Case'} onClick={() => {
                  close()
                  if (!b.active) { switchBusiness(b.id); navigate('/overview'); toast(`Switched to ${b.name}`) }
                  onNavigate()
                }}>
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                    <span style={{ fontWeight: b.active ? 600 : 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
                    <span className="muted" style={{ fontSize: 11.5 }}>{[b.sector, b.stage].filter(Boolean).join(' · ') || 'Profile incomplete'}</span>
                  </span>
                </MenuItem>
              ))}
              <MenuItem icon="Plus" onClick={() => { close(); setAdding(true) }}>Add another business</MenuItem>
              <div className="menu__sep" />
              <MenuItem icon="Pen" onClick={() => { close(); navigate('/settings'); onNavigate() }}>Edit {profile?.companyName || 'company'} profile</MenuItem>
              <MenuItem icon="Users" onClick={() => { close(); navigate('/settings?section=team'); onNavigate() }}>Team &amp; roles</MenuItem>
            </>
          )}
        </Menu>
        {adding && <AddBusinessModal onClose={() => setAdding(false)} />}
      </div>
      {groups.map((g) => (
        <div className="nav-group" key={g.label}>
          <div className="nav-group__label">{g.label}</div>
          {g.items.map(link)}
        </div>
      ))}
      <div className="sidebar__spacer" />
      <div className="demo-pill"><strong>Demo workspace</strong>Search records are fictional samples until an investor data provider is connected.</div>
      <div className="nav-group">{bottom.map(link)}</div>
      {user ? (
        <Menu align="left" width={232} trigger={({ toggle, ref, open }) => (
          <button ref={ref} className="account account--btn" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Account: ${user.email}`}>
            <span className="account__avatar" aria-hidden>{initials(profile?.ownerName || user.email || 'You')}</span>
            <span className="account__name">{profile?.ownerName || user.email}</span>
            <span className={`sync-dot sync-dot--${sync}`} title={sync === 'error' ? 'Changes not saved' : sync === 'saving' ? 'Saving…' : 'All changes saved'} />
          </button>
        )}>
          {(close) => (
            <>
              <div className="menu__label" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>{user.email}</div>
              <div className={`sync-line sync-line--${sync}`}>
                <Icon name={sync === 'error' ? 'Danger' : sync === 'saving' ? 'Refresh' : 'Check'} size={14} />
                {sync === 'error' ? 'Changes not saved' : sync === 'saving' ? 'Saving…' : 'All changes saved'}
              </div>
              {sync === 'error' && <MenuItem icon="Refresh" onClick={() => { close(); void flushNow().then(() => toast('Saved')) }}>Retry saving</MenuItem>}
              <div className="menu__sep" />
              <MenuItem icon="Logout" onClick={() => { close(); void signOut() }}>Sign out</MenuItem>
            </>
          )}
        </Menu>
      ) : (
        <div className="account">
          <span className="account__avatar" aria-hidden>{initials(profile?.ownerName || 'You')}</span>
          <span className="account__name">{profile?.ownerName || 'You'}</span>
        </div>
      )}
    </motion.nav>
  )
}
