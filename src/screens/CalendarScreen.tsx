import { useMemo } from 'react'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom'
import { Box, Button, ButtonBase, Card, IconButton, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import EventRoundedIcon from '@mui/icons-material/EventRounded'
import MedicationRoundedIcon from '@mui/icons-material/MedicationRounded'
import SickRoundedIcon from '@mui/icons-material/SickRounded'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import { useAppData } from '../store/useAppData'
import { useHistory } from '../store/useHistory'
import { useNow } from '../store/useNow'
import { HistoryNotice } from '../components/HistoryNotice'
import { WEEKDAYS, addMonths, formatMonth, isMonthKey, monthGrid, monthOf } from '../lib/calendar'
import { formatDayLong } from '../lib/dates'
import { COUGH_QUESTION_ID } from '../lib/defaults'
import { dosesForDay } from '../lib/medications'
import { reachesWarnValue } from '../lib/stats'
import type { DayKey } from '../lib/types'

interface CellInfo {
  rate: number | null
  warn: boolean
  coughed: boolean
  appointments: number
  given: number
  doses: number
}

function describe(date: DayKey, isToday: boolean, c: CellInfo): string {
  return [
    formatDayLong(date) + (isToday ? ' (heute)' : ''),
    c.rate !== null && `Atemfrequenz ${c.rate}${c.warn ? ', Warnwert erreicht' : ''}`,
    c.coughed && 'Gehustet',
    c.appointments > 0 && (c.appointments === 1 ? '1 Termin' : `${c.appointments} Termine`),
    c.doses > 0 && `${c.given} von ${c.doses} Gaben abgehakt`,
  ].filter(Boolean).join(', ')
}

function DayCell({ date, isToday, info, onOpen }: { date: DayKey; isToday: boolean; info: CellInfo; onOpen: () => void }) {
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={describe(date, isToday, info)}
      aria-current={isToday ? 'date' : undefined}
      sx={{
        width: '100%', height: 78, p: 0.25, borderRadius: '12px', display: 'flex', flexDirection: 'column',
        justifyContent: 'flex-start', gap: '1px',
        border: (t) => `1px solid ${isToday ? t.palette.primary.main : t.palette.divider}`,
        backgroundColor: (t) => (isToday ? alpha(t.palette.primary.main, 0.08) : 'transparent'),
        '&:hover, &.Mui-focusVisible': { backgroundColor: (t) => alpha(t.palette.primary.main, 0.16) },
      }}
    >
      <Typography component="span" sx={{ fontSize: 12, lineHeight: 1.4, fontWeight: isToday ? 800 : 500, color: isToday ? 'primary.main' : 'text.secondary' }}>
        {Number(date.slice(8))}
      </Typography>
      <Box component="span" sx={{ height: 21, display: 'flex', alignItems: 'center', color: info.warn ? 'error.main' : 'text.primary' }}>
        {info.warn && <WarningAmberRoundedIcon sx={{ fontSize: 13 }} />}
        {info.rate !== null && (
          <Typography component="span" sx={{ fontSize: 16, lineHeight: 1, fontWeight: 800 }}>{info.rate}</Typography>
        )}
      </Box>
      <Box component="span" sx={{ height: 17, display: 'flex' }}>
        {info.coughed && <SickRoundedIcon sx={{ fontSize: 16, color: 'secondary.main' }} />}
        {info.appointments > 0 && <EventRoundedIcon sx={{ fontSize: 16, color: 'primary.main' }} />}
      </Box>
      {info.doses > 0 && (
        <Typography component="span" sx={{ fontSize: 11, lineHeight: 1.3, fontWeight: 700, display: 'flex', alignItems: 'center', color: 'text.secondary' }}>
          <MedicationRoundedIcon sx={{ fontSize: 12 }} />{info.given}/{info.doses}
        </Typography>
      )}
    </ButtonBase>
  )
}

export function CalendarScreen() {
  const { data, doseIndex } = useAppData()
  const { today } = useNow()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const requested = params.get('monat')
  const month = isMonthKey(requested) ? requested : monthOf(today)
  const history = useHistory(`${month}-01`)
  const show = (m: string) => setParams(m === monthOf(today) ? {} : { monat: m }, { replace: true })

  const cells = useMemo(() => {
    const days = new Map(data.days.map((d) => [d.date, d]))
    const info = new Map<DayKey, CellInfo>()
    for (const date of monthGrid(month).flat()) {
      if (!date) continue
      const entry = days.get(date)
      const doses = dosesForDay(data.medications, doseIndex, date)
      const rate = entry?.breathingRate ?? null
      info.set(date, {
        rate,
        warn: reachesWarnValue(rate, data.settings.warnValue),
        coughed: entry?.answers[COUGH_QUESTION_ID] === 'yes',
        appointments: data.appointments.filter((a) => a.date === date).length,
        given: doses.filter((d) => d.given).length,
        doses: doses.length,
      })
    }
    return info
  }, [data, doseIndex, month])

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton aria-label="Vorheriger Monat" onClick={() => show(addMonths(month, -1))}><ChevronLeftRoundedIcon /></IconButton>
        <Typography variant="h5" component="h1" aria-live="polite">{formatMonth(month)}</Typography>
        <IconButton aria-label="Nächster Monat" onClick={() => show(addMonths(month, 1))}><ChevronRightRoundedIcon /></IconButton>
      </Stack>

      <HistoryNotice state={history} />

      <Card sx={{ p: 0.75 }}>
        <Box component="table" sx={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: 2 }}>
          <thead>
            <tr>
              {WEEKDAYS.map((w) => (
                <Typography key={w.short} component="th" scope="col" abbr={w.long} variant="caption" color="text.secondary" sx={{ fontWeight: 700, pb: 0.5 }}>
                  {w.short}
                </Typography>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthGrid(month).map((week, i) => (
              <tr key={i}>
                {week.map((date, j) => (
                  <Box component="td" key={date ?? j} sx={{ p: 0 }}>
                    {date && (
                      <DayCell date={date} isToday={date === today} info={cells.get(date)!} onOpen={() => navigate(`/tag/${date}`)} />
                    )}
                  </Box>
                ))}
              </tr>
            ))}
          </tbody>
        </Box>
      </Card>

      <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, color: 'text.secondary' }}>
        <Typography variant="caption"><strong>24</strong> Atemzüge/min</Typography>
        <Legend icon={<SickRoundedIcon sx={{ fontSize: 16, color: 'secondary.main' }} />} text="Gehustet" />
        <Legend icon={<EventRoundedIcon sx={{ fontSize: 16, color: 'primary.main' }} />} text="Termin" />
        <Legend icon={<MedicationRoundedIcon sx={{ fontSize: 16 }} />} text="Gaben abgehakt" />
        {data.settings.warnValue !== null && (
          <Legend icon={<WarningAmberRoundedIcon sx={{ fontSize: 16, color: 'error.main' }} />} text={`Dein Warnwert ab ${data.settings.warnValue}`} />
        )}
      </Stack>

      <Stack direction="row" spacing={1}>
        <Button component={RouterLink} to={`/tag/${today}`} variant="contained" fullWidth>Heute eintragen</Button>
        {month !== monthOf(today) && <Button onClick={() => show(monthOf(today))} variant="outlined" fullWidth>Aktueller Monat</Button>}
      </Stack>
    </Stack>
  )
}

function Legend({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <Typography variant="caption" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>{icon}{text}</Typography>
  )
}
