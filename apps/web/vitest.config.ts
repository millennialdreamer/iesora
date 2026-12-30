import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  resolve: { alias: [{ find: /^react-native$/, replacement: 'react-native-web' }] },
  test: { environment: 'jsdom', testTimeout: 20000 },
})
