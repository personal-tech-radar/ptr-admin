import type { Page } from './admin-api.service';
import type { SourceCoverage } from './admin-source.models';

export interface CoverageCounts {
  candidate: number;
  active: number;
  degraded: number;
  disabled: number;
}
export interface TaxonomyItem {
  id: string;
  kind: 'technology' | 'interest';
  name: string;
  aliases: string[];
  coverage?: CoverageCounts | null;
  createdAt: string;
  updatedAt: string;
}
export interface CreateTaxonomyResponse {
  created: boolean;
  message: string;
  taxonomy: Pick<TaxonomyItem, 'id' | 'name' | 'kind' | 'aliases' | 'createdAt' | 'updatedAt'>;
}
export type TaxonomyPage = Page<TaxonomyItem>;
export type TaxonomyCoverage = SourceCoverage;

export function normalizeTaxonomyItem(item: TaxonomyItem): TaxonomyItem {
  return {
    ...item,
    aliases: item.aliases ?? [],
    coverage: item.coverage ?? null,
  };
}
