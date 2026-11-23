import type { Page } from './admin-api.service';
import type { SourceCoverage } from './admin-source.models';

export interface CoverageCounts {
  active: number;
  degraded: number;
  disabled: number;
}
export interface TaxonomyItem {
  id: string;
  kind: 'technology' | 'interest';
  name: string;
  aliases: string[];
  coverage: CoverageCounts;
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

const emptyCoverage = (): CoverageCounts => ({ active: 0, degraded: 0, disabled: 0 });

export function normalizeTaxonomyItem(item: TaxonomyItem): TaxonomyItem {
  return {
    ...item,
    aliases: item.aliases ?? [],
    coverage: { ...emptyCoverage(), ...(item.coverage ?? {}) },
  };
}
