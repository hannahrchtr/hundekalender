import { useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material'
import type { Appointment, DayKey } from '../lib/types'
import { isDayKey, isTime } from '../lib/dates'
import { newId } from '../lib/db'

const ALARMS = [
  { minutes: 0, label: 'Zur Uhrzeit' },
  { minutes: 15, label: '15 Minuten vorher' },
  { minutes: 30, label: '30 Minuten vorher' },
  { minutes: 60, label: '1 Stunde vorher' },
  { minutes: 120, label: '2 Stunden vorher' },
  { minutes: 1440, label: '1 Tag vorher' },
]

interface Props {
  initial?: Appointment
  date: DayKey
  onSave: (a: Appointment) => void
  onDelete?: () => void
  onClose: () => void
}

export function AppointmentDialog({ initial, date: defaultDate, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [date, setDate] = useState(initial?.date ?? defaultDate)
  const [time, setTime] = useState(initial?.time ?? '')
  const [place, setPlace] = useState(initial?.place ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [alarmMinutes, setAlarmMinutes] = useState(initial?.alarmMinutes ?? 60)
  const [submitted, setSubmitted] = useState(false)

  const titleError = submitted && title.trim() === ''
  const dateError = submitted && !isDayKey(date)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (title.trim() === '' || !isDayKey(date)) return
    onSave({
      id: initial?.id ?? newId(),
      title: title.trim(),
      date,
      time: isTime(time) ? time : null,
      place: place.trim(),
      note: note.trim(),
      alarmMinutes,
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    })
  }

  return (
    <Dialog open onClose={onClose} fullWidth>
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>{initial ? 'Termin bearbeiten' : 'Neuer Termin'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="Titel" value={title} onChange={(e) => setTitle(e.target.value)} required fullWidth
              error={titleError} helperText={titleError ? 'Bitte einen Titel eingeben.' : undefined} />
            <TextField label="Datum" type="date" value={date} onChange={(e) => setDate(e.target.value)} required fullWidth
              error={dateError} helperText={dateError ? 'Bitte ein Datum wählen.' : undefined} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label="Uhrzeit (optional)" type="time" value={time} onChange={(e) => setTime(e.target.value)} fullWidth
              helperText={time ? undefined : 'Ohne Uhrzeit ist der Termin ganztägig, Alarm im Apple-Kalender um 9 Uhr.'}
              slotProps={{ inputLabel: { shrink: true } }} />
            {time && (
              <TextField select label="Alarm im Apple-Kalender" value={alarmMinutes} onChange={(e) => setAlarmMinutes(Number(e.target.value))} fullWidth>
                {ALARMS.map((a) => <MenuItem key={a.minutes} value={a.minutes}>{a.label}</MenuItem>)}
              </TextField>
            )}
            <TextField label="Ort (optional)" value={place} onChange={(e) => setPlace(e.target.value)} fullWidth />
            <TextField label="Notiz (optional)" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          {onDelete && <Button color="error" onClick={onDelete} sx={{ mr: 'auto' }}>Löschen</Button>}
          <Button onClick={onClose}>Abbrechen</Button>
          <Button type="submit" variant="contained">Speichern</Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
