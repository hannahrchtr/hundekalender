import { useMemo, useState } from 'react'
import { Link as RouterLink, Navigate } from 'react-router-dom'
import { Alert, Box, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material'
import PrintIcon from '@mui/icons-material/Print'
import { useAppData } from '../store/useAppData'
import { useHistory } from '../store/useHistory'
import { useNow } from '../store/useNow'
import { countDoses, countSymptom, inRange, rangeFor, reachesWarnValue, summarizeBreathing } from '../lib/stats'
import { daysInRange, formatDay } from '../lib/dates'
import { planSegments } from '../lib/medications'
import { AnswerSummary, relevantQuestions } from '../components/AnswerSummary'
import { HistoryNotice } from '../components/HistoryNotice'
import { RangePicker } from '../components/RangePicker'
import { SummaryStats } from '../components/SummaryStats'
import { TrendChart } from '../components/TrendChart'

const ANSWER = { yes: 'Ja', no: 'Nein' } as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box component="section">
      <Typography variant="h6" component="h2" gutterBottom>{title}</Typography>
      {children}
    </Box>
  )
}

export function ReportScreen() {
  const { data, doseIndex, loading, loadFailed, sync } = useAppData()
  const { today, time } = useNow()
  const [days, setDays] = useState<number | null>(30)

  const history = useHistory(days === null ? null : rangeFor(days, today, data).from)

  const report = useMemo(() => {
    const range = rangeFor(days, today, data)
    const entries = inRange(data.days, range)
    return {
      range,
      entries,
      summary: summarizeBreathing(entries),
      questions: relevantQuestions(data, range),
      symptoms: data.symptoms
        .map((s) => ({ ...s, count: countSymptom(s.id, entries) }))
        .filter((s) => s.count > 0)
        .sort((a, b) => b.count - a.count),
      medications: data.medications
        .map((m) => ({
          med: m,
          segments: planSegments(m).filter((s) => s.from <= range.to && (s.to === null || s.to >= range.from)),
          counts: countDoses(m, doseIndex, range, today, time),
        }))
        .filter((m) => m.segments.length > 0 || m.counts.given > 0),
      appointments: data.appointments.filter((a) => a.date >= range.from),
    }
  }, [data, doseIndex, days, today, time])

  if (loadFailed) return <Alert severity="error" sx={{ m: 2 }}>Deine Daten konnten nicht geladen werden. Lade die Seite neu.</Alert>
  if (sync.phase === 'login') return <Navigate to="/" replace />
  if (loading) return null

  const { range, entries, summary, questions, symptoms, medications, appointments } = report
  const { dogName, warnValue } = data.settings
  const symptomName = new Map(data.symptoms.map((s) => [s.id, s.name]))

  return (
    <Box component="main" sx={{ maxWidth: 900, mx: 'auto', p: 2, pt: 'calc(env(safe-area-inset-top) + 16px)' }}>
      <Stack spacing={2} className="no-print" sx={{ mb: 3 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Button component={RouterLink} to="/mehr">Zurück</Button>
          <Button variant="contained" startIcon={<PrintIcon />} disabled={history === 'loading'} onClick={() => window.print()}>Drucken / PDF</Button>
        </Stack>
        <RangePicker value={days} onChange={setDays} />
      </Stack>
      {/* Auch im Ausdruck sichtbar, damit niemand einen lückenhaften Bericht für vollständig hält. */}
      <Box sx={{ mb: history === 'complete' ? 0 : 2 }}><HistoryNotice state={history} /></Box>

      <Typography variant="h4" component="h1" gutterBottom>Tierarztbericht{dogName && ` für ${dogName}`}</Typography>
      <Typography color="text.secondary" gutterBottom>
        {formatDay(range.from)} bis {formatDay(range.to)} ({daysInRange(range.from, range.to).length} Tage) · erstellt am {formatDay(today)}
      </Typography>

      <Stack spacing={4} sx={{ mt: 3 }}>
        <Section title="Atemfrequenz (Atemzüge pro Minute)">
          {summary ? (
            <Stack spacing={2}>
              <SummaryStats summary={summary} />
              <TrendChart days={entries} warnValue={warnValue} />
              {warnValue !== null && (
                <Typography variant="body2">
                  Selbst eingetragener Warnwert: {warnValue}. Erreicht an{' '}
                  {entries.filter((d) => reachesWarnValue(d.breathingRate, warnValue)).length} von {summary.count} Messtagen.
                </Typography>
              )}
            </Stack>
          ) : <Typography>Keine Messwerte in diesem Zeitraum.</Typography>}
        </Section>

        {questions.length > 0 && <Section title="Fragen (Anzahl Tage)"><AnswerSummary data={data} range={range} /></Section>}

        <Section title="Symptome (Anzahl Tage)">
          {symptoms.length === 0
            ? <Typography>Keine Symptome eingetragen.</Typography>
            : <Typography>{symptoms.map((s) => `${s.name}: ${s.count}`).join(' · ')}</Typography>}
        </Section>

        <Section title="Medikamente">
          {medications.length === 0 ? <Typography>Keine Medikamente in diesem Zeitraum.</Typography> : (
            <TableContainer><Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell><TableCell>Plan</TableCell>
                  <TableCell align="right">Abgehakt</TableCell><TableCell align="right">Offen</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {medications.map(({ med, segments, counts }) => (
                  <TableRow key={med.id}>
                    <TableCell component="th" scope="row">{med.name}</TableCell>
                    <TableCell>
                      {segments.map((s) => (
                        <div key={s.from}>
                          {s.dose}, täglich {s.times.join(', ')} Uhr ({formatDay(s.from)} bis {s.to ? formatDay(s.to) : 'offen'})
                        </div>
                      ))}
                    </TableCell>
                    <TableCell align="right">{counts.given}{counts.double > 0 && ` (davon ${counts.double} zweimal)`}</TableCell>
                    <TableCell align="right">{counts.open}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table></TableContainer>
          )}
          {medications.length > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              „Offen“ heißt nicht abgehakt. Die Gabe kann trotzdem erfolgt sein.
            </Typography>
          )}
        </Section>

        <Section title="Termine">
          {appointments.length === 0 ? <Typography>Keine Termine.</Typography> : (
            <TableContainer><Table size="small">
              <TableHead>
                <TableRow><TableCell>Datum</TableCell><TableCell>Termin</TableCell><TableCell>Notiz</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {appointments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{formatDay(a.date)}{a.time && `, ${a.time} Uhr`}</TableCell>
                    <TableCell>{[a.title, a.place].filter(Boolean).join(', ')}</TableCell>
                    <TableCell>{a.note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table></TableContainer>
          )}
        </Section>

        <Section title="Tageseinträge">
          <Typography variant="body2" color="text.secondary">„–“ heißt nicht gemessen oder nicht beantwortet.</Typography>
          {entries.length === 0 ? <Typography>Keine Einträge in diesem Zeitraum.</Typography> : (
            <TableContainer><Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Datum</TableCell><TableCell align="right">Atemfrequenz</TableCell>
                  <TableCell>Fragen</TableCell><TableCell>Symptome</TableCell><TableCell>Notiz</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[...entries].reverse().map((d) => (
                  <TableRow key={d.date}>
                    <TableCell>{formatDay(d.date)}</TableCell>
                    <TableCell align="right">{d.breathingRate ?? '–'}</TableCell>
                    <TableCell>
                      {questions.map((q) => (
                        <div key={q.id}>{q.text} {d.answers[q.id] ? ANSWER[d.answers[q.id]] : '–'}</div>
                      ))}
                    </TableCell>
                    <TableCell>{d.symptomIds.map((id) => symptomName.get(id) ?? 'Unbekannt').join(', ')}</TableCell>
                    <TableCell sx={{ whiteSpace: 'pre-wrap' }}>{d.note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table></TableContainer>
          )}
        </Section>
      </Stack>
    </Box>
  )
}
