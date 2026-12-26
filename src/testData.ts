import type { AppData, Appointment, DayEntry, DoseEvent, Medication } from './lib/types'
import { emptyData } from './lib/defaults'

export const day = (date: string, p: Partial<DayEntry> = {}): DayEntry => ({
  date, breathingRate: null, symptomIds: [], answers: {}, note: '', updatedAt: '2026-06-01T08:00:00.000Z', ...p,
})

export const med = (p: Partial<Medication> = {}): Medication => ({
  id: 'm1', name: 'Testmittel', start: '2026-06-01', end: null,
  plans: [{ from: '2026-06-01', dose: '1 Tablette', times: ['08:00', '20:00'] }],
  createdAt: '2026-06-01T06:00:00.000Z', ...p,
})

export const doseEvent = (p: Partial<DoseEvent> = {}): DoseEvent => ({
  id: 'e1', medicationId: 'm1', medicationName: 'Testmittel', dose: '1 Tablette',
  date: '2026-06-10', time: '08:00', type: 'given', seq: 1, recordedAt: '2026-06-10T06:05:00.000Z', ...p,
})

export const appointment = (p: Partial<Appointment> = {}): Appointment => ({
  id: 't1', title: 'Kontrolle', date: '2026-06-20', time: '10:30', place: '', note: '',
  alarmMinutes: 60, createdAt: '2026-06-01T06:00:00.000Z', ...p,
})

export const appData = (p: Partial<AppData> = {}): AppData => ({ ...emptyData(), ...p })
