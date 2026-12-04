import type { ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import AdminDocumentsPage from './pages/AdminDocumentsPage'
import AdminUsersPage from './pages/AdminUsersPage'
import DocumentPage from './pages/DocumentPage'
import SetPasswordPage from './pages/SetPasswordPage'
import StudentFormPage from './pages/StudentFormPage'

/**
 * Shows the page only to staff (and, with superadminOnly, only to super-admins); everyone else
 * goes to the home page, where the one sign-in form is. The API checks roles itself.
 */
function StaffRoute({ children, superadminOnly = false }: { children: ReactNode; superadminOnly?: boolean }) {
  const { session, isStaff } = useAuth()
  if (!isStaff) return <Navigate to="/" replace />
  if (superadminOnly && session?.role !== 'superadmin') return <Navigate to="/admin" replace />
  return children
}

export default function App() {
  const { session, isStaff, logout } = useAuth()
  const navigate = useNavigate()

  // Signing out always ends on the home page, wherever it was clicked.
  const signOut = () => {
    logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </span>
            <span className="brand-name">studentForm</span>
          </NavLink>
          <nav className="nav">
            {isStaff && (
              <NavLink to="/admin" end>
                Documente
              </NavLink>
            )}
            {session?.role === 'superadmin' && <NavLink to="/admin/users">Utilizatori</NavLink>}
            {session && (
              <>
                <span className="nav-user" title={session.email}>
                  {session.email}
                </span>
                <button type="button" className="link-button" onClick={signOut}>
                  Deconectare
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="container">
        <Routes>
          <Route path="/" element={<StudentFormPage />} />
          <Route path="/documents/:id" element={<DocumentPage />} />
          <Route path="/parola" element={<SetPasswordPage />} />
          <Route
            path="/admin"
            element={
              <StaffRoute>
                <AdminDocumentsPage />
              </StaffRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <StaffRoute superadminOnly>
                <AdminUsersPage />
              </StaffRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
