import { Link as RouterLink } from 'react-router-dom'
import { Divider, List, ListItemButton, ListItemIcon, ListItemText, Stack, TextField, Typography } from '@mui/material'
import DescriptionIcon from '@mui/icons-material/Description'
import { DataSettings } from '../components/DataSettings'
import { IcsExport } from '../components/IcsExport'
import { ListEditor } from '../components/ListEditor'
import { SyncSettings } from '../components/SyncSettings'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAppData } from '../store/useAppData'
import { useSyncedText } from '../store/useSyncedText'
import { COUGH_QUESTION_ID } from '../lib/defaults'
import { newId } from '../lib/db'
import { parsePositiveInt } from '../lib/validation'
import type { AppSettings } from '../lib/types'

const nextOrder = (items: { order: number }[]) => Math.max(-1, ...items.map((i) => i.order)) + 1

function GeneralSettings({ settings }: { settings: AppSettings }) {
  const { saveSettings } = useAppData()
  const name = useSyncedText(settings.dogName)
  const warn = useSyncedText(settings.warnValue === null ? '' : String(settings.warnValue))
  const parsed = parsePositiveInt(warn.text)
  return (
    <>
      <TextField label="Name des Hundes" value={name.text} fullWidth autoComplete="off"
        onFocus={name.onFocus}
        onChange={(e) => { name.setText(e.target.value); void saveSettings({ dogName: e.target.value }) }}
        onBlur={() => {
          name.onBlur()
          const trimmed = name.text.trim()
          if (name.edited && trimmed !== name.text) { name.setText(trimmed); void saveSettings({ dogName: trimmed }) }
        }}
        helperText="Erscheint in der Kopfzeile, im Bericht und im Apple-Kalender." />
      <TextField label="Warnwert Atemfrequenz" value={warn.text} fullWidth autoComplete="off" onFocus={warn.onFocus} onBlur={warn.onBlur}
        onChange={(e) => {
          warn.setText(e.target.value)
          const next = parsePositiveInt(e.target.value)
          if (next.ok) void saveSettings({ warnValue: next.value })
        }}
        error={!parsed.ok}
        helperText={parsed.ok
          ? 'Werte ab dieser Zahl werden markiert. Leer lassen für keine Warnung. Die App schlägt keinen Wert vor, besprich ihn mit deiner Tierarztpraxis.'
          : `${parsed.error} Der Wert wurde nicht gespeichert.`}
        slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
    </>
  )
}

export function SettingsScreen() {
  const { data, revision, sync, saveSymptom, saveQuestion, remove } = useAppData()
  const { symptoms, questions, days, settings } = data

  return (
    <Stack spacing={3}>
      <Typography variant="h5" component="h1">Mehr</Typography>
      <List component="div" disablePadding>
        <ListItemButton component={RouterLink} to="/bericht" sx={{ borderRadius: 2 }}>
          <ListItemIcon><DescriptionIcon /></ListItemIcon>
          <ListItemText primary="Tierarztbericht" secondary="Zum Drucken oder als PDF" />
        </ListItemButton>
      </List>
      {/* key: Nach dem Laden eines Backups zeigen die Felder den neuen Stand. */}
      <GeneralSettings key={revision} settings={settings} />
      <Divider />
      <ListEditor
        title="Symptome"
        hint="Zum Antippen im Tageseintrag. Bereits benutzte Symptome werden nur ausgeblendet."
        inputLabel="Neues Symptom"
        items={symptoms.map((s) => ({ id: s.id, label: s.name, archived: s.archived, used: days.some((d) => d.symptomIds.includes(s.id)) }))}
        onAdd={(name) => void saveSymptom({ id: newId(), name, archived: false, order: nextOrder(symptoms) })}
        onRename={(id, name) => void saveSymptom({ ...symptoms.find((s) => s.id === id)!, name })}
        onArchive={(id, archived) => void saveSymptom({ ...symptoms.find((s) => s.id === id)!, archived })}
        onDelete={(id) => void remove('symptoms', id)}
      />
      <Divider />
      <ListEditor
        title="Ja/Nein-Fragen"
        hint="Werden jeden Tag angeboten. „Gehustet?“ steuert die Husten-Tage im Kalender und lässt sich deshalb nur ausblenden."
        inputLabel="Neue Frage"
        items={questions.map((q) => ({
          id: q.id, label: q.text, archived: q.archived, used: days.some((d) => d.answers[q.id]), fixed: q.id === COUGH_QUESTION_ID,
        }))}
        onAdd={(text) => void saveQuestion({ id: newId(), text, archived: false, order: nextOrder(questions) })}
        onRename={(id, text) => void saveQuestion({ ...questions.find((q) => q.id === id)!, text })}
        onArchive={(id, archived) => void saveQuestion({ ...questions.find((q) => q.id === id)!, archived })}
        onDelete={(id) => void remove('questions', id)}
      />
      <Divider />
      <IcsExport />
      <Divider />
      {sync.available && <><SyncSettings /><Divider /></>}
      <DataSettings />
      <Divider />
      <ThemeToggle />
    </Stack>
  )
}
