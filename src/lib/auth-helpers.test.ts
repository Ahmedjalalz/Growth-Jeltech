import { describe, expect, it } from 'vitest'
import { formatAuthErrorMessage, sanitizeNextPath } from './auth-helpers'

describe('auth helpers', () => {
  it('allows only safe same-origin relative redirect paths', () => {
    expect(sanitizeNextPath('/')).toBe('/')
    expect(sanitizeNextPath('/onboarding?step=1')).toBe('/onboarding?step=1')
    expect(sanitizeNextPath(null)).toBe('/')
    expect(sanitizeNextPath('')).toBe('/')
    expect(sanitizeNextPath('//evil.com')).toBe('/')
    expect(sanitizeNextPath('https://evil.com/phish')).toBe('/')
    expect(sanitizeNextPath('/\\evil.com')).toBe('/')
  })

  it('formats common Supabase auth errors cleanly', () => {
    expect(formatAuthErrorMessage('auth_callback_failed')).toMatch(/expired or failed/i)
    expect(formatAuthErrorMessage('Invalid login credentials')).toMatch(/Incorrect email or password/i)
    expect(formatAuthErrorMessage('Email not confirmed')).toMatch(/confirm your email/i)
    expect(formatAuthErrorMessage('Unsupported provider: provider is not enabled')).toMatch(
      /Google sign-in is not enabled/i
    )
  })
})
