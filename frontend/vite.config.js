import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],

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
      // Target modern browsers — removes polyfill bloat
      target: 'esnext',
      // Inline assets smaller than 4 KB to avoid extra requests
      assetsInlineLimit: 4096,
      // Split CSS per chunk (only loads CSS for chunks in use)
      cssCodeSplit: true,
      // Source maps off in production = smaller output
      sourcemap: false,
      // Chunk size warning at 250 KB
      chunkSizeWarningLimit: 250,
      rollupOptions: {
        output: {
          // Manual chunk strategy: isolate the heaviest dependencies
          manualChunks(id) {
            // React core — always needed, keep tiny
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'react-core';
            }
            // MUI + Emotion — huge; load separately so React can render before them
            if (id.includes('@mui') || id.includes('@emotion')) {
              return 'mui';
            }
            // Framer Motion — heavy animation lib
            if (id.includes('framer-motion')) {
              return 'framer-motion';
            }
            // lightweight-charts — charting engine
            if (id.includes('lightweight-charts')) {
              return 'charts';
            }
            // Lucide icons — tree-shakeable but keep isolated
            if (id.includes('lucide-react')) {
              return 'icons';
            }
          },
        },
      },

      // Minification
      minify: true,
    },

    // CSS optimizer settings
    css: {
      devSourcemap: false,
    },

    // Optimize cold-start in dev mode by pre-bundling heavy deps
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        '@mui/material',
        '@emotion/react',
        '@emotion/styled',
        'framer-motion',
        'lightweight-charts',
        'lucide-react',
      ],
    },
  }
})
