import { useContext } from 'react'
import { AppDataContext, type AppDataValue } from './AppDataContext'

export function useAppData(): AppDataValue {
  const ctx = useContext(AppDataContext)
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider')
  return ctx
}
