import { spawnSync } from 'node:child_process'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { STUDY_INDEX } from '../src/features/studies/registry/study-index'
import { captureStudyPage } from '../src/server/study-template'
import { digest, studyDocuments, studyOrigins, type StudyManifest } from '../src/server/study-pages'

const destination = resolve('.output/server/study-pages')

async function generate(origin: string) {
  // Vite's compiled Start handler has the matching asset map. Run without a
  // listening socket, cookies, local .env files or a deployment's credentials.
  const entry = resolve('node_modules/.nitro/vite/services/ssr/index.js')
  const { default: app } = await import(pathToFileURL(entry).href)
  const manifest: StudyManifest = {}
  await mkdir(join(destination, new URL(origin).hostname), { recursive: true })
  for (const page of studyDocuments(STUDY_INDEX, origin)) {
    const response: Response = await app.fetch(new Request(page.url, {
      headers: { accept: 'text/html', 'cache-control': 'no-cache' },
    }))
    const { template, headers } = await captureStudyPage(page, response)
    const file = join(destination, page.key + '.html')
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, template)
    manifest[page.key] = { sha256: digest(template), headers }
  }
  await writeFile(join(destination, new URL(origin).hostname, 'manifest.json'), JSON.stringify(manifest, null, 2))
}

async function main() {
  const target = process.argv[2]
  if (target) {
    if (!studyOrigins.some(origin => origin === target)) throw new Error('Unknown study target')
    return generate(target)
  }
  // Only this generator owns this directory. A withdrawal must leave no old HTML.
  await rm(destination, { recursive: true, force: true })
  const pages = studyOrigins.flatMap(origin => studyDocuments(STUDY_INDEX, origin))
  if (!pages.length) {
    console.log('No published studies to generate.')
    return
  }
  for (const origin of studyOrigins) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', process.argv[1], origin], {
      stdio: 'inherit', timeout: 120_000,
      env: {
        NODE_ENV: 'production', VITE_APP_ENVIRONMENT: origin === studyOrigins[0] ? 'production' : 'development', VITE_APP_NAME: 'Transparenta',
        VITE_APP_VERSION: '__STUDY_BUILD__', VITE_SITE_URL: origin, VITE_API_URL: 'https://study.invalid',
        VITE_WEBMCP_ORIGIN_TRIAL_TOKEN: '__STUDY_TOKEN__', VITE_BETTER_STACK_STATUS_WIDGET_ID: '__STUDY_WIDGET__',
      },
    })
    if (result.status !== 0) throw result.error ?? new Error(`Could not render ${origin}`)
  }
  console.log(`Generated ${pages.length} study pages.`)
}
void main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
