import { characterChatMiddleware } from '../server/rust-chat.mjs'

// The shared middleware enforces its own request-body limit on the raw stream.
export const config = { api: { bodyParser: false } }

export default function handler(req, res) {
  return characterChatMiddleware(process.env.DEEPSEEK_API_KEY, fetch, { deployment: 'vercel' })(req, res, () => {
    res.writeHead(404).end()
  })
}
