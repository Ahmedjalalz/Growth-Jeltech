import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  getMessagingProvider,
  MessagingWindowClosedError,
  UnknownTemplateError,
} from '../../../../../../integrations/meta'
import { listUserOrgs } from '../../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../../lib/supabase/server'
import {
  InboxNotFoundError,
  InboxValidationError,
  sendConversationReply,
  sendReplyInputSchema,
} from '../../../../../../modules/inbox/service'

const uuidSchema = z.string().uuid()
const postBodySchema = sendReplyInputSchema.extend({
  orgId: z.string().uuid().optional(),
})

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid conversation ID' }, { status: 400 })
    }

    const raw = await request.json().catch(() => null)
    const parsed = postBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid reply payload' },
        { status: 400 }
      )
    }

    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()

    if (authErr || !user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    }

    const orgs = await listUserOrgs(supabase)
    if (orgs.length === 0) {
      return NextResponse.json({ ok: false, error: 'No organization found' }, { status: 403 })
    }

    const org = parsed.data.orgId ? orgs.find((o) => o.id === parsed.data.orgId) : orgs[0]
    if (!org) {
      return NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 })
    }

    const provider = getMessagingProvider()
    const { message, result } = await sendConversationReply(
      supabase,
      org.id,
      user.id,
      id,
      parsed.data,
      provider
    )

    return NextResponse.json(
      {
        ok: true,
        message,
        delivery: {
          externalMessageId: result.externalMessageId,
          deliveryStatus: result.deliveryStatus,
          isMock: result.isMock,
          devMode: result.devMode,
          usedTemplate: result.usedTemplate,
        },
      },
      { status: 201 }
    )
  } catch (err) {
    if (err instanceof MessagingWindowClosedError) {
      return NextResponse.json({ ok: false, error: err.message, code: err.code }, { status: 422 })
    }
    if (err instanceof UnknownTemplateError) {
      return NextResponse.json({ ok: false, error: err.message, code: err.code }, { status: 400 })
    }
    if (err instanceof InboxValidationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 })
    }
    if (err instanceof InboxNotFoundError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 404 })
    }
    const message = err instanceof Error ? err.message : 'Failed to send reply'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
