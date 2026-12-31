import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { AuthorityPortfolio } from '@/schemas/public-enterprise-portfolio'
import type { AuthorityPortfolioSeo } from './authority-portfolio-head'
import { displayName } from './hub-format'

/**
 * The facts the portfolio's head says, worked out by the loader: the
 * authority's name as the page sets it, its county, and what each source
 * gives it. The loader imports this file dynamically, so the route's eager
 * file carries no name formatting.
 */
export function authorityPortfolioSeo(portfolio: AuthorityPortfolio): AuthorityPortfolioSeo {
  const { authority } = portfolio
  const listed = new Set(authority.s1001)
  return {
    cui: authority.cui,
    name: authority.name ? displayName(authority.name) : null,
    // As the entity page writes it: the company names' writer keeps a word of three letters in capitals („OLT").
    county: authority.county ? formatEntityDisplayName(authority.county, 'ro') : null,
    listed: listed.size,
    announcedOnly: authority.jsonApt.filter((cui) => !listed.has(cui)).length,
    year: portfolio.financialYear,
  }
}
