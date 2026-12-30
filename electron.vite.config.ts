import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

const rootDir = dirname(fileURLToPath(import.meta.url))
const shared = resolve(rootDir, 'src/shared')

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ['rss-parser'] })],
    resolve: {
      preserveSymlinks: true,
      alias: { '@shared': shared }
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve(rootDir, 'src/main/index.ts'),
          'feed-fetcher.worker': resolve(rootDir, 'src/main/workers/feed-fetcher.worker.ts'),
          'content-extractor.worker': resolve(
            rootDir,
            'src/main/workers/content-extractor.worker.ts'
          )
        },
        output: {
          entryFileNames: '[name].js'
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    root: resolve(rootDir, 'src/renderer'),
    resolve: {
      preserveSymlinks: true,
      alias: {
        '@renderer': resolve(rootDir, 'src/renderer/src'),
        '@shared': shared
      }
    },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(rootDir, 'src/renderer/index.html'),
          notifier: resolve(rootDir, 'src/renderer/notifier/index.html'),
          tray: resolve(rootDir, 'src/renderer/tray/index.html'),
          trayPinTip: resolve(rootDir, 'src/renderer/tray-pin/index.html')
        }
      }
    }
  }
})
