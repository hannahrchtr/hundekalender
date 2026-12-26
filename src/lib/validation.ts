export type ParsedNumber = { ok: true; value: number | null } | { ok: false; error: string }

/**
 * Leer ist erlaubt (= keine Angabe). Sonst nur ganze Zahlen über 0. Bewusst
 * keine Ober- oder Untergrenzen: Einordnen soll die Werte nicht die App.
 */
export function parsePositiveInt(input: string): ParsedNumber {
  const text = input.trim()
  if (text === '') return { ok: true, value: null }
  const value = Number(text)
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value <= 0) {
    return { ok: false, error: 'Bitte eine ganze Zahl größer als 0 eingeben.' }
  }
  return { ok: true, value }
}
