import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CalendarScreen } from './CalendarScreen'
import { replaceAll } from '../lib/db'
import { appData, appointment, day, doseEvent, med } from '../testData'
import { renderScreen } from '../testUtils'

const open = () => renderScreen(<CalendarScreen />, { path: '/', route: '/?monat=2026-06' })

describe('CalendarScreen', () => {
  beforeEach(async () => {
    await replaceAll(appData({
      days: [
        day('2026-06-10', { breathingRate: 31, answers: { husten: 'yes' } }),
        day('2026-06-11', { answers: { husten: 'no' } }),
      ],
      medications: [med({ end: '2026-06-11' })],
      doseEvents: [doseEvent()],
      appointments: [appointment({ date: '2026-06-10' })],
      settings: { dogName: '', warnValue: 30 },
    }))
  })

  it('zeigt alle Angaben des Tages', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Juni 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mittwoch, 10. Juni 2026, Atemfrequenz 31, Warnwert erreicht, Gehustet, 1 Termin, 1 von 2 Gaben abgehakt' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Donnerstag, 11. Juni 2026, 0 von 2 Gaben abgehakt' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Freitag, 12. Juni 2026' })).toBeInTheDocument()
  })
  it('blättert und öffnet einen Tag', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Nächster Monat' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Mittwoch, 1. Juli 2026' }))
    expect(await screen.findByText('andere Seite')).toBeInTheDocument()
  })
})
