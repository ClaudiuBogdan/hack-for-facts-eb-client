import { AnnualPopulationSchema } from './annual-population';
import { z } from "zod";
import { graphqlQuery } from "@/lib/graphql/graphql-client";
import type { EntityDetailsData } from "./entities";

export const EntityTerritorySchema = z.object({
  id: z.number().int(),
  level: z.string().nullable(),
  kind: z.string().nullable(),
  territoryKey: z.string().nullable(),
  parentId: z.number().int().nullable(),
  nutsCode: z.string().nullable(),
  name: z.string(),
  countyCode: z.string().nullable(),
  countyName: z.string().nullable(),
  sirutaCode: z.string().nullable(),
  population: z.number().int().nullable(),
});

export function mapEntityTerritory(
  territory: z.infer<typeof EntityTerritorySchema> | null,
): EntityDetailsData["uat"] {
  return territory === null
    ? null
    : {
        id: territory.id,
        level: territory.level,
        kind: territory.kind,
        territory_key: territory.territoryKey,
        parent_id: territory.parentId,
        nuts_code: territory.nutsCode,
        county_name: territory.countyName,
        county_code: territory.countyCode,
        name: territory.name,
        siruta_code:
          territory.sirutaCode === null ? null : Number(territory.sirutaCode),
        population: territory.population,
        county_entity: null,
      };
}
/**
 * The API answers for any code it is asked about. A public institution is one on the institutions list (`reference`)
 * or one that reports a budget. `presence` counts completed annual rows only: a report type still says it reports.
 */
export function isInstitution(entity: { readonly reference: object | null; readonly budget: { readonly presence: boolean; readonly reportType: string | null } | null }): boolean {
  return entity.reference !== null || entity.budget?.presence === true || (entity.budget?.reportType ?? null) !== null;
}

/** The report an institution makes, as the budget view reads it: a type the API does not name is the detailed one. */
const reportTypeMade = (reportType: string | null): EntityDetailsData["entity_report_type"] =>
  reportType === "EXECUTION_AGG_PRINCIPAL" ? "PRINCIPAL_AGGREGATED" : reportType === "EXECUTION_AGG_SECONDARY" ? "SECONDARY_AGGREGATED" : "DETAILED";

const QUERY = `query EntityIdentity($cui: CUI!, $populationYear: Int! = 1, $includePopulation: Boolean! = false) {
  entity(cui: $cui) {
    cui organization { name } reference { cui isUat } budget { presence reportType }
    annualPopulation(year: $populationYear) @include(if: $includePopulation) {
      territoryId year population
      metadata { sourceYearMin sourceYearMax maxCarryAge carriedCount provisionalCount sourceUrl }
    }
    territory { id level kind territoryKey parentId nutsCode name countyCode countyName sirutaCode population }
  }
}`;
const responseSchema = z.object({
  entity: z
    .object({
      cui: z.string(),
      annualPopulation: AnnualPopulationSchema.nullable().optional(),
      organization: z.object({ name: z.string() }).nullable(),
      reference: z.object({ cui: z.string(), isUat: z.boolean() }).nullable(),
      budget: z.object({ presence: z.boolean(), reportType: z.string().nullable() }).nullable(),
      territory: EntityTerritorySchema.nullable(),
    })
    .nullable(),
});

/** Canonical identity only, with no budget figure. Null for a code that is no institution. */
export async function fetchEntityIdentity(
  cui: string,
  signal?: AbortSignal,
  populationYear?: number,
): Promise<Pick<EntityDetailsData, "cui" | "name" | "is_uat" | "uat" | "entity_report_type" | "annualPopulation" | "is_territorial_executive"> | null> {
  if (!/^[0-9]{1,10}$/.test(cui)) throw new RangeError("Invalid entity CUI");
  signal?.throwIfAborted();
  const raw = await graphqlQuery<unknown>(
    QUERY,
    { cui, ...(populationYear === undefined ? {} : { populationYear, includePopulation: true }) },
    { auth: "none", signal },
  );
  signal?.throwIfAborted();
  const { entity } = responseSchema.parse(raw);
  if (!entity || !isInstitution(entity)) return null;
  if (entity.cui !== cui) throw new Error("Entity identity mismatch");
  const territory = mapEntityTerritory(entity.territory);
  const annual = entity.annualPopulation ?? null;
  return {
    ...(populationYear === undefined ? {} : { annualPopulation: annual, is_territorial_executive: annual !== null }),
    cui,
    name: entity.organization?.name ?? cui,
    is_uat: entity.reference?.isUat ?? false,
    entity_report_type: entity.budget === null ? undefined : reportTypeMade(entity.budget.reportType),
    uat: territory === null || populationYear === undefined ? territory : { ...territory, population: annual?.population ?? null },
  };
}
