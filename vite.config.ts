import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The time this version was built, shown in the menu so you can tell if your phone has the latest one.
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
})
