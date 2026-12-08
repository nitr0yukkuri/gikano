import { ttsMiddleware } from '../server/tts.mjs'

export const config = { api: { bodyParser: false } }

export default function handler(req, res) {
  return ttsMiddleware({
    cloudApiKey: process.env.AIVIS_API_KEY,
    cloudModelUuid: process.env.AIVIS_MODEL_UUID,
    deployment: 'vercel',
  })(req, res, () => { res.writeHead(404).end() })
}
