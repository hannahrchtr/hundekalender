import { ToggleButton, ToggleButtonGroup } from '@mui/material'

const OPTIONS: { label: string; value: number | null }[] = [
  { label: '7 Tage', value: 7 },
  { label: '30 Tage', value: 30 },
  { label: '90 Tage', value: 90 },
  { label: 'Alle', value: null },
]

export function RangePicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <ToggleButtonGroup
      exclusive size="small" aria-label="Zeitraum"
      value={String(value)}
      onChange={(_, v) => v !== null && onChange(v === 'null' ? null : Number(v))}
    >
      {OPTIONS.map((o) => (
        <ToggleButton key={o.label} value={String(o.value)}>
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
