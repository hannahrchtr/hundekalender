import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppDataProvider } from './store/AppDataContext'
import { AppShell } from './components/AppShell'

/** Rendert einen Screen mit Store und Navigation, wie er in der App erscheint. */
export function renderScreen(ui: React.ReactElement, options: { path?: string; route?: string } = {}) {
  const path = options.path ?? '/'
  const route = options.route ?? path
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AppDataProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path={path} element={ui} />
            <Route path="*" element={<div>andere Seite</div>} />
          </Route>
        </Routes>
      </AppDataProvider>
    </MemoryRouter>,
  )
}
