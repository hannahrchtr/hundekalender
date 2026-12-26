import { Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material'
import type { AppData } from '../lib/types'
import { countAnswers, inRange, type Range } from '../lib/stats'

/** Fragen, die sichtbar sind oder im Zeitraum beantwortet wurden. */
export function relevantQuestions(data: AppData, range: Range) {
  const days = inRange(data.days, range)
  return data.questions.filter((q) => !q.archived || days.some((d) => d.answers[q.id]))
}

export function AnswerSummary({ data, range }: { data: AppData; range: Range }) {
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Frage</TableCell>
          <TableCell align="right">Ja</TableCell>
          <TableCell align="right">Nein</TableCell>
          <TableCell align="right">Nicht beantwortet</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {relevantQuestions(data, range).map((q) => {
          const c = countAnswers(q.id, data.days, range)
          return (
            <TableRow key={q.id}>
              <TableCell component="th" scope="row">{q.text}</TableCell>
              <TableCell align="right">{c.yes}</TableCell>
              <TableCell align="right">{c.no}</TableCell>
              <TableCell align="right">{c.unanswered}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
