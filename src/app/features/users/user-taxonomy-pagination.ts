import { EMPTY, Observable, defer } from 'rxjs';
import { expand, filter, map, reduce } from 'rxjs/operators';
import { Page } from '../../core/api/admin-api.service';
import { UserTechnologyInterestSelection } from '../../core/api/admin-user.models';

export const USER_SELECTION_PAGE_SIZE = 100;
const MAX_SELECTION_PAGES = 1000;

export function loadAllUserTechnologyInterestSelections(
  fetchPage: (page: number) => Observable<Page<UserTechnologyInterestSelection>>,
): Observable<UserTechnologyInterestSelection[]> {
  return defer(() => {
    const requestedPages = new Set([1]);
    const emittedPages = new Set<number>();

    return fetchPage(1).pipe(
      expand((response) => {
        const currentPage = response.meta.page;
        const totalPages = response.meta.totalPages;
        const nextPage = currentPage + 1;

        if (
          !Number.isInteger(currentPage) ||
          !Number.isInteger(totalPages) ||
          currentPage < 1 ||
          totalPages < currentPage ||
          !requestedPages.has(currentPage) ||
          requestedPages.size >= MAX_SELECTION_PAGES ||
          nextPage > totalPages ||
          requestedPages.has(nextPage)
        ) {
          return EMPTY;
        }

        requestedPages.add(nextPage);
        return fetchPage(nextPage);
      }),
      filter((response) => {
        if (emittedPages.has(response.meta.page)) return false;
        emittedPages.add(response.meta.page);
        return true;
      }),
      map((response) => response.data),
      reduce(
        (selections, page) => selections.concat(page),
        [] as UserTechnologyInterestSelection[],
      ),
    );
  });
}
