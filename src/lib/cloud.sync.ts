import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  connectFirestoreEmulator, deleteDoc, disableNetwork, doc, enableNetwork, getDoc, getDocs, collection, initializeFirestore,
  memoryLocalCache, memoryLruGarbageCollector, setDoc, updateDoc, type Firestore,
} from 'firebase/firestore'
import { CloudCalendar, countMissing, isBlank, type CloudState } from './cloud'
import { activeDoses } from './doseLog'
import { defaultQuestions, defaultSymptoms, emptyData } from './defaults'
import { UserError } from './errors'
import { appointment, day, doseEvent, med } from '../testData'
import type { AppData } from './types'

const PROJECT = 'demo-hundekalender'
const HOST = '127.0.0.1' // wie in firebase.json
const PORT = 8080
const TODAY = '2026-06-10'
const OLD = '2025-11-01'

const apps: FirebaseApp[] = []
const phones: CloudCalendar[] = []

/** `uid: null` = nicht angemeldet, 'owner' = Verwaltung an den Regeln vorbei. */
function connect(uid: string | null): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo' }, `app-${apps.length}`)
  apps.push(app)
  // Wie der dauerhafte Speicher im Browser: Gelesenes bleibt für offline erhalten.
  const db = initializeFirestore(app, { localCache: memoryLocalCache({ garbageCollector: memoryLruGarbageCollector() }) })
  connectFirestoreEmulator(db, HOST, PORT, uid === null ? {} : { mockUserToken: uid === 'owner' ? 'owner' : { sub: uid } })
  return db
}

interface Phone {
  db: Firestore
  calendar: CloudCalendar
  state: () => CloudState
  rejected: string[]
}

async function phone(name: string, uid = 'mitglied', start = true): Promise<Phone> {
  const db = connect(uid)
  let state: CloudState | undefined
  const rejected: string[] = []
  const calendar = new CloudCalendar(db, {
    today: TODAY, recordedBy: () => name, onChange: (s) => { state = s }, onRejected: (m) => rejected.push(m),
  })
  phones.push(calendar)
  if (start) {
    await calendar.start()
    await until(() => state?.status === 'synced' || state?.status === 'failed')
  }
  return { db, calendar, state: () => state!, rejected }
}

const until = (check: () => boolean) => vi.waitFor(() => { if (!check()) throw new Error('noch nicht') }, { timeout: 15_000, interval: 20 })
const synced = (...list: Phone[]) => until(() => list.every((p) => p.state().status === 'synced' && !p.calendar.unsynced))
const dayOf = (p: Phone, date = TODAY) => p.state().data.days.find((d) => d.date === date)
const local = (change: Partial<AppData> = {}): AppData =>
  ({ ...emptyData(), symptoms: defaultSymptoms(), questions: defaultQuestions(), ...change })
const slot = { medicationId: 'med-1', medicationName: 'Testmittel', dose: '1 Tablette', date: TODAY, time: '08:00' }

beforeEach(async () => {
  await fetch(`http://${HOST}:${PORT}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await setDoc(doc(connect('owner'), 'mitglieder/mitglied'), { name: 'Test' })
})

afterEach(async () => {
  phones.splice(0).forEach((p) => p.stop())
  await Promise.all(apps.splice(0).map((a) => deleteApp(a)))
})

describe('Zugriffsregeln', () => {
  const paths = ['days/2026-06-10', 'doseEvents/x', 'settings/allgemein', 'symptoms/x', 'questions/x', 'medications/x', 'appointments/x']

  it.each([['Unangemeldete', null], ['Konten außerhalb der Mitgliederliste', 'fremd']])('sperren %s vollständig aus', async (_, uid) => {
    const db = connect(uid)
    for (const path of paths) {
      await expect(getDoc(doc(db, `kalender/haupt/${path}`))).rejects.toMatchObject({ code: 'permission-denied' })
      await expect(setDoc(doc(db, `kalender/haupt/${path}`), { a: 1 })).rejects.toMatchObject({ code: 'permission-denied' })
    }
    await expect(getDocs(collection(db, 'kalender/haupt/days'))).rejects.toMatchObject({ code: 'permission-denied' })
  })
  it('lassen niemanden die Mitgliederliste ändern oder auflisten', async () => {
    for (const uid of ['fremd', 'mitglied']) {
      const db = connect(uid)
      await expect(setDoc(doc(db, `mitglieder/${uid}`), { name: 'x' })).rejects.toMatchObject({ code: 'permission-denied' })
      await expect(getDocs(collection(db, 'mitglieder'))).rejects.toMatchObject({ code: 'permission-denied' })
    }
    await expect(getDoc(doc(connect('mitglied'), 'mitglieder/fremd'))).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await getDoc(doc(connect('fremd'), 'mitglieder/fremd'))).exists()).toBe(false)
  })
  it('lassen Mitglieder arbeiten, aber keine Tage löschen und nichts außerhalb des Kalenders anlegen', async () => {
    const db = connect('mitglied')
    for (const path of paths) await setDoc(doc(db, `kalender/haupt/${path}`), { a: 1 })
    await deleteDoc(doc(db, 'kalender/haupt/appointments/x'))
    for (const path of ['days/2026-06-10', 'settings/allgemein']) {
      await expect(deleteDoc(doc(db, `kalender/haupt/${path}`))).rejects.toMatchObject({ code: 'permission-denied' })
    }
    for (const path of ['kalender/haupt/anderes/x', 'kalender/zweiter/days/x', 'kalender/haupt', 'anderes/x']) {
      await expect(setDoc(doc(db, path), { a: 1 })).rejects.toMatchObject({ code: 'permission-denied' })
    }
  })
  it('erlauben im Gaben-Protokoll nur das Anhängen', async () => {
    const db = connect('mitglied')
    const ref = doc(db, 'kalender/haupt/doseEvents/a')
    await setDoc(ref, { ...doseEvent({ id: 'a' }) })
    await setDoc(ref, { ...doseEvent({ id: 'a' }) }) // identische Wiederholung nach Abbruch
    await expect(updateDoc(ref, { dose: 'andere' })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(setDoc(ref, { ...doseEvent({ id: 'a', type: 'reverted' }) })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(deleteDoc(ref)).rejects.toMatchObject({ code: 'permission-denied' })
  })
})

describe('Abgleich', () => {
  it('zeigt Änderungen auf dem anderen Handy, auch Zurückgenommenes', async () => {
    const [a, b] = await Promise.all([phone('A'), phone('B')])
    await a.calendar.updateDay(TODAY, () => ({ breathingRate: 24, note: 'ruhig', symptomIds: ['s1', 's2'], answers: { husten: 'yes', x: 'no' } }))
    await until(() => dayOf(b)?.note === 'ruhig')
    expect(dayOf(b)).toMatchObject({ breathingRate: 24, symptomIds: ['s1', 's2'], answers: { husten: 'yes', x: 'no' } })
    await b.calendar.updateDay(TODAY, () => ({ breathingRate: null, symptomIds: ['s2'], answers: { x: 'no' } }))
    await until(() => dayOf(a)?.breathingRate === null)
    expect(dayOf(a)).toMatchObject({ breathingRate: null, note: 'ruhig', symptomIds: ['s2'], answers: { x: 'no' } })
    // Alles zurückgenommen: Der Tag gilt wieder als leer.
    await a.calendar.updateDay(TODAY, () => ({ note: '', symptomIds: [], answers: {} }))
    await until(() => dayOf(b) === undefined)
  })

  it('führt verschiedene Felder desselben Tages zusammen, auch offline eingetragene', async () => {
    const [a, b] = await Promise.all([phone('A'), phone('B')])
    await a.calendar.updateDay(TODAY, () => ({ symptomIds: ['s1'], answers: { x: 'yes' } }))
    await until(() => dayOf(b) !== undefined)
    await disableNetwork(a.db)
    await a.calendar.updateDay(TODAY, (d) => ({ breathingRate: 30, symptomIds: [...d.symptomIds, 's2'] }))
    a.calendar.flush()
    expect(dayOf(a)).toMatchObject({ breathingRate: 30, symptomIds: ['s1', 's2'] })
    await until(() => a.state().status === 'offline')
    expect(a.state().unsynced).toBe(true)
    await b.calendar.updateDay(TODAY, (d) => ({ note: 'von B', answers: { ...d.answers, husten: 'no' }, symptomIds: ['s3'] }))
    await synced(b)
    await enableNetwork(a.db)
    await synced(a, b)
    await until(() => dayOf(b)?.breathingRate === 30 && dayOf(a)?.note === 'von B')
    const expected = { breathingRate: 30, note: 'von B', answers: { x: 'yes', husten: 'no' }, symptomIds: ['s2', 's3'] }
    expect(dayOf(a)).toMatchObject(expected)
    expect(dayOf(b)).toMatchObject(expected)
  })

  it('erkennt eine doppelte Gabe und behält beide Protokolleinträge', async () => {
    const [a, b] = await Promise.all([phone('Anna'), phone('Ben')])
    await disableNetwork(a.db)
    await a.calendar.addDoseEvent({ ...slot, type: 'given' })
    await b.calendar.addDoseEvent({ ...slot, type: 'given' })
    await b.calendar.addDoseEvent({ ...slot, type: 'given' }) // Doppeltipp zählt nicht
    await synced(b)
    await enableNetwork(a.db)
    await until(() => [a, b].every((p) => p.state().data.doseEvents.length === 2))
    expect(activeDoses(b.state().data.doseEvents).map((e) => e.recordedBy).sort()).toEqual(['Anna', 'Ben'])
    await b.calendar.addDoseEvent({ ...slot, type: 'reverted' })
    await b.calendar.addDoseEvent({ ...slot, type: 'given' })
    await until(() => a.state().data.doseEvents.length === 4)
    expect(activeDoses(a.state().data.doseEvents)).toHaveLength(1)
  })

  it('hakt nicht erneut ab, was das andere Handy schon abgehakt hat', async () => {
    const [a, b] = await Promise.all([phone('A'), phone('B')])
    await a.calendar.addDoseEvent({ ...slot, type: 'given' })
    await until(() => b.state().data.doseEvents.length === 1)
    await b.calendar.addDoseEvent({ ...slot, type: 'given' })
    await synced(a, b)
    expect(b.state().data.doseEvents).toHaveLength(1)
  })

  it('überträgt Listen, Löschungen und Einstellungen', async () => {
    const [a, b] = await Promise.all([phone('A'), phone('B')])
    await a.calendar.putItem('appointments', appointment({ id: 't' }))
    await a.calendar.putItem('medications', med({ id: 'm' }))
    await a.calendar.saveSettings({ dogName: 'Testhund' })
    await b.calendar.saveSettings({ warnValue: 30 })
    await until(() => b.state().data.appointments.length === 1 && a.state().data.settings.warnValue === 30)
    await until(() => b.state().data.settings.dogName === 'Testhund')
    expect(b.state().data.medications).toEqual([med({ id: 'm' })])
    await b.calendar.deleteItem('appointments', 't')
    await until(() => a.state().data.appointments.length === 0)
  })

  it('meldet einen Zugang ohne Berechtigung und eine abgelehnte Änderung', async () => {
    const p = await phone('X', 'fremd')
    expect(p.state()).toMatchObject({ status: 'failed', ready: false })
    expect(p.state().message).toContain('keine Berechtigung')
    await p.calendar.putItem('appointments', appointment())
    await until(() => p.rejected.length === 1)
  })
})

describe('Ältere Einträge', () => {
  async function withHistory() {
    const a = await phone('A')
    await a.calendar.mergeAll(local({
      days: [day(OLD, { symptomIds: ['standard-1'], answers: { 'alte-frage': 'yes' } }), day(TODAY, { note: 'neu' })],
      questions: [...defaultQuestions(), { id: 'alte-frage', text: 'Alt?', archived: false, order: 9 }],
      medications: [med({ id: 'med-1' })],
      doseEvents: [doseEvent({ id: 'alt', medicationId: 'med-1', date: OLD })],
    }))
    return phone('B')
  }

  it('werden erst auf Anforderung geladen', async () => {
    const b = await withHistory()
    expect(b.state().data.days.map((d) => d.date)).toEqual([TODAY])
    expect(b.calendar.isMissing(TODAY)).toBe(false)
    expect(b.calendar.isMissing(OLD)).toBe(true)
    expect(await b.calendar.loadSince('2025-10-01')).toBe(true)
    expect(b.calendar.isMissing(OLD)).toBe(false)
    expect(b.calendar.isMissing(null)).toBe(true)
    expect(b.state().data.days).toHaveLength(2)
    expect(b.state().data.doseEvents).toHaveLength(1)
    // Neue Meldungen vom Server dürfen Nachgeladenes nicht wieder entfernen.
    await b.calendar.updateDay(TODAY, () => ({ note: 'geändert' }))
    await synced(b)
    expect(b.state().data.days).toHaveLength(2)
  })
  it('gelten offline als unvollständig statt als leer', async () => {
    const b = await withHistory()
    await disableNetwork(b.db)
    expect(await b.calendar.loadSince(null)).toBe(false)
    expect(b.calendar.isMissing(OLD)).toBe(true)
    await enableNetwork(b.db)
    expect(await b.calendar.loadSince(null)).toBe(true)
    expect(b.calendar.isMissing(null)).toBe(false)
  })
  it('schützen benutzte Symptome, Fragen und Medikamente vor dem Löschen', async () => {
    const b = await withHistory()
    await expect(b.calendar.deleteItem('medications', 'med-1')).rejects.toBeInstanceOf(UserError)
    await b.calendar.deleteItem('symptoms', 'standard-1')
    await b.calendar.deleteItem('questions', 'alte-frage')
    await b.calendar.deleteItem('symptoms', 'standard-2')
    await synced(b)
    const { symptoms, questions, medications } = b.state().data
    expect(medications).toHaveLength(1)
    expect(symptoms.find((s) => s.id === 'standard-1')?.archived).toBe(true)
    expect(questions.find((q) => q.id === 'alte-frage')?.archived).toBe(true)
    expect(symptoms.find((s) => s.id === 'standard-2')).toBeUndefined()
    await disableNetwork(b.db)
    await expect(b.calendar.deleteItem('symptoms', 'standard-3')).rejects.toBeInstanceOf(UserError)
  })
})

describe('Erste Anmeldung', () => {
  it('lädt das erste Handy hoch und ergänzt vom zweiten nur, was fehlt', async () => {
    const first = local({
      days: [day(OLD, { note: 'alt' }), day(TODAY, { breathingRate: 20, answers: { husten: 'no' } })],
      medications: [med({ id: 'a' })], doseEvents: [doseEvent({ id: 'a1' })], appointments: [appointment({ id: 'ta' })],
      settings: { dogName: 'Testhund', warnValue: null },
    })
    const second = local({
      days: [day(TODAY, { breathingRate: 99, note: 'vom zweiten', answers: { husten: 'yes' }, symptomIds: ['standard-1'] })],
      medications: [med({ id: 'b' })], doseEvents: [doseEvent({ id: 'a1' }), doseEvent({ id: 'b1' })],
      settings: { dogName: 'Anders', warnValue: 40 },
    })
    const a = await phone('A', 'mitglied', false)
    expect(isBlank(await a.calendar.fetch())).toBe(true)
    await a.calendar.mergeAll(first)
    const b = await phone('B', 'mitglied', false)
    const remote = await b.calendar.fetch()
    expect(countMissing(first, remote)).toBe(0)
    expect(countMissing(second, remote)).toBe(3) // Tag, Medikament, Gabe
    await b.calendar.mergeAll(second)
    await b.calendar.mergeAll(second) // gefahrlos wiederholbar
    const all = await (await phone('C')).calendar.fetch()
    expect(countMissing(second, all)).toBe(0)
    expect(all.days.find((d) => d.date === OLD)?.note).toBe('alt')
    expect(all.days.find((d) => d.date === TODAY)).toMatchObject({
      breathingRate: 20, note: 'vom zweiten', answers: { husten: 'no' }, symptomIds: ['standard-1'],
    })
    expect(all.medications.map((m) => m.id).sort()).toEqual(['a', 'b'])
    expect(all.doseEvents.map((e) => e.id).sort()).toEqual(['a1', 'b1'])
    expect(all.symptoms).toHaveLength(defaultSymptoms().length)
    expect(all.settings).toEqual({ dogName: 'Testhund', warnValue: 40 })
  })
  it('überträgt auch große Bestände vollständig', async () => {
    const events = Array.from({ length: 900 }, (_, i) => doseEvent({ id: `e${i}`, time: `${i}` }))
    const a = await phone('A', 'mitglied', false)
    await a.calendar.mergeAll(local({ doseEvents: events }))
    expect((await (await phone('B')).calendar.fetch()).doseEvents).toHaveLength(900)
  })
})
