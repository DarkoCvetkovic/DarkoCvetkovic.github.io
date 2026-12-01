// Only the server imports this module. Never expose mail credentials in a Vite variable.
export interface ContactEnvironment {
  CONTACT_EMAIL_ACCOUNT_ID?: string
  CONTACT_EMAIL_API_TOKEN?: string
  CONTACT_TURNSTILE_SECRET?: string
  CONTACT_TURNSTILE_SITE_KEY?: string
  CONTACT_FROM?: string
  CONTACT_ORIGIN?: string
}
const recipient = 'darkocvetkovicwb22@gmail.com'
const topics = ['QA opportunity', 'Collaboration', 'Project question', 'Other']
const reply = (status: number, ok = false) => Response.json({ ok }, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })

async function handleContact(request: Request, env: ContactEnvironment): Promise<Response> {
  const origin = new URL(request.url).origin
  const allowedOrigins = env.CONTACT_ORIGIN ? [env.CONTACT_ORIGIN] : []
  const configured = !!(env.CONTACT_ORIGIN && env.CONTACT_FROM && env.CONTACT_EMAIL_ACCOUNT_ID && env.CONTACT_EMAIL_API_TOKEN && env.CONTACT_TURNSTILE_SECRET && env.CONTACT_TURNSTILE_SITE_KEY)
  if (request.method === 'GET') return Response.json({ enabled: configured, siteKey: configured ? env.CONTACT_TURNSTILE_SITE_KEY : null }, { headers: { 'Cache-Control': 'no-store' } })
  if (request.method !== 'POST') return reply(405)
  if (request.headers.get('Origin') !== origin || !allowedOrigins.includes(origin)) return reply(403)
  if (!configured) return reply(503)
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415)
  // Bound the stream itself; Content-Length is not reliable for chunked requests.
  let size = 0
  const chunks: Uint8Array[] = []
  const reader = request.body?.getReader()
  if (!reader) return reply(400)
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 24_000) { await reader.cancel(); return reply(413) }
      chunks.push(value)
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    let data: unknown
    try { data = JSON.parse(new TextDecoder().decode(bytes)) } catch { return reply(400) }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return reply(400)
    const input = data as Record<string, unknown>
    if (!['firstName', 'lastName', 'email', 'topic', 'message', 'website', 'token'].every(key => typeof input[key] === 'string')) return reply(400)
    const firstName = (input.firstName as string).trim()
    const lastName = (input.lastName as string).trim()
    const email = (input.email as string).trim()
    const topic = input.topic as string
    const message = (input.message as string).trim()
    const token = input.token as string
    if ((input.website as string).trim()) return reply(400)
    // eslint-disable-next-line no-control-regex -- Reject control characters in mail header-related fields.
    if (!firstName || firstName.length > 80 || lastName.length > 80 || /[\r\n\x00-\x1f]/.test(firstName + lastName)) return reply(400)
    if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return reply(400)
    if (!topics.includes(topic) || message.length < 1 || message.length > 5000 || token.length < 1 || token.length > 2048) return reply(400)
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ secret: env.CONTACT_TURNSTILE_SECRET, response: token }),
    })
    if (!verification.ok) return reply(502)
    const check = await verification.json() as { success?: boolean; hostname?: string; action?: string }
    if (!check.success || check.hostname !== new URL(origin).hostname || check.action !== 'contact') return reply(403)
    // Each submission starts a new conversation, even for the same sender/category.
    const reference = crypto.randomUUID()
    const sent = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CONTACT_EMAIL_ACCOUNT_ID!)}/email/sending/send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.CONTACT_EMAIL_API_TOKEN}` },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ from: env.CONTACT_FROM, to: recipient,
        subject: `Darko portfolio · ${topic} · ${reference}`, reply_to: email,
        text: `Reference: ${reference}\nFrom: ${firstName} ${lastName}\nReply email: ${email}\nTopic: ${topic}\n\n${message}` }),
    })
    if (!sent.ok) return reply(502)
    const result = await sent.json() as { success?: boolean; result?: { delivered?: string[]; queued?: string[] } }
    if (!result.success || ![...(result.result?.delivered || []), ...(result.result?.queued || [])].includes(recipient)) return reply(502)
    return reply(200, true)
  } catch { return reply(502) }
}

export const onRequest = (ctx: {request: Request; env: ContactEnvironment}) => handleContact(ctx.request, ctx.env)
