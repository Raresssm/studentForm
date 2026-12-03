import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type AppConfig } from './api'

const ConfigContext = createContext<AppConfig | null>(null)

/** Loads the public settings once, when the app starts. */
export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig | null>(null)

  useEffect(() => {
    api.getConfig().then(setConfig).catch(() => {
      // The server is unreachable; pages show their own connection errors, so use defaults here.
      setConfig({
        studentDomain: 'student.unitbv.ro',
        defaultAdminEmail: 'admin@unitbv.ro',
        passwordLogin: false,
      })
    })
  }, [])

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>
}

/** The public settings, or null while they load. */
export function useAppConfig() {
  return useContext(ConfigContext)
}
