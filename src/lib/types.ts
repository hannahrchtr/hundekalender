/** Lokaler Kalendertag im Format YYYY-MM-DD. */
export type DayKey = string

/** "Nicht beantwortet" ist kein Wert, sondern ein fehlender Schlüssel in `answers`. */
export type Answer = 'yes' | 'no'

export interface DayEntry {
  date: DayKey
  breathingRate: number | null
  symptomIds: string[]
  answers: Record<string, Answer>
  note: string
  updatedAt: string // ISO
}

export interface Symptom {
  id: string
  name: string
  archived: boolean
  order: number
}

export interface Question {
  id: string
  text: string
  archived: boolean
  order: number
}

export interface MedicationPlan {
  from: DayKey
  dose: string
  times: string[] // HH:MM, aufsteigend
}

export interface Medication {
  id: string
  name: string
  start: DayKey
  end: DayKey | null // einschließlich
  plans: MedicationPlan[] // aufsteigend nach `from`, mindestens einer
  createdAt: string // ISO
}

/** Protokolleintrag. Wird nur hinzugefügt, nie geändert. */
export interface DoseEvent {
  id: string
  medicationId: string
  medicationName: string
  dose: string
  date: DayKey
  time: string // geplante Uhrzeit
  type: 'given' | 'reverted'
  seq: number // laufende Nummer innerhalb derselben Gabe
  recordedAt: string // ISO
  recordedBy?: string // Name des Handys bzw. der Person, nur beim gemeinsamen Kalender
  cancels?: string[] // nur bei 'reverted': Ids der zurückgenommenen Einträge
}

export interface Appointment {
  id: string
  title: string
  date: DayKey
  time: string | null // null = ganztägig
  place: string
  note: string
  alarmMinutes: number // Vorlauf; nur mit Uhrzeit wirksam
  createdAt: string // ISO
}

export interface AppSettings {
  dogName: string
  warnValue: number | null
}

export interface AppData {
  days: DayEntry[]
  symptoms: Symptom[]
  questions: Question[]
  medications: Medication[]
  doseEvents: DoseEvent[]
  appointments: Appointment[]
  settings: AppSettings
}
