import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { resolve } from 'node:path'

const isGhPages =
  process.env.VITE_TARGET === 'ghpages' ||
  (process.env.GITHUB_ACTIONS === 'true' && process.env.VITE_TARGET !== 'cloudflare')

const htmlInputs = {
  main: resolve(__dirname, 'index.html'),
  admin: resolve(__dirname, 'admin/index.html'),
  notFound: resolve(__dirname, '404.html'),
}

export default defineConfig({
  base: isGhPages ? '/windwings-website/' : '/',
  plugins: isGhPages ? [react()] : [react(), cloudflare()],
  ...(isGhPages
    ? {
        build: {
          rollupOptions: {
            input: htmlInputs,
          },
        },
      }
    : {
        environments: {
          client: {
            build: {
              rollupOptions: {
                input: htmlInputs,
              },
            },
          },
        },
      }),
})
