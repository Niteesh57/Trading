import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const dirname = path.dirname(fileURLToPath(import.meta.url))

// A separately running assistant can serve development requests while the market API stays online.
// Prefer the primary as soon as it supports the same reports. Probe without sending account credentials.
function assistantDevProxy(primary, assistant) {
  let checkedAt = -Infinity
  let selection
  const supported = async origin => {
    try {
      const res = await fetch(new URL('/api/assistant/capabilities', origin), { signal: AbortSignal.timeout(900), redirect: 'error' })
      return res.ok && (await res.json()).stock_reports === true
    } catch { return false }
  }
  return {
    name: 'local-assistant-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, _res, next) => {
        if (!req.url?.startsWith('/api/assistant/')) return next()
        if (performance.now() - checkedAt > 5000) {
          checkedAt = performance.now()
          selection = Promise.all([supported(primary), supported(assistant)]).then(([main, alternate]) => !main && alternate)
        }
        if (await selection) req.url = '/_assistant_dev' + req.url
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const primary = env.VITE_BACKEND_URL || 'http://127.0.0.1:8000'
  const assistant = env.ASSISTANT_DEV_URL
  return {
    plugins: [react(), tailwindcss(), ...(assistant ? [assistantDevProxy(primary, assistant)] : [])],

    resolve: {
      alias: {
        '@': path.resolve(dirname, './src'),
      },
    },

    server: {
      port: parseInt(env.VITE_PORT || '5173', 10),
      proxy: {
        ...(assistant ? { '/_assistant_dev/api/assistant/': {
          target: assistant, changeOrigin: true, rewrite: url => url.slice('/_assistant_dev'.length),
        } } : {}),
        '/api': {
          target: primary,
          changeOrigin: true,
        },
      },
    },

    build: {
      target: 'esnext',
      assetsInlineLimit: 4096,
      cssCodeSplit: true,
      sourcemap: false,
      chunkSizeWarningLimit: 250,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
              return 'react-core'
            }
            // Radix primitives and lucide icons are left to automatic splitting so lazy
            // views only pull in the pieces they use.
            if (id.includes('lightweight-charts') || id.includes('fancy-canvas')) {
              return 'charts'
            }
          },
        },
      },
      minify: true,
    },

    css: {
      devSourcemap: false,
    },

    optimizeDeps: {
      include: ['react', 'react-dom', 'radix-ui', 'lightweight-charts', 'lucide-react', 'cmdk', 'sonner', '@tanstack/react-virtual'],
    },
  }
})
