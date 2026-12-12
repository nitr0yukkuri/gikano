import { recollectionMiddleware } from '../server/recollection.mjs'

export const config = { api: { bodyParser: false } }

export default function handler(req, res) {
  return recollectionMiddleware(process.env.DEEPSEEK_API_KEY, fetch, { deployment: 'vercel' })(req, res, () => {
    res.writeHead(404).end()
  })
}
