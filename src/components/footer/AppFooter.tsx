import { useRef, type ReactElement } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'
import logo from '@/assets/logo/logo-mark.webp'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { useSentryConsent } from '@/hooks/useSentryConsent'
import { isSentryFeedbackEnabled, openSentryFeedback } from '@/lib/sentry'
import { FOOTER_SCENE_CLEAR_PX, FooterScene, FooterSceneStyles, useFooterScene } from './footer-scene'
import { copyrightYears } from './footer-copyright'
import { FooterUnderground } from './footer-underground'
import { SUPPORT_EMAIL } from './support-menu'
import { SystemStatusLink } from './system-status-link'

/**
 * The app-wide footer, on the landing's skin: the ruled frame, mono column
 * captions, and the drifting horizon behind the last rows of text.
 *
 * It says who this is and how to reach the project, and carries the legal
 * links. It does not list the platform's sections (the landing's index and the
 * sidebar do) and it names no data source: every page names its own.
 *
 * It lives inside `SidebarInset`, so it sits under whatever page is open and
 * mounts once for the whole session. The scene is gated until the footer is a
 * viewport away and paused when it is off screen (see `footer-scene.tsx`), so
 * a page that is never scrolled to the bottom pays nothing for the mountain
 * scene. The static underground decoration adds one 4.94 KB image.
 *
 * What is here and what is not is recorded in `docs/design/landing/design.md`.
 */

type FooterLink =
  | { readonly label: MessageDescriptor; readonly to: LinkProps['to'] }
  | { readonly label: MessageDescriptor; readonly href: string }

type FooterColumn = {
  readonly key: 'project' | 'legal'
  readonly title: MessageDescriptor
  readonly links: readonly FooterLink[]
}

const REPO_URL = 'https://github.com/ClaudiuBogdan/hack-for-facts-eb-client'
/** The founder's profile, the same one the landing's people band links. */
const LINKEDIN_URL = 'https://www.linkedin.com/in/claudiuconstantinbogdan/'

/**
 * Two links are added at render: the status page under `Proiect`, because it
 * carries a live dot, and cookie settings under `Legal`, because its link
 * carries the current location so the settings page can come back.
 */
const COLUMNS: readonly FooterColumn[] = [
  {
    key: 'project',
    title: msg`Proiect`,
    links: [
      { label: msg`Contact`, href: `mailto:${SUPPORT_EMAIL}` },
      { label: msg`LinkedIn`, href: LINKEDIN_URL },
      { label: msg`Cod sursă pe GitHub`, href: REPO_URL },
    ],
  },
  {
    key: 'legal',
    title: msg`Legal`,
    links: [
      { label: msg`Politica de confidențialitate`, to: '/privacy' },
      { label: msg`Termeni și condiții`, to: '/terms' },
      { label: msg`Politica de cookie-uri`, to: '/cookie-policy' },
    ],
  },
]

/** Each link is a full-width 44px row on a phone and a line of text from `sm`. */
const LINK_CLASS =
  'block py-3 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-sm sm:inline sm:py-0'

export function AppFooter(): ReactElement {
  const { i18n } = useLingui()
  const location = useLocation()
  const showSentryFeedback = useSentryConsent() && isSentryFeedbackEnabled
  const footerRef = useRef<HTMLElement>(null)
  useFooterScene(footerRef)

  // Where the cookie settings send the reader back to: not an address holding more digits than any CUI (10), which can
  // only be a personal code typed into the URL (PRJ-DMHY, CSEO-033); such an address is a 404 anyway.
  const here = `${location.pathname}${location.searchStr ?? ''}`
  const redirect = /\d{11,}/u.test(here) ? undefined : here

  return (
    /* `relative` so the scene has something to be absolute against. Three
       layers: the frame's hairline rules sit unlayered at the bottom, the scene
       at z-index 1 covers them, and the two content blocks carry `z-10` so the
       range rises *behind* the last rows of text rather than over them. */
    <footer
      ref={footerRef}
      // Keep the underground decoration out of scroll height.
      className="relative border-t bg-background [contain:layout]"
    >
      <FooterSceneStyles />
      <FooterScene />
      <FooterUnderground />
      {/* The frame does not take pointer events and its two content blocks do.
          Its box covers the whole footer, padding included, so as a layered
          positioned element it swallowed every click meant for the sky
          underneath — the clouds could not be grabbed anywhere the padding
          reached, which was everywhere. */}
      <RuledFrame className="pointer-events-none pt-14">
        {/* Padding rather than a height, so the footer is as tall as its own
            text plus room for the vista. The figure comes from the scene, so
            the two cannot drift apart: the text stops above the highest cloud,
            and the peaks rise behind it. */}
        <div style={{ paddingBottom: FOOTER_SCENE_CLEAR_PX }}>
          {/* Two link columns side by side at every width, the brand over them
              below `lg` and beside them from there. */}
          <div className="pointer-events-auto relative z-10 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
            <div className="col-span-2">
              <div className="flex items-center gap-2">
                <img src={logo} alt="" className="size-5 rounded-sm" />
                <span className="font-semibold text-foreground">Transparenta.eu</span>
              </div>
              {/* The hero's two lines as one: the footer is on every page,
                  and most readers never see the hero. */}
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
                <Trans>Date publice din surse oficiale, pe înțeles.</Trans>
              </p>
              {showSentryFeedback ? (
                <button
                  type="button"
                  onClick={() => openSentryFeedback?.()}
                  className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-sm sm:min-h-0"
                >
                  <Trans>Trimite feedback</Trans>
                </button>
              ) : null}
            </div>
            {/* One navigation landmark for the footer, not one per column. A nav
                per column takes its name from the column, and two landmarks with
                the same role and a generic name are indistinguishable in the
                landmark list a screen reader offers. `display: contents` because
                the columns are grid children of the block above and a real box
                here would break the row. The column titles stay visual — the
                lists inside carry the structure. */}
            <nav aria-label={t`Navigare footer`} className="contents">
              {COLUMNS.map((column) => (
                <div key={column.key}>
                  <p className="text-sm font-medium text-foreground">{i18n._(column.title)}</p>
                  <ul className="mt-1 space-y-0 sm:mt-4 sm:space-y-2.5">
                    {column.links.map((link) => (
                      <li key={'to' in link ? link.to : link.href}>
                        {'to' in link ? (
                          <Link to={link.to} className={LINK_CLASS}>
                            {i18n._(link.label)}
                          </Link>
                        ) : (
                          <a
                            href={link.href}
                            // A `mailto:` opens the mail app; only a page gets a new tab.
                            {...(link.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noreferrer noopener' })}
                            className={LINK_CLASS}
                          >
                            {i18n._(link.label)}
                          </a>
                        )}
                      </li>
                    ))}
                    {column.key === 'project' ? (
                      <li>
                        <SystemStatusLink className={LINK_CLASS} />
                      </li>
                    ) : null}
                    {column.key === 'legal' ? (
                      <li>
                        <Link to="/cookies" search={redirect ? { redirect } : {}} className={LINK_CLASS}>
                          <Trans>Setări cookie-uri</Trans>
                        </Link>
                      </li>
                    ) : null}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
          {/* The copyright and the disclaimer under it (owner, 5 Dec 2026). The bottom padding keeps the disclaimer's
              last line off the moon, which hangs 20px into the band the scene keeps clear (see 'FOOTER_SCENE_CLEAR_PX'). */}
          <div data-testid="footer-legal-row" className="pointer-events-auto relative z-10 mt-12 border-t pb-[20px] pt-5 text-xs text-muted-foreground">
            {/* The UTC year: the server and a reader's browser agree on it at every hour, New Year's Eve included. */}
            <p>© {copyrightYears(new Date().getUTCFullYear())} Transparenta.eu</p>
            <p className="mt-2 max-w-3xl leading-relaxed">
              <Trans>
                Informațiile afișate pe transparenta.eu au scop informativ și nu pot fi folosite ca documente oficiale. Transparenta.eu nu își asumă răspunderea, implicită sau expresă, pentru informațiile accesate prin intermediul site-ului.
              </Trans>
            </p>
          </div>
        </div>
      </RuledFrame>
    </footer>
  )
}
