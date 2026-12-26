import { Box, Typography } from '@mui/material'
import { ChartsReferenceLine } from '@mui/x-charts/ChartsReferenceLine'
import { LineChart } from '@mui/x-charts/LineChart'
import type { DayEntry } from '../lib/types'
import { formatDay, fromKey } from '../lib/dates'

const srOnly = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0,
} as const

const shortDay = (d: Date) => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })

export function TrendChart({ days, warnValue }: { days: DayEntry[]; warnValue: number | null }) {
  const measured = days.filter((d) => d.breathingRate !== null)
  return (
    <Box sx={{ position: 'relative' }}>
      <Box aria-hidden="true">
        <LineChart
          height={300}
          xAxis={[{ data: measured.map((d) => fromKey(d.date)), scaleType: 'time', valueFormatter: shortDay, height: 40 }]}
          yAxis={[{ tickMinStep: 1 }]}
          series={[{ data: measured.map((d) => d.breathingRate), label: 'Atemzüge pro Minute', showMark: true, curve: 'linear' }]}
        >
          {warnValue !== null && <ChartsReferenceLine y={warnValue} lineStyle={{ strokeDasharray: '6 4' }} />}
        </LineChart>
      </Box>
      {warnValue !== null && measured.some((d) => d.breathingRate! >= warnValue) && (
        <Typography variant="caption" color="text.secondary">Gestrichelte Linie: dein Warnwert ({warnValue})</Typography>
      )}
      <Box component="table" sx={srOnly}>
        <caption>Atemfrequenz im Verlauf</caption>
        <thead><tr><th>Datum</th><th>Atemzüge pro Minute</th></tr></thead>
        <tbody>
          {measured.map((d) => <tr key={d.date}><td>{formatDay(d.date)}</td><td>{d.breathingRate}</td></tr>)}
        </tbody>
      </Box>
    </Box>
  )
}
