import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { loadAllUserTechnologyInterestSelections } from './user-taxonomy-pagination';

function selection(page: number, index: number) {
  return {
    userId: `user-${page}-${index}`,
    userEmail: 'admin@example.com',
    technologyInterestId: `taxonomy-${page}-${index}`,
    technologyInterestName: `Taxonomy ${page}-${index}`,
    technologyInterestKind: 'technology' as const,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('loadAllUserTechnologyInterestSelections', () => {
  it('loads every API page beyond the old 1000-item limit', () => {
    const calls: number[] = [];
    const selections = Array.from({ length: 11 }, (_, page) =>
      Array.from({ length: 101 }, (_, index) => selection(page + 1, index)),
    );

    loadAllUserTechnologyInterestSelections((page) => {
      calls.push(page);
      return of({
        data: selections[page - 1],
        meta: { page, limit: 100, total: 1111, totalPages: 11 },
      });
    }).subscribe((result) => {
      expect(result).toHaveLength(1111);
    });

    expect(calls).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('stops when the API repeats a page instead of looping forever', () => {
    const calls: number[] = [];

    loadAllUserTechnologyInterestSelections((page) => {
      calls.push(page);
      return of({
        data: [selection(1, 0)],
        meta: { page: 1, limit: 100, total: 3, totalPages: 3 },
      });
    }).subscribe((result) => {
      expect(result).toHaveLength(1);
    });

    expect(calls).toEqual([1, 2]);
  });
});
