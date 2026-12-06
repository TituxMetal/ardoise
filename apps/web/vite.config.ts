import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'
import { aliases } from './aliases.plugin'
import { startApi } from './StartApi.plugin'

// The API the plugin boots and the proxy forwards `/api` to move together; the
// end-to-end suite moves both off :3000 so it never shares an API with `vp dev`.
const apiPort = process.env.API_PORT ?? '3000'

export default defineConfig({
  plugins: [react(), tailwindcss(), startApi(apiPort), aliases()],
  server: {
    port: 1337,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://localhost:${apiPort}`,
        changeOrigin: true,
        rewrite: path => path.replace(/^\/api/, '')
      }
    }
  }
})
