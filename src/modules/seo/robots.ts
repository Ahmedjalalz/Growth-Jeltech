export interface RobotsRule {
  allow: boolean
  pattern: string
}

export interface RobotsRules {
  rules: RobotsRule[]
  sitemaps: string[]
}

/**
 * Parses robots.txt for the target user-agent (falling back to `*`).
 */
export function parseRobotsTxt(raw: string, userAgent = 'AmphibyaBot'): RobotsRules {
  const lines = raw.split(/\r?\n/)
  const targetUa = userAgent.toLowerCase()

  const groups: Array<{ agents: string[]; rules: RobotsRule[] }> = []
  let currentGroup: { agents: string[]; rules: RobotsRule[] } | null = null
  const sitemaps: string[] = []

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf('#')
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim()
    if (!line) continue

    const colonIdx = line.indexOf(':')
    if (colonIdx <= 0) continue

    const field = line.slice(0, colonIdx).trim().toLowerCase()
    const value = line.slice(colonIdx + 1).trim()

    if (field === 'sitemap' && value) {
      sitemaps.push(value)
      continue
    }

    if (field === 'user-agent') {
      const agent = value.toLowerCase()
      if (!currentGroup || currentGroup.rules.length > 0) {
        currentGroup = { agents: [agent], rules: [] }
        groups.push(currentGroup)
      } else {
        currentGroup.agents.push(agent)
      }
      continue
    }

    if (!currentGroup) continue
    if (field === 'disallow' && value) {
      currentGroup.rules.push({ allow: false, pattern: value })
    } else if (field === 'allow' && value) {
      currentGroup.rules.push({ allow: true, pattern: value })
    }
  }

  const specificRules = groups
    .filter((g) => g.agents.some((a) => a !== '*' && targetUa.includes(a)))
    .flatMap((g) => g.rules)

  const wildcardRules = groups
    .filter((g) => g.agents.includes('*'))
    .flatMap((g) => g.rules)

  return {
    rules: specificRules.length > 0 ? specificRules : wildcardRules,
    sitemaps,
  }
}

function matchesRobotsPattern(pathAndQuery: string, pattern: string): boolean {
  if (pattern === '/') return true
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
  const anchoredEnd = pattern.endsWith('$') ? `${escaped.slice(0, -2)}$` : escaped
  const regex = new RegExp(`^${anchoredEnd}`)
  return regex.test(pathAndQuery)
}

/**
 * Evaluates whether a URL path+query is allowed by parsed robots.txt rules
 * using longest-match precedence (Allow wins ties).
 */
export function isUrlAllowedByRobots(urlString: string, parsedRules: RobotsRules): boolean {
  if (parsedRules.rules.length === 0) return true

  let pathAndQuery = '/'
  try {
    const u = new URL(urlString)
    pathAndQuery = `${u.pathname}${u.search}` || '/'
  } catch {
    return false
  }

  let bestMatch: RobotsRule | null = null
  for (const rule of parsedRules.rules) {
    if (!matchesRobotsPattern(pathAndQuery, rule.pattern)) continue
    if (
      !bestMatch ||
      rule.pattern.length > bestMatch.pattern.length ||
      (rule.pattern.length === bestMatch.pattern.length && rule.allow)
    ) {
      bestMatch = rule
    }
  }

  return bestMatch ? bestMatch.allow : true
}
