import { describe, expect, it } from 'vitest'
import {
  isPrivateOrReservedIp,
  safeFetch,
  SafeFetchError,
  validatePublicUrl,
  type LookupFn,
} from '../../../lib/net/safe-fetch'

const publicLookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }]

describe('SSRF protection (safe-fetch)', () => {
  it('detects private, loopback, link-local, and reserved IPs', () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true)
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true)
    expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true)
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true)
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true)
    expect(isPrivateOrReservedIp('100.64.0.1')).toBe(true)
    expect(isPrivateOrReservedIp('0.0.0.0')).toBe(true)
    expect(isPrivateOrReservedIp('::1')).toBe(true)
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true)
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true)
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true)
    expect(isPrivateOrReservedIp('::ffff:7f00:1')).toBe(true)

    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false)
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false)
    expect(isPrivateOrReservedIp('2606:2800:220:1:248:1893:25c8:1946')).toBe(false)
  })

  it('rejects non-http protocols, credentials, localhost, and non-standard ports', () => {
    expect(() => validatePublicUrl('file:///etc/passwd')).toThrow(SafeFetchError)
    expect(() => validatePublicUrl('https://user:pass@example.com')).toThrow(SafeFetchError)
    expect(() => validatePublicUrl('http://localhost/admin')).toThrow(SafeFetchError)
    expect(() => validatePublicUrl('http://127.0.0.1/')).toThrow(SafeFetchError)
    expect(() => validatePublicUrl('https://example.com:8443/')).toThrow(SafeFetchError)
    expect(validatePublicUrl('https://example.com/about').hostname).toBe('example.com')
  })

  it('blocks hostnames that resolve to private IPs', async () => {
    const privateLookup: LookupFn = async () => [{ address: '10.1.2.3', family: 4 }]
    await expect(
      safeFetch('https://internal.example.com/', {
        lookupFn: privateLookup,
        fetchFn: async () => new Response('ok'),
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' })
  })

  it('blocks redirects to private IPs and enforces maxRedirects', async () => {
    let calls = 0
    await expect(
      safeFetch('https://example.com/', {
        lookupFn: publicLookup,
        fetchFn: async () => {
          calls += 1
          return new Response(null, {
            status: 302,
            headers: { location: 'http://169.254.169.254/latest/meta-data/' },
          })
        },
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' })
    expect(calls).toBe(1)

    await expect(
      safeFetch('https://example.com/', {
        maxRedirects: 2,
        lookupFn: publicLookup,
        fetchFn: async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'https://example.com/next' },
          }),
      })
    ).rejects.toMatchObject({ code: 'TOO_MANY_REDIRECTS' })
  })

  it('enforces response byte size limits and timeouts', async () => {
    await expect(
      safeFetch('https://example.com/big', {
        maxBytes: 10,
        lookupFn: publicLookup,
        fetchFn: async () => new Response('0123456789ABCDEF', { status: 200 }),
      })
    ).rejects.toMatchObject({ code: 'SIZE_LIMIT' })

    await expect(
      safeFetch('https://example.com/slow', {
        timeoutMs: 100,
        lookupFn: publicLookup,
        fetchFn: async () => {
          const err = new Error('timed out')
          err.name = 'TimeoutError'
          throw err
        },
      })
    ).rejects.toMatchObject({ code: 'TIMEOUT' })
  })

  it('fetches valid public URLs and returns body and metadata', async () => {
    const res = await safeFetch('https://example.com/', {
      lookupFn: publicLookup,
      fetchFn: async () =>
        new Response('<html><title>Hi</title></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
    })

    expect(res.status).toBe(200)
    expect(res.finalUrl).toBe('https://example.com/')
    expect(res.body).toContain('<title>Hi</title>')
    expect(res.byteSize).toBeGreaterThan(0)
  })
})
