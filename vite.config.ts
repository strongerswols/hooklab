import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Project site: https://strongerswols.github.io/hooklab/
  // Absolute asset paths (default '/') 404 here — the JS never loads
  // and the page stays blank. Base must match the repo subpath.
  base: '/hooklab/',
  plugins: [react()],
})
