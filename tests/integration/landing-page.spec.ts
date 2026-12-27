/**
 * Landing Page Integration Tests
 *
 * Tests the landing page functionality including:
 * - Hero heading and entity search
 * - The institutions panel
 * - Shortcuts and the grouped surface index
 * - Footer navigation
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'
import { mockMapReads } from '../utils/map-mocks'

// The map's grouped-series read, answered from the dev API's recorded answers (TEST-001).
test.beforeEach(async ({ page }) => {
  await mockMapReads(page)
})

const HERO_HEADING = /pe înțeles|made clear/i
// The field is named by its placeholder.
const SEARCH_NAME = /primării, firme, legi|town halls, firms, laws/i
const HERO_SUBTITLE = /Din surse oficiale, pentru decizii informate|From official sources, for informed decisions/i
const LAW = /lege, justiție și alegeri|law, justice and elections/i

test('retires the experimental search URL and serves search on the landing page', async ({ page, mockApi }) => {
  const old = await page.request.get('/experimental/search?q=Ion+Roat%C4%83&redirectUrl=h', { maxRedirects: 0 })
  expect(old.status()).toBe(404)
  expect(old.headers().location).toBeUndefined()

  await mockApi.mockGraphQL('SearchEntities', 'shared/search-cluj')
  // The field asks the laws' own search beside its own; these tests are about the field's own rows.
  await mockApi.mockGraphQL('SearchFieldLaws', 'shared/search-field-laws-none')
  const landing = await page.goto('/?q=Ion+Roat%C4%83')
  expect(landing?.status()).toBe(200)
  await expect(page.getByRole('combobox', { name: SEARCH_NAME })).toHaveValue('Ion Roată')
})

test.describe('Landing Page', () => {
  test.beforeEach(async ({ page, mockApi }) => {
    await mockApi.mockGraphQL('SearchEntities', 'shared/search-cluj')
    await mockApi.mockGraphQL('SearchFieldLaws', 'shared/search-field-laws-none')
    await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata')
    // The entity page's browser reads: the reports list and the header's latest published execution month.
    await mockApi.mockGraphQL('GetEntityReports', '../entity-exploration-flow/entity-reports')
    await mockApi.mockGraphQL('GetEntityLatestExecutionMonth', 'shared/entity-latest-execution-month')
    await page.goto('/')
    await expect(page.getByRole('heading', { name: HERO_HEADING, level: 1 })).toBeVisible({
      timeout: 10000,
    })
    // The page is server-rendered; the search only answers once hydrated.
    await waitForHydration(page)
  })

  test('displays hero heading and entity search', async ({ page }) => {
    await expect(page.getByRole('heading', { name: HERO_HEADING, level: 1 })).toBeVisible()
    await expect(page.getByRole('combobox', { name: SEARCH_NAME })).toBeVisible({ timeout: 5000 })
    // No subtitle: the search follows the title directly (owner, 6 Dec 2026).
    await expect(page.getByText(HERO_SUBTITLE)).toHaveCount(0)
  })

  test('displays the entity panel with predefined entities', async ({ page }) => {
    const sibiu = page.getByRole('link', { name: /Municipiul Sibiu/ })
    await expect(sibiu).toBeVisible({ timeout: 5000 })
    await expect(sibiu).toHaveAttribute('href', /\/entities\/4270740/)

    await expect(page.getByRole('link', { name: /Municipiul București/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Municipiul Cluj-Napoca/ })).toBeVisible()
  })

  test('displays the shortcuts to the heaviest surfaces', async ({ page }) => {
    const shortcuts = page.getByRole('navigation', { name: /scurtături|shortcuts/i })
    await expect(shortcuts).toBeVisible({ timeout: 5000 })

    const links = shortcuts.getByRole('link')
    await expect(links).toHaveCount(3)
    await expect(links.nth(0)).toHaveAttribute('href', '/procurement')
    await expect(links.nth(1)).toHaveAttribute('href', '/companies')
    await expect(links.nth(2)).toHaveAttribute('href', '/legislation')
  })

  test('displays the grouped index of surfaces', async ({ page }) => {
    const groups: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
      [/banii publici|public money/i, ['/national-budget', '/procurement', '/pnrr']],
      [/instituții și organizații|institutions and organi/i, ['/public-institutions', '/companies', '/public-enterprises', '/ngos']],
      [LAW, ['/legislation', '/justice', '/parlament', '/alegeri']],
      [/instrumente|tools/i, ['/map', '/charts', '/ins']],
    ]

    for (const [name, hrefs] of groups) {
      const region = page.getByRole('region', { name })
      await region.scrollIntoViewIfNeeded()
      await expect(region).toBeVisible({ timeout: 5000 })
      for (const href of hrefs) {
        await expect(region.locator(`a[href="${href}"]`)).toBeVisible()
      }
    }
  })

  test('links no area switched off in this build, and each of them answers 404', async ({ page }) => {
    // `src/config/feature-flags.ts`: public investments are not implemented yet.
    await expect(page.locator('a[href="/investitii-publice"]')).toHaveCount(0)
    for (const path of ['/investitii-publice', '/investitii-publice/cautare']) {
      expect((await page.request.get(path)).status(), path).toBe(404)
    }
  })

  test('links the elections front door, whose list of elections links each one', async ({ page }) => {
    expect((await page.request.get('/alegeri')).status()).toBe(200)
    const law = page.getByRole('region', { name: LAW })
    await law.scrollIntoViewIfNeeded()
    await law.locator('a[href="/alegeri"]').click()
    await expect(page).toHaveURL(/\/alegeri\/?$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/cum a votat\s*românia|how romania\s*voted/i)
    await expect(page.getByRole('heading', { name: /^(toate alegerile|all elections)$/i })).toBeVisible()
    await expect(page.getByTestId('alegeri-toate').locator('a[href*="european"][href*="2024"]').first()).toBeVisible()
  })

  test('keyword chips send the UAT filter before rendering results', async ({ page }) => {
    const searchInput = page.getByRole('combobox', { name: SEARCH_NAME })
    await searchInput.fill('primarii Cluj')
    const filteredRequest = page.waitForRequest(request => {
      if (request.method() !== 'POST' || !request.url().includes('graphql')) return false
      const body = request.postDataJSON() as { variables?: { q?: string; isUat?: boolean } }
      return body.variables?.q === 'Cluj' && body.variables.isUat === true
    })
    await page.getByRole('option', { name: /Primării/ }).click()
    await filteredRequest
    await expect(searchInput).toHaveValue('Cluj')
    const result = page.getByRole('option', { name: /MUNICIPIUL CLUJ-NAPOCA/i })
    await expect(result).toBeVisible()
    await expect(result).toHaveAttribute('href', /\/entities\/4305857/)
  })

  test('clicking a panel entity link navigates to entity page', async ({ page }) => {
    const entityLink = page.getByRole('link', { name: /Municipiul Cluj-Napoca/ })
    await expect(entityLink).toBeVisible({ timeout: 5000 })
    await entityLink.click()

    await page.waitForURL(/\/entities\/4305857/)
    expect(page.url()).toContain('/entities/4305857')
  })

  test('keeps the contributors\' pictures out of the page, their places fixed and their names readable without them', async ({ page }) => {
    // Written into the page as text they are part of its first download, although they sit at its foot.
    const html = await (await page.request.get('/')).text()
    expect(html.match(/src="[^"]*\/assets\/contributor-[^"]*"/g)).toHaveLength(7)
    expect(html.match(/src="[^"]*\/assets\/(?:orbit|dashes)-[^"]*"/g)).toHaveLength(2)

    // Without the entrance, which moves each seat as it appears.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    const seats = page.locator('li a:has(img[width="160"])')
    const places = async () => {
      await seats.first().scrollIntoViewIfNeeded()
      return seats.evaluateAll((links) => links.map((link) => {
        const seat = link.getBoundingClientRect()
        const row = link.closest('ul')!.getBoundingClientRect()
        return [seat.left - row.left, seat.top - row.top, seat.width, seat.height, row.height]
      }))
    }
    const withPictures = await places()
    await expect.poll(() => seats.locator('img').evaluateAll((pictures: HTMLImageElement[]) => pictures.every((picture) => picture.naturalWidth > 0))).toBe(true)
    expect(await places()).toEqual(withPictures)

    await page.route(/\/assets\/contributor-/, (route) => route.abort())
    await page.reload()
    await places()
    await expect.poll(() => seats.locator('img').evaluateAll((pictures: HTMLImageElement[]) => pictures.every((picture) => picture.complete && picture.naturalWidth === 0))).toBe(true)
    expect(await places()).toEqual(withPictures)
    await expect(seats).toHaveCount(7)
    for (const seat of await seats.all()) {
      const name = await seat.getAttribute('title')
      expect(name).toMatch(/\p{L}+ \p{L}+/u)
      await expect(seat).toHaveAccessibleName(name!)
      await expect(seat.locator('img')).toHaveAttribute('alt', name!)
    }
  })

  test('footer contains expected links', async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const footerNav = page.getByRole('navigation', { name: /navigare footer|footer navigation/i })
    await expect(footerNav).toBeVisible({ timeout: 5000 })

    await expect(
      footerNav.getByRole('link', { name: /confidențialitate|privacy/i }),
    ).toHaveAttribute('href', '/privacy')
    await expect(footerNav.getByRole('link', { name: /termeni|terms/i })).toHaveAttribute(
      'href',
      '/terms',
    )
    await expect(
      footerNav.getByRole('link', { name: /politica de cookie|cookie policy/i }),
    ).toHaveAttribute('href', '/cookie-policy')
    await expect(
      footerNav.getByRole('link', { name: /setări cookie|cookie settings/i }),
    ).toHaveAttribute('href', '/cookies')
    await expect(footerNav.getByRole('link', { name: /github/i })).toHaveAttribute(
      'href',
      /github\.com/,
    )
    await expect(
      footerNav.getByRole('link', { name: /stare sistem|system status/i }),
    ).toHaveAttribute('href', /status\.transparenta\.eu/)
  })

  test('header logo links to home', async ({ page }) => {
    const logo = page.getByRole('link', { name: /Transparenta\.eu/i }).first()
    await expect(logo).toHaveAttribute('href', '/')
  })
})

/**
 * A phone's keyboard, as Chrome on Android raises it: the visual viewport shrinks and the layout viewport does not
 * (no window resize, `vh` unchanged), the browser's own scroll that keeps the focused field above the keyboard
 * cancels a smooth scroll in progress, then the visual viewport's `resize` is dispatched. An opaque block stands for
 * the keyboard, so whatever it covers is not reachable by `elementFromPoint` either.
 */
function emulatePhoneKeyboard() {
  let keyboard = 0
  const viewport = window.visualViewport
  if (!viewport) return
  const height = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')?.get
  Object.defineProperty(viewport, 'height', { configurable: true, get: () => (height?.call(viewport) ?? 0) - keyboard })
  ;(window as unknown as { openKeyboard: (px: number) => void }).openKeyboard = (px) => {
    keyboard = px
    const block = document.createElement('div')
    block.style.cssText = `position:fixed;inset:auto 0 0 0;height:${px}px;background:#333;z-index:2147483647`
    document.documentElement.append(block)
    window.scrollTo({ top: window.scrollY, behavior: 'instant' })
    const field = document.activeElement?.closest('[role="group"]')?.getBoundingClientRect()
    if (field && field.bottom > viewport.height) window.scrollBy({ top: field.bottom - viewport.height + 40, behavior: 'instant' })
    viewport.dispatchEvent(new Event('resize'))
  }
}

// The owner's phone (2 December 2026): ~315 px of page left above the keyboard and its suggestion strip.
const KEYBOARD_HEIGHT = 529

// The search sits right under the title, with no subtitle between them (owner, 6 Dec 2026).
test.describe('Landing hero on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('keeps the search close under the title', async ({ page }) => {
    await page.goto('/')
    const heading = page.getByRole('heading', { name: HERO_HEADING, level: 1 })
    await expect(heading).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(HERO_SUBTITLE)).toHaveCount(0)
    const search = page.getByRole('combobox', { name: SEARCH_NAME })
    await expect(search).toBeVisible()
    // Measured until it holds: the plain field the page is served with gives way to the search box right after
    // hydration, and a field read in between has no box.
    await expect
      .poll(async () => {
        const [title, field] = await Promise.all([heading.boundingBox(), search.boundingBox()])
        return title && field ? field.y - (title.y + title.height) : Number.POSITIVE_INFINITY
      })
      .toBeLessThan(48)
  })
})

test.describe('Landing search on a phone with the keyboard open', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test.beforeEach(async ({ page, mockApi }) => {
    await mockApi.mockGraphQL('SearchEntities', '../shared/entity-search/results')
    await mockApi.mockGraphQL('SearchFieldLaws', 'shared/search-field-laws-none')
    await page.addInitScript(emulatePhoneKeyboard)
    await page.goto('/')
    await waitForHydration(page)
  })

  test('keeps the field at the top and three results readable and tappable above the keyboard', async ({ page }) => {
    const input = page.getByRole('combobox', { name: SEARCH_NAME })
    await input.tap()
    await page.evaluate((px) => (window as unknown as { openKeyboard: (px: number) => void }).openKeyboard(px), KEYBOARD_HEIGHT)
    await input.pressSequentially('dedeman', { delay: 30 })
    await expect(page.getByRole('option')).toHaveCount(4)

    await expect.poll(() => page.evaluate(() => {
      const viewport = window.visualViewport
      const field = document.querySelector('input[role="combobox"]')?.closest('[role="group"]')?.getBoundingClientRect()
      const panel = document.querySelector('[data-search-header]')?.parentElement
      if (!viewport || !field || !panel) return 'no field or panel'
      // The field at the top of what is visible, the panel under it: all the room above the keyboard is the panel's.
      if (field.top < viewport.offsetTop || field.top > viewport.offsetTop + 24) return `field not at the top: ${Math.round(field.top)}`
      if (panel.getAttribute('data-side') !== 'bottom') return `panel ${panel.getAttribute('data-side') ?? 'unplaced'} of the field`
      const bottom = Math.min(viewport.offsetTop + viewport.height, panel.getBoundingClientRect().bottom)
      const covered = [...panel.querySelectorAll('[role="option"]')].slice(0, 3).flatMap((option) => {
        const box = option.getBoundingClientRect()
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        const enabled = option.getAttribute('aria-disabled') !== 'true' && !option.hasAttribute('data-disabled')
        return enabled && box.bottom <= bottom && hit !== null && option.contains(hit) ? [] : [option.textContent?.slice(0, 20)]
      })
      return covered.length === 0 ? 'readable' : `covered, clipped or disabled: ${covered.join(', ')}`
    })).toBe('readable')
  })
})

/**
 * The site-wide search from the phone dock: the landing's own search in a dialog, so it must behave as the landing's
 * does with the keyboard up (owner, 2 December 2026). On the landing, where it sits beside the hero's field, so every
 * query is scoped to the dialog.
 */
test.describe('Dock search on a phone with the keyboard open', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test.beforeEach(async ({ page, mockApi }) => {
    await mockApi.mockGraphQL('SearchEntities', '../shared/entity-search/results')
    await mockApi.mockGraphQL('SearchFieldLaws', 'shared/search-field-laws-none')
    await page.addInitScript(emulatePhoneKeyboard)
    await page.goto('/')
    await waitForHydration(page)
  })

  for (const steps of [[KEYBOARD_HEIGHT], [130, 260, 390, KEYBOARD_HEIGHT]]) {
    test(`opens focused and keeps three results tappable above a keyboard raised in ${steps.length} step(s)`, async ({ page }) => {
      await page.getByTestId('mobile-bottom-dock-search').tap()
      const dialog = page.getByRole('dialog')
      const input = dialog.getByRole('combobox', { name: SEARCH_NAME })
      await expect(input).toBeFocused()
      for (const px of steps) {
        await page.evaluate((height) => (window as unknown as { openKeyboard: (px: number) => void }).openKeyboard(height), px)
      }
      await input.pressSequentially('dedeman', { delay: 30 })
      await expect(dialog.getByRole('option')).toHaveCount(4)

      await expect.poll(() => page.evaluate(() => {
        const viewport = window.visualViewport
        const box = document.querySelector('[role="dialog"]')
        const field = box?.querySelector('input[role="combobox"]')?.closest('[role="group"]')?.getBoundingClientRect()
        const panel = box?.querySelector('[data-search-header]')?.parentElement
        if (!viewport || !field || !panel) return 'no field or panel in the dialog'
        if (field.top < viewport.offsetTop || field.top > viewport.offsetTop + 24) return `field not at the top: ${Math.round(field.top)}`
        const bottom = Math.min(viewport.offsetTop + viewport.height, panel.getBoundingClientRect().bottom)
        const covered = [...panel.querySelectorAll('[role="option"]')].slice(0, 3).flatMap((option) => {
          const row = option.getBoundingClientRect()
          const hit = document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2)
          const enabled = option.getAttribute('aria-disabled') !== 'true' && !option.hasAttribute('data-disabled')
          return enabled && row.bottom <= bottom && hit !== null && option.contains(hit) ? [] : [option.textContent?.slice(0, 20)]
        })
        const sideways = document.documentElement.scrollWidth > window.innerWidth ? ' and the page scrolls sideways' : ''
        return covered.length === 0 && !sideways ? 'readable' : `covered, clipped or disabled: ${covered.join(', ')}${sideways}`
      })).toBe('readable')
    })
  }
})

/*
 * The institutions window's entrance (`panel-tilt.tsx`). It must play once, at the page's first arrival: an earlier
 * version gave the card and its shadow each their own animation inside the 64rem query, so minimising and restoring
 * the window, or narrowing past the breakpoint and widening back, played the whole entrance again.
 */
const MINIMISE = /minimizează fereastra cu instituții|minimise the institutions window/i
const REOPEN = /redeschide fereastra cu instituții|reopen the institutions window/i
// `TILT_SCENE_CLASS`, `TILT_PANEL_CLASS` and `TILT_SHADOW_CLASS` in panel-tilt.tsx.
const WINDOW_PARTS = '.tpz-tilt-scene, .tpz-tilt-panel, .tpz-tilt-shadow'

/** CSS animations running on the window's scene, card or shadow, whatever they are called (the dock icon's is not one). */
function windowEntrances(page: Page) {
  return page.evaluate((parts) =>
    document.getAnimations().flatMap((animation) => {
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null
      if (!(animation instanceof CSSAnimation) || !(target instanceof Element) || !target.matches(parts)) return []
      return animation.playState === 'finished' ? [] : [`${animation.animationName} on .${target.classList[0]}`]
    }), WINDOW_PARTS)
}

/** Whether the stylesheet gives any of the window's parts an entrance at all (computed, so the guard and the queries count). */
function declaresEntrance(page: Page) {
  return page.evaluate((parts) =>
    [...document.querySelectorAll(parts)].some((part) => getComputedStyle(part).animationName !== 'none'), WINDOW_PARTS)
}

const panelOpacity = (page: Page) =>
  page.locator('.tpz-tilt-panel').evaluate((panel) => getComputedStyle(panel).opacity)

test.describe('Landing institutions window entrance', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    // The first arrival's entrance has played out.
    await expect.poll(() => windowEntrances(page), { timeout: 5000 }).toEqual([])
  })

  test('does not play again when the window is minimised and restored', async ({ page }) => {
    expect(await declaresEntrance(page)).toBe(true)
    await page.getByRole('button', { name: MINIMISE }).click()
    await expect(page.locator('.tpz-tilt-panel')).toBeHidden()
    await page.getByRole('button', { name: REOPEN }).click()
    await expect(page.locator('.tpz-tilt-panel')).toBeVisible()
    expect(await windowEntrances(page)).toEqual([])
    expect(await panelOpacity(page)).toBe('1')
  })

  test('does not play again when the window narrows past the two-column breakpoint and widens back', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 })
    // One column: the list is flat and casts nothing.
    await expect.poll(() => page.locator('.tpz-tilt-panel').evaluate((panel) => getComputedStyle(panel).transform)).toBe('none')
    await expect(page.locator('.tpz-tilt-shadow')).toBeHidden()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect.poll(() => page.locator('.tpz-tilt-panel').evaluate((panel) => getComputedStyle(panel).transform)).not.toBe('none')
    expect(await windowEntrances(page)).toEqual([])
    expect(await panelOpacity(page)).toBe('1')
  })

  test('does not play on a return to the page within the visit', async ({ page }) => {
    await page.getByRole('navigation', { name: /navigare footer|footer navigation/i })
      .getByRole('link', { name: /confidențialitate|privacy/i }).click()
    await page.waitForURL(/\/privacy/)
    // The landing has gone (Back while the router is still leaving would only cancel the leaving).
    await expect(page.locator('.tpz-tilt-scene')).toHaveCount(0)
    await page.goBack()
    await expect(page.locator('[data-entrances="played"] .tpz-tilt-panel')).toBeVisible()
    expect(await declaresEntrance(page)).toBe(false)
    expect(await windowEntrances(page)).toEqual([])
    expect(await panelOpacity(page)).toBe('1')
  })
})

test.describe('Landing institutions window, reduced motion', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('keeps the window flat and visible and avoids replay when motion is enabled', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    expect(await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
    // From the server's HTML on, before any script could have done it.
    expect(await panelOpacity(page)).toBe('1')
    expect(await page.locator('.tpz-tilt-panel').evaluate((panel) => getComputedStyle(panel).transform)).toBe('none')
    await expect(page.locator('.tpz-tilt-shadow')).toBeHidden()
    await expect.poll(() => windowEntrances(page), { timeout: 5000 }).toEqual([])
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    expect(await windowEntrances(page)).toEqual([])
    expect(await panelOpacity(page)).toBe('1')
  })
})

test.describe('Landing institutions window on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('is a flat, opaque list with no title bar and no cast shadow', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    const panel = page.locator('.tpz-tilt-panel')
    expect(await panel.evaluate((element) => getComputedStyle(element).transform)).toBe('none')
    expect(await panel.evaluate((element) => getComputedStyle(element).translate)).toBe('none')
    expect(await panelOpacity(page)).toBe('1')
    await expect(page.locator('.tpz-tilt-shadow')).toBeHidden()
    await expect(page.getByRole('button', { name: MINIMISE })).toBeHidden()
  })
})

/*
 * The hero field's autofocus on a short desktop window. It used to call `focus()` on a field below the fold, and the
 * browser scrolled the page to it (measured: `scrollY` 220) after the reader had started looking at the top.
 */
const isCombobox = (page: Page) =>
  page.getByRole('combobox', { name: SEARCH_NAME }).evaluate((input) => input.id.startsWith('base-ui'))

test.describe('Landing search autofocus on a short desktop window', () => {
  // Wide enough for the desktop autofocus, too short to show the field (its top is ≈324px down at this width).
  test.use({ viewport: { width: 1280, height: 300 } })

  test('leaves a field below the fold unfocused and the page where it was, through the combobox hand-over', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    const field = page.getByRole('combobox', { name: SEARCH_NAME })
    // The premise: the field is below the fold of the page as it opened.
    expect(await field.evaluate((input) => input.getBoundingClientRect().top + window.scrollY > window.innerHeight)).toBe(true)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(field).not.toBeFocused()
    // The combobox comes in at idle (≤3s) and replaces the plain field; it must not take the focus either.
    await expect.poll(() => isCombobox(page), { timeout: 8000 }).toBe(true)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(field).not.toBeFocused()
  })
})

test.describe('Landing search autofocus where the field is on screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('takes the focus without moving the page, and keeps it through the combobox hand-over', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    const field = page.getByRole('combobox', { name: SEARCH_NAME })
    await expect(field).toBeFocused()
    await expect.poll(() => isCombobox(page), { timeout: 8000 }).toBe(true)
    await expect(field).toBeFocused()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})
