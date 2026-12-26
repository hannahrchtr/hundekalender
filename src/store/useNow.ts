import { useEffect, useState } from 'react'
import { toKey, toTime } from '../lib/dates'

const read = () => {
  const now = new Date()
  return { today: toKey(now), time: toTime(now) }
}

/** Heutiger Tag und Uhrzeit. Bleibt aktuell, wenn die App über Mitternacht offen ist. */
export function useNow() {
  const [now, setNow] = useState(read)
  useEffect(() => {
    const update = () => setNow((prev) => {
      const next = read()
      return prev.today === next.today && prev.time === next.time ? prev : next
    })
    const timer = setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}
