import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MedicationsScreen } from './MedicationsScreen'
import { loadAll, replaceAll } from '../lib/db'
import { emptyData } from '../lib/defaults'
import { toKey } from '../lib/dates'
import { appData, doseEvent, med } from '../testData'
import { renderScreen } from '../testUtils'

const today = toKey(new Date())

describe('MedicationsScreen', () => {
  beforeEach(async () => { await replaceAll(emptyData()) })

  it('legt ein Medikament mit zwei Uhrzeiten an', async () => {
    renderScreen(<MedicationsScreen />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hinzufügen' }))
    await userEvent.type(screen.getByLabelText(/^Name/), 'Testmittel')
    await userEvent.type(screen.getByLabelText(/^Dosis/), 'halbe Tablette')
    await userEvent.click(screen.getByRole('button', { name: 'Uhrzeit hinzufügen' }))
    fireEvent.change(screen.getByLabelText('Uhrzeit 2'), { target: { value: '19:30' } })
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText(/täglich 08:00, 19:30 Uhr/)).toBeInTheDocument()
    expect((await loadAll()).medications[0]).toMatchObject({
      name: 'Testmittel', start: today, end: null, plans: [{ from: today, dose: 'halbe Tablette', times: ['08:00', '19:30'] }],
    })
  })

  it('verlangt Name und Dosis', async () => {
    renderScreen(<MedicationsScreen />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hinzufügen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(screen.getByText('Bitte einen Namen eingeben.')).toBeInTheDocument()
    expect((await loadAll()).medications).toHaveLength(0)
  })

  it('behält bei Dosisänderung den alten Plan und das Protokoll', async () => {
    await replaceAll(appData({ medications: [med()], doseEvents: [doseEvent()] }))
    renderScreen(<MedicationsScreen />)
    await userEvent.click(await screen.findByRole('button', { name: 'Testmittel bearbeiten' }))
    const dose = screen.getByLabelText(/^Dosis/)
    await userEvent.clear(dose)
    await userEvent.type(dose, '2 Tabletten')
    expect(screen.getByLabelText('Änderung gilt ab')).toHaveValue(today)
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(async () => expect((await loadAll()).medications[0].plans).toHaveLength(2))
    const data = await loadAll()
    expect(data.medications[0].plans[0]).toEqual(med().plans[0])
    expect(data.medications[0].plans[1]).toMatchObject({ from: today, dose: '2 Tabletten' })
    expect(data.doseEvents).toEqual([doseEvent()])
  })

  it('bietet Löschen nur ohne abgehakte Gaben an', async () => {
    await replaceAll(appData({ medications: [med(), med({ id: 'm2', name: 'Unbenutzt' })], doseEvents: [doseEvent()] }))
    renderScreen(<MedicationsScreen />)
    expect(await screen.findByRole('button', { name: 'Unbenutzt löschen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Testmittel löschen' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Testmittel heute beenden' }))
    await waitFor(async () => expect((await loadAll()).medications.find((m) => m.id === 'm1')!.end).toBe(today))
  })
})
