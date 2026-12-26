import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppDataProvider } from '../store/AppDataContext'
import { ReportScreen } from './ReportScreen'
import { replaceAll } from '../lib/db'
import { addDays, toKey } from '../lib/dates'
import { appData, day, doseEvent, med } from '../testData'

const yesterday = addDays(toKey(new Date()), -1)

describe('ReportScreen', () => {
  beforeEach(async () => {
    await replaceAll(appData({
      days: [day(yesterday, { breathingRate: 24, answers: { husten: 'yes' }, symptomIds: ['standard-1'] })],
      medications: [med({ start: yesterday, end: yesterday, plans: [{ from: yesterday, dose: '1 Tablette', times: ['08:00', '20:00'] }] })],
      doseEvents: [doseEvent({ date: yesterday })],
      settings: { dogName: 'Bello', warnValue: null },
    }))
  })

  it('fasst den Zeitraum zusammen', async () => {
    render(<MemoryRouter><AppDataProvider><ReportScreen /></AppDataProvider></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Tierarztbericht für Bello' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Drucken/ })).toBeInTheDocument()
    expect(screen.getByText('Müdigkeit: 1')).toBeInTheDocument()
    const cells = (name: RegExp) => within(screen.getByRole('row', { name })).getAllByRole('cell').map((c) => c.textContent)
    expect(cells(/^Gehustet\?/)).toEqual(['1', '0', '29'])
    expect(cells(/^Testmittel/).slice(1)).toEqual(['1', '1'])
    expect(screen.queryByText(/Warnwert/)).not.toBeInTheDocument()
  })
})
