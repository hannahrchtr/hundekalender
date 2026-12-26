import { describe, it, expect, beforeEach, vi } from 'vitest'
import 'fake-indexeddb/auto'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { SettingsScreen } from '../screens/SettingsScreen'
import { getSetting, loadAll, replaceAll, setSetting, updateDay } from '../lib/db'
import { defaultQuestions, defaultSymptoms, emptyData } from '../lib/defaults'
import { UserError } from '../lib/errors'
import type { CloudState } from '../lib/cloud'
import type { AppData } from '../lib/types'
import { appData, day } from '../testData'
import { renderScreen } from '../testUtils'

const cloud = vi.hoisted(() => ({
  remote: null as AppData | null,
  signedIn: false,
  emit: null as ((s: Partial<CloudState>) => void) | null,
  merged: [] as AppData[],
  login: vi.fn(),
  logout: vi.fn(),
}))

vi.mock('../firebaseConfig', () => ({ firebaseConfig: {}, emulatorActive: false }))
vi.mock('../lib/cloudSession', () => ({
  login: cloud.login,
  logout: cloud.logout,
  resume: async () => (cloud.signedIn ? { user: { email: 'test@example.test' }, db: {} } : null),
}))
vi.mock('../lib/cloud', async (original) => ({
  ...(await original<typeof import('../lib/cloud')>()),
  CloudCalendar: class {
    constructor(_: unknown, options: { onChange: (s: CloudState) => void }) {
      cloud.emit = (s) => options.onChange({ data: cloud.remote!, ready: true, status: 'synced', message: null, unsynced: false, ...s })
    }
    async fetch() { return cloud.remote }
    async mergeAll(d: AppData) { cloud.merged.push(d) }
    async start() { cloud.emit!({}) }
    stop() {}
    flush() {}
    retry() {}
    isMissing() { return false }
  },
}))

const shared = (p: Partial<AppData> = {}) =>
  appData({ symptoms: defaultSymptoms(), questions: defaultQuestions(), settings: { dogName: 'Gemeinsam', warnValue: null }, ...p })

async function signIn() {
  await userEvent.type(await screen.findByLabelText(/E-Mail/), 'test@example.test')
  await userEvent.type(screen.getByLabelText(/Passwort/), 'geheim')
  await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }))
}

describe('Gemeinsamer Kalender', () => {
  beforeEach(async () => {
    Object.assign(cloud, { remote: shared(), signedIn: false, emit: null, merged: [] })
    cloud.login.mockReset().mockResolvedValue({ user: { email: 'test@example.test' }, db: {} })
    cloud.logout.mockReset().mockResolvedValue(undefined)
    await replaceAll({ ...emptyData(), settings: { dogName: 'Lokal', warnValue: null } })
    await setSetting('sharedCalendar', false)
  })

  it('erklärt eine fehlgeschlagene Anmeldung und bleibt lokal', async () => {
    cloud.login.mockRejectedValue(new UserError('E-Mail oder Passwort stimmt nicht.'))
    const { container } = renderScreen(<SettingsScreen />)
    await signIn()
    expect(await screen.findByText('E-Mail oder Passwort stimmt nicht.')).toBeInTheDocument()
    expect(await getSetting('sharedCalendar', false)).toBe(false)
    expect(await axe(container)).toHaveNoViolations()
  })

  it('fragt vor dem Ergänzen und bricht ohne Änderung ab', async () => {
    await updateDay('2026-06-10', () => ({ note: 'nur hier' }))
    renderScreen(<SettingsScreen />)
    await signIn()
    expect(await screen.findByText(/einen Eintrag, der im gemeinsamen Kalender fehlt/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    await waitFor(() => expect(cloud.logout).toHaveBeenCalled())
    expect(cloud.merged).toHaveLength(0)
    expect(await getSetting('sharedCalendar', false)).toBe(false)
  })

  it('übernimmt den gemeinsamen Stand, behält den lokalen und kehrt beim Abmelden zurück', async () => {
    await updateDay('2026-06-10', () => ({ note: 'nur hier' }))
    renderScreen(<SettingsScreen />)
    await signIn()
    await userEvent.click(await screen.findByRole('button', { name: 'Ergänzen' }))
    expect(await screen.findByText(/Angemeldet als test@example.test/)).toBeInTheDocument()
    expect(cloud.merged[0].days).toMatchObject([{ note: 'nur hier' }])
    expect(screen.getByLabelText('Name des Hundes')).toHaveValue('Gemeinsam')
    expect(screen.queryByRole('button', { name: 'Alle Daten löschen' })).toBeNull()
    expect((await loadAll()).settings.dogName).toBe('Lokal')

    act(() => cloud.emit!({ status: 'offline', unsynced: true }))
    expect(screen.getAllByText('Offline, wird nachgereicht').length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Abmelden' }))
    expect(await screen.findByText(/noch nicht übertragen wurden/)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Abmelden' }).slice(-1)[0])
    await waitFor(() => expect(screen.getByLabelText('Name des Hundes')).toHaveValue('Lokal'))
  })

  it('zeigt bei abgelaufener Anmeldung nicht den alten lokalen Stand', async () => {
    await setSetting('sharedCalendar', true)
    renderScreen(<SettingsScreen />)
    expect(await screen.findByText(/Anmeldung beim gemeinsamen Kalender ist abgelaufen/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Name des Hundes')).toBeNull()
    expect(screen.queryByText('Lokal')).toBeNull()
  })

  it('übernimmt fremde Änderungen im Feld, aber nicht während des Tippens', async () => {
    await setSetting('sharedCalendar', true)
    cloud.signedIn = true
    cloud.remote = shared({ days: [day('2026-06-10')] })
    renderScreen(<SettingsScreen />)
    const field = await screen.findByLabelText('Warnwert Atemfrequenz')
    act(() => cloud.emit!({ data: shared({ settings: { dogName: 'Gemeinsam', warnValue: 30 } }) }))
    expect(field).toHaveValue('30')
    await userEvent.type(field, 'x')
    act(() => cloud.emit!({ data: shared({ settings: { dogName: 'Gemeinsam', warnValue: 35 } }) }))
    expect(field).toHaveValue('30x')
  })
})
