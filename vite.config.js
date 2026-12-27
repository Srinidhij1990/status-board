import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // host: true lets the browser on your laptop reach the dev server inside the container
  server: { host: true, port: 3000 },
})
