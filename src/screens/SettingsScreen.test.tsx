import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsScreen } from './SettingsScreen'
import { loadAll, replaceAll } from '../lib/db'
import { appData, day } from '../testData'
import { renderScreen } from '../testUtils'

const open = async () => {
  renderScreen(<SettingsScreen />, { path: '/mehr' })
  await screen.findByRole('heading', { name: 'Mehr' })
}

describe('SettingsScreen', () => {
  beforeEach(async () => {
    await replaceAll(appData({ days: [day('2026-06-10', { symptomIds: ['standard-1'] })] }))
  })

  it('legt eine Frage an und lehnt doppelte ab', async () => {
    await open()
    await userEvent.type(screen.getByLabelText('Neue Frage'), 'Gut gefressen?{Enter}')
    await waitFor(async () => expect((await loadAll()).questions.map((q) => q.text)).toEqual(['Gehustet?', 'Gut gefressen?']))
    await userEvent.type(screen.getByLabelText('Neue Frage'), 'gehustet?{Enter}')
    expect(screen.getByText(/Gibt es schon/)).toBeInTheDocument()
    expect((await loadAll()).questions).toHaveLength(2)
  })

  it('blendet benutzte Symptome aus und löscht unbenutzte', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Müdigkeit ausblenden' }))
    await userEvent.click(screen.getByRole('button', { name: 'Unruhe löschen' }))
    await waitFor(async () => {
      const { symptoms } = await loadAll()
      expect(symptoms.find((s) => s.id === 'standard-1')).toMatchObject({ archived: true })
      expect(symptoms.some((s) => s.name === 'Unruhe')).toBe(false)
    })
    expect(await screen.findByRole('button', { name: 'Müdigkeit wieder einblenden' })).toBeInTheDocument()
  })

  it('speichert den Warnwert und entfernt ihn wieder', async () => {
    await open()
    const field = screen.getByLabelText('Warnwert Atemfrequenz')
    expect(field).toHaveValue('')
    await userEvent.type(field, '30')
    await waitFor(async () => expect((await loadAll()).settings.warnValue).toBe(30))
    await userEvent.clear(field)
    await waitFor(async () => expect((await loadAll()).settings.warnValue).toBeNull())
  })
})
