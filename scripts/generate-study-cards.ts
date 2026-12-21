// Run from the client root after yarn build. The checked-in PNGs are hashed by Vite.
import { readFile, mkdir, readdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { cards } from '../src/features/studies/content/populatia-si-mobilitatea-romaniei/share-art'
import { Pixel } from '../src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/chapter-art/picture'
import { Horizon } from '../src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/synthesis/horizon'
import { CoverScene } from '../src/features/studies/content/populatia-si-mobilitatea-romaniei/article/cover-scene'
import { PALETTE } from '../src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/synthesis/theme'

async function generate() {
  const output = 'src/features/studies/content/populatia-si-mobilitatea-romaniei/share'
  const assets = '.output/public/assets/'
  const css = (await readdir(assets)).find(name => /^index-[\w-]+\.css$/.test(name))
  if (!css) throw new Error('Build the study stylesheet first')
  await mkdir(output, { recursive: true })
  const logo = (await readFile('src/assets/logo/logo-mark.webp')).toString('base64')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce', offline: true })
    await page.addStyleTag({ path: assets + css })
    for (const [weight, face] of [[500, 'Medium'], [700, 'Bold'], [800, 'ExtraBold']]) {
      const font = await readFile('public/fonts/Inter/static/Inter_18pt-' + face + '.ttf')
      await page.addStyleTag({ content: `@font-face{font-family:Card;font-weight:${weight};src:url(data:font/ttf;base64,${font.toString('base64')})}` })
    }
    await page.addStyleTag({ content: `
      body{background:#f5f8ff;color:#101522;font-family:Card,sans-serif}
      header{display:flex;align-items:center;font-size:26px;font-weight:800;letter-spacing:-.7px;margin:46px 62px 0}
      header img{width:44px;margin-right:14px}
      header span{margin-left:auto;color:#153b80;font-size:28px;font-weight:700}
      main{position:absolute;left:62px;top:122px;width:580px;height:451px;display:flex;flex-direction:column;justify-content:center}
      h1{font-weight:800;font-size:73px;letter-spacing:-.054em;line-height:1.04;text-wrap:balance}
      p{font-size:30px;font-weight:500;line-height:1.27;margin-top:27px;color:#273345;text-wrap:pretty}
      figure{position:absolute;right:43px;top:105px;width:503px;height:489px;display:grid;align-items:center}
      figure svg{width:100%;max-width:none;height:auto}
      .city figure{right:12px;width:575px}
      .city main{width:546px}
      .landscape figure{width:1100px;top:auto;bottom:21px;height:auto;right:50px}
      .landscape main{width:1076px;top:124px;height:auto}
      .landscape p{margin-top:15px}
      svg *{animation:none!important}
    ` })
    for (const { key, scene, title, detail, label } of cards) {
      const art = scene === 'landscape' ? h(Horizon) : scene === 'city' ? h(CoverScene) : h(Pixel, { n: scene })
      const markup = renderToStaticMarkup(h('div', { className: PALETTE + ' ' + scene },
        h('header', null, h('img', { src: 'data:image/webp;base64,' + logo }), 'TRANSPARENTA.EU', h('span', null, label)),
        h('main', null, h('h1', null, title), h('p', null, detail)),
        h('figure', null, art),
      ))
      await page.evaluate(async html => {
        document.body.innerHTML = html
        await document.fonts.ready
        await document.images[0].decode()
        const main = document.querySelector('main')!
        const heading = document.querySelector('h1')!
        for (let size = 72; size >= 48 && (main.scrollWidth > main.clientWidth || main.scrollHeight > main.clientHeight); size--) {
          heading.style.fontSize = size + 'px'
        }
        if (main.scrollHeight > main.clientHeight || main.scrollWidth > main.clientWidth ||
            document.querySelector('p')!.getBoundingClientRect().bottom > 595) throw new Error(heading.textContent + ' overflows')
      }, markup)
      await page.screenshot({ path: output + '/' + key + '.png' })
    }
  } finally {
    await browser.close()
  }
}
void generate()
