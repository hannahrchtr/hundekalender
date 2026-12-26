import { useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material'
import { downloadText } from '../lib/download'
import { toKey } from '../lib/dates'
import { loadAll } from '../lib/db'
import { UserError } from '../lib/errors'
import { serialize } from '../lib/exportImport'
import type { Comparison } from '../store/useSharedCalendar'
import { useAppData } from '../store/useAppData'

const describe = (err: unknown) => (err instanceof UserError ? err.message : 'Das hat nicht geklappt. Versuche es noch einmal.')

export function SyncLogin() {
  const { sync } = useAppData()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [comparison, setComparison] = useState<Comparison | null>(null)

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      setError(describe(err))
    } finally {
      setBusy(false)
    }
  }

  const submit = () => attempt(async () => {
    const result = await sync.prepare(email.trim(), password)
    setPassword('')
    if (result.missing > 0) setComparison(result)
    else await sync.connect(result.blank)
  })

  const backup = () => attempt(async () => {
    const now = new Date()
    downloadText(`gesundheitskalender-backup-${toKey(now)}.json`, serialize(await loadAll(), now.toISOString()))
  })

  const cancel = () => attempt(async () => {
    setComparison(null)
    await sync.cancel()
  })

  const single = comparison?.missing === 1
  const count = single ? 'einen Eintrag' : `${comparison?.missing} Einträge`

  return (
    <Stack component="form" spacing={1.5} onSubmit={(e) => { e.preventDefault(); void submit() }}>
      {error && !comparison && <Alert severity="error">{error}</Alert>}
      <TextField label="E-Mail" type="email" value={email} required fullWidth autoComplete="username"
        onChange={(e) => setEmail(e.target.value)} />
      <TextField label="Passwort" type="password" value={password} required fullWidth autoComplete="current-password"
        onChange={(e) => setPassword(e.target.value)} />
      <TextField label="Dein Name (optional)" value={sync.deviceName} fullWidth autoComplete="off"
        onChange={(e) => sync.setDeviceName(e.target.value)} helperText="Steht bei Gaben, die du abhakst." />
      <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Einen Moment …' : 'Anmelden'}</Button>

      <Dialog open={comparison !== null} onClose={() => { if (!busy) void cancel() }}>
        <DialogTitle>{comparison?.blank ? 'Gemeinsamen Kalender füllen?' : 'Einträge dieses Handys ergänzen?'}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            {error && <Alert severity="error">{error}</Alert>}
            {comparison?.blank ? (
              <DialogContentText>
                Der gemeinsame Kalender ist noch leer. Dieses Handy lädt {count} hoch, danach sehen alle angemeldeten Handys denselben Stand.
              </DialogContentText>
            ) : (
              <>
                <DialogContentText>
                  Dieses Handy hat {count}, {single ? 'der' : 'die'} im gemeinsamen Kalender {single ? 'fehlt' : 'fehlen'}. Beim Ergänzen wird dort nichts überschrieben.
                </DialogContentText>
                <DialogContentText>
                  Habt ihr dasselbe Medikament auf beiden Handys angelegt, erscheint es danach doppelt. Auch Einträge, die im gemeinsamen Kalender gelöscht wurden, können zurückkommen.
                </DialogContentText>
              </>
            )}
            <DialogContentText>
              Der bisherige Stand bleibt zusätzlich auf diesem Handy gespeichert. Sicherer ist trotzdem ein Backup.
            </DialogContentText>
            <Button variant="outlined" onClick={() => void backup()} disabled={busy}>Backup speichern</Button>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
          <Button onClick={() => void cancel()} disabled={busy}>Abbrechen</Button>
          {!comparison?.blank && <Button onClick={() => void attempt(() => sync.connect(false))} disabled={busy}>Nicht ergänzen</Button>}
          <Button variant="contained" disabled={busy} onClick={() => void attempt(() => sync.connect(true))}>
            {busy ? 'Einen Moment …' : comparison?.blank ? 'Hochladen' : 'Ergänzen'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
