import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, type Session } from '../api'
import { useAppConfig } from '../config'

interface Props {
  onSignedIn: (session: Session) => void
  /** A message to show above the form, e.g. when a session expired. */
  notice?: string | null
}

type View = 'student' | 'code' | 'staff' | 'forgot'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Sign-in. Students type the part before @student.unitbv.ro and get a 6-digit code by email.
 * "Cont de administrator" switches to email + password for staff, with password recovery.
 */
export default function SignIn({ onSignedIn, notice }: Props) {
  const config = useAppConfig()
  const studentDomain = config?.studentDomain ?? 'student.unitbv.ro'

  const [view, setView] = useState<View>('student')
  const [input, setInput] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  // Tick once a second while the resend button is waiting.
  useEffect(() => {
    if (resendAt <= Date.now()) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [resendAt])

  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const value = input.trim().toLowerCase()

  const go = (next: View, keepInput = false) => {
    setView(next)
    if (!keepInput) setInput('')
    setPassword('')
    setCode('')
    setError(null)
    setInfo(null)
  }

  const run = async (task: () => Promise<void>, fallback: string) => {
    setBusy(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : fallback)
    } finally {
      setBusy(false)
    }
  }

  const sendCode = (address: string) =>
    run(async () => {
      const { resendAfterSeconds } = await api.requestCode(address)
      setEmail(address)
      setCode('')
      setView('code')
      setNow(Date.now())
      setResendAt(Date.now() + resendAfterSeconds * 1000)
    }, 'Codul nu a putut fi trimis. Incearca din nou.')

  const onStudentSubmit = (event: FormEvent) => {
    event.preventDefault()
    const [local, domain] = value.split('@')
    if (!local || /\s/.test(local) || (domain !== undefined && domain !== studentDomain)) {
      setError(`Introdu adresa ta @${studentDomain}.`)
      return
    }
    void sendCode(`${local}@${studentDomain}`)
  }

  const onCodeSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setError('Introdu cele 6 cifre din email.')
      return
    }
    void run(async () => onSignedIn(await api.confirmCode(email, code)), 'Codul nu a putut fi verificat. Incearca din nou.')
  }

  const onStaffSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(value) || !password) {
      setError('Introdu emailul si parola.')
      return
    }
    void run(async () => onSignedIn(await api.staffLogin(value, password)), 'Autentificarea a esuat.')
  }

  const onForgotSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(value)) {
      setError('Introdu o adresa de email valida.')
      return
    }
    void run(async () => {
      await api.forgotPassword(value)
      setInfo('Daca adresa are cont, vei primi un email cu un link pentru resetarea parolei.')
    }, 'Cererea nu a putut fi trimisa. Incearca din nou.')
  }

  const titles: Record<View, string> = {
    student: 'Conectare',
    code: 'Conectare',
    staff: 'Conectare administrator',
    forgot: 'Resetare parola',
  }

  const errorBox = error && (
    <p className="alert alert-error" role="alert">
      {error}
    </p>
  )

  return (
    <section className="card form verification" aria-labelledby="signin-title">
      <h2 id="signin-title">{titles[view]}</h2>

      {notice && <p className="alert alert-info">{notice}</p>}

      {view === 'student' && (
        <form className="verification-step" onSubmit={onStudentSubmit} noValidate>
          <div className="field">
            <label htmlFor="signin-email">Email</label>
            <div className="input-group">
              <input
                id="signin-email"
                type="text"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="prenume.nume"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                autoFocus
              />
              <span className="input-suffix">@{studentDomain}</span>
            </div>
          </div>
          <p className="muted small">Vei primi un cod de verificare pe email.</p>
          {errorBox}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Se trimite codul…' : 'Trimite codul'}
          </button>
          <button type="button" className="link-button signin-switch" onClick={() => go('staff')}>
            Cont de administrator
          </button>
        </form>
      )}

      {view === 'code' && (
        <form className="verification-step" onSubmit={onCodeSubmit} noValidate>
          <p>
            Am trimis un cod la <strong>{email}</strong>.
          </p>
          <div className="field">
            <label htmlFor="signin-code">Codul din email</label>
            <input
              id="signin-code"
              className="code-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              autoFocus
            />
          </div>
          {errorBox}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
            {busy ? 'Se verifica…' : 'Verifica codul'}
          </button>
          <div className="verification-links">
            <button
              type="button"
              className="link-button"
              onClick={() => void sendCode(email)}
              disabled={busy || secondsLeft > 0}
            >
              {secondsLeft > 0 ? `Retrimite codul (${secondsLeft}s)` : 'Retrimite codul'}
            </button>
            <button type="button" className="link-button" onClick={() => go('student')} disabled={busy}>
              Schimba adresa
            </button>
          </div>
        </form>
      )}

      {view === 'staff' && (
        <form className="verification-step" onSubmit={onStaffSubmit} noValidate>
          <div className="field">
            <label htmlFor="signin-email">Email</label>
            <input
              id="signin-email"
              type="email"
              autoComplete="username"
              autoCapitalize="off"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="signin-password">Parola</label>
            <input
              id="signin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {errorBox}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Se conecteaza…' : 'Conectare'}
          </button>
          <div className="verification-links">
            <button type="button" className="link-button" onClick={() => go('forgot', true)}>
              Ai uitat parola?
            </button>
            <button type="button" className="link-button" onClick={() => go('student')}>
              Sunt student
            </button>
          </div>
        </form>
      )}

      {view === 'forgot' && (
        <form className="verification-step" onSubmit={onForgotSubmit} noValidate>
          <div className="field">
            <label htmlFor="signin-email">Email</label>
            <input
              id="signin-email"
              type="email"
              autoComplete="username"
              autoCapitalize="off"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
            />
          </div>
          {info ? <p className="alert alert-success">{info}</p> : errorBox}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy || Boolean(info)}>
            {busy ? 'Se trimite…' : 'Trimite linkul de resetare'}
          </button>
          <button type="button" className="link-button signin-switch" onClick={() => go('staff', true)}>
            Inapoi la conectare
          </button>
        </form>
      )}
    </section>
  )
}
