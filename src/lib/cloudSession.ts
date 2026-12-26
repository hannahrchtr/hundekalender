import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, signInWithEmailAndPassword,
  signOut, type Auth, type User,
} from 'firebase/auth'
import {
  clearIndexedDbPersistence, connectFirestoreEmulator, doc, getDocFromServer, initializeFirestore, persistentLocalCache,
  persistentMultipleTabManager, terminate, type Firestore,
} from 'firebase/firestore'
import { firebaseConfig, emulatorActive } from '../firebaseConfig'
import { describeCloudError } from './cloud'
import { UserError } from './errors'

let session: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null

function open() {
  if (session) return session
  if (!firebaseConfig) throw new UserError('Der gemeinsame Kalender ist noch nicht eingerichtet.')
  const app = initializeApp(firebaseConfig)
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  auth.languageCode = 'de'
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
  if (emulatorActive) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  session = { app, auth, db }
  return session
}

/** Bestehende Anmeldung. Funktioniert auch offline. */
export async function resume(): Promise<{ user: User; db: Firestore } | null> {
  const { auth, db } = open()
  await auth.authStateReady()
  return auth.currentUser ? { user: auth.currentUser, db } : null
}

const LOGIN_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
  'auth/user-not-found': 'E-Mail oder Passwort stimmt nicht.',
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/user-disabled': 'Dieser Zugang ist gesperrt.',
  'auth/too-many-requests': 'Zu viele Versuche. Warte ein paar Minuten.',
  'auth/network-request-failed': 'Keine Internetverbindung.',
}

export async function login(email: string, password: string): Promise<{ user: User; db: Firestore }> {
  const { auth, db } = open()
  let user: User
  try {
    user = (await signInWithEmailAndPassword(auth, email, password)).user
  } catch (err) {
    throw new UserError(LOGIN_ERRORS[(err as { code?: string }).code ?? ''] ?? 'Die Anmeldung ist fehlgeschlagen.')
  }
  try {
    if (!(await getDocFromServer(doc(db, 'mitglieder', user.uid))).exists()) {
      throw new UserError('Dieser Zugang ist noch nicht freigeschaltet. Er fehlt in der Mitgliederliste.')
    }
  } catch (err) {
    await signOut(auth)
    throw new UserError(describeCloudError(err))
  }
  return { user, db }
}

/** Meldet ab und entfernt die zwischengespeicherten gemeinsamen Daten von diesem Gerät. */
export async function logout(): Promise<void> {
  if (!session) return
  const { app, auth, db } = session
  session = null
  await signOut(auth).catch(() => {})
  await terminate(db).catch(() => {})
  await clearIndexedDbPersistence(db).catch(() => {}) // scheitert, wenn ein zweiter Tab offen ist
  await deleteApp(app).catch(() => {})
}
