import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "/crt-portfolio/",
  test: {
    environment: "jsdom",
    globals: true,
    // Playwright owns e2e/; Vitest's default include would pick up *.spec.ts.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
})
