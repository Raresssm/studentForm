import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin API calls in development; the NestJS API runs on port 4000.
    proxy: { '/api': 'http://localhost:4000' },
  },
})
