import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DataSettings } from './DataSettings'
import { loadAll, replaceAll, updateDay } from '../lib/db'
import { emptyData } from '../lib/defaults'
import { serialize } from '../lib/exportImport'
import { appData, day } from '../testData'
import { renderScreen } from '../testUtils'

const backup = () =>
  new File([serialize(appData({ days: [day('2026-06-10', { breathingRate: 22 })] }), 'x')], 'backup.json', { type: 'application/json' })

describe('DataSettings', () => {
  beforeEach(async () => {
    await replaceAll(emptyData())
    await updateDay('2026-06-01', () => ({ note: 'vorhanden' }))
  })

  it.each([
    ['Zusammenführen', ['2026-06-01', '2026-06-10']],
    ['Ersetzen', ['2026-06-10']],
  ])('lädt ein Backup: %s', async (button, dates) => {
    renderScreen(<DataSettings />)
    await userEvent.upload(await screen.findByLabelText('Backup-Datei auswählen'), backup())
    expect(await screen.findByText(/enthält 1 Tageseinträge/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: button }))
    await waitFor(async () => expect((await loadAll()).days.map((d) => d.date)).toEqual(dates))
  })

  it('meldet eine ungültige Datei und ändert nichts', async () => {
    renderScreen(<DataSettings />)
    await userEvent.upload(await screen.findByLabelText('Backup-Datei auswählen'), new File(['kaputt'], 'x.json', { type: 'application/json' }))
    expect(await screen.findByText(/kein gültiges Backup/)).toBeInTheDocument()
    expect((await loadAll()).days).toHaveLength(1)
  })

  it('löscht alles erst nach Bestätigung', async () => {
    renderScreen(<DataSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'Alle Daten löschen' }))
    expect((await loadAll()).days).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Alles löschen' }))
    await waitFor(async () => expect((await loadAll()).days).toHaveLength(0))
  })
})
