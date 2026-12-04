import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { useAppConfig } from '../config'

/** Resets happen at fixed clock times (multiples of the interval), the same way the server counts them. */
function untilNext(minutes: number, now: number) {
  const period = minutes * 60_000
  const seconds = Math.ceil((period - (now % period)) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export default function ResetTimer() {
  const config = useAppConfig()
  const { isStaff } = useAuth()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  if (!config) return null

  return (
    <div className="reset-timer">
      Resetare demo: documente <strong>{untilNext(config.dataResetMinutes, now)}</strong>
      {isStaff && (
        <>
          {' '}
          · conturi <strong>{untilNext(config.accountsResetMinutes, now)}</strong>
        </>
      )}
    </div>
  )
}
