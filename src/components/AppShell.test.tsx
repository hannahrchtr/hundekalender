import { describe, it, expect } from 'vitest'
import 'fake-indexeddb/auto'
import { screen } from '@testing-library/react'
import { renderScreen } from '../testUtils'

describe('AppShell', () => {
  it('zeigt die Navigation mit allen Zielen', async () => {
    renderScreen(<div>Inhalt</div>)
    expect(await screen.findByText('Inhalt')).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    for (const name of ['Kalender', 'Medikamente', 'Verlauf', 'Mehr']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
  })
})
