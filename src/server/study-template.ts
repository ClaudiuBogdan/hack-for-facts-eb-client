import { STUDY_PREVIEW_ORIGINS } from '../features/studies/registry/study-index'
import { slots, studyOrigins, type StudyPage } from './study-pages'

const trial = '<meta http-equiv="origin-trial" content="__STUDY_TOKEN__"/>'
const widget = '<script src="https://uptime.betterstack.com/widgets/announcement.js" data-id="__STUDY_WIDGET__" async=""></script>'

// Build only. Refuse an incomplete render or a changed shell instead of
// accidentally storing a redirect, a user variant or the fixture settings.
export async function captureStudyPage(page: StudyPage, response: Response) {
  const { headers } = response
  const html = await response.text()
  if (response.status !== 200 || !headers.get('content-type')?.startsWith('text/html') ||
      ['set-cookie', 'x-robots-tag', 'location', 'retry-after', 'content-security-policy'].some(h => headers.has(h)) ||
      headers.get('vary')?.split(',').some(name => !['accept', 'accept-encoding'].includes(name.trim().toLowerCase())) ||
      !html.includes('id="sus"') || !html.includes('<h1') || !html.includes(`<html lang="${page.lang}"`) ||
      (page.preview
        ? !STUDY_PREVIEW_ORIGINS.includes(new URL(page.url).origin) || !html.includes('name="robots" content="noindex,follow"')
        : !html.includes(`rel="canonical" href="${page.url}"`) || /noindex/i.test(html)) ||
      !html.endsWith('</html>') || /<!--\$[!?]|<script[^>]+nonce=/i.test(html)) {
    throw new Error(`Refusing incomplete or non-public study page: ${page.url} (${response.status})`)
  }

  const assignment = html.indexOf('window.__APP_RUNTIME_CONFIG__ = ')
  const script = '<script type="text/javascript">'
  const start = html.lastIndexOf(script, assignment)
  const end = html.indexOf('</script>', start)
  if (start < 0 || assignment < start || end < assignment || end > html.indexOf('</head>')) {
    throw new Error(`Missing public settings script: ${page.url}`)
  }
  const template = (html.slice(0, start + script.length) + slots.bootstrap + html.slice(end))
    .replace(trial, slots.trial).replace(widget, slots.widget)
  const required = new URL(page.url).origin === studyOrigins[0] ? Object.values(slots) : [slots.trial, slots.bootstrap]
  const head = template.slice(0, template.indexOf('</head>'))
  if (required.some(slot => template.split(slot).length !== 2 || !head.includes(slot)) ||
      /__STUDY_|study\.invalid|__APP_RUNTIME_CONFIG__/.test(template)) {
    throw new Error(`Unexpected runtime configuration markup: ${page.url}`)
  }
  const saved: Record<string, string> = {}
  for (const name of ['content-type', 'content-language', 'content-signal', 'link', 'vary']) {
    const value = headers.get(name)
    if (value) saved[name] = value
  }
  return { template, headers: saved }
}
