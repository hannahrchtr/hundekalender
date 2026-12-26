import type { Appointment, DayKey, Medication } from './types'
import { addDays, maxKey } from './dates'
import { planSegments } from './medications'

export interface IcsInput {
  appointments: Appointment[]
  medications: Medication[]
  dogName: string
  now: Date
  today: DayKey
}

const ALL_DAY_ALARM = 'PT9H' // 9 Uhr am Tag selbst

const escapeText = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')

/** RFC 5545: höchstens 75 Oktette pro Zeile, ohne ein UTF-8-Zeichen zu zerteilen. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  let out = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > 75) {
      out += '\r\n '
      size = 1 // das Leerzeichen zählt mit
    }
    out += char
    size += bytes
  }
  return out
}

const icsDate = (key: DayKey) => key.replace(/-/g, '')
// Ohne "Z" und ohne TZID: Ortszeit. So bleibt 8 Uhr auch nach der Zeitumstellung 8 Uhr.
const icsLocal = (key: DayKey, time: string) => `${icsDate(key)}T${time.replace(':', '')}00`
const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

const alarm = (trigger: string, text: string) => [
  'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text}`, `TRIGGER:${trigger}`, 'END:VALARM',
]

export const upcomingAppointments = (list: Appointment[], today: DayKey) => list.filter((a) => a.date >= today)

export const activeSegments = (med: Medication, today: DayKey) =>
  planSegments(med).filter((s) => s.to === null || s.to >= today)

/** Termine ab heute sowie laufende und künftige Medikamente. */
export function buildIcs({ appointments, medications, dogName, now, today }: IcsInput): string {
  const stamp = [
    `DTSTAMP:${icsUtc(now)}`,
    // Steigt mit jedem Export, damit ein erneuter Import als neuere Fassung gilt.
    `SEQUENCE:${Math.floor(now.getTime() / 60000)}`,
  ]
  const prefix = dogName.trim() ? `${dogName.trim()}: ` : ''
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gesundheitskalender//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`${prefix}Gesundheitskalender`)}`,
  ]

  for (const a of upcomingAppointments(appointments, today)) {
    const title = escapeText(prefix + a.title)
    lines.push(
      'BEGIN:VEVENT', `UID:termin-${a.id}@gesundheitskalender`, ...stamp,
      ...(a.time
        ? [`DTSTART:${icsLocal(a.date, a.time)}`, 'DURATION:PT30M']
        : [`DTSTART;VALUE=DATE:${icsDate(a.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(a.date, 1))}`]),
      `SUMMARY:${title}`,
      ...(a.place ? [`LOCATION:${escapeText(a.place)}`] : []),
      ...(a.note ? [`DESCRIPTION:${escapeText(a.note)}`] : []),
      ...alarm(a.time ? `-PT${a.alarmMinutes}M` : ALL_DAY_ALARM, title),
      'END:VEVENT',
    )
  }

  for (const med of medications) {
    for (const seg of activeSegments(med, today)) {
      const title = escapeText(`${prefix}${med.name}, ${seg.dose}`)
      for (const time of seg.times) {
        lines.push(
          'BEGIN:VEVENT',
          `UID:medikament-${med.id}-${icsDate(seg.from)}-${time.replace(':', '')}@gesundheitskalender`,
          ...stamp,
          `DTSTART:${icsLocal(maxKey(seg.from, today), time)}`,
          'DURATION:PT5M',
          `RRULE:FREQ=DAILY${seg.to ? `;UNTIL=${icsLocal(seg.to, time)}` : ''}`,
          `SUMMARY:${title}`,
          'TRANSP:TRANSPARENT',
          ...alarm('PT0S', title),
          'END:VEVENT',
        )
      }
    }
  }

  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
