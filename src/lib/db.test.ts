import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { addDoseEvent, getSetting, loadAll, mergeAll, putItem, replaceAll, setSetting, updateDay } from './db'
import { emptyData } from './defaults'
import { appData, appointment, day, doseEvent, med } from '../testData'

const slot = { medicationId: 'm1', medicationName: 'Testmittel', dose: '1 Tablette', date: '2026-06-10', time: '08:00' }

describe('db', () => {
  it('startet mit der Symptomliste und der Husten-Frage', async () => {
    const data = await loadAll()
    expect(data.symptoms.map((s) => s.name)).toContain('Müdigkeit')
    expect(data.questions.map((q) => q.text)).toEqual(['Gehustet?'])
    expect(data.settings).toEqual({ dogName: '', warnValue: null })
  })

  describe('mit leerem Stand', () => {
    beforeEach(async () => { await replaceAll(emptyData()) })

    it('ändert einen Tag feldweise, auch bei gleichzeitigen Eingaben', async () => {
      await Promise.all([
        updateDay('2026-06-10', () => ({ breathingRate: 22 })),
        updateDay('2026-06-10', (d) => ({ answers: { ...d.answers, husten: 'yes' } })),
        updateDay('2026-06-10', () => ({ note: 'ruhig' })),
      ])
      expect((await loadAll()).days).toMatchObject([{ breathingRate: 22, answers: { husten: 'yes' }, note: 'ruhig' }])
    })

    it('entfernt einen vollständig geleerten Tag', async () => {
      await updateDay('2026-06-10', () => ({ breathingRate: 22 }))
      expect(await updateDay('2026-06-10', () => ({ breathingRate: null }))).toBeNull()
      expect((await loadAll()).days).toHaveLength(0)
    })

    it('hängt Gaben nur an und überschreibt nichts', async () => {
      await addDoseEvent({ ...slot, type: 'given' })
      const [first] = (await loadAll()).doseEvents
      await addDoseEvent({ ...slot, type: 'reverted' })
      await addDoseEvent({ ...slot, dose: '2 Tabletten', type: 'given' })
      const { doseEvents } = await loadAll()
      expect(doseEvents).toHaveLength(3)
      expect(doseEvents.find((e) => e.id === first.id)).toEqual(first)
      expect([...doseEvents].sort((a, b) => a.seq - b.seq).map((e) => e.type)).toEqual(['given', 'reverted', 'given'])
    })

    it('legt bei Doppeltipp keine zweite Gabe an', async () => {
      await Promise.all([addDoseEvent({ ...slot, type: 'given' }), addDoseEvent({ ...slot, type: 'given' })])
      expect((await loadAll()).doseEvents).toHaveLength(1)
    })

    it('lässt das Protokoll bei Änderung des Medikaments unberührt', async () => {
      await putItem('medications', med())
      await addDoseEvent({ ...slot, type: 'given' })
      const before = (await loadAll()).doseEvents
      await putItem('medications', med({ name: 'Anders', plans: [{ from: '2026-06-01', dose: '9', times: ['11:00'] }] }))
      expect((await loadAll()).doseEvents).toEqual(before)
    })

    it('ersetzt alles, behält aber die Darstellung', async () => {
      await setSetting('theme', 'dark')
      await updateDay('2026-06-01', () => ({ note: 'alt' }))
      await replaceAll(appData({ days: [day('2026-06-02', { note: 'neu' })], settings: { dogName: 'Bello', warnValue: 30 } }))
      const data = await loadAll()
      expect(data.days.map((d) => d.note)).toEqual(['neu'])
      expect(data.settings).toEqual({ dogName: 'Bello', warnValue: 30 })
      expect(await getSetting('theme', 'system')).toBe('dark')
    })

    it('lässt bei einem Fehler den alten Stand vollständig stehen', async () => {
      await updateDay('2026-06-01', () => ({ note: 'alt' }))
      const broken = appData({ doseEvents: [doseEvent(), doseEvent()] }) // doppelte Id
      await expect(replaceAll(broken)).rejects.toBeTruthy()
      expect((await loadAll()).days.map((d) => d.note)).toEqual(['alt'])
    })

    it('ergänzt beim Zusammenführen nur Fehlendes', async () => {
      await updateDay('2026-06-01', () => ({ breathingRate: 20, answers: { husten: 'no' } }))
      await putItem('medications', med({ name: 'Lokal' }))
      await mergeAll(appData({
        days: [
          day('2026-06-01', { breathingRate: 99, answers: { husten: 'yes', neu: 'yes' }, note: 'ergänzt' }),
          day('2026-06-02', { breathingRate: 21 }),
        ],
        medications: [med({ name: 'Import' })],
        appointments: [appointment()],
        settings: { dogName: 'Bello', warnValue: 30 },
      }))
      const data = await loadAll()
      expect(data.days[0]).toMatchObject({ breathingRate: 20, answers: { husten: 'no', neu: 'yes' }, note: 'ergänzt' })
      expect(data.days).toHaveLength(2)
      expect(data.medications.map((m) => m.name)).toEqual(['Lokal'])
      expect(data.appointments).toHaveLength(1)
      expect(data.symptoms).toHaveLength(6)
      expect(data.settings).toEqual({ dogName: 'Bello', warnValue: 30 })
    })
  })
})
