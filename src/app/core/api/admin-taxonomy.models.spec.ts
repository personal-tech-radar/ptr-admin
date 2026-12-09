import { normalizeTaxonomyItem } from './admin-taxonomy.models';

describe('taxonomy coverage normalization', () => {
  const item = {
    id: 'topic-1',
    kind: 'technology' as const,
    name: 'Angular',
    aliases: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('does not invent zero coverage when the taxonomy contract has no coverage', () => {
    expect(normalizeTaxonomyItem(item).coverage).toBeNull();
  });

  it('preserves candidate and operational coverage supplied by the backend', () => {
    const coverage = { candidate: 2, active: 3, degraded: 1, disabled: 4 };
    expect(normalizeTaxonomyItem({ ...item, coverage }).coverage).toEqual(coverage);
  });
});
