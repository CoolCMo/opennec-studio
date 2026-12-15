import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
    plugins: () => [
      {
        name: 'worker-loader',
        transform(code, id) {
          if (id.endsWith('.ts') && id.includes('workers')) {
            return { code, map: null };
          }
        },
      },
    ],
  },
  optimizeDeps: {
    exclude: ['@react-three/fiber', '@react-three/drei', 'three'],
    include: ['use-sync-external-store'],
  },
  resolve: {
    alias: {
      'use-sync-external-store/shim/with-selector.js': 'use-sync-external-store/shim/with-selector.mjs',
      'use-sync-external-store/shim': 'use-sync-external-store/shim/index.mjs',
    },
  },
})