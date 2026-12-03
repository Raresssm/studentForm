import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Session } from './api'

const STORAGE_KEY = 'session'

interface AuthContextValue {
  session: Session | null
  isStaff: boolean
  signIn: (session: Session) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** A saved session, if it hasn't expired (with a minute to spare so it can't run out mid-request). */
function readSession(): Session | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Session | null
    return saved && new Date(saved.expiresAt).getTime() > Date.now() + 60_000 ? saved : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession)

  const signIn = useCallback((next: Session) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setSession(next)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setSession(null)
  }, [])

  const value = useMemo(
    () => ({ session, isStaff: session?.role === 'admin' || session?.role === 'superadmin', signIn, logout }),
    [session, signIn, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
