import { useState, type FormEvent } from 'react'
import { Button, Icon, Notice } from '../components/ui'
import { supabase } from '../lib/supabase'
import { retryLoad, signOut, type AuthState } from '../lib/auth'

type Mode = 'sign-in' | 'sign-up' | 'forgot' | 'sent'

const redirectTo = () => `${location.origin}${location.pathname}`
const friendly = (m: string) =>
  /invalid login/i.test(m) ? 'That email and password don’t match an account.'
  : /email not confirmed/i.test(m) ? 'Confirm your email first — check your inbox for the link we sent.'
  : /already registered/i.test(m) ? 'An account with that email already exists. Sign in instead.'
  : /rate limit/i.test(m) ? 'Too many attempts. Wait a minute and try again.'
  : m

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="onboard">
      <div className="onboard__brand">
        <img src="/brand/investoraa-logo-white.png" alt="investoraa" />
        <div>
          <h1>Discover capital. Connect with investors. Raise smarter.</h1>
          <p>Your businesses, smartlists, pipeline, pitch decks and data rooms, saved to your account and available on any device.</p>
        </div>
        <p style={{ fontSize: 13 }}>Investoraa is a research and organisation tool. It isn’t a broker or adviser and doesn’t guarantee introductions or funding.</p>
      </div>
      <div className="onboard__form"><div style={{ maxWidth: 420, width: '100%' }}>{children}</div></div>
    </div>
  )
}

/** Sign in, create an account, or reset a password. */
export function AuthPage({ notice }: { notice?: string }) {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentText, setSentText] = useState('')

  const go = (m: Mode) => { setMode(m); setError(null) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Enter a valid email address.'); return }
    if (mode !== 'forgot' && password.length < 8 && mode === 'sign-up') { setError('Use at least 8 characters for your password.'); return }
    if (mode === 'sign-up' && !name.trim()) { setError('Enter your name.'); return }
    if (mode === 'sign-in' && !password) { setError('Enter your password.'); return }
    setBusy(true)
    try {
      if (mode === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'sign-up') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name.trim() }, emailRedirectTo: redirectTo() } })
        if (error) throw error
        if (!data.session) {
          // Supabase hides whether an address is already registered: an existing one comes back with no identities.
          if (data.user && data.user.identities?.length === 0) throw new Error('already registered')
          setSentText(`We sent a confirmation link to ${email}. Open it to activate your account, then you’ll be signed in.`)
          setMode('sent')
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() })
        if (error) throw error
        setSentText(`If an account exists for ${email}, we’ve sent a link to set a new password.`)
        setMode('sent')
      }
    } catch (err) {
      setError(friendly((err as { message?: string })?.message ?? 'Something went wrong. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'sent') {
    return (
      <Shell>
        <div className="auth-icon"><Icon name="Letter" size={22} /></div>
        <h2 className="auth-title">Check your email</h2>
        <p className="muted" style={{ marginBottom: 20 }}>{sentText} The link may take a minute; check spam if you don’t see it.</p>
        <Button icon="ArrowLeft" onClick={() => go('sign-in')}>Back to sign in</Button>
      </Shell>
    )
  }

  const title = mode === 'sign-in' ? 'Sign in to Investoraa' : mode === 'sign-up' ? 'Create your account' : 'Reset your password'
  const sub = mode === 'sign-in' ? 'Welcome back. Pick up your raise where you left it.' : mode === 'sign-up' ? 'Free to start. You’ll set up your first business next.' : 'Enter your account email and we’ll send you a reset link.'

  return (
    <Shell>
      <h2 className="auth-title">{title}</h2>
      <p className="muted" style={{ marginBottom: 20 }}>{sub}</p>
      {notice && <div style={{ marginBottom: 14 }}><Notice tone="warning" icon="Danger">{notice}</Notice></div>}
      <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {mode === 'sign-up' && (
          <label className="field"><span>Your name</span><input className="input" value={name} autoComplete="name" autoFocus onChange={(e) => setName(e.target.value)} /></label>
        )}
        <label className="field"><span>Email</span><input className="input" type="email" value={email} autoComplete="email" autoFocus={mode !== 'sign-up'} onChange={(e) => setEmail(e.target.value)} /></label>
        {mode !== 'forgot' && (
          <label className="field">
            <span style={{ display: 'flex', justifyContent: 'space-between' }}>
              Password
              {mode === 'sign-in' && <button type="button" className="link-btn" onClick={() => go('forgot')}>Forgot password?</button>}
            </span>
            <span className="pw">
              <input className="input" type={show ? 'text' : 'password'} value={password} autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="pw__toggle" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}><Icon name={show ? 'EyeClosed' : 'Eye'} size={17} /></button>
            </span>
            {mode === 'sign-up' && <small>At least 8 characters.</small>}
          </label>
        )}
        {error && <div className="auth-error" role="alert"><Icon name="Danger" size={15} />{error}</div>}
        <Button type="submit" variant="primary" loading={busy} style={{ justifyContent: 'center', height: 40 }}>
          {mode === 'sign-in' ? 'Sign in' : mode === 'sign-up' ? 'Create account' : 'Send reset link'}
        </Button>
      </form>
      <p className="muted" style={{ marginTop: 18, fontSize: 13.5 }}>
        {mode === 'sign-in' ? <>New to Investoraa? <button type="button" className="link-btn" onClick={() => go('sign-up')}>Create an account</button></>
          : <>Already have an account? <button type="button" className="link-btn" onClick={() => go('sign-in')}>Sign in</button></>}
      </p>
    </Shell>
  )
}

/** Shown after following a password-reset link. */
export function NewPasswordPage() {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) { setError('Use at least 8 characters.'); return }
    setBusy(true); setError(null)
    const { error } = await supabase!.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(friendly(error.message))
  }
  return (
    <Shell>
      <h2 className="auth-title">Set a new password</h2>
      <p className="muted" style={{ marginBottom: 20 }}>Choose a new password for your account.</p>
      <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="field"><span>New password</span><input className="input" type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /><small>At least 8 characters.</small></label>
        {error && <div className="auth-error" role="alert"><Icon name="Danger" size={15} />{error}</div>}
        <Button type="submit" variant="primary" loading={busy} style={{ justifyContent: 'center', height: 40 }}>Save password</Button>
      </form>
    </Shell>
  )
}

/** Loading or failing to load the signed-in user's businesses. */
export function AccountLoading({ auth }: { auth: Extract<AuthState, { status: 'checking' | 'loading' | 'error' }> }) {
  if (auth.status !== 'error') {
    return <div className="auth-loading" role="status"><img src="/brand/investoraa-logo-blue.jpg" alt="" /><span className="spinner" />Loading your workspace…</div>
  }
  return (
    <Shell>
      <div className="auth-icon auth-icon--error"><Icon name="Danger" size={22} /></div>
      <h2 className="auth-title">Couldn’t load your workspace</h2>
      <p className="muted" style={{ marginBottom: 20 }}>{auth.message}</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="primary" icon="Refresh" onClick={retryLoad}>Retry</Button>
        <Button icon="Logout" onClick={() => void signOut()}>Sign out</Button>
      </div>
    </Shell>
  )
}
