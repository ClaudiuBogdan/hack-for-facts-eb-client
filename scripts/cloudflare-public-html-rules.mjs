// Print the two ordered Cache Rules for the dev host. This command makes no network requests.
import { readFileSync } from 'node:fs'

const policy = JSON.parse(readFileSync(new URL('../config/cloudflare-public-html.json', import.meta.url), 'utf8'))
const quote = value => JSON.stringify(value)
const scope = `http.host eq "dev-chronos.transparenta.eu" and http.request.uri.path in {${policy.paths.map(quote).join(' ')}}`
const preferences = Object.keys(policy.preferences).map(name => `not (http.cookie contains ${quote(name)})`)
const conditions = [
  scope,
  'ssl',
  'http.request.method eq "GET"',
  'http.request.uri.query eq ""',
  'not http.request.headers.truncated',
  ...policy.bypassHeaders.map(name => `not has_key(http.request.headers, ${quote(name)})`),
  '(not has_key(http.request.headers, "accept") or http.request.headers["accept"][0] eq "*/*" or starts_with(lower(http.request.headers["accept"][0]), "text/html"))',
  'not any(lower(http.request.headers["accept"][*])[*] contains "text/markdown")',
  ...preferences,
]
console.log(JSON.stringify([
  {
    ref: 'dev_public_html_default_bypass',
    description: 'Bypass shared HTML by default on the five dev pages',
    action: 'set_cache_settings',
    expression: scope,
    action_parameters: { cache: false },
  },
  {
    ref: 'dev_canonical_public_html',
    description: 'Cache successful canonical dev HTML when the origin opts in',
    action: 'set_cache_settings',
    expression: conditions.join(' and '),
    action_parameters: { cache: true, edge_ttl: { mode: 'bypass_by_default' }, browser_ttl: { mode: 'respect_origin' } },
  },
], null, 2))
