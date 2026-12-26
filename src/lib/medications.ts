import type { DayKey, DoseEvent, Medication, MedicationPlan } from './types'
import { addDays, maxKey, minKey } from './dates'
import { latestEvent } from './db'

export interface PlanSegment {
  from: DayKey
  to: DayKey | null // einschließlich; null = offen
  dose: string
  times: string[]
}

/** Zerlegt ein Medikament in Zeiträume mit gleichem Plan, begrenzt auf Start und Ende. */
export function planSegments(med: Medication): PlanSegment[] {
  const out: PlanSegment[] = []
  med.plans.forEach((plan, i) => {
    const next = med.plans[i + 1]
    // Der erste Plan gilt immer ab dem Start, auch wenn der Start vorverlegt wurde.
    const from = i === 0 ? med.start : maxKey(plan.from, med.start)
    const beforeNext = next ? addDays(next.from, -1) : null
    const to = beforeNext && med.end ? minKey(beforeNext, med.end) : (beforeNext ?? med.end)
    if (to === null || from <= to) out.push({ from, to, dose: plan.dose, times: plan.times })
  })
  return out
}

export function normalizeTimes(times: string[]): string[] {
  return [...new Set(times.filter(Boolean))].sort()
}

/** Neuer Plan ab `from`. Frühere Pläne bleiben erhalten, spätere werden ersetzt. */
export function changePlan(plans: MedicationPlan[], next: MedicationPlan): MedicationPlan[] {
  return [...plans.filter((p) => p.from < next.from), next]
}

export interface Dose {
  medicationId: string
  medicationName: string
  dose: string
  date: DayKey
  time: string
  given: boolean
  recordedAt: string | null
}

const slotKey = (medicationId: string, date: DayKey, time: string) => `${medicationId}|${date}|${time}`

export type DoseIndex = Map<DayKey, DoseEvent[]>

/** Letzter Stand je Gabe, nach Tag gruppiert. */
export function indexDoseEvents(events: DoseEvent[]): DoseIndex {
  const slots = new Map<string, DoseEvent[]>()
  for (const e of events) {
    const key = slotKey(e.medicationId, e.date, e.time)
    slots.set(key, [...(slots.get(key) ?? []), e])
  }
  const index: DoseIndex = new Map()
  for (const list of slots.values()) {
    const last = latestEvent(list)!
    index.set(last.date, [...(index.get(last.date) ?? []), last])
  }
  return index
}

/**
 * Alle Gaben eines Tages: die geplanten plus bereits abgehakte, die nach einer
 * Planänderung nicht mehr im Plan stehen. Abgehakte zeigen die Dosis von damals.
 */
export function dosesForDay(meds: Medication[], index: DoseIndex, date: DayKey): Dose[] {
  const recorded = new Map((index.get(date) ?? []).map((e) => [slotKey(e.medicationId, date, e.time), e]))
  const out: Dose[] = []
  for (const med of meds) {
    const seg = planSegments(med).find((s) => s.from <= date && (s.to === null || date <= s.to))
    for (const time of seg?.times ?? []) {
      const key = slotKey(med.id, date, time)
      const event = recorded.get(key)
      recorded.delete(key)
      const given = event?.type === 'given'
      out.push({
        medicationId: med.id,
        medicationName: given ? event.medicationName : med.name,
        dose: given ? event.dose : seg!.dose,
        date,
        time,
        given,
        recordedAt: given ? event.recordedAt : null,
      })
    }
  }
  for (const e of recorded.values()) {
    if (e.type !== 'given') continue
    out.push({
      medicationId: e.medicationId, medicationName: e.medicationName, dose: e.dose,
      date, time: e.time, given: true, recordedAt: e.recordedAt,
    })
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.medicationName.localeCompare(b.medicationName, 'de'))
}
