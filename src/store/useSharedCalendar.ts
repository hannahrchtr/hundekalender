import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as local from '../lib/db'
import type { CloudCalendar, CloudState, CloudStatus } from '../lib/cloud'
import { toKey } from '../lib/dates'
import type { AppData } from '../lib/types'
import { firebaseConfig } from '../firebaseConfig'

/** Ergebnis der Anmeldung: Was müsste von diesem Handy noch in den gemeinsamen Kalender? */
export interface Comparison {
  blank: boolean
  missing: number
}

export type SyncPhase =
  | 'starting'
  | 'local' // ohne gemeinsamen Kalender
  | 'login' // gemeinsamer Kalender eingerichtet, Anmeldung aber abgelaufen
  | 'active'

export interface SyncValue {
  available: boolean
  phase: SyncPhase
  status: CloudStatus
  message: string | null
  unsynced: boolean
  email: string | null
  deviceName: string
  setDeviceName: (name: string) => void
  /** Meldet an und vergleicht. Übernommen wird erst mit `connect`. */
  prepare: (email: string, password: string) => Promise<Comparison>
  connect: (fill: boolean) => Promise<void>
  cancel: () => Promise<void>
  logout: () => Promise<void>
  retry: () => void
}

interface Handlers {
  onData: (data: AppData) => void
  /** Andere Datenquelle: Eingabefelder neu beginnen. */
  onSwitch: () => void
  onLoadFailed: () => void
  onRejected: (message: string) => void
}

const SHARED = 'sharedCalendar'
const DEVICE = 'deviceName'

/** Verwaltet, ob die App mit den Daten dieses Handys oder mit dem gemeinsamen Kalender arbeitet. */
export function useSharedCalendar(handlers: Handlers) {
  const calendar = useRef<CloudCalendar | null>(null)
  const prepared = useRef<{ calendar: CloudCalendar; email: string | null } | null>(null)
  const latest = useRef(handlers)
  const name = useRef('')
  const [phase, setPhase] = useState<SyncPhase>('starting')
  const [state, setState] = useState<Omit<CloudState, 'data'> | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  const [deviceName, setName] = useState('')

  useEffect(() => { latest.current = handlers })

  const create = useCallback(async (db: ConstructorParameters<typeof CloudCalendar>[0]) => {
    const { CloudCalendar: Calendar } = await import('../lib/cloud')
    const created: CloudCalendar = new Calendar(db, {
      today: toKey(new Date()),
      recordedBy: () => name.current,
      onChange: ({ data, ...rest }) => {
        if (calendar.current !== created) return
        setState(rest)
        latest.current.onData(local.sortData(data))
      },
      onRejected: (message) => latest.current.onRejected(message),
    })
    return created
  }, [])

  const attach = useCallback(async (next: CloudCalendar, address: string | null) => {
    calendar.current = next
    setEmail(address)
    setPhase('active')
    latest.current.onSwitch()
    await next.start()
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        name.current = await local.getSetting(DEVICE, '')
        const shared = firebaseConfig !== null && (await local.getSetting(SHARED, false))
        if (!shared) {
          const data = await local.loadAll()
          if (cancelled) return
          latest.current.onData(data)
          setPhase('local')
        } else {
          const found = await (await import('../lib/cloudSession')).resume()
          const next = found && (await create(found.db))
          if (cancelled) return
          if (found && next) await attach(next, found.user.email)
          else setPhase('login')
        }
        if (!cancelled) setName(name.current)
      } catch {
        if (!cancelled) latest.current.onLoadFailed()
      }
    })()
    return () => {
      cancelled = true
      calendar.current?.stop()
      calendar.current = null
    }
  }, [attach, create])

  // Eingaben sofort übertragen, wenn die App in den Hintergrund geht, und
  // abgebrochene Verbindungen beim Zurückkehren neu aufbauen.
  useEffect(() => {
    const flush = () => calendar.current?.flush()
    const retry = () => calendar.current?.retry()
    const visibility = () => (document.visibilityState === 'hidden' ? flush() : retry())
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', flush)
    window.addEventListener('online', retry)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('online', retry)
    }
  }, [])

  const actions = useMemo(() => {
    const cancel = async () => {
      prepared.current = null
      await (await import('../lib/cloudSession')).logout()
    }
    return {
      cancel,
      setDeviceName: (next: string) => {
        name.current = next
        setName(next)
        void local.setSetting(DEVICE, next).catch(() => {})
      },
      prepare: async (address: string, password: string): Promise<Comparison> => {
        const [session, cloud] = await Promise.all([import('../lib/cloudSession'), import('../lib/cloud')])
        const { user, db } = await session.login(address, password)
        try {
          const next = await create(db)
          const remote = await next.fetch()
          prepared.current = { calendar: next, email: user.email }
          // Nach abgelaufener Anmeldung wurde schon einmal verglichen.
          if (await local.getSetting(SHARED, false)) return { blank: cloud.isBlank(remote), missing: 0 }
          return { blank: cloud.isBlank(remote), missing: cloud.countMissing(await local.loadAll(), remote) }
        } catch (err) {
          await cancel()
          throw err
        }
      },
      connect: async (fill: boolean) => {
        const ready = prepared.current
        if (!ready) return
        if (fill) await ready.calendar.mergeAll(await local.loadAll())
        await local.setSetting(SHARED, true)
        prepared.current = null
        await attach(ready.calendar, ready.email)
      },
      logout: async () => {
        calendar.current?.stop()
        calendar.current = null
        await local.setSetting(SHARED, false)
        await (await import('../lib/cloudSession')).logout()
        const data = await local.loadAll()
        setState(null)
        setEmail(null)
        setPhase('local')
        latest.current.onData(data)
        latest.current.onSwitch()
      },
      retry: () => calendar.current?.retry(),
    }
  }, [attach, create])

  const sync = useMemo<SyncValue>(() => ({
    available: firebaseConfig !== null,
    phase,
    status: state?.status ?? 'connecting',
    message: state?.message ?? null,
    unsynced: state?.unsynced ?? false,
    email,
    deviceName,
    ...actions,
  }), [phase, state, email, deviceName, actions])

  return { sync, calendar, ready: phase === 'local' || (phase === 'active' && state?.ready === true) }
}
