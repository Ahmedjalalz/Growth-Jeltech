/**
 * Ensures post-auth redirect targets stay on the same origin as a relative path.
 * Blocks protocol-relative URLs (`//evil.com`), backslashes, and full external URLs.
 */
export function sanitizeNextPath(rawNext: string | null | undefined): string {
  const value = rawNext?.trim() ?? ''
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/'
  }
  return value
}

/**
 * Translates common Supabase Auth error codes/messages into clear, user-facing guidance.
 */
export function formatAuthErrorMessage(raw: string): string {
  const msg = raw.trim()
  const lower = msg.toLowerCase()

  if (lower === 'auth_callback_failed') {
    return 'Your sign-in or confirmation link expired or failed to verify. Please sign in again.'
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Double-check your details or create an account.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address using the link in your inbox before signing in.'
  }
  if (lower.includes('unsupported provider') || lower.includes('provider is not enabled')) {
    return 'Google sign-in is not enabled on this Supabase project yet. Please use email and password.'
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In instead.'
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  return msg || 'Authentication failed. Please try again.'
}
