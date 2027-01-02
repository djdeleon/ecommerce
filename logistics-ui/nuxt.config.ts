export default defineNuxtConfig({
  modules: [
    '@nuxt/ui',
    '@nuxt/test-utils/module',
  ],
  css: [
    '~/assets/css/main.css',
    'maplibre-gl/dist/maplibre-gl.css'
  ],
  build: {
    transpile: ['maplibre-gl']
  },
  compatibilityDate: '2026-10-26',
  devtools: { enabled: true },

  ssr: false,

  runtimeConfig: {
    public: {
      logisticsApi: process.env.NUXT_PUBLIC_LOGISTICS_API || 'http://localhost:8001'
    }
  },

  vite: {
    optimizeDeps: {
      include: ['@vue/devtools-core', 'maplibre-gl']
    },
    server: {
      watch: {
        usePolling: true,
      },
      hmr: {
        protocol: 'ws',
        host: 'localhost',
        // Make sure port 3001 is correctly exposed on your docker-compose matching your container settings!
        port: 3001,
      },
    },
  },

  watchers: {
    chokidar: {
      ignored: ['**/node_modules/**', '**/.nuxt/**', '**/.git/**']
    }
  }
})
