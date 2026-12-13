import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { characterChatMiddleware } from './server/rust-chat.mjs'
import { ttsMiddleware } from './server/tts.mjs'
import { recollectionMiddleware } from './server/recollection.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiKey = env.DEEPSEEK_API_KEY
  const tts = () => ttsMiddleware({
    cloudApiKey: env.AIVIS_API_KEY,
    cloudModelUuid: env.AIVIS_MODEL_UUID,
    engineUrl: env.AIVIS_ENGINE_URL || undefined,
  })
  return {
    plugins: [react(), {
      name: 'character-chat',
      configureServer(server) {
        server.middlewares.use(characterChatMiddleware(apiKey))
        server.middlewares.use(recollectionMiddleware(apiKey))
        server.middlewares.use(tts())
      },
      configurePreviewServer(server) {
        server.middlewares.use(characterChatMiddleware(apiKey))
        server.middlewares.use(recollectionMiddleware(apiKey))
        server.middlewares.use(tts())
      },
    }],
    // three.js and the VRM loader are a separate chunk, loaded only for the 3D stage.
    build: { chunkSizeWarningLimit: 900 },
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
  }
})
