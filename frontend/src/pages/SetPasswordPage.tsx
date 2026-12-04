import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api'
import { useAuth } from '../auth'

/** Opened from an invitation or password-reset email: choose a password, then go to the admin panel. */
export default function SetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState<string | null>(null)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .checkPasswordLink(token)
      .then(({ email }) => !cancelled && setEmail(email))
      .catch((err) => !cancelled && setLinkError(err instanceof ApiError ? err.message : 'Linkul nu este valid.'))
    return () => {
      cancelled = true
    }
  }, [token])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (password.length < 8) {
      setError('Parola trebuie sa aiba cel putin 8 caractere.')
      return
    }
    if (password !== confirm) {
      setError('Parolele nu coincid.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      signIn(await api.setPassword(token, password))
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Parola nu a putut fi salvata.')
      setBusy(false)
    }
  }

  if (linkError) {
    return (
      <div className="narrow empty-state card">
        <h1>{linkError}</h1>
        <p>
          Poti cere un link nou din <Link to="/admin">pagina de conectare</Link>, cu „Ai uitat parola?”.
        </p>
      </div>
    )
  }

  if (!email) return <p className="loading">Se verifica linkul…</p>

  return (
    <div className="narrow">
      <form className="card form" onSubmit={onSubmit} noValidate>
        <h2>Seteaza parola</h2>
        <p className="muted">{email}</p>
        <div className="field">
          <label htmlFor="new-password">Parola noua</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          <p className="muted small">Cel putin 8 caractere.</p>
        </div>
        <div className="field">
          <label htmlFor="confirm-password">Confirma parola</label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Se salveaza…' : 'Salveaza parola'}
        </button>
      </form>
    </div>
  )
}
