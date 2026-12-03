import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { characterChatMiddleware } from './server/rust-chat.mjs'

export default defineConfig(({ mode }) => {
  const apiKey = loadEnv(mode, process.cwd(), '').DEEPSEEK_API_KEY
  return {
    plugins: [react(), {
      name: 'character-chat',
      configureServer(server) { server.middlewares.use(characterChatMiddleware(apiKey)) },
      configurePreviewServer(server) { server.middlewares.use(characterChatMiddleware(apiKey)) },
    }],
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
  }
})
