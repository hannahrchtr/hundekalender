import { useState } from 'react'
import { Link as RouterLink, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  Box, Button, Card, CardContent, Checkbox, Chip, FormControlLabel, IconButton, List, ListItem, ListItemButton,
  ListItemText, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import { AppointmentDialog } from '../components/AppointmentDialog'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { HistoryNotice } from '../components/HistoryNotice'
import { WarnNotice } from '../components/WarnNotice'
import { useAppData } from '../store/useAppData'
import { useHistory } from '../store/useHistory'
import { useNow } from '../store/useNow'
import { useSyncedText } from '../store/useSyncedText'
import { monthOf } from '../lib/calendar'
import { addDays, formatDateTime, formatDayLong, isDayKey } from '../lib/dates'
import { dosesForDay } from '../lib/medications'
import { reachesWarnValue } from '../lib/stats'
import { parsePositiveInt } from '../lib/validation'
import type { Answer, Appointment, DayEntry, DayKey, Question } from '../lib/types'

export function DayScreen() {
  const { datum } = useParams()
  // key: Beim Tageswechsel beginnen alle Eingabefelder neu.
  return isDayKey(datum) ? <DayView key={datum} date={datum} /> : <Navigate to="/" replace />
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card component="section" aria-label={title}>
      <CardContent>
        <Typography variant="subtitle1" component="h2" gutterBottom>{title}</Typography>
        {children}
      </CardContent>
    </Card>
  )
}

function DayView({ date }: { date: DayKey }) {
  const { data } = useAppData()
  const { today } = useNow()
  const history = useHistory(date)
  const navigate = useNavigate()
  const entry = data.days.find((d) => d.date === date)
  const isFuture = date > today
  const go = (n: number) => navigate(`/tag/${addDays(date, n)}`, { replace: true })

  return (
    <Stack spacing={2}>
      <Box>
        <Button component={RouterLink} to={monthOf(date) === monthOf(today) ? '/' : `/?monat=${monthOf(date)}`} size="small" startIcon={<ChevronLeftRoundedIcon />}>
          Kalender
        </Button>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton aria-label="Vorheriger Tag" onClick={() => go(-1)}><ChevronLeftRoundedIcon /></IconButton>
          <Typography variant="h6" component="h1" sx={{ textAlign: 'center', fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>
            {formatDayLong(date)}
          </Typography>
          <IconButton aria-label="Nächster Tag" onClick={() => go(1)}><ChevronRightRoundedIcon /></IconButton>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
          {isFuture ? 'Dieser Tag liegt in der Zukunft. Du kannst Termine planen.' : `${date === today ? 'Heute. ' : ''}Eingaben werden sofort gespeichert.`}
        </Typography>
      </Box>

      <HistoryNotice state={history} />
      {history !== 'loading' && <>
      {!isFuture && (
        <>
          <Section title="Atemfrequenz"><BreathingField date={date} entry={entry} /></Section>
          <Section title="Fragen"><Questions date={date} entry={entry} /></Section>
          <Section title="Symptome"><Symptoms date={date} entry={entry} /></Section>
        </>
      )}
      <Section title="Medikamente"><Doses date={date} disabled={isFuture} /></Section>
      <Section title="Termine"><Appointments date={date} /></Section>
      {!isFuture && <Section title="Notiz"><NoteField date={date} entry={entry} /></Section>}
      </>}
    </Stack>
  )
}

interface FieldProps {
  date: DayKey
  entry: DayEntry | undefined
}

function BreathingField({ date, entry }: FieldProps) {
  const { data, updateDay } = useAppData()
  const { text, setText, onFocus, onBlur } = useSyncedText(entry?.breathingRate != null ? String(entry.breathingRate) : '')
  const parsed = parsePositiveInt(text)
  const { warnValue } = data.settings

  return (
    <Stack spacing={1}>
      <TextField
        label="Atemzüge pro Minute" value={text} fullWidth autoComplete="off" onFocus={onFocus} onBlur={onBlur}
        onChange={(e) => {
          setText(e.target.value)
          const next = parsePositiveInt(e.target.value)
          if (next.ok) void updateDay(date, () => ({ breathingRate: next.value }))
        }}
        error={!parsed.ok}
        helperText={parsed.ok ? 'Leer lassen, wenn nicht gemessen.' : `${parsed.error} Der Wert wurde nicht gespeichert.`}
        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        sx={{ '& input': { fontFamily: '"Fraunces", Georgia, serif', fontSize: '2rem', fontWeight: 600, textAlign: 'center' } }}
      />
      {parsed.ok && warnValue !== null && reachesWarnValue(parsed.value, warnValue) && <WarnNotice warnValue={warnValue} />}
    </Stack>
  )
}

function Questions({ date, entry }: FieldProps) {
  const { data } = useAppData()
  // Ausgeblendete Fragen bleiben sichtbar, wenn sie an diesem Tag beantwortet wurden.
  const visible = data.questions.filter((q) => !q.archived || entry?.answers[q.id])
  if (visible.length === 0) return <Empty text="Keine Fragen angelegt. Unter „Mehr“ kannst du welche hinzufügen." />
  return (
    <Stack spacing={2}>
      {visible.map((q) => <QuestionRow key={q.id} date={date} question={q} answer={entry?.answers[q.id]} />)}
    </Stack>
  )
}

function QuestionRow({ date, question, answer }: { date: DayKey; question: Question; answer: Answer | undefined }) {
  const { updateDay } = useAppData()
  const setAnswer = (next: Answer | null) =>
    void updateDay(date, (d) => {
      const answers = { ...d.answers }
      if (next) answers[question.id] = next
      else delete answers[question.id]
      return { answers }
    })
  return (
    <Box>
      <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{question.text}</Typography>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <ToggleButtonGroup exclusive color="primary" value={answer ?? null} aria-label={question.text} onChange={(_, v: Answer | null) => setAnswer(v)}>
          <ToggleButton value="yes" sx={{ px: 3 }}>Ja</ToggleButton>
          <ToggleButton value="no" sx={{ px: 3 }}>Nein</ToggleButton>
        </ToggleButtonGroup>
        {answer ? (
          <Button size="small" aria-label={`Antwort zurücknehmen: ${question.text}`} onClick={() => setAnswer(null)}>Zurücknehmen</Button>
        ) : (
          <Typography variant="body2" color="text.secondary">Nicht beantwortet</Typography>
        )}
      </Stack>
    </Box>
  )
}

function Symptoms({ date, entry }: FieldProps) {
  const { data, updateDay } = useAppData()
  const selected = entry?.symptomIds ?? []
  const visible = data.symptoms.filter((s) => !s.archived || selected.includes(s.id))
  if (visible.length === 0) return <Empty text="Keine Symptome angelegt. Unter „Mehr“ kannst du welche hinzufügen." />
  const toggle = (id: string) =>
    void updateDay(date, (d) => ({
      symptomIds: d.symptomIds.includes(id) ? d.symptomIds.filter((s) => s !== id) : [...d.symptomIds, id],
    }))
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
      {visible.map((s) => {
        const on = selected.includes(s.id)
        return (
          <Chip key={s.id} label={s.name} clickable color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
            onClick={() => toggle(s.id)} aria-pressed={on} sx={{ height: 40, fontSize: 15 }} />
        )
      })}
    </Stack>
  )
}

function Doses({ date, disabled }: { date: DayKey; disabled: boolean }) {
  const { data, doseIndex, setDoseGiven } = useAppData()
  const doses = dosesForDay(data.medications, doseIndex, date)
  if (doses.length === 0) return <Empty text="Für diesen Tag sind keine Medikamente geplant." />
  return (
    <Stack spacing={1}>
      {doses.map((d) => (
        <FormControlLabel
          key={`${d.medicationId}-${d.time}`}
          disabled={disabled}
          control={<Checkbox checked={d.given} onChange={(e) => void setDoseGiven(d, e.target.checked)} />}
          label={
            <Box component="span" sx={{ display: 'block', py: 0.5 }}>
              <Typography component="span" sx={{ display: 'block', fontWeight: 600 }}>
                {d.time} Uhr · {d.medicationName}, {d.dose}
              </Typography>
              <Typography component="span" variant="body2" color="text.secondary">
                {d.given
                  ? d.records.map((r) => (
                      <Box component="span" key={r.id} sx={{ display: 'block' }}>
                        Abgehakt am {formatDateTime(r.recordedAt)}{r.recordedBy && ` von ${r.recordedBy}`}
                      </Box>
                    ))
                  : disabled ? 'Geplant' : 'Offen'}
              </Typography>
              {d.records.length > 1 && (
                <Typography component="span" variant="body2" sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, color: 'error.main', fontWeight: 700 }}>
                  <WarningAmberRoundedIcon fontSize="small" />
                  Zweimal abgehakt. Bitte klärt, ob doppelt gegeben wurde. War es nur einmal, Haken entfernen und neu setzen.
                </Typography>
              )}
            </Box>
          }
        />
      ))}
    </Stack>
  )
}

function Appointments({ date }: { date: DayKey }) {
  const { data, saveAppointment, remove } = useAppData()
  const [editing, setEditing] = useState<Appointment | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Appointment | null>(null)
  const list = data.appointments.filter((a) => a.date === date)
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      {list.length === 0 ? <Empty text="Kein Termin an diesem Tag." /> : (
        <List disablePadding sx={{ width: '100%' }}>
          {list.map((a) => (
            <ListItem key={a.id} disablePadding>
              <ListItemButton onClick={() => setEditing(a)} sx={{ borderRadius: 2, px: 0.5 }}>
                <ListItemText
                  primary={`${a.time ? `${a.time} Uhr` : 'Ganztägig'} · ${a.title}`}
                  secondary={[a.place, a.note].filter(Boolean).join(' · ') || undefined}
                />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      )}
      <Button variant="outlined" onClick={() => setEditing('new')}>Termin hinzufügen</Button>
      {editing && (
        <AppointmentDialog
          date={date}
          initial={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={async (a) => { if (await saveAppointment(a)) setEditing(null) }}
          onDelete={editing === 'new' ? undefined : () => { setDeleting(editing); setEditing(null) }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Termin löschen?"
        text="Der Termin wird aus dieser App entfernt. In einem bereits importierten Apple-Kalender bleibt er stehen."
        confirmLabel="Löschen"
        onClose={() => setDeleting(null)}
        onConfirm={() => { if (deleting) void remove('appointments', deleting.id); setDeleting(null) }}
      />
    </Stack>
  )
}

function NoteField({ date, entry }: FieldProps) {
  const { updateDay } = useAppData()
  const { text, setText, onFocus, onBlur } = useSyncedText(entry?.note ?? '')
  return (
    <TextField
      label="Notiz (optional)" value={text} multiline minRows={3} fullWidth onFocus={onFocus} onBlur={onBlur}
      onChange={(e) => {
        const note = e.target.value
        setText(note)
        void updateDay(date, () => ({ note }))
      }}
    />
  )
}

function Empty({ text }: { text: string }) {
  return <Typography variant="body2" color="text.secondary">{text}</Typography>
}
