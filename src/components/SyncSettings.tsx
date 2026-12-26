import { useState } from 'react'
import { Alert, Button, Stack, TextField, Typography } from '@mui/material'
import { useAppData } from '../store/useAppData'
import { ConfirmDialog } from './ConfirmDialog'
import { SyncLogin } from './SyncLogin'
import { SyncStatus } from './SyncStatus'

export function SyncSettings() {
  const { sync } = useAppData()
  const [confirm, setConfirm] = useState(false)

  return (
    <Stack component="section" aria-label="Gemeinsamer Kalender" spacing={1.5}>
      <Typography variant="subtitle1" component="h2">Gemeinsamer Kalender</Typography>
      {sync.phase === 'active' ? (
        <>
          <SyncStatus sync={sync} />
          {sync.message && (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={sync.retry}>Erneut versuchen</Button>}>
              {sync.message}
            </Alert>
          )}
          <Typography variant="body2" color="text.secondary">
            Angemeldet{sync.email && ` als ${sync.email}`}. Alle angemeldeten Handys sehen und ändern denselben Kalender.
          </Typography>
          <TextField label="Dein Name (optional)" value={sync.deviceName} fullWidth autoComplete="off"
            onChange={(e) => sync.setDeviceName(e.target.value)} helperText="Steht bei Gaben, die du auf diesem Handy abhakst." />
          <Button variant="outlined" sx={{ alignSelf: 'flex-start' }} onClick={() => setConfirm(true)}>Abmelden</Button>
          <ConfirmDialog
            open={confirm}
            title="Abmelden?"
            text={(sync.unsynced ? 'Achtung: Es gibt Änderungen, die noch nicht übertragen wurden. Beim Abmelden gehen sie verloren. ' : '')
              + 'Dieses Handy zeigt danach wieder den Stand von vor der Anmeldung. Der gemeinsame Kalender bleibt für die anderen bestehen.'}
            confirmLabel="Abmelden"
            onClose={() => setConfirm(false)}
            onConfirm={() => { setConfirm(false); void sync.logout() }}
          />
        </>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">
            Melde dich auf jedem Handy an, dann gleichen sich die Einträge automatisch ab. Sie liegen dann auch bei Google in
            Frankfurt, die Anmeldung verarbeitet Google in den USA. Ohne Anmeldung bleibt alles nur auf diesem Handy.
          </Typography>
          <SyncLogin />
        </>
      )}
    </Stack>
  )
}
