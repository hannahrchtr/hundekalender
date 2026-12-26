import { useRef, useState } from 'react'
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, Typography,
} from '@mui/material'
import { useAppData } from '../store/useAppData'
import { emptyData } from '../lib/defaults'
import { parseBackup, serialize } from '../lib/exportImport'
import { downloadText } from '../lib/download'
import { toKey } from '../lib/dates'
import type { AppData } from '../lib/types'
import { ConfirmDialog } from './ConfirmDialog'

export function DataSettings() {
  const { data, replace, merge } = useAppData()
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [pending, setPending] = useState<AppData | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const handleExport = () => {
    const now = new Date()
    downloadText(`gesundheitskalender-backup-${toKey(now)}.json`, serialize(data, now.toISOString()))
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null)
    setDone(null)
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      setPending(parseBackup(await file.text()))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Diese Datei konnte nicht gelesen werden.')
    } finally {
      input.value = ''
    }
  }

  const apply = async (action: (d: AppData) => Promise<boolean>, message: string) => {
    if (!pending) return
    const ok = await action(pending)
    setPending(null)
    if (ok) setDone(message)
  }

  return (
    <Stack component="section" aria-label="Backup" spacing={1.5}>
      <Typography variant="subtitle1" component="h2">Backup</Typography>
      <Typography variant="body2" color="text.secondary">
        Alle Daten liegen nur in diesem Browser. Sichere sie regelmäßig als Datei, auch um auf ein anderes Gerät umzuziehen.
      </Typography>
      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
      {done && <Alert severity="success" onClose={() => setDone(null)}>{done}</Alert>}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button variant="outlined" onClick={handleExport}>Backup speichern</Button>
        <Button variant="outlined" onClick={() => fileInput.current?.click()}>Backup laden</Button>
        <Button color="error" variant="outlined" onClick={() => setConfirmClear(true)}>Alle Daten löschen</Button>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={handleFile} aria-label="Backup-Datei auswählen" />
      </Stack>

      <Dialog open={pending !== null} onClose={() => setPending(null)}>
        <DialogTitle>Backup laden</DialogTitle>
        <DialogContent>
          {pending && (
            <DialogContentText>
              Die Datei enthält {pending.days.length} Tageseinträge, {pending.medications.length} Medikamente,{' '}
              {pending.doseEvents.length} Einträge im Gaben-Protokoll und {pending.appointments.length} Termine.
            </DialogContentText>
          )}
          <DialogContentText sx={{ mt: 1 }}>
            „Zusammenführen“ ergänzt nur, was hier fehlt. „Ersetzen“ löscht vorher alles, was hier gespeichert ist.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
          <Button onClick={() => setPending(null)}>Abbrechen</Button>
          <Button color="error" onClick={() => apply(replace, 'Alle Daten wurden durch das Backup ersetzt.')}>Ersetzen</Button>
          <Button variant="contained" onClick={() => apply(merge, 'Fehlende Daten wurden ergänzt.')}>Zusammenführen</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmClear}
        title="Alle Daten löschen?"
        text="Tageseinträge, Medikamente, Gaben-Protokoll, Termine und Einstellungen werden entfernt. Das lässt sich nicht rückgängig machen. Speichere vorher ein Backup."
        confirmLabel="Alles löschen"
        onClose={() => setConfirmClear(false)}
        onConfirm={async () => { setConfirmClear(false); if (await replace(emptyData())) setDone('Alle Daten wurden gelöscht.') }}
      />
    </Stack>
  )
}
