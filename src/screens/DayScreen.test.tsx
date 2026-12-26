import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DayScreen } from './DayScreen'
import { loadAll, replaceAll } from '../lib/db'
import { addDays, toKey } from '../lib/dates'
import { appData, med } from '../testData'
import { renderScreen } from '../testUtils'

const today = toKey(new Date())
const open = (date = today) => renderScreen(<DayScreen />, { path: '/tag/:datum', route: `/tag/${date}` })
const plan = { start: today, plans: [{ from: today, dose: '1 Tablette', times: ['08:00', '20:00'] }] }

describe('DayScreen', () => {
  beforeEach(async () => { await replaceAll(appData({ medications: [med(plan)] })) })

  it('kennt Ja, Nein und nicht beantwortet', async () => {
    open()
    const group = await screen.findByRole('group', { name: 'Gehustet?' })
    expect(screen.getByText('Nicht beantwortet')).toBeInTheDocument()
    expect((await loadAll()).days).toHaveLength(0) // Öffnen allein speichert nichts

    await userEvent.click(within(group).getByRole('button', { name: 'Nein' }))
    await waitFor(async () => expect((await loadAll()).days[0].answers).toEqual({ husten: 'no' }))

    await userEvent.click(await screen.findByRole('button', { name: /Antwort zurücknehmen/ }))
    await waitFor(async () => expect((await loadAll()).days).toHaveLength(0))
    expect(await screen.findByText('Nicht beantwortet')).toBeInTheDocument()
  })

  it('speichert Atemfrequenz, Symptom und Notiz', async () => {
    open()
    await userEvent.type(await screen.findByLabelText('Atemzüge pro Minute'), '24')
    await userEvent.click(screen.getByRole('button', { name: 'Müdigkeit' }))
    await userEvent.type(screen.getByLabelText('Notiz (optional)'), 'ruhig')
    await waitFor(async () =>
      expect((await loadAll()).days[0]).toMatchObject({ breathingRate: 24, symptomIds: ['standard-1'], note: 'ruhig' }))
  })

  it('warnt nur mit eigenem Warnwert', async () => {
    const { unmount } = open()
    await userEvent.type(await screen.findByLabelText('Atemzüge pro Minute'), '99')
    await waitFor(async () => expect((await loadAll()).days[0].breathingRate).toBe(99))
    expect(screen.queryByText(/Warnwert/)).not.toBeInTheDocument()
    unmount()

    await replaceAll(appData({ settings: { dogName: '', warnValue: 30 } }))
    open()
    const field = await screen.findByLabelText('Atemzüge pro Minute')
    await userEvent.type(field, '29')
    expect(screen.queryByText(/Warnwert/)).not.toBeInTheDocument()
    await userEvent.clear(field)
    await userEvent.type(field, '30')
    expect(screen.getByText(/Dein Warnwert ist erreicht/)).toBeInTheDocument()
  })

  it('speichert ungültige Eingaben nicht', async () => {
    open()
    await userEvent.type(await screen.findByLabelText('Atemzüge pro Minute'), 'abc')
    expect(screen.getByText(/nicht gespeichert/)).toBeInTheDocument()
    expect((await loadAll()).days).toHaveLength(0)
  })

  it('protokolliert Abhaken und Zurücknehmen einzeln', async () => {
    open()
    const box = await screen.findByRole('checkbox', { name: /08:00 Uhr/ })
    await userEvent.click(box)
    await waitFor(() => expect(box).toBeChecked())
    await userEvent.click(box)
    await waitFor(() => expect(box).not.toBeChecked())
    const { doseEvents } = await loadAll()
    expect(doseEvents).toHaveLength(2)
    expect(doseEvents.every((e) => e.date === today && e.time === '08:00' && e.dose === '1 Tablette')).toBe(true)
  })

  it('erlaubt in der Zukunft nur Termine', async () => {
    open(addDays(today, 1))
    expect(await screen.findByRole('checkbox', { name: /08:00 Uhr/ })).toBeDisabled()
    expect(screen.queryByLabelText('Atemzüge pro Minute')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Termin hinzufügen' }))
    await userEvent.type(screen.getByLabelText(/Titel/), 'Kontrolle')
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText(/Ganztägig · Kontrolle/)).toBeInTheDocument()
  })

  it('leitet bei ungültigem Datum zum Kalender', async () => {
    open('2026-02-30')
    expect(await screen.findByText('andere Seite')).toBeInTheDocument()
  })
})
