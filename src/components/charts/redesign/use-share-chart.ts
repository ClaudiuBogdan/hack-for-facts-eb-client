import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toPng, toSvg } from 'html-to-image'
import { saveAs } from 'file-saver'
import { toast } from 'sonner'
import { t } from '@lingui/core/macro'
import { useAuth } from '@/lib/auth'
import { ensureShortRedirectUrl } from '@/lib/api/shortLinks'
import { getSiteUrl } from '@/config/env'
import { shareableUrl } from '@/lib/shareable-url'

/** Set on the figure while its image is taken: what the image alone needs can show (`[[data-exporting]_&]:block`). */
export const EXPORTING_ATTRIBUTE = 'data-exporting'

/** The element the image export captures: the figure, with its title, source line and link. */
export const CHART_EXPORT_TARGET_ID = 'chart-display-area'

type ShareAction = 'png' | 'svg' | 'link'

const fileName = (title: string, extension: string): string => `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.${extension}`

/** Parts of the page that are not part of the picture. */
const EXCLUDED = ['no-export', 'share-button', 'share-chart']

const imageOptions = () => ({
  cacheBust: true,
  pixelRatio: Math.min(2, window.devicePixelRatio || 1),
  backgroundColor: '#ffffff',
  // The page's stylesheets are cross-origin to the capture; reading their font rules fails.
  skipFonts: true,
  filter: (node: HTMLElement) => !EXCLUDED.some((name) => node.classList?.contains(name)),
  style: { transform: 'scale(1)', transformOrigin: 'top left' },
  timeout: 30000,
  maxWidth: 4000,
  maxHeight: 4000,
})

function exportTarget(): HTMLElement | null {
  const element = document.getElementById(CHART_EXPORT_TARGET_ID)
  if (!element) {
    toast.error(t`Graficul nu a fost găsit pe pagină. Așteaptă să se încarce.`)
    return null
  }
  const box = element.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) {
    toast.error(t`Graficul nu este vizibil.`)
    return null
  }
  return element
}

/**
 * The chart's three ways out: a PNG, an SVG, and its link (a short one for a signed-in visitor).
 * The link is the page's address, which carries the whole chart.
 */
export function useShareChart({ title }: { readonly title: string }) {
  const [busy, setBusy] = useState<ShareAction | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)
  const { isSignedIn } = useAuth()
  const queryClient = useQueryClient()

  const exportImage = useCallback(
    async (kind: 'png' | 'svg') => {
      const element = exportTarget()
      if (!element) return
      setBusy(kind)
      // While the image is taken, parts written for it alone show (the population methodology in full).
      element.setAttribute(EXPORTING_ATTRIBUTE, '')
      try {
        const dataUrl = kind === 'png' ? await toPng(element, imageOptions()) : await toSvg(element, imageOptions())
        const blob = await (await fetch(dataUrl)).blob()
        const name = fileName(title, kind)
        saveAs(blob, name)
        toast.success(t`Grafic salvat ca ${name}`)
      } catch (error) {
        console.error('Chart export failed', error)
        toast.error(kind === 'png' ? t`Exportul PNG nu a reușit. Încearcă din nou.` : t`Exportul SVG nu a reușit. Încearcă din nou.`)
      } finally {
        element.removeAttribute(EXPORTING_ATTRIBUTE)
        setBusy(null)
      }
    },
    [title],
  )

  const copyLink = useCallback(async () => {
    setBusy('link')
    // The address with the chart compressed: what is copied without an account, and what a short link points to.
    const address = shareableUrl(window.location.href)
    let link = address
    if (isSignedIn) {
      try {
        link = await ensureShortRedirectUrl(address, getSiteUrl(), queryClient)
      } catch (error) {
        console.error('Short link creation failed, using the full address', error)
      }
    }
    try {
      try {
        await navigator.clipboard.writeText(link)
      } catch {
        // Browsers without the clipboard API, or a page without its permission.
        const field = document.createElement('textarea')
        field.value = link
        document.body.appendChild(field)
        field.select()
        const copied = document.execCommand('copy')
        document.body.removeChild(field)
        if (!copied) throw new Error('copy command refused')
      }
      setLinkCopied(true)
      toast.success(t`Linkul graficului a fost copiat`)
      setTimeout(() => setLinkCopied(false), 2000)
    } catch {
      toast.error(t`Linkul nu a putut fi copiat. Copiază-l din bara de adrese.`)
    } finally {
      setBusy(null)
    }
  }, [isSignedIn, queryClient])

  return { busy, linkCopied, exportPng: () => exportImage('png'), exportSvg: () => exportImage('svg'), copyLink }
}
