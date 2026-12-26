import { useEffect, useState } from 'react'
import type { DayKey } from '../lib/types'
import { useAppData } from './useAppData'

export type HistoryState = 'complete' | 'loading' | 'incomplete'

/**
 * Sorgt dafür, dass Einträge ab `from` geladen sind (null = alle). Der gemeinsame
 * Kalender hält nur die letzten Monate bereit, ohne ihn ist immer alles da.
 */
export function useHistory(from: DayKey | null): HistoryState {
  const { historyMissing, loadHistory, sync } = useAppData()
  const missing = historyMissing(from)
  const [failedFor, setFailedFor] = useState<DayKey | null | undefined>(undefined)
  const online = sync.status === 'synced' || sync.status === 'pending'

  useEffect(() => {
    if (!missing) return
    let current = true
    loadHistory(from).then(
      (complete) => { if (current) setFailedFor(complete ? undefined : from) },
      () => { if (current) setFailedFor(from) },
    )
    return () => { current = false }
  }, [missing, from, loadHistory, online])

  if (!missing) return 'complete'
  return failedFor === from ? 'incomplete' : 'loading'
}
