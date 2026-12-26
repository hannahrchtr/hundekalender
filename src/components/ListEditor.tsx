import { useState } from 'react'
import { Button, IconButton, List, ListItem, ListItemText, Stack, TextField, Typography } from '@mui/material'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import EditRoundedIcon from '@mui/icons-material/EditRounded'

export interface EditorItem {
  id: string
  label: string
  archived: boolean
  used: boolean
  /** Fester Text, z. B. weil eine Kalendermarkierung daran hängt. */
  fixed?: boolean
}

interface Props {
  title: string
  hint: string
  inputLabel: string
  items: EditorItem[]
  onAdd: (label: string) => void
  onRename: (id: string, label: string) => void
  onArchive: (id: string, archived: boolean) => void
  onDelete: (id: string) => void
}

export function ListEditor({ title, hint, inputLabel, items, onAdd, onRename, onArchive, onDelete }: Props) {
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; label: string } | null>(null)
  const taken = (label: string, exceptId?: string) =>
    items.some((i) => i.id !== exceptId && i.label.toLocaleLowerCase('de') === label.trim().toLocaleLowerCase('de'))
  const draftTaken = draft.trim() !== '' && taken(draft)
  const editTaken = editing !== null && taken(editing.label, editing.id)
  const active = items.filter((i) => !i.archived)
  const hidden = items.filter((i) => i.archived)

  return (
    <Stack component="section" aria-label={title} spacing={1}>
      <Typography variant="subtitle1" component="h2">{title}</Typography>
      <Typography variant="body2" color="text.secondary">{hint}</Typography>
      <List dense disablePadding>
        {active.map((item) =>
          editing?.id === item.id ? (
            <ListItem key={item.id} disableGutters>
              <Stack component="form" direction="row" spacing={1} sx={{ width: '100%', alignItems: 'flex-start' }}
                onSubmit={(e) => {
                  e.preventDefault()
                  if (editing.label.trim() === '' || editTaken) return
                  onRename(item.id, editing.label.trim())
                  setEditing(null)
                }}>
                <TextField size="small" fullWidth autoFocus label="Umbenennen" value={editing.label}
                  onChange={(e) => setEditing({ id: item.id, label: e.target.value })}
                  error={editTaken} helperText={editTaken ? 'Gibt es schon.' : 'Gilt auch für frühere Tage.'} />
                <Button type="submit" size="small">OK</Button>
              </Stack>
            </ListItem>
          ) : (
            <ListItem key={item.id} disableGutters
              secondaryAction={
                <Stack direction="row">
                  {!item.fixed && (
                    <IconButton aria-label={`${item.label} umbenennen`} onClick={() => setEditing({ id: item.id, label: item.label })}>
                      <EditRoundedIcon fontSize="small" />
                    </IconButton>
                  )}
                  {item.used || item.fixed ? (
                    <Button size="small" aria-label={`${item.label} ausblenden`} onClick={() => onArchive(item.id, true)}>Ausblenden</Button>
                  ) : (
                    <IconButton aria-label={`${item.label} löschen`} onClick={() => onDelete(item.id)}>
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
              }>
              <ListItemText primary={item.label} sx={{ pr: 14 }} />
            </ListItem>
          ),
        )}
      </List>
      <Stack component="form" direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (draft.trim() === '' || draftTaken) return
          onAdd(draft.trim())
          setDraft('')
        }}>
        <TextField size="small" fullWidth label={inputLabel} value={draft} onChange={(e) => setDraft(e.target.value)}
          error={draftTaken} helperText={draftTaken ? 'Gibt es schon, eventuell ausgeblendet.' : undefined} />
        <Button type="submit" variant="outlined" aria-label={`${inputLabel} hinzufügen`}>Hinzufügen</Button>
      </Stack>
      {hidden.length > 0 && (
        <Stack spacing={0.5}>
          <Typography variant="body2" color="text.secondary">Ausgeblendet</Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {hidden.map((i) => (
              <Button key={i.id} size="small" variant="outlined" aria-label={`${i.label} wieder einblenden`} onClick={() => onArchive(i.id, false)}>
                {i.label} einblenden
              </Button>
            ))}
          </Stack>
        </Stack>
      )}
    </Stack>
  )
}
