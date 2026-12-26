import type { FirebaseOptions } from 'firebase/app'

/**
 * Verbindungsdaten des gemeinsamen Kalenders aus der Firebase-Konsole.
 * Sie sind nicht geheim. Den Zugriff regelt firestore.rules.
 * Steht hier null, bietet die App keinen Abgleich an.
 */
const projectConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyDm_Hk8zK5SUqXExrQeCkxfsYx2ges_mAU',
  authDomain: 'freddy-kalender.firebaseapp.com',
  projectId: 'freddy-kalender',
  appId: '1:1077888861528:web:6954529b742eb3fcee912d',
}

export const emulatorActive = import.meta.env.VITE_FIREBASE_EMULATOR === '1'

export const firebaseConfig: FirebaseOptions | null = emulatorActive
  ? { projectId: 'demo-hundekalender', apiKey: 'demo', authDomain: 'localhost' }
  : projectConfig
