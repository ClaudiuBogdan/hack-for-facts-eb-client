import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { legalActDetailFixture } from '../mocks/fixtures/legal-act-detail'
import { ActDetailHeader } from './act-detail-header'

// The suite's own macro gives the Romanian source back: here `t` answers with the English catalogue's text.
vi.mock('@lingui/core/macro', async () => {
  const { readFileSync } = await import('node:fs')
  const entries = readFileSync('src/locales/en/messages.po', 'utf8')
    .split('\n\n')
    .filter((block) => !block.includes('\nmsgctxt '))
    // Several ids can have one shape („din {0}", „din {issued}"): the header's own come first.
    .sort((a, b) => Number(b.includes('act-detail-header.tsx')) - Number(a.includes('act-detail-header.tsx')))
    .flatMap((block) => [...block.matchAll(/^msgid "(.+)"\nmsgstr "(.+)"$/gmu)].map(([, id = '', text = '']) => ({ id, text })))
  const t = (strings: TemplateStringsArray, ...values: readonly unknown[]) => {
    const shape = new RegExp(`^${strings.map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('\\{([^}]+)\\}')}$`, 'u')
    const entry = entries.find(({ id }) => shape.test(id))
    if (entry === undefined) return `[not in the catalogue: ${strings.join('…')}]`
    const names = (shape.exec(entry.id) ?? []).slice(1)
    return entry.text.replace(/\{([^}]+)\}/gu, (_slot, name: string) => String(values[names.indexOf(name)]))
  }
  return { t, msg: t, defineMessage: <T,>(value: T) => value, plural: () => '' }
})
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, to }: { readonly children: ReactNode; readonly to: string }) => <a href={to}>{children}</a> }))

it('names the gazette issue in English on the English page (owner, 31 December 2026)', () => {
  render(<ActDetailHeader act={legalActDetailFixture} />)
  expect(screen.getByText('Published in', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Monitorul Oficial no. 5 (Part I) of January 7, 2020')
})
