import { Card, CardContent, Grid, Typography } from '@mui/material'
import type { BreathingSummary } from '../lib/stats'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h6" component="p">{value}</Typography>
      </CardContent>
    </Card>
  )
}

export function SummaryStats({ summary }: { summary: BreathingSummary }) {
  return (
    <Grid container spacing={1}>
      <Grid size={{ xs: 6, sm: 3 }}><Stat label="Durchschnitt" value={summary.avg.toLocaleString('de-DE')} /></Grid>
      <Grid size={{ xs: 6, sm: 3 }}><Stat label="Niedrigster" value={`${summary.min}`} /></Grid>
      <Grid size={{ xs: 6, sm: 3 }}><Stat label="Höchster" value={`${summary.max}`} /></Grid>
      <Grid size={{ xs: 6, sm: 3 }}><Stat label="Messtage" value={`${summary.count}`} /></Grid>
    </Grid>
  )
}
