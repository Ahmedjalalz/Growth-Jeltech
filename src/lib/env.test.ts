import { afterEach, describe, expect, it } from 'vitest'
import { BRAND } from '../config/brand'
import { getPublicEnv, getServerEnv } from './env'

describe('BRAND config', () => {
  it('uses Amphibya as the centralized product name', () => {
    expect(BRAND.name).toBe('Amphibya')
    expect(BRAND.domain).toBe('amphibya.com')
  })
})

describe('env loader', () => {
  const originalEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it('provides safe defaults for local/mock development', () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    delete process.env.USE_MOCK_PROVIDERS
    delete process.env.GEMINI_MODEL
    delete process.env.META_GRAPH_VERSION

    const pub = getPublicEnv()
    const srv = getServerEnv()

    expect(pub.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000')
    expect(srv.USE_MOCK_PROVIDERS).toBe(true)
    expect(srv.GEMINI_MODEL).toBe('gemini-4-hydrogen')
    expect(srv.META_GRAPH_VERSION).toBe('v21.0')
  })

  it('rejects an invalid NEXT_PUBLIC_SUPABASE_URL', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'not-a-url'
    expect(() => getPublicEnv()).toThrow(/Invalid public environment configuration/)
  })

  it('rejects an invalid META_GRAPH_VERSION format', () => {
    process.env.META_GRAPH_VERSION = '21.0'
    expect(() => getServerEnv()).toThrow(/Invalid server environment configuration/)
  })
})
