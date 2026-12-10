import dns from 'node:dns/promises'
import net from 'node:net'

export class SafeFetchError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_URL'
      | 'SSRF_BLOCKED'
      | 'TOO_MANY_REDIRECTS'
      | 'SIZE_LIMIT'
      | 'TIMEOUT'
      | 'NETWORK_ERROR',
    message: string
  ) {
    super(message)
    this.name = 'SafeFetchError'
  }
}

export interface LookupAddress {
  address: string
  family: number
}

export type LookupFn = (hostname: string) => Promise<LookupAddress[]>
export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

export interface SafeFetchOptions {
  maxBytes?: number
  timeoutMs?: number
  maxRedirects?: number
  userAgent?: string
  lookupFn?: LookupFn
  fetchFn?: FetchFn
}

export interface SafeFetchResult {
  finalUrl: string
  status: number
  contentType: string | null
  body: string
  byteSize: number
  durationMs: number
  redirectsFollowed: number
}

const DEFAULT_MAX_BYTES = 1_048_576 // 1 MB
const DEFAULT_TIMEOUT_MS = 8_000
const DEFAULT_MAX_REDIRECTS = 3
const DEFAULT_USER_AGENT = 'AmphibyaBot/1.0 (+https://amphibya.com)'

const defaultLookup: LookupFn = async (hostname: string) => {
  const results = await dns.lookup(hostname, { all: true, verbatim: true })
  return results.map((r) => ({ address: r.address, family: r.family }))
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const nums: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const n = Number(part)
    if (n < 0 || n > 255) return null
    nums.push(n)
  }
  return [nums[0], nums[1], nums[2], nums[3]]
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip)
  if (!octets) return true
  const [a, b, c] = octets

  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true // 169.254.0.0/16 (link-local / metadata)
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && c === 0) return true // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved + broadcast

  return false
}

function extractMappedIpv4FromIpv6(ip: string): string | null {
  const lower = ip.toLowerCase()
  const dottedMatch = lower.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/)
  if (dottedMatch) return dottedMatch[1]

  const hexMatch = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (hexMatch) {
    const hi = parseInt(hexMatch[1], 16)
    const lo = parseInt(hexMatch[2], 16)
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`
  }

  return null
}

/**
 * Returns true if an IPv4 or IPv6 address is loopback, private, link-local,
 * CGNAT, multicast, or otherwise reserved for non-public use.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0]
  const ipVersion = net.isIP(ip)
  if (ipVersion === 4) {
    return isPrivateOrReservedIpv4(ip)
  }
  if (ipVersion === 6) {
    const lower = ip.toLowerCase()
    if (lower === '::' || lower === '::1') return true
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true // fc00::/7 ULA
    if (/^fe[89ab]/.test(lower)) return true // fe80::/10 link-local
    if (lower.startsWith('ff')) return true // ff00::/8 multicast
    if (lower.startsWith('100::')) return true // 100::/64 discard
    if (lower.startsWith('2001:db8:')) return true // documentation

    const mappedV4 = extractMappedIpv4FromIpv6(lower)
    if (mappedV4) {
      return isPrivateOrReservedIpv4(mappedV4)
    }
    return false
  }
  return true
}

/**
 * Validates that a URL is public HTTP(S), has no credentials, and uses standard web ports.
 */
export function validatePublicUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new SafeFetchError('INVALID_URL', `Invalid URL: ${rawUrl}`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SafeFetchError('INVALID_URL', `Unsupported protocol "${parsed.protocol}"`)
  }

  if (parsed.username || parsed.password) {
    throw new SafeFetchError('INVALID_URL', 'Credentials in URL are not allowed')
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new SafeFetchError('SSRF_BLOCKED', `Port ${parsed.port} is not permitted`)
  }

  const cleanHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!cleanHost || cleanHost === 'localhost' || cleanHost.endsWith('.localhost') || cleanHost.endsWith('.local')) {
    throw new SafeFetchError('SSRF_BLOCKED', `Blocked local hostname "${parsed.hostname}"`)
  }

  if (net.isIP(cleanHost) && isPrivateOrReservedIp(cleanHost)) {
    throw new SafeFetchError('SSRF_BLOCKED', `Blocked private/reserved IP "${cleanHost}"`)
  }

  return parsed
}

/**
 * Resolves a hostname and rejects if any resolved address is private or reserved.
 */
export async function assertSafeHost(hostname: string, lookupFn: LookupFn = defaultLookup): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (net.isIP(cleanHost)) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new SafeFetchError('SSRF_BLOCKED', `Blocked private/reserved IP "${cleanHost}"`)
    }
    return
  }

  let addresses: LookupAddress[]
  try {
    addresses = await lookupFn(cleanHost)
  } catch {
    throw new SafeFetchError('NETWORK_ERROR', `DNS lookup failed for "${cleanHost}"`)
  }

  if (addresses.length === 0) {
    throw new SafeFetchError('NETWORK_ERROR', `No DNS records found for "${cleanHost}"`)
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new SafeFetchError('SSRF_BLOCKED', `Host "${cleanHost}" resolved to private/reserved IP`)
    }
  }
}

async function readBodyWithLimit(response: Response, maxBytes: number): Promise<{ body: string; byteSize: number }> {
  if (!response.body) {
    const text = await response.text()
    const byteSize = Buffer.byteLength(text, 'utf8')
    if (byteSize > maxBytes) {
      throw new SafeFetchError('SIZE_LIMIT', `Response exceeded ${maxBytes} bytes`)
    }
    return { body: text, byteSize }
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {})
          throw new SafeFetchError('SIZE_LIMIT', `Response exceeded ${maxBytes} bytes`)
        }
        chunks.push(value)
      }
    }
  } finally {
    reader.releaseLock()
  }

  const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)))
  return {
    body: combined.toString('utf8'),
    byteSize: totalBytes,
  }
}

/**
 * Fetches a public URL with SSRF protection, manual redirect validation,
 * timeout enforcement, and streaming byte-size limits.
 */
export async function safeFetch(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT
  const lookupFn = options.lookupFn ?? defaultLookup
  const fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init))

  const started = Date.now()
  let currentUrl = rawUrl
  let redirectsFollowed = 0

  while (true) {
    const parsed = validatePublicUrl(currentUrl)
    await assertSafeHost(parsed.hostname, lookupFn)

    let response: Response
    try {
      response = await fetchFn(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'user-agent': userAgent,
          accept: 'text/html,text/plain;q=0.9,*/*;q=0.8',
        },
      })
    } catch (err) {
      if (err instanceof SafeFetchError) throw err
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new SafeFetchError('TIMEOUT', `Request timed out after ${timeoutMs}ms`)
      }
      const message = err instanceof Error ? err.message : 'Fetch failed'
      throw new SafeFetchError('NETWORK_ERROR', message)
    }

    const isRedirect = response.status >= 300 && response.status < 400
    const location = response.headers.get('location')
    if (isRedirect && location) {
      if (redirectsFollowed >= maxRedirects) {
        throw new SafeFetchError('TOO_MANY_REDIRECTS', `Exceeded max ${maxRedirects} redirects`)
      }
      redirectsFollowed += 1
      currentUrl = new URL(location, parsed).toString()
      continue
    }

    const { body, byteSize } = await readBodyWithLimit(response, maxBytes)
    return {
      finalUrl: parsed.toString(),
      status: response.status,
      contentType: response.headers.get('content-type'),
      body,
      byteSize,
      durationMs: Date.now() - started,
      redirectsFollowed,
    }
  }
}
