import { graphqlQuery } from '@/lib/graphql/graphql-client';
import { Axis } from '@/schemas/charts';
import { getUserLocale } from '@/lib/utils';

/**
 * The static chart datasets (GDP, inflation, …) bundled with the API: the „Serie statică" editor searches them and a
 * chart's series are labelled by them. Read from the current API (`/api/v1/graphql`): the legacy `/graphql` they used
 * was retired and answers 404 (owner's report, 6 Dec 2026). A series' points come from `staticChartAnalytics`.
 */
export interface Dataset {
  id: string;
  name: string;
  description: string;
  /** Null when the dataset names no source (the API allows it). */
  sourceName: string | null;
  /** Null when the dataset links no source: the name is then plain text. */
  sourceUrl: string | null;
  xAxis: Axis;
  yAxis: Axis;
}

export interface DatasetPage {
  readonly nodes: Dataset[];
  readonly pageInfo: { readonly totalCount: number; readonly hasNextPage: boolean; readonly hasPreviousPage: boolean };
}

const DATASET_FIELDS = `
  id
  name
  description
  sourceName
  sourceUrl
  xAxis { name type unit }
  yAxis { name type unit }
`;

export async function getDatasets(ids: (string | number)[], lang?: string): Promise<Dataset[]> {
  const locale = lang || getUserLocale();
  const query = `
    query GetDatasets($ids: [ID!]!, $lang: String) {
      datasets(filter: { ids: $ids }, lang: $lang) {
        nodes {${DATASET_FIELDS}}
      }
    }
  `;
  const response = await graphqlQuery<{ datasets: { nodes: Dataset[] } }>(query, { ids, lang: locale.toUpperCase() }, { auth: 'none' });
  return response.datasets.nodes;
}

/** One page of the datasets matching a search, for the static series editor's list. */
export async function searchDatasets({ search, limit, offset, lang, signal }: {
  readonly search: string;
  readonly limit: number;
  readonly offset: number;
  readonly lang?: string;
  readonly signal?: AbortSignal;
}): Promise<DatasetPage> {
  const query = `
    query Datasets($search: String!, $limit: Int!, $offset: Int!, $lang: String) {
      datasets(filter: { search: $search }, limit: $limit, offset: $offset, lang: $lang) {
        nodes {${DATASET_FIELDS}}
        pageInfo { totalCount hasNextPage hasPreviousPage }
      }
    }
  `;
  const response = await graphqlQuery<{ datasets: DatasetPage }>(query, { search, limit, offset, lang }, { auth: 'none', signal });
  return response.datasets;
}
