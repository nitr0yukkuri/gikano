// Shared checks for the app's own API routes. Same-origin only: this is not authentication.
export function isSameOrigin(req, deployment) {
  const origin = req.headers.origin
  const host = req.headers.host?.toLowerCase()
  if (typeof host !== 'string') return false
  if (deployment === 'vercel') {
    return /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/.test(host) && origin === `https://${host}`
  }
  return /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host) && origin === `http://${host}`
}

export function isJsonRequest(req) {
  return /^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')
}

/** Reads a JSON body up to `limit` bytes. Returns { tooLarge } or { invalid } instead of throwing. */
export async function readJsonBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size > limit) return { tooLarge: true }
    chunks.push(bytes)
  }
  try { return { value: JSON.parse(Buffer.concat(chunks).toString('utf8')) } } catch { return { invalid: true } }
}
