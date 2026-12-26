import { Button, Stack, Typography } from '@mui/material'
import { useAppData } from '../store/useAppData'
import { useNow } from '../store/useNow'
import { activeSegments, buildIcs, upcomingAppointments } from '../lib/ics'
import { downloadText } from '../lib/download'

export function IcsExport() {
  const { data } = useAppData()
  const { today } = useNow()
  const appointments = upcomingAppointments(data.appointments, today).length
  const medications = data.medications.filter((m) => activeSegments(m, today).length > 0).length

  const handleExport = () =>
    downloadText(
      `gesundheitskalender-${today}.ics`,
      buildIcs({ ...data, dogName: data.settings.dogName, now: new Date(), today }),
      'text/calendar;charset=utf-8',
    )

  return (
    <Stack component="section" aria-label="Apple-Kalender" spacing={1}>
      <Typography variant="subtitle1" component="h2">Apple-Kalender</Typography>
      <Typography variant="body2" color="text.secondary">
        Exportiert Termine ab heute und laufende Medikamente mit Alarm als .ics-Datei. Spätere Änderungen hier landen
        nicht von selbst im Apple-Kalender. Lege dort am besten einen eigenen Kalender an, den du vor einem neuen Import leeren kannst.
      </Typography>
      <Typography variant="body2">
        {appointments} {appointments === 1 ? 'Termin' : 'Termine'}, {medications} {medications === 1 ? 'Medikament' : 'Medikamente'}
      </Typography>
      <Button variant="outlined" onClick={handleExport} disabled={appointments + medications === 0} sx={{ alignSelf: 'flex-start' }}>
        .ics exportieren
      </Button>
    </Stack>
  )
}
