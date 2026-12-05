import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EntityPopulationBadge } from './entity-population-badge';
const entity = { is_territorial_executive: true, uat: { population: 259084 }, annualPopulation: { territoryId: 1138, year: 2021, population: 259084, metadata: { sourceYearMin: 2020, sourceYearMax: 2020, maxCarryAge: 1, carriedCount: 1, provisionalCount: 1, sourceUrl: 'https://example.org/ins.pdf' } } };
describe('entity population badge', () => {
  it('shows applied year, original year, carry age and original source', () => {
    render(<EntityPopulationBadge entity={entity} locale="en" />);
    expect(screen.getByText(/259,084 inhabitants/)).toHaveTextContent('2021');
    expect(screen.getByText(/Population from 2020/)).toHaveTextContent('1 year old');
    expect(screen.getByText(/Provisional/)).toBeInTheDocument();
    expect(screen.getByRole('link', {name:'INS source'})).toHaveAttribute('href', entity.annualPopulation.metadata.sourceUrl);
  });
  it('names INS without a link when the source is an outside API (owner, 5 Dec 2026)', () => {
    const api = { ...entity, annualPopulation: { ...entity.annualPopulation, metadata: { ...entity.annualPopulation.metadata, sourceUrl: 'https://example.org/population.json' } } };
    const { container } = render(<EntityPopulationBadge entity={api} locale="en" />);
    expect(container.querySelector('a')).toBeNull();
    expect(container).toHaveTextContent('· INS source');
    expect(container).not.toHaveTextContent('sum of local populations');
  });
  it('names INS, not a sum, when the schema already dropped the API address from the cache', () => {
    const cleaned = { ...entity, annualPopulation: { ...entity.annualPopulation, metadata: { ...entity.annualPopulation.metadata, sourceUrl: null, sourceWithheld: true as const } } };
    const { container } = render(<EntityPopulationBadge entity={cleaned} locale="en" />);
    expect(container.querySelector('a')).toBeNull();
    expect(container).toHaveTextContent('· INS source');
    expect(container).not.toHaveTextContent('sum of local populations');
  });
  it('opens an INS POP107D source on our dataset page, in the same tab; another source keeps a new tab', () => {
    const pop107d = { ...entity, annualPopulation: { ...entity.annualPopulation, metadata: { ...entity.annualPopulation.metadata, sourceUrl: 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro' } } };
    const { unmount } = render(<EntityPopulationBadge entity={pop107d} locale="en" />);
    const internal = screen.getByRole('link', {name:'INS source'});
    expect(internal).toHaveAttribute('href', '/ins/seturi/POP107D?lang=en');
    expect(internal).not.toHaveAttribute('target');
    unmount();
    render(<EntityPopulationBadge entity={entity} locale="en" />);
    expect(screen.getByRole('link', {name:'INS source'})).toHaveAttribute('target', '_blank');
  });
  it.each([
    [{ level: 'uat', territory_key: 'siruta:54975' }, 'ro', '/ins/seturi/POP107D?teritoriu=siruta%3A54975'],
    [{ level: 'uat', territory_key: 'siruta:54975' }, 'en', '/ins/seturi/POP107D?teritoriu=siruta%3A54975&lang=en'],
    [{ level: 'county', territory_key: 'siruta:127' }, 'ro', '/ins/seturi/POP107D'],
    [{ level: 'county', territory_key: 'siruta:127' }, 'en', '/ins/seturi/POP107D?lang=en'],
    [{ level: 'uat', territory_key: null }, 'ro', '/ins/seturi/POP107D'],
  ] as const)('links INS\'s POP107D to that place\'s series in the page\'s language, never a county\'s code read as a SIRUTA (%o, %s)', (place, locale, href) => {
    const pop107d = { ...entity.annualPopulation, metadata: { ...entity.annualPopulation.metadata, sourceUrl: 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro' } };
    render(<EntityPopulationBadge entity={{ ...entity, uat: { population: 259084, ...place }, annualPopulation: pop107d }} locale={locale} />);
    expect(screen.getByRole('link', { name: /^(INS source|Sursa INS)$/ })).toHaveAttribute('href', href);
  });
  it.each([false,true])('does not show a borrowed or absent denominator (%s)', (executive) => {
    const {container} = render(<EntityPopulationBadge entity={{...entity,is_territorial_executive:executive,uat:{population:executive ? null : 259084}}} locale="en" />);
    expect(container).toBeEmptyDOMElement();
  });
});
