import { notFound } from 'next/navigation'
import { getServerEnv } from '../../../lib/env'
import { createAdminSupabaseClient } from '../../../lib/supabase/admin'
import { getPublishedFormBySlug } from '../../../modules/forms/service'
import { PublicFormClient, type PublicFormFieldView } from '../../../modules/forms/ui/PublicFormClient'

const DEMO_FIELDS: PublicFormFieldView[] = [
  {
    field_key: 'customer_name',
    label: 'Full Name',
    field_type: 'text',
    required: true,
    placeholder: 'Oliver Queen',
  },
  {
    field_key: 'customer_email',
    label: 'Email Address',
    field_type: 'email',
    required: true,
    placeholder: 'you@example.com',
  },
  {
    field_key: 'property_size',
    label: 'Property Size',
    field_type: 'select',
    required: true,
    options: ['Studio / 1-Bed', '2-Bed Home', '3-Bed+ House'],
  },
  {
    field_key: 'preferred_date',
    label: 'Preferred Date',
    field_type: 'date',
    required: false,
  },
]

export default async function HostedFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ embed?: string }>
}) {
  const { slug } = await params
  const { embed } = await searchParams
  const isEmbed = embed === '1'

  let hasSupabase = false
  try {
    const env = getServerEnv()
    hasSupabase = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)
  } catch {
    hasSupabase = false
  }

  if (!hasSupabase) {
    if (slug !== 'demo') {
      notFound()
    }
    return (
      <PublicFormClient
        slug={slug}
        formName="Instant Move & Relocation Estimator"
        description="Request an instant online quote."
        fields={DEMO_FIELDS}
        isEmbed={isEmbed}
        isDemo
      />
    )
  }

  const admin = createAdminSupabaseClient()
  const published = await getPublishedFormBySlug(admin, slug)
  if (!published) {
    notFound()
  }

  const viewFields: PublicFormFieldView[] = published.fields.map((f) => ({
    field_key: f.field_key,
    label: f.label,
    field_type: f.field_type,
    required: f.required,
    placeholder: f.schema_json?.placeholder,
    options: f.schema_json?.options,
  }))

  return (
    <PublicFormClient
      slug={published.form.slug}
      formName={published.form.name}
      description={published.form.description}
      fields={viewFields}
      isEmbed={isEmbed}
    />
  )
}
