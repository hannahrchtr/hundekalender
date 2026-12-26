import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { axe } from 'jest-axe'
import { AppDataProvider } from './store/AppDataContext'
import { CalendarScreen } from './screens/CalendarScreen'
import { DayScreen } from './screens/DayScreen'
import { MedicationsScreen } from './screens/MedicationsScreen'
import { ReportScreen } from './screens/ReportScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { TrendsScreen } from './screens/TrendsScreen'
import { replaceAll } from './lib/db'
import { toKey } from './lib/dates'
import { appData, appointment, day, med } from './testData'
import { renderScreen } from './testUtils'

const today = toKey(new Date())

async function check(container: HTMLElement) {
  await waitFor(() => expect(container.querySelector('h1')).toBeInTheDocument())
  expect(await axe(container)).toHaveNoViolations()
}

describe('Barrierefreiheit', () => {
  beforeEach(async () => {
    await replaceAll(appData({
      days: [day(today, { breathingRate: 24, answers: { husten: 'yes' }, symptomIds: ['standard-1'], note: 'ruhig' })],
      medications: [med()],
      appointments: [appointment({ date: today })],
      settings: { dogName: 'Bello', warnValue: 20 },
    }))
  })
  it('Kalender', async () => { await check(renderScreen(<CalendarScreen />).container) })
  it('Tag', async () => { await check(renderScreen(<DayScreen />, { path: '/tag/:datum', route: `/tag/${today}` }).container) })
  it('Medikamente', async () => { await check(renderScreen(<MedicationsScreen />, { path: '/medikamente' }).container) })
  it('Verlauf', async () => { await check(renderScreen(<TrendsScreen />, { path: '/verlauf' }).container) })
  it('Mehr', async () => { await check(renderScreen(<SettingsScreen />, { path: '/mehr' }).container) })
  it('Bericht', async () => {
    await check(render(<MemoryRouter><AppDataProvider><ReportScreen /></AppDataProvider></MemoryRouter>).container)
  })
})
