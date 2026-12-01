import { readFileSync } from 'node:fs'
import { createServer, request as httpRequest, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { reserveTdmOnNodeResponses, TDM_RESERVATION_HEADER, TDM_RESERVATION_VALUE } from './tdm-reservation'

/**
 * The client's text-and-data-mining reservation (owner, 1 Dec 2026, docs/seo-agent-readiness/tdm-reservation.md):
 * the TDMRep header on every response, /.well-known/tdmrep.json for the whole site, and the training crawlers kept out
 * of robots.txt while search and answer crawlers stay allowed.
 */

const PUBLIC = path.resolve(__dirname, '../../../public')

/** robots.txt as groups: the user agents a group names, and its rules (lower-cased field, value). */
function robotsGroups(text: string): { agents: string[]; rules: [string, string][] }[] {
  const groups: { agents: string[]; rules: [string, string][] }[] = []
  let current: { agents: string[]; rules: [string, string][] } | null = null
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*$/u, '').trim()
    const at = line.indexOf(':')
    if (at === -1) continue
    const field = line.slice(0, at).trim().toLowerCase()
    const value = line.slice(at + 1).trim()
    if (field === 'user-agent') {
      if (!current || current.rules.length > 0) groups.push((current = { agents: [], rules: [] }))
      current.agents.push(value.toLowerCase())
    } else if (current && field !== 'sitemap') {
      current.rules.push([field, value])
    }
  }
  return groups
}

const groupOf = (groups: ReturnType<typeof robotsGroups>, agent: string) => groups.find((group) => group.agents.includes(agent.toLowerCase()))

const TRAINING = [
  'GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended',
  // Added 1 Dec 2026: vendor-documented as collecting for model training.
  'Applebot-Extended', 'Meta-ExternalAgent', 'Amazonbot', 'AI2Bot',
  // Added 1 Dec 2026: named by root, no vendor page found.
  'Bytespider', 'cohere-ai', 'cohere-training-data-crawler', 'Diffbot',
]

const SEARCH_AND_ANSWERS = [
  'Applebot', 'Meta-WebIndexer', 'Meta-ExternalFetcher', 'Amzn-SearchBot', 'Amzn-User',
  'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Claude-User', 'Googlebot',
]

describe('TDM reservation', () => {
  it('is the TDMRep header, reserved (1)', () => {
    expect(TDM_RESERVATION_HEADER).toBe('tdm-reservation')
    expect(TDM_RESERVATION_VALUE).toBe('1')
  })

  it('puts the header on what Node writes', async () => {
    const uninstall = reserveTdmOnNodeResponses(ServerResponse.prototype as never)
    try {
      const server = createServer((_req, res) => { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('x') })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      const { port } = server.address() as AddressInfo
      const header = await new Promise<string | string[] | undefined>((resolve, reject) => {
        const req = httpRequest({ host: '127.0.0.1', port, path: '/' }, (res) => {
          res.resume()
          res.on('end', () => resolve(res.headers['tdm-reservation']))
        })
        req.on('error', reject)
        req.end()
      })
      server.close()
      expect(header).toBe('1')
    } finally {
      uninstall()
    }
  })

  it('reserves the whole site in /.well-known/tdmrep.json', () => {
    const rules = JSON.parse(readFileSync(path.join(PUBLIC, '.well-known', 'tdmrep.json'), 'utf8'))
    expect(rules).toEqual([{ location: '/*', 'tdm-reservation': 1 }])
  })

  it.each(TRAINING)('robots.txt keeps the training crawler %s out', (agent) => {
    const group = groupOf(robotsGroups(readFileSync(path.join(PUBLIC, 'robots.txt'), 'utf8')), agent)
    expect(group?.rules).toEqual([['disallow', '/']])
  })

  it.each(SEARCH_AND_ANSWERS)('robots.txt lets the search or answer crawler %s in', (agent) => {
    const groups = robotsGroups(readFileSync(path.join(PUBLIC, 'robots.txt'), 'utf8'))
    const group = groupOf(groups, agent) ?? groupOf(groups, '*')
    expect(group?.rules).toContainEqual(['allow', '/'])
    expect(group?.rules).not.toContainEqual(['disallow', '/'])
  })
})
