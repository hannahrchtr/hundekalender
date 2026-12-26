import type { DoseEvent } from './types'

export type DoseInput = Omit<DoseEvent, 'id' | 'seq' | 'recordedAt' | 'cancels'>

const inOrder = (a: DoseEvent, b: DoseEvent) => a.seq - b.seq || a.recordedAt.localeCompare(b.recordedAt)

/**
 * Alle "gegeben"-Einträge einer Gabe, die nicht zurückgenommen wurden.
 * Mehr als einer heißt: Zwei Handys haben abgehakt, ohne voneinander zu wissen.
 */
export function activeDoses(events: DoseEvent[]): DoseEvent[] {
  const reverts = events.filter((e) => e.type === 'reverted')
  const cancelled = (g: DoseEvent) =>
    // Ältere Einträge ohne `cancels` nehmen alles zurück, was davor lag.
    reverts.some((r) => (r.cancels ? r.cancels.includes(g.id) : r.seq > g.seq))
  return events.filter((e) => e.type === 'given' && !cancelled(e)).sort(inOrder)
}

/** Nächster Protokolleintrag, oder null, wenn der gewünschte Zustand schon besteht (z. B. Doppeltipp). */
export function nextDoseEvent(previous: DoseEvent[], input: DoseInput, id: string, now: Date): DoseEvent | null {
  const active = activeDoses(previous)
  if ((active.length > 0) === (input.type === 'given')) return null
  return {
    ...input,
    id,
    seq: Math.max(0, ...previous.map((e) => e.seq)) + 1,
    recordedAt: now.toISOString(),
    // Nur zurücknehmen, was hier sichtbar war. Eine unbekannte zweite Gabe bleibt so bestehen.
    ...(input.type === 'reverted' ? { cancels: active.map((e) => e.id) } : {}),
  }
}
