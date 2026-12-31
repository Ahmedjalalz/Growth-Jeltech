'use client'

import React, { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Compass, Mail, Lock, ArrowRight, AlertCircle } from 'lucide-react'
import { BRAND } from '../../config/brand'
import { formatAuthErrorMessage } from '../../lib/auth-helpers'
import { getPublicEnv } from '../../lib/env'
import { createBrowserSupabaseClient, isSupabaseConfigured } from '../../lib/supabase/client'

async function checkGoogleProviderEnabled(): Promise<boolean> {
  try {
    const env = getPublicEnv()
    if (!env.SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return false
    const res = await fetch(`${env.SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
    })
    if (!res.ok) return false
    const json = (await res.json().catch(() => null)) as {
      external?: { google?: boolean }
    } | null
    return Boolean(json?.external?.google)
  } catch {
    return false
  }
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const urlError = searchParams.get('error')

  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(() =>
    urlError ? formatAuthErrorMessage(urlError) : null
  )
  const [notice, setNotice] = useState<string | null>(null)
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)

  const configured = isSupabaseConfigured()

  useEffect(() => {
    if (!configured) return
    let cancelled = false

    const loadProviders = async () => {
      const enabled = await checkGoogleProviderEnabled()
      if (!cancelled) setGoogleEnabled(enabled)
    }
    void loadProviders()
    return () => {
      cancelled = true
    }
  }, [configured])

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)

    if (!configured) {
      setError('Supabase environment variables are not configured in .env.local.')
      return
    }

    setLoading(true)
    try {
      const supabase = createBrowserSupabaseClient()
      if (mode === 'signin') {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signInErr) throw signInErr

        if (data.user) {
          const { data: memberships } = await supabase
            .from('org_members')
            .select('org_id')
            .eq('user_id', data.user.id)
            .limit(1)

          router.push(memberships && memberships.length > 0 ? '/' : '/onboarding')
          router.refresh()
        }
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        })
        if (signUpErr) throw signUpErr

        if (data.session) {
          router.push('/onboarding')
          router.refresh()
        } else {
          setNotice('Check your inbox to confirm your email address, then sign in.')
        }
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Authentication failed'
      setError(formatAuthErrorMessage(rawMsg))
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setError(null)
    setNotice(null)
    if (!configured) {
      setError('Supabase environment variables are not configured in .env.local.')
      return
    }

    setLoading(true)
    try {
      // Prevent redirecting straight to Supabase's raw 400 JSON page when Google OAuth is off.
      const enabled = googleEnabled ?? (await checkGoogleProviderEnabled())
      setGoogleEnabled(enabled)
      if (!enabled) {
        setError(formatAuthErrorMessage('Unsupported provider: provider is not enabled'))
        setLoading(false)
        return
      }

      const supabase = createBrowserSupabaseClient()
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      })
      if (oauthErr) throw oauthErr
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Google sign-in failed'
      setError(formatAuthErrorMessage(rawMsg))
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md clean-card p-8 bg-white space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-900 flex items-center justify-center text-white">
            <Compass className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{BRAND.name}</h1>
            <p className="text-xs text-slate-500">{BRAND.tagline}</p>
          </div>
        </div>

        <div className="flex border-b border-slate-200 gap-6">
          <button
            type="button"
            onClick={() => {
              setMode('signin')
              setError(null)
              setNotice(null)
            }}
            className={`pb-2.5 text-xs font-semibold relative cursor-pointer ${
              mode === 'signin' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Sign In
            {mode === 'signin' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup')
              setError(null)
              setNotice(null)
            }}
            className={`pb-2.5 text-xs font-semibold relative cursor-pointer ${
              mode === 'signup' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Create Account
            {mode === 'signup' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs"
          >
            {notice}
          </div>
        )}

        <form onSubmit={handleEmailAuth} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="text-xs font-medium text-slate-700 block mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="text-xs font-medium text-slate-700 block mb-1"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <span>{loading ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="relative flex py-1 items-center">
          <div className="grow border-t border-slate-200" />
          <span className="shrink mx-3 text-[11px] text-slate-400 uppercase font-mono">or</span>
          <div className="grow border-t border-slate-200" />
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading || googleEnabled === false}
            className="w-full py-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-medium text-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Continue with Google
          </button>
          {googleEnabled === false && (
            <p className="text-[11px] text-slate-500 text-center">
              Google sign-in is not enabled on this Supabase project yet. Please use email and
              password.
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 text-center">
          <Link href="/" className="text-xs text-slate-500 hover:text-slate-900 underline">
            Back to demo dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
