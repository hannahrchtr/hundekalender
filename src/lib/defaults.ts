import type { AppData, Question, Symptom } from './types'

/** Feste Id: Diese Frage steuert die Husten-Tage im Kalender. */
export const COUGH_QUESTION_ID = 'husten'

export const defaultSymptoms = (): Symptom[] =>
  ['Müdigkeit', 'Appetitlosigkeit', 'Erbrechen', 'Durchfall', 'Unruhe', 'Hecheln'].map((name, order) => ({
    id: `standard-${order + 1}`,
    name,
    archived: false,
    order,
  }))

export const defaultQuestions = (): Question[] => [
  { id: COUGH_QUESTION_ID, text: 'Gehustet?', archived: false, order: 0 },
]

export const emptyData = (): AppData => ({
  days: [],
  symptoms: defaultSymptoms(),
  questions: defaultQuestions(),
  medications: [],
  doseEvents: [],
  appointments: [],
  settings: { dogName: '', warnValue: null },
})
