import { Alert } from '@mui/material'
import type { HistoryState } from '../store/useHistory'

export function HistoryNotice({ state }: { state: HistoryState }) {
  if (state === 'complete') return null
  return state === 'loading'
    ? <Alert severity="info">Ältere Einträge werden geladen …</Alert>
    : (
      <Alert severity="warning">
        Ältere Einträge konnten nicht vollständig geladen werden. Die Ansicht ist unvollständig, bis wieder eine Verbindung besteht.
      </Alert>
    )
}
