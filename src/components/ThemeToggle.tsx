import { useContext } from 'react'
import { ToggleButton, ToggleButtonGroup, Stack, Typography } from '@mui/material'
import { ThemeModeContext } from '../theme/ThemeModeProvider'

export function ThemeToggle() {
  const { mode, setMode } = useContext(ThemeModeContext)
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1" component="h2">Darstellung</Typography>
      <ToggleButtonGroup
        exclusive value={mode} aria-label="Darstellung"
        onChange={(_, v) => v && setMode(v)}
      >
        <ToggleButton value="system">System</ToggleButton>
        <ToggleButton value="light">Hell</ToggleButton>
        <ToggleButton value="dark">Dunkel</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  )
}
