import { Typography } from '@mui/material'
import CloudDoneRoundedIcon from '@mui/icons-material/CloudDoneRounded'
import CloudOffRoundedIcon from '@mui/icons-material/CloudOffRounded'
import CloudSyncRoundedIcon from '@mui/icons-material/CloudSyncRounded'
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded'
import type { SyncValue } from '../store/useSharedCalendar'

export function syncLabel({ status, unsynced }: Pick<SyncValue, 'status' | 'unsynced'>): string {
  if (status === 'failed') return 'Abgleich fehlgeschlagen'
  if (status === 'offline') return unsynced ? 'Offline, wird nachgereicht' : 'Offline'
  if (status === 'pending') return 'Wird übertragen'
  return status === 'synced' ? 'Abgeglichen' : 'Verbindet'
}

/** `compact`: für die Kopfzeile. Text nur, wenn etwas nicht stimmt, dann in eigener Zeile. */
export function SyncStatus({ sync, compact = false }: { sync: SyncValue; compact?: boolean }) {
  const iconOnly = compact && sync.status !== 'failed' && sync.status !== 'offline'
  const Icon = {
    failed: ErrorOutlineRoundedIcon, offline: CloudOffRoundedIcon, synced: CloudDoneRoundedIcon,
    pending: CloudSyncRoundedIcon, connecting: CloudSyncRoundedIcon,
  }[sync.status]
  return (
    <Typography component="span" variant="body2" role="status"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, flexBasis: compact && !iconOnly ? '100%' : 'auto', color: sync.status === 'failed' ? 'error.main' : 'text.secondary' }}>
      <Icon sx={{ fontSize: 18 }} titleAccess={iconOnly ? syncLabel(sync) : undefined} />{!iconOnly && syncLabel(sync)}
    </Typography>
  )
}
