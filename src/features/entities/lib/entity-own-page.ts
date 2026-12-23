import { notFound, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'

const ENTITY_OWN_PAGE_QUERY = /* GraphQL */ `
  query EntityOwnPage($cui: CUI!) {
    publicEnterprise(cui: $cui) {
      isCurrentMember
    }
    company(cui: $cui) {
      cui
    }
    ngoOrganizationProfile(cui: $cui) {
      cui
    }
  }
`

const held = z.object({ cui: z.string() }).nullable()
const ownPageResponseSchema = z.object({
  publicEnterprise: z.object({ isCurrentMember: z.boolean() }).nullable(),
  company: held,
  ngoOrganizationProfile: held,
})

const ENTITY_PURCHASES_QUERY = /* GraphQL */ `
  query EntityPurchases($direct: ProcurementAnalysisScopeInput!, $awards: ProcurementAnalysisScopeInput!) {
    direct: procurementStats(scope: $direct) {
      blocks {
        recordCount
        meta {
          answerability
        }
      }
    }
    awards: procurementStats(scope: $awards) {
      blocks {
        recordCount
        meta {
          answerability
        }
      }
    }
  }
`

const purchasesSchema = z.object({
  blocks: z.array(z.object({ recordCount: z.string().nullable(), meta: z.object({ answerability: z.string() }) })),
})
const purchasesResponseSchema = z.object({ direct: purchasesSchema, awards: purchasesSchema })

type OwnPage = '/public-enterprises/$cui' | '/companies/$cui' | '/ngos/$cui' | '/procurement/institutions/$cui'

/** Whether SEAP names the code as a buyer. The procurement page answers for any code, so it is asked first. */
async function isBuyer(cui: string, signal: AbortSignal): Promise<boolean> {
  const variables = {
    direct: { grain: 'direct_acquisition', authorityCui: cui },
    awards: { grain: 'contract', recordKind: 'contract_award', authorityCui: cui },
  }
  const raw = await graphqlQuery<unknown>(ENTITY_PURCHASES_QUERY, variables, { operationName: 'entity-purchases', auth: 'none', signal })
  const { direct, awards } = purchasesResponseSchema.parse(raw)
  if ([...direct.blocks, ...awards.blocks].some((block) => Number(block.recordCount) > 0)) return true
  const isRead = [direct, awards].every(({ blocks }) => blocks.length > 0 && blocks.every((block) => block.recordCount !== null && block.meta.answerability !== 'abstained'))
  if (!isRead) throw new Error('Purchases unread: the code may be a buyer')
  return false
}

async function findOwnPage(cui: string, signal: AbortSignal): Promise<OwnPage | null> {
  // The API refuses one digit as no code at all, with an error rather than an empty answer.
  if (cui.length < 2) return null
  const raw = await graphqlQuery<unknown>(ENTITY_OWN_PAGE_QUERY, { cui }, { operationName: 'entity-own-page', auth: 'none', signal })
  const { publicEnterprise, company, ngoOrganizationProfile } = ownPageResponseSchema.parse(raw)
  if (publicEnterprise?.isCurrentMember) return '/public-enterprises/$cui'
  if (company) return '/companies/$cui'
  if (ngoOrganizationProfile) return '/ngos/$cui'
  // A former state enterprise keeps its page, with its history, where nothing else holds the code.
  if (publicEnterprise) return '/public-enterprises/$cui'
  return (await isBuyer(cui, signal)) ? '/procurement/institutions/$cui' : null
}

/**
 * The entity pages are the public institutions' (owner, 22 December 2026): any other code moves for good to the page
 * the site has for it, or is a 404. Only the code and the language travel. The redirect is not cached, so a code the
 * institutions list gains later is not held away from its page. A failed read throws: it is neither answer. So does
 * a read whose reader has left (`signal`): a late redirect would pull them back.
 */
export async function leaveForOwnPage({ cui, lang, signal }: { readonly cui: string; readonly lang?: string; readonly signal: AbortSignal }): Promise<never> {
  const to = await findOwnPage(cui, signal)
  signal.throwIfAborted()
  if (to === null) throw notFound()
  throw redirect({
    to,
    params: { cui },
    search: lang === 'en' ? { lang } : {},
    replace: true,
    statusCode: 301,
    headers: { 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' },
  })
}
