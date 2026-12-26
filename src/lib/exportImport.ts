import type { AppData } from './types'
import { isDayKey, isTime } from './dates'

const APP_ID = 'hundekalender'

export interface BackupFile {
  app: typeof APP_ID
  version: 1
  exportedAt: string
  data: AppData
}

export function serialize(data: AppData, exportedAt: string): string {
  const file: BackupFile = { app: APP_ID, version: 1, exportedAt, data }
  return JSON.stringify(file, null, 2)
}

type Check = (v: unknown) => boolean

const str: Check = (v) => typeof v === 'string'
const filled: Check = (v) => typeof v === 'string' && v.trim() !== ''
const bool: Check = (v) => typeof v === 'boolean'
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const count: Check = (v) => Number.isSafeInteger(v) && (v as number) >= 0
const positive: Check = (v) => Number.isSafeInteger(v) && (v as number) > 0
const stamp: Check = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v))
const orNull = (check: Check): Check => (v) => v === null || check(v)
const optional = (check: Check): Check => (v) => v === undefined || check(v)
const listOf = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const shape = (fields: Record<string, Check>): Check => (v) =>
  isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]))

const plans: Check = (v) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every(shape({ from: isDayKey, dose: filled, times: (t) => listOf(isTime)(t) && (t as unknown[]).length > 0 })) &&
  v.every((p, i) => i === 0 || v[i - 1].from < p.from)

const CHECKS: Record<Exclude<keyof AppData, 'settings'>, { label: string; key: string; check: Check }> = {
  days: {
    label: 'Tageseinträge',
    key: 'date',
    check: shape({
      date: isDayKey,
      breathingRate: orNull(positive),
      symptomIds: listOf(str),
      answers: (v) => isObject(v) && Object.values(v).every((a) => a === 'yes' || a === 'no'),
      note: str,
      updatedAt: str,
    }),
  },
  symptoms: { label: 'Symptome', key: 'id', check: shape({ id: filled, name: filled, archived: bool, order: num }) },
  questions: { label: 'Fragen', key: 'id', check: shape({ id: filled, text: filled, archived: bool, order: num }) },
  medications: {
    label: 'Medikamente',
    key: 'id',
    check: shape({ id: filled, name: filled, start: isDayKey, end: orNull(isDayKey), plans, createdAt: str }),
  },
  doseEvents: {
    label: 'Gaben',
    key: 'id',
    check: shape({
      id: filled, medicationId: filled, medicationName: str, dose: str, date: isDayKey, time: isTime,
      type: (v) => v === 'given' || v === 'reverted', seq: count, recordedAt: stamp,
      recordedBy: optional(str), cancels: optional((v) => listOf(str)(v)),
    }),
  },
  appointments: {
    label: 'Termine',
    key: 'id',
    check: shape({
      id: filled, title: filled, date: isDayKey, time: orNull(isTime), place: str, note: str,
      alarmMinutes: count, createdAt: str,
    }),
  },
}

const checkSettings = shape({ dogName: str, warnValue: orNull(positive) })

/** Prüft die Datei vollständig, bevor irgendetwas gespeichert wird. */
export function parseBackup(text: string): AppData {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('Diese Datei ist kein gültiges Backup (kein lesbares JSON).')
  }
  if (isObject(file) && file.app === 'bplog') {
    throw new Error('Dieses Backup stammt aus der ursprünglichen App bplog und enthält keine passenden Daten.')
  }
  if (!isObject(file) || file.app !== APP_ID || !isObject(file.data)) {
    throw new Error('Diese Datei ist kein Backup des Gesundheitskalenders.')
  }
  if (file.version !== 1) {
    throw new Error('Dieses Backup stammt aus einer anderen Version der App und kann nicht gelesen werden.')
  }
  const data = file.data
  for (const [name, { label, key, check }] of Object.entries(CHECKS)) {
    const list = data[name]
    if (!Array.isArray(list) || !list.every(check)) {
      throw new Error(`Das Backup ist beschädigt (${label}). Es wurde nichts geändert.`)
    }
    if (new Set(list.map((item) => item[key])).size !== list.length) {
      throw new Error(`Das Backup enthält doppelte Einträge (${label}). Es wurde nichts geändert.`)
    }
  }
  if (!checkSettings(data.settings)) {
    throw new Error('Das Backup ist beschädigt (Einstellungen). Es wurde nichts geändert.')
  }
  return data as unknown as AppData
}
