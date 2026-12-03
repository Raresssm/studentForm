import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, type Session } from '../api'
import { useAppConfig } from '../config'

interface Props {
  onSignedIn: (session: Session) => void
  /** A message to show above the form, e.g. when a session expired. */
  notice?: string | null
}

/**
 * Sign-in for everyone, then a 6-digit code by email. Students type the part before
 * @student.unitbv.ro; "Cont de administrator" switches to a full email field for staff, whose
 * address can be anything a super-admin added. The default super-admin gets a password box
 * instead of a code, while that account is still active.
 */
export default function SignIn({ onSignedIn, notice }: Props) {
  const config = useAppConfig()
  const studentDomain = config?.studentDomain ?? 'student.unitbv.ro'

  const [mode, setMode] = useState<'student' | 'staff'>('student')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [input, setInput] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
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
  const typedEmail = mode === 'student' ? `${value.split('@')[0]}@${studentDomain}` : value
  const usesPassword = mode === 'staff' && Boolean(config?.passwordLogin && value === config.defaultAdminEmail)

  const switchMode = (next: 'student' | 'staff') => {
    setMode(next)
    setInput('')
    setPassword('')
    setError(null)
  }

  const sendCode = async (address: string) => {
    setBusy(true)
    setError(null)
    try {
      const { resendAfterSeconds } = await api.requestCode(address)
      setEmail(address)
      setCode('')
      setStep('code')
      setNow(Date.now())
      setResendAt(Date.now() + resendAfterSeconds * 1000)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Codul nu a putut fi trimis. Incearca din nou.')
    } finally {
      setBusy(false)
    }
  }

  const onSubmitEmail = async (event: FormEvent) => {
    event.preventDefault()
    if (mode === 'student') {
      const [local, domain] = value.split('@')
      if (!local || /\s/.test(local) || (domain !== undefined && domain !== studentDomain)) {
        setError(`Introdu adresa ta @${studentDomain}.`)
        return
      }
      return void sendCode(typedEmail)
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('Introdu o adresa de email valida.')
      return
    }
    if (!usesPassword) return void sendCode(value)
    if (!password) {
      setError('Introdu parola.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      onSignedIn(await api.passwordLogin(value, password))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Autentificarea a esuat.')
      setBusy(false)
    }
  }

  const onSubmitCode = async (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setError('Introdu cele 6 cifre din email.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      onSignedIn(await api.confirmCode(email, code))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Codul nu a putut fi verificat. Incearca din nou.')
      setBusy(false)
    }
  }

  const changeEmail = () => {
    setStep('email')
    setCode('')
    setError(null)
  }

  return (
    <section className="card form verification" aria-labelledby="signin-title">
      <h2 id="signin-title">{mode === 'student' ? 'Conectare' : 'Conectare administrator'}</h2>

      {notice && <p className="alert alert-info">{notice}</p>}

      {step === 'email' ? (
        <form className="verification-step" onSubmit={onSubmitEmail} noValidate>
          <div className="field">
            <label htmlFor="signin-email">Email</label>
            {mode === 'student' ? (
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
            ) : (
              <input
                id="signin-email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="nume@unitbv.ro"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                autoFocus
              />
            )}
          </div>

          {!usesPassword && <p className="muted small">Vei primi un cod de verificare pe email.</p>}

          {usesPassword && (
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
          )}

          {error && (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {usesPassword
              ? busy
                ? 'Se conecteaza…'
                : 'Conectare'
              : busy
                ? 'Se trimite codul…'
                : 'Trimite codul'}
          </button>
          <button
            type="button"
            className="link-button signin-switch"
            onClick={() => switchMode(mode === 'student' ? 'staff' : 'student')}
          >
            {mode === 'student' ? 'Cont de administrator' : 'Sunt student'}
          </button>
        </form>
      ) : (
        <form className="verification-step" onSubmit={onSubmitCode} noValidate>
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
          {error && (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          )}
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
            <button type="button" className="link-button" onClick={changeEmail} disabled={busy}>
              Schimba adresa
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
