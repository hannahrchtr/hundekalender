import { defineConfig } from 'vitest/config'

// Tests des gemeinsamen Kalenders gegen den Firebase-Emulator, siehe "npm run test:sync".
process.env.TZ ??= 'Europe/Berlin'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.sync.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
  },
})
