import { useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Typography } from '@mui/material'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import type { DayKey, Medication } from '../lib/types'
import { isDayKey, isTime, maxKey } from '../lib/dates'
import { changePlan, normalizeTimes } from '../lib/medications'
import { newId } from '../lib/db'

interface Props {
  initial?: Medication
  today: DayKey
  onSave: (m: Medication) => void
  onClose: () => void
}

const shrink = { inputLabel: { shrink: true } }

export function MedicationDialog({ initial, today, onSave, onClose }: Props) {
  const lastPlan = initial?.plans[initial.plans.length - 1]
  const [name, setName] = useState(initial?.name ?? '')
  const [dose, setDose] = useState(lastPlan?.dose ?? '')
  const [times, setTimes] = useState<string[]>(lastPlan?.times ?? ['08:00'])
  const [start, setStart] = useState(initial?.start ?? today)
  const [end, setEnd] = useState(initial?.end ?? '')
  const [from, setFrom] = useState(() => (lastPlan ? maxKey(today, lastPlan.from) : today))
  const [submitted, setSubmitted] = useState(false)

  const cleanTimes = normalizeTimes(times)
  const planChanged =
    lastPlan !== undefined && (dose.trim() !== lastPlan.dose || cleanTimes.join() !== lastPlan.times.join())

  const errors = {
    name: name.trim() === '' && 'Bitte einen Namen eingeben.',
    dose: dose.trim() === '' && 'Bitte eine Dosis eingeben.',
    times: (cleanTimes.length === 0 || !cleanTimes.every(isTime)) && 'Bitte mindestens eine Uhrzeit eingeben.',
    start: !isDayKey(start) && 'Bitte ein Startdatum wählen.',
    end: end !== '' && (!isDayKey(end) || end < start) && 'Das Ende darf nicht vor dem Start liegen.',
    from: planChanged && (!isDayKey(from) || from < start || (end !== '' && from > end)) &&
      'Bitte einen Tag zwischen Start und Ende wählen.',
  }
  const show = (key: keyof typeof errors) => (submitted && errors[key]) || undefined

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    const plan = { dose: dose.trim(), times: cleanTimes }
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim(),
      start,
      end: end || null,
      plans: !initial
        ? [{ from: start, ...plan }]
        : planChanged
          ? changePlan(initial.plans, { from, ...plan })
          : initial.plans,
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    })
  }

  return (
    <Dialog open onClose={onClose} fullWidth>
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>{initial ? 'Medikament bearbeiten' : 'Neues Medikament'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required fullWidth
              error={!!show('name')} helperText={show('name')} />
            <TextField label="Dosis" value={dose} onChange={(e) => setDose(e.target.value)} required fullWidth
              error={!!show('dose')} helperText={show('dose') ?? 'So, wie sie verordnet ist, z. B. „1 Tablette“.'} />

            <Stack spacing={1} role="group" aria-label="Uhrzeiten">
              <Typography variant="subtitle2" component="p">Uhrzeiten (täglich)</Typography>
              {times.map((t, i) => (
                <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <TextField type="time" label={`Uhrzeit ${i + 1}`} value={t} size="small" fullWidth slotProps={shrink}
                    onChange={(e) => setTimes(times.map((old, j) => (j === i ? e.target.value : old)))} />
                  <IconButton aria-label={`Uhrzeit ${i + 1} entfernen`} disabled={times.length === 1}
                    onClick={() => setTimes(times.filter((_, j) => j !== i))}>
                    <DeleteOutlineRoundedIcon />
                  </IconButton>
                </Stack>
              ))}
              {show('times') && <Typography variant="body2" color="error">{show('times')}</Typography>}
              <Button variant="outlined" size="small" onClick={() => setTimes([...times, ''])} sx={{ alignSelf: 'flex-start' }}>
                Uhrzeit hinzufügen
              </Button>
            </Stack>

            {planChanged && (
              <TextField label="Änderung gilt ab" type="date" value={from} onChange={(e) => setFrom(e.target.value)} fullWidth slotProps={shrink}
                error={!!show('from')}
                helperText={show('from') ?? 'Frühere Tage behalten Dosis und Uhrzeiten von damals. Für eine Korrektur von Anfang an den Starttag wählen.'} />
            )}
            <TextField label="Start" type="date" value={start} onChange={(e) => setStart(e.target.value)} required fullWidth slotProps={shrink}
              error={!!show('start')} helperText={show('start')} />
            <TextField label="Ende (optional)" type="date" value={end} onChange={(e) => setEnd(e.target.value)} fullWidth slotProps={shrink}
              error={!!show('end')} helperText={show('end') ?? 'Letzter Tag der Gabe. Leer lassen, wenn offen.'} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button type="submit" variant="contained">Speichern</Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
