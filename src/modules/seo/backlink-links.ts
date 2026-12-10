import type { BacklinkTargetType } from './schema'

export interface BacklinkTargetLink {
  label: string
  url: string
}

function googleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`
}

/**
 * Returns real, verified submission websites and niche-tailored search prospect links
 * for a given backlink opportunity type (no fabricated third-party URLs).
 */
export function buildBacklinkTargetUrls(
  targetType: BacklinkTargetType,
  niche: string,
  location?: string | null
): BacklinkTargetLink[] {
  const cleanNiche = niche.trim() || 'business'
  const loc = location?.trim() ? ` ${location.trim()}` : ''

  switch (targetType) {
    case 'local_directory':
      return [
        { label: 'Google Business Profile', url: 'https://business.google.com/' },
        { label: 'Bing Places for Business', url: 'https://www.bingplaces.com/' },
        { label: 'Yelp for Business', url: 'https://biz.yelp.com/' },
        { label: 'Better Business Bureau', url: 'https://www.bbb.org/' },
        {
          label: `Find ${cleanNiche} Directories`,
          url: googleSearchUrl(`"${cleanNiche}"${loc} "business directory" OR "submit business"`),
        },
      ]
    case 'industry_association':
      return [
        { label: 'LinkedIn Company Directory', url: 'https://www.linkedin.com/company/setup/new/' },
        { label: 'Crunchbase Directory', url: 'https://www.crunchbase.com/' },
        { label: 'Clutch B2B Directory', url: 'https://clutch.co/' },
        {
          label: `Find ${cleanNiche} Associations`,
          url: googleSearchUrl(`"${cleanNiche}"${loc} association OR "member directory"`),
        },
      ]
    case 'guest_post':
      return [
        {
          label: `Find "${cleanNiche}" Guest Post Sites`,
          url: googleSearchUrl(`"${cleanNiche}" ("write for us" OR "guest post" OR "contribute")`),
        },
        { label: 'Medium Publications', url: 'https://medium.com/' },
        { label: 'LinkedIn Articles', url: 'https://www.linkedin.com/pulse/' },
      ]
    case 'resource_page':
      return [
        {
          label: `Find "${cleanNiche}" Resource Pages`,
          url: googleSearchUrl(
            `"${cleanNiche}"${loc} ("useful resources" OR "recommended links" OR "helpful links")`
          ),
        },
      ]
    case 'partner':
      return [
        {
          label: `Find Partner Vendor Pages`,
          url: googleSearchUrl(
            `"${cleanNiche}"${loc} ("recommended partners" OR "preferred vendors" OR "our partners")`
          ),
        },
        { label: 'Alignable Local Network', url: 'https://www.alignable.com/' },
      ]
  }
}
