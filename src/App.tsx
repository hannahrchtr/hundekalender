import { RouterProvider, createHashRouter } from 'react-router-dom'
import { ThemeModeProvider } from './theme/ThemeModeProvider'
import { AppDataProvider } from './store/AppDataContext'
import { AppShell } from './components/AppShell'
import { CalendarScreen } from './screens/CalendarScreen'
import { DayScreen } from './screens/DayScreen'
import { MedicationsScreen } from './screens/MedicationsScreen'
import { TrendsScreen } from './screens/TrendsScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ReportScreen } from './screens/ReportScreen'

const router = createHashRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <CalendarScreen /> },
      { path: '/tag/:datum', element: <DayScreen /> },
      { path: '/medikamente', element: <MedicationsScreen /> },
      { path: '/verlauf', element: <TrendsScreen /> },
      { path: '/mehr', element: <SettingsScreen /> },
      { path: '*', element: <CalendarScreen /> },
    ],
  },
  { path: '/bericht', element: <ReportScreen /> },
])

export default function App() {
  return (
    <ThemeModeProvider>
      <AppDataProvider>
        <RouterProvider router={router} />
      </AppDataProvider>
    </ThemeModeProvider>
  )
}
