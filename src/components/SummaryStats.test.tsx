import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SummaryStats } from './SummaryStats'

describe('SummaryStats', () => {
  it('zeigt die Werte ohne Einordnung', () => {
    render(<SummaryStats summary={{ count: 2, avg: 22.5, min: 20, max: 25 }} />)
    for (const text of ['22,5', '20', '25', '2']) expect(screen.getByText(text)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/normal|erhöht|kritisch/i)
  })
})
