import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],

    resolve: {
      alias: {
        '@': path.resolve(dirname, './src'),
      },
    },

    server: {
      port: parseInt(env.VITE_PORT || '5173', 10),
      proxy: {
        '/api': {
          target: env.VITE_BACKEND_URL || 'http://127.0.0.1:8000',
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
