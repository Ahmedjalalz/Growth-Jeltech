import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../lib/supabase/server'
import {
  InboxNotFoundError,
  InboxValidationError,
  updateContactIdentity,
  updateContactIdentitySchema,
} from '../../../../../modules/inbox/service'

const uuidSchema = z.string().uuid()
const patchBodySchema = updateContactIdentitySchema.extend({
  orgId: z.string().uuid().optional(),
})

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid contact ID' }, { status: 400 })
    }

    const raw = await request.json().catch(() => null)
    const parsed = patchBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid contact update payload' },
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

    const { orgId: _orgId, ...patch } = parsed.data
    void _orgId

    const contact = await updateContactIdentity(supabase, org.id, id, patch)
    return NextResponse.json({ ok: true, contact })
  } catch (err) {
    if (err instanceof InboxValidationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 })
    }
    if (err instanceof InboxNotFoundError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 404 })
    }
    const message = err instanceof Error ? err.message : 'Failed to update contact'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
