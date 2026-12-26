import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import portableBuild from './scripts/portable-build.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), portableBuild()],
  base: "/crt-portfolio/",
  test: {
    environment: "jsdom",
    globals: true,
  },
})
