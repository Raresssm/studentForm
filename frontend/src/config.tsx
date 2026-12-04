import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type AppConfig } from './api'

const ConfigContext = createContext<AppConfig | null>(null)

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig | null>(null)

  useEffect(() => {
    api.getConfig().then(setConfig).catch(() => {
      // The server is unreachable; pages show their own connection errors, so use defaults here.
      setConfig({
        studentDomain: 'student.unitbv.ro',
        accountsResetMinutes: 15,
        dataResetMinutes: 60,
      })
    })
  }, [])

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>
}

export function useAppConfig() {
  return useContext(ConfigContext)
}
