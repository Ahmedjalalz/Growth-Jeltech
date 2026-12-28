import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../lib/supabase/server'
import { updateConversationInputSchema } from '../../../../../modules/inbox/schema'
import {
  getConversationThread,
  InboxNotFoundError,
  InboxValidationError,
  updateContactTags,
  updateConversationMeta,
} from '../../../../../modules/inbox/service'

const uuidSchema = z.string().uuid()
const patchBodySchema = updateConversationInputSchema.extend({
  orgId: z.string().uuid().optional(),
  contact_tags: z.array(z.string().trim().min(1).max(50)).max(25).optional(),
})

async function resolveOrgContext(requestedOrgId?: string | null) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser()

  if (authErr || !user) {
    return { error: NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 }) }
  }

  const orgs = await listUserOrgs(supabase)
  if (orgs.length === 0) {
    return { error: NextResponse.json({ ok: false, error: 'No organization found' }, { status: 403 }) }
  }

  const org = requestedOrgId ? orgs.find((o) => o.id === requestedOrgId) : orgs[0]
  if (!org) {
    return { error: NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 }) }
  }

  return { supabase, org }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid conversation ID' }, { status: 400 })
    }

    const url = new URL(request.url)
    const ctx = await resolveOrgContext(url.searchParams.get('orgId'))
    if ('error' in ctx) return ctx.error

    const thread = await getConversationThread(ctx.supabase, ctx.org.id, id)
    if (!thread) {
      return NextResponse.json({ ok: false, error: 'Conversation not found' }, { status: 404 })
    }

    return NextResponse.json({ ok: true, ...thread })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load conversation'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid conversation ID' }, { status: 400 })
    }

    const raw = await request.json().catch(() => null)
    const parsed = patchBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
        { status: 400 }
      )
    }

    const ctx = await resolveOrgContext(parsed.data.orgId)
    if ('error' in ctx) return ctx.error

    const { orgId: _orgId, contact_tags: contactTags, ...convPatch } = parsed.data
    void _orgId

    let conversation = null
    if (Object.keys(convPatch).length > 0) {
      conversation = await updateConversationMeta(ctx.supabase, ctx.org.id, id, convPatch)
    }

    let contact = null
    if (contactTags !== undefined) {
      const targetConv = conversation ?? (await getConversationThread(ctx.supabase, ctx.org.id, id))?.conversation
      if (!targetConv) {
        return NextResponse.json({ ok: false, error: 'Conversation not found' }, { status: 404 })
      }
      contact = await updateContactTags(ctx.supabase, ctx.org.id, targetConv.contact_id, contactTags)
      conversation = targetConv
    }

    if (!conversation && !contact) {
      return NextResponse.json({ ok: false, error: 'No fields provided to update' }, { status: 400 })
    }

    return NextResponse.json({ ok: true, conversation, contact })
  } catch (err) {
    if (err instanceof InboxValidationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 })
    }
    if (err instanceof InboxNotFoundError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 404 })
    }
    const message = err instanceof Error ? err.message : 'Failed to update conversation'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
