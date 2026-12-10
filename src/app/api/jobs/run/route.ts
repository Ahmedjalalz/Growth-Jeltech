import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getServerEnv } from '../../../../lib/env'
import { runJobBatch } from '../../../../lib/jobs'
import '../../../../modules/seo/jobs'

const requestBodySchema = z.object({
  limit: z.number().int().min(1).max(50).optional(),
})

function isAuthorizedCronRequest(request: Request, secret: string | undefined): boolean {
  if (!secret) return false
  const authHeader = request.headers.get('authorization') ?? ''
  const expected = `Bearer ${secret}`
  const a = Buffer.from(authHeader)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const env = getServerEnv()
  if (!isAuthorizedCronRequest(request, env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rawBody = await request.text()
    const parsed = rawBody
      ? requestBodySchema.safeParse(JSON.parse(rawBody))
      : { success: true as const, data: {} }

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    const result = await runJobBatch({ limit: parsed.data.limit ?? 10 })
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Job worker failed'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
