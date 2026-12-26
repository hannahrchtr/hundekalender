import { Stack, Typography } from '@mui/material'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'

export function WarnNotice({ warnValue }: { warnValue: number }) {
  return (
    <Stack direction="row" spacing={1} role="status" sx={{ alignItems: 'center', color: 'error.main' }}>
      <WarningAmberRoundedIcon fontSize="small" />
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        Dein Warnwert ist erreicht ({warnValue}/min).
      </Typography>
    </Stack>
  )
}
