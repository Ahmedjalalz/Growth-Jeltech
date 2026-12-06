import type { SeoArticleOutput } from './schema'

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Prevents `</script>` breakout inside inline JSON-LD script tags.
 */
function safeJsonLdSerialize(data: Record<string, unknown>): string {
  return JSON.stringify(data, null, 2).replace(/<\//g, '<\\/')
}

/**
 * Normalizes a blog slug to start with `/` and contain safe URL path characters.
 */
export function normalizeArticleSlug(rawSlug: string): string {
  const cleaned = rawSlug
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/[^a-z0-9/-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^-+|-+$/g, '')
  if (!cleaned) return '/blog/article'
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`
}

/**
 * Builds a Schema.org `Article` (and optional `FAQPage` graph) JSON-LD object.
 */
export function buildArticleJsonLd(input: {
  article: SeoArticleOutput
  canonicalUrl: string
  publisherName?: string
  publishedIso?: string
}): Record<string, unknown> {
  const published = input.publishedIso ?? new Date().toISOString()
  const articleNode: Record<string, unknown> = {
    '@type': 'Article',
    headline: input.article.schemaHeadline,
    description: input.article.schemaDescription,
    mainEntityOfPage: input.canonicalUrl,
    datePublished: published,
    dateModified: published,
  }

  if (input.publisherName) {
    articleNode.publisher = {
      '@type': 'Organization',
      name: input.publisherName,
    }
  }

  if (input.article.faqItems.length === 0) {
    return {
      '@context': 'https://schema.org',
      ...articleNode,
    }
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      articleNode,
      {
        '@type': 'FAQPage',
        mainEntity: input.article.faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  }
}

/**
 * Generates a copy-ready HTML `<head>` snippet with title, meta description,
 * canonical link, Open Graph tags, and JSON-LD structured data.
 */
export function buildHeadSnippet(input: {
  title: string
  metaDescription: string
  canonicalUrl: string
  jsonLd: Record<string, unknown>
}): string {
  const safeTitle = escapeHtmlText(input.title)
  const safeAttrTitle = escapeHtmlAttr(input.title)
  const safeDesc = escapeHtmlAttr(input.metaDescription)
  const safeCanonical = escapeHtmlAttr(input.canonicalUrl)
  const serializedJsonLd = safeJsonLdSerialize(input.jsonLd)

  return [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeCanonical}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:title" content="${safeAttrTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${safeCanonical}" />`,
    `<script type="application/ld+json">`,
    serializedJsonLd,
    `</script>`,
  ].join('\n')
}
