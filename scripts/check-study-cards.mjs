// Verify the initial head and the PNG behind it without relying on hydration.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const site = process.argv[2] ?? 'http://127.0.0.1:3000'
const article = new URL('/studii/populatia-si-mobilitatea-romaniei', site).href
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ javaScriptEnabled: false })
  const images = new Set()
  const check = async url => {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200, url)
    const tag = name => page.locator(`head meta[property="${name}"],head meta[name="${name}"]`).getAttribute('content', { timeout: 3000 })
    const image = new URL(await tag('og:image'))
    assert.equal(await tag('twitter:title'), await tag('og:title'))
    assert.equal(await tag('twitter:description'), await tag('og:description'))
    if (new URL(url).search) assert.equal(new URL(await tag('og:url')).search, new URL(url).search)
    assert.match(image.protocol, /^https?:$/)
    assert.equal(await tag('twitter:image'), image.href)
    assert.equal(await tag('twitter:card'), 'summary_large_image')
    assert.equal(await tag('twitter:image:alt'), await tag('og:image:alt'))
    assert.ok((await tag('og:image:alt')).length > 8)
    assert.equal(await tag('og:image:width'), '1200')
    assert.equal(await tag('og:image:height'), '630')
    assert(!images.has(image.href), 'Repeated image at ' + url)
    images.add(image.href)
    if (site.startsWith('https://')) assert.equal(image.origin, new URL(site).origin)
    const png = await page.request.get(new URL(image.pathname, site).href)
    assert.equal(png.status(), 200, image.href)
    assert.match(png.headers()['content-type'], /^image\/png/)
    const bytes = await png.body()
    assert.equal(bytes.readUInt32BE(16), 1200)
    assert.equal(bytes.readUInt32BE(20), 630)
    console.log(new URL(url).pathname.split('/').pop() + new URL(url).search, image.pathname)
  }
  await check(new URL('/studii', site).href)
  for (const suffix of ['', '/demografie', '/metodologie', '/editii', '/play', '/sinteza']) await check(article + suffix)
  const tabs = await page.locator('nav[aria-label="Temele sintezei"] a').evaluateAll(nodes => nodes.map(a => a.href))
  assert.equal(tabs.length, 5)
  for (const tab of tabs) {
    const url = new URL(tab)
    assert.equal(url.searchParams.get('tema'), url.hash.slice(1))
    await check(tab)
  }
  for (let chapter = 1; chapter <= 8; chapter++) await check(article + '?capitol=' + chapter)
  assert.equal(images.size, 20)

  // A tab click changes the preview. Scrolling afterwards must leave only one tab marked current.
  const reader = await browser.newPage({ reducedMotion: 'reduce' })
  await reader.goto(article + '/sinteza')
  const nav = reader.locator('nav[aria-label="Temele sintezei"]')
  await reader.locator('.visualEdition button').first().waitFor({ state: 'attached' })
  await nav.locator('a[href*="tema=munca"]').click()
  await reader.waitForURL('**/sinteza?tema=munca#munca')
  const current = async theme => {
    await reader.waitForFunction(id => {
      const links = document.querySelectorAll('nav[aria-label="Temele sintezei"] a[aria-current]')
      return links.length === 1 && links[0].hash === '#' + id
    }, theme, { timeout: 8000 })
  }
  await current('munca')
  assert.match(await reader.locator('head meta[property="og:image"]').getAttribute('content'), /theme-munca-/)
  await reader.keyboard.press('Home')
  await reader.locator('#d01').evaluate(node => node.scrollIntoView())
  await current('teritorii')
  console.log('Synthesis tab navigation, metadata and scroll tracking OK')
} finally {
  await browser.close()
}
