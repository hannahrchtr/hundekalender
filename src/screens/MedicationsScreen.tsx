import { useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Button, Card, CardActions, CardContent, Stack, Typography } from '@mui/material'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { MedicationDialog } from '../components/MedicationDialog'
import { useAppData } from '../store/useAppData'
import { useNow } from '../store/useNow'
import { formatDay } from '../lib/dates'
import { planSegments } from '../lib/medications'
import type { DayKey, Medication } from '../lib/types'

const isEnded = (m: Medication, today: DayKey) => m.end !== null && m.end < today

export function MedicationsScreen() {
  const { data, saveMedication, remove } = useAppData()
  const { today } = useNow()
  const [editing, setEditing] = useState<Medication | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Medication | null>(null)
  const current = data.medications.filter((m) => !isEnded(m, today))
  const ended = data.medications.filter((m) => isEnded(m, today))

  const renderCard = (m: Medication) => {
    const hasDoses = data.doseEvents.some((e) => e.medicationId === m.id)
    const segments = planSegments(m)
    return (
      <Card key={m.id} component="li">
        <CardContent sx={{ pb: 0 }}>
          <Typography variant="h6" component="h3">{m.name}</Typography>
          {segments.map((s) => (
            <Typography key={s.from} variant="body2">
              {s.dose} · täglich {s.times.join(', ')} Uhr
              {segments.length > 1 && (s.to ? ` (${formatDay(s.from)} bis ${formatDay(s.to)})` : ` (ab ${formatDay(s.from)})`)}
            </Typography>
          ))}
          <Typography variant="body2" color="text.secondary">
            {formatDay(m.start)} bis {m.end ? formatDay(m.end) : 'offen'}
          </Typography>
        </CardContent>
        <CardActions>
          <Button size="small" aria-label={`${m.name} bearbeiten`} onClick={() => setEditing(m)}>Bearbeiten</Button>
          {hasDoses
            ? m.start <= today && (m.end === null || m.end > today) && (
                <Button size="small" aria-label={`${m.name} heute beenden`} onClick={() => void saveMedication({ ...m, end: today })}>Heute beenden</Button>
              )
            : <Button size="small" color="error" aria-label={`${m.name} löschen`} onClick={() => setDeleting(m)}>Löschen</Button>}
        </CardActions>
      </Card>
    )
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">Medikamente</Typography>
      <Typography variant="body2" color="text.secondary">
        Abgehakt werden die Gaben beim jeweiligen Tag. Medikamente mit abgehakten Gaben lassen sich beenden, aber nicht löschen.
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={() => setEditing('new')}>Hinzufügen</Button>
        <Button variant="outlined" component={RouterLink} to={`/tag/${today}`}>Heutige Gaben</Button>
      </Stack>

      {data.medications.length === 0 && <Typography color="text.secondary">Noch keine Medikamente angelegt.</Typography>}
      {current.length > 0 && (
        <>
          <Typography variant="subtitle1" component="h2">Aktuell und geplant</Typography>
          <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>{current.map(renderCard)}</Stack>
        </>
      )}
      {ended.length > 0 && (
        <>
          <Typography variant="subtitle1" component="h2">Beendet</Typography>
          <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>{ended.map(renderCard)}</Stack>
        </>
      )}

      {editing && (
        <MedicationDialog
          initial={editing === 'new' ? undefined : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSave={async (m) => { if (await saveMedication(m)) setEditing(null) }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Medikament löschen?"
        text={`„${deleting?.name ?? ''}“ hat noch keine abgehakten Gaben und wird vollständig entfernt.`}
        confirmLabel="Löschen"
        onClose={() => setDeleting(null)}
        onConfirm={() => { if (deleting) void remove('medications', deleting.id); setDeleting(null) }}
      />
    </Stack>
  )
}
