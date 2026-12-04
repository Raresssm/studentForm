import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, formatDate, type StaffRole, type StaffUser } from '../api'
import { useAuth } from '../auth'

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Administrator',
  superadmin: 'Superadministrator',
}

/** Staff account management: add, change role, deactivate, delete. Super-admins only. */
export default function AdminUsersPage() {
  const { session, logout } = useAuth()
  const token = session?.token ?? ''
  const [users, setUsers] = useState<StaffUser[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<StaffRole>('admin')
  const [adding, setAdding] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)

  /** Shows the server's message; a 401 means the session ended, so sign out. */
  const fail = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) return logout()
      setError(err instanceof ApiError ? err.message : fallback)
    },
    [logout],
  )

  const load = useCallback(async () => {
    try {
      setUsers(await api.listUsers(token))
    } catch (err) {
      fail(err, 'Lista de utilizatori nu a putut fi incarcata.')
    }
  }, [token, fail])

  useEffect(() => {
    void load()
  }, [load])

  const onAdd = async (event: FormEvent) => {
    event.preventDefault()
    const address = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Introdu o adresa de email valida.')
      return
    }
    setAdding(true)
    setError(null)
    setSuccess(null)
    try {
      const user = await api.createUser(token, address, role)
      setUsers((list) => [...(list ?? []), user])
      setEmail('')
      setRole('admin')
      setSuccess(`${user.email} a fost adaugat si a primit un email pentru a-si seta parola. Daca nu il gaseste, sa verifice si folderul Spam.`)
    } catch (err) {
      fail(err, 'Utilizatorul nu a putut fi adaugat.')
    } finally {
      setAdding(false)
    }
  }

  const change = async (user: StaffUser, changes: { role?: StaffRole; active?: boolean }) => {
    setSavingId(user.id)
    setError(null)
    setSuccess(null)
    try {
      const updated = await api.updateUser(token, user.id, changes)
      setUsers((list) => list?.map((u) => (u.id === updated.id ? updated : u)) ?? null)
    } catch (err) {
      fail(err, 'Modificarea nu a putut fi salvata.')
    } finally {
      setSavingId(null)
    }
  }

  const resendInvite = async (user: StaffUser) => {
    setSavingId(user.id)
    setError(null)
    setSuccess(null)
    try {
      await api.resendInvite(token, user.id)
      setSuccess(`Invitatia a fost retrimisa la ${user.email}.`)
    } catch (err) {
      fail(err, 'Invitatia nu a putut fi trimisa.')
    } finally {
      setSavingId(null)
    }
  }

  const remove = async (user: StaffUser) => {
    if (!window.confirm(`Stergi contul ${user.email}?`)) return
    setSavingId(user.id)
    setError(null)
    setSuccess(null)
    try {
      await api.deleteUser(token, user.id)
      setUsers((list) => list?.filter((u) => u.id !== user.id) ?? null)
      setSuccess(`${user.email} a fost sters.`)
    } catch (err) {
      fail(err, 'Contul nu a putut fi sters.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <>
      <div className="admin-heading">
        <div>
          <h1>Utilizatori</h1>
        </div>
      </div>

      <form className="card add-user" onSubmit={onAdd} noValidate>
        <div className="field add-user-email">
          <label htmlFor="new-user-email">Email</label>
          <input
            id="new-user-email"
            type="email"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="nume@unitbv.ro"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="new-user-role">Rol</label>
          <select id="new-user-role" value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
            <option value="admin">{ROLE_LABELS.admin}</option>
            <option value="superadmin">{ROLE_LABELS.superadmin}</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={adding}>
          {adding ? 'Se adauga…' : 'Adauga utilizator'}
        </button>
      </form>

      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="alert alert-success" role="status">
          {success}
        </p>
      )}

      {!users ? (
        !error && <p className="loading">Se incarca utilizatorii…</p>
      ) : (
        <div className="card table-card">
          <table className="documents-table users-table">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Rol</th>
                <th scope="col">Status</th>
                <th scope="col">Adaugat</th>
                <th scope="col">Ultima conectare</th>
                <th scope="col">
                  <span className="sr-only">Actiuni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const self = user.email === session?.email
                const locked = self
                const busy = savingId === user.id
                return (
                  <tr key={user.id} className={user.active ? undefined : 'inactive'}>
                    <td data-label="Email">
                      <div className="student-cell">
                        <strong>
                          {user.email}
                          {self && <span className="badge">Tu</span>}
                          {user.isDefault && <span className="badge badge-muted">Cont implicit</span>}
                        </strong>
                      </div>
                    </td>
                    <td data-label="Rol">
                      <select
                        aria-label={`Rolul pentru ${user.email}`}
                        value={user.role}
                        disabled={locked || busy}
                        onChange={(e) => void change(user, { role: e.target.value as StaffRole })}
                      >
                        <option value="admin">{ROLE_LABELS.admin}</option>
                        <option value="superadmin">{ROLE_LABELS.superadmin}</option>
                      </select>
                    </td>
                    <td data-label="Status">
                      {!user.active ? (
                        <span className="status status-inactive">Dezactivat</span>
                      ) : user.hasPassword ? (
                        <span className="status status-active">Activ</span>
                      ) : (
                        <span className="status status-pending">Invitat</span>
                      )}
                    </td>
                    <td data-label="Adaugat">
                      <div className="student-cell">
                        <span>{formatDate(user.createdAt)}</span>
                        <span className="muted small">{user.createdBy ? `de ${user.createdBy}` : 'creat automat'}</span>
                      </div>
                    </td>
                    <td data-label="Ultima conectare">{user.lastLoginAt ? formatDate(user.lastLoginAt) : 'Niciodata'}</td>
                    <td className="row-actions">
                      {!locked && (
                        <>
                          {!user.hasPassword && !user.isDefault && user.active && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => void resendInvite(user)}
                            >
                              Retrimite invitatia
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => void change(user, { active: !user.active })}
                          >
                            {user.active ? 'Dezactiveaza' : 'Reactiveaza'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={busy}
                            onClick={() => void remove(user)}
                          >
                            Sterge
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
