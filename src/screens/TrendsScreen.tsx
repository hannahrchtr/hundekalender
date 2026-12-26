import { useMemo, useState } from 'react'
import { Stack, Typography } from '@mui/material'
import { useAppData } from '../store/useAppData'
import { useHistory } from '../store/useHistory'
import { useNow } from '../store/useNow'
import { inRange, rangeFor, summarizeBreathing } from '../lib/stats'
import { formatDay } from '../lib/dates'
import { AnswerSummary, relevantQuestions } from '../components/AnswerSummary'
import { HistoryNotice } from '../components/HistoryNotice'
import { RangePicker } from '../components/RangePicker'
import { SummaryStats } from '../components/SummaryStats'
import { TrendChart } from '../components/TrendChart'

export function TrendsScreen() {
  const { data } = useAppData()
  const { today } = useNow()
  const [days, setDays] = useState<number | null>(30)
  const range = useMemo(() => rangeFor(days, today, data), [days, today, data])
  const history = useHistory(days === null ? null : range.from)
  const entries = useMemo(() => inRange(data.days, range), [data.days, range])
  const summary = useMemo(() => summarizeBreathing(entries), [entries])

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">Verlauf</Typography>
      <RangePicker value={days} onChange={setDays} />
      <HistoryNotice state={history} />
      <Typography variant="body2" color="text.secondary">{formatDay(range.from)} bis {formatDay(range.to)}</Typography>
      <Typography variant="subtitle1" component="h2">Atemfrequenz</Typography>
      {summary ? (
        <>
          <TrendChart days={entries} warnValue={data.settings.warnValue} />
          <SummaryStats summary={summary} />
        </>
      ) : (
        <Typography color="text.secondary">Keine Messwerte in diesem Zeitraum.</Typography>
      )}
      {relevantQuestions(data, range).length > 0 && (
        <>
          <Typography variant="subtitle1" component="h2">Fragen (Anzahl Tage)</Typography>
          <AnswerSummary data={data} range={range} />
        </>
      )}
    </Stack>
  )
}
