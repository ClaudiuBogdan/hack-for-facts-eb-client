// Print the two ordered Cache Rules for the selected web host. This command makes no network requests.
import { readFileSync } from 'node:fs'

const policy = JSON.parse(readFileSync(new URL('../config/cloudflare-public-html.json', import.meta.url), 'utf8'))
const [target = 'dev', ...extra] = process.argv.slice(2)
if (!['dev', 'prod'].includes(target) || extra.length) throw new Error('Usage: node scripts/cloudflare-public-html-rules.mjs [dev|prod]')
const production = target === 'prod'
const homepage = policy.productionHomepage
const quote = value => JSON.stringify(value)
const homepageScope = `http.host eq ${quote(homepage.hostname)} and http.request.uri.path eq ${quote(homepage.path)}`
const scope = production
  ? homepageScope
  : `http.host eq "dev-chronos.transparenta.eu" and http.request.uri.path in {${policy.paths.map(quote).join(' ')}}`
const absent = name => `not has_key(http.request.headers, ${quote(name)})`
const acceptHtml = '(http.request.headers["accept"][0] eq "*/*" or starts_with(lower(http.request.headers["accept"][0]), "text/html"))'
const noMarkdown = 'not any(lower(http.request.headers["accept"][*])[*] contains "text/markdown")'
const homepageGet = [
  'ssl',
  'http.request.method eq "GET"',
  'not http.request.headers.truncated',
  ...['cookie', ...policy.bypassHeaders, ...homepage.defaultCacheKeyHeaders].map(absent),
  acceptHtml,
  noMarkdown,
]
const preferences = Object.keys(policy.preferences).map(name => `not (http.cookie contains ${quote(name)})`)
const conditions = [
  scope,
  'ssl',
  'http.request.method eq "GET"',
  'http.request.uri.query eq ""',
  'not http.request.headers.truncated',
  ...policy.bypassHeaders.map(absent),
  '(not has_key(http.request.headers, "accept") or http.request.headers["accept"][0] eq "*/*" or starts_with(lower(http.request.headers["accept"][0]), "text/html"))',
  noMarkdown,
  ...preferences,
]
console.log(JSON.stringify([
  {
    ref: production ? 'prod_homepage_default_bypass' : `${target}_public_html_default_bypass`,
    description: production ? 'Bypass shared HTML by default on the production homepage' : `Bypass shared HTML by default on the five ${target} pages`,
    action: 'set_cache_settings',
    expression: scope,
    action_parameters: { cache: false },
  },
  {
    ref: production ? 'prod_homepage_anonymous_eligible' : `${target}_canonical_public_html`,
    description: production
      ? 'Cache successful anonymous homepage HTML when the origin opts in'
      : `Cache successful canonical ${target} HTML when the origin opts in`,
    action: 'set_cache_settings',
    expression: production
      ? `${scope} and http.request.uri.query eq "" and (http.request.method eq "PURGE" or (${homepageGet.join(' and ')}))`
      : conditions.join(' and '),
    action_parameters: {
      cache: true,
      edge_ttl: { mode: 'bypass_by_default' },
      browser_ttl: { mode: 'respect_origin' },
      ...(production ? { serve_stale: { disable_stale_while_updating: true } } : {}),
    },
  },
], null, 2))
