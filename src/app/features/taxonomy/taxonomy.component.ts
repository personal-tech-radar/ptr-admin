import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { apiError } from '../../core/api/api-error';
import { ToastService } from '../../core/toast.service';
import { normalizeTaxonomyItem, TaxonomyItem } from '../../core/api/admin-taxonomy.models';
import { TableRowLinkDirective } from '../../shared/directives/table-row-link.directive';
import { SourceCoverage } from '../../core/api/admin-source.models';
import { AdminBulkSelection } from '../../core/api/admin-bulk.models';

@Component({
  selector: 'app-taxonomy',
  imports: [FormsModule, RouterLink, TableRowLinkDirective],
  templateUrl: './taxonomy.component.html',
  styleUrl: './taxonomy.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxonomyComponent {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  private readonly createDialog = viewChild<ElementRef<HTMLDialogElement>>('createDialog');
  private readonly actionDialog = viewChild<ElementRef<HTMLDialogElement>>('actionDialog');
  readonly taxonomy = signal<TaxonomyItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly createError = signal('');
  readonly pending = signal(false);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly coverage = signal<Record<string, SourceCoverage>>({});
  readonly coverageLoading = signal(false);
  readonly coverageUnavailable = signal(false);
  readonly selectedIds = signal<Set<string>>(new Set());
  readonly actionPending = signal(false);
  readonly actionError = signal('');
  readonly actionResult = signal('');
  readonly actionDetails = signal<string[]>([]);
  readonly selectionScope = signal<'none' | 'selected' | 'all'>('none');
  actionScope: AdminBulkSelection = 'selected';
  readonly createForm: { name: string; kind: 'technology' | 'interest' } = {
    name: '',
    kind: 'technology',
  };
  filters: Record<string, string> = {};

  constructor() {
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          this.page.set(Math.max(1, Number(params.get('page')) || 1));
          const keys = ['q', 'kind'];
          this.filters = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? '']));
          this.resetExplicitSelectionForView();
          this.loading.set(true);
          this.error.set('');
          const query: Record<string, unknown> = { page: this.page(), limit: 20 };
          for (const key of keys) {
            const value = params.get(key);
            if (value) query[key] = value;
          }
          return this.api.taxonomy(query).pipe(
            catchError((error: unknown) => {
              this.loading.set(false);
              this.error.set(apiError(error, 'Taxonomy data could not be loaded.'));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.taxonomy.set(result.data.map(normalizeTaxonomyItem));
        this.resetExplicitSelectionForView();
        this.total.set(result.meta.total);
        this.totalPages.set(Math.max(1, result.meta.totalPages));
        this.loading.set(false);
        this.loadCoverage();
      });
  }

  private loadCoverage() {
    this.coverageLoading.set(true);
    this.coverageUnavailable.set(false);
    this.api
      .sourceCoverage({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const rows = result.data.filter((row) => this.hasCoverageContract(row));
          this.coverage.set(Object.fromEntries(rows.map((row) => [row.technologyInterestId, row])));
          this.coverageUnavailable.set(rows.length !== result.data.length);
          this.coverageLoading.set(false);
        },
        error: () => {
          this.coverage.set({});
          this.coverageUnavailable.set(true);
          this.coverageLoading.set(false);
        },
      });
  }

  private hasCoverageContract(row: SourceCoverage): boolean {
    return [
      row.candidateSources,
      row.activeSources,
      row.degradedSources,
      row.disabledSources,
    ].every((value) => typeof value === 'number' && Number.isFinite(value));
  }

  coverageFor(id: string): SourceCoverage | null {
    return this.coverage()[id] ?? null;
  }

  applyFilters() {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        ...Object.fromEntries(Object.entries(this.filters).filter(([, value]) => value)),
        page: 1,
      },
    });
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  openCreate() {
    this.createError.set('');
    this.createDialog()?.nativeElement.showModal();
  }

  openDiscovery() {
    this.actionError.set('');
    this.actionResult.set('');
    this.actionDetails.set([]);
    this.actionScope =
      this.selectionScope() === 'all' ? 'all' : this.selectedIds().size ? 'selected' : 'all';
    this.actionDialog()?.nativeElement.showModal();
  }

  closeDiscovery() {
    if (!this.actionPending()) this.actionDialog()?.nativeElement.close();
  }

  preventActionCancel(event: Event) {
    if (this.actionPending()) event.preventDefault();
  }

  isSelected(id: string): boolean {
    return this.selectionScope() === 'all' || this.selectedIds().has(id);
  }

  toggleSelection(id: string, checked: boolean) {
    if (this.selectionScope() === 'all' && !checked) {
      const remainingIds = new Set(
        this.taxonomy()
          .map((item) => item.id)
          .filter((itemId) => itemId !== id),
      );
      this.selectedIds.set(remainingIds);
      this.selectionScope.set(remainingIds.size ? 'selected' : 'none');
      return;
    }
    this.selectedIds.update((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    this.selectionScope.set(checked || this.selectedIds().size ? 'selected' : 'none');
  }

  togglePage(checked: boolean) {
    if (checked) {
      this.selectedIds.set(new Set());
      this.selectionScope.set('all');
    } else this.clearSelection();
  }

  pageSelectionState(): 'none' | 'some' | 'all' {
    if (this.selectionScope() === 'all') return 'all';
    const count = this.taxonomy().filter((item) => this.isSelected(item.id)).length;
    return count === 0 ? 'none' : 'some';
  }

  discoverSelected() {
    const ids = [...this.selectedIds()];
    if (this.actionPending() || (this.actionScope === 'selected' && !ids.length)) return;
    this.actionPending.set(true);
    this.actionError.set('');
    this.actionResult.set('');
    this.actionDetails.set([]);
    this.api
      .discoverSourcesBulk(this.actionScope, this.actionScope === 'selected' ? ids : undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.actionPending.set(false);
          this.actionResult.set(this.bulkResult(result));
          this.actionDetails.set(
            result.details.map(
              (detail) =>
                `${this.taxonomy().find((item) => item.id === detail.id)?.name ?? detail.id}: ${detail.outcome} — ${detail.reason}`,
            ),
          );
          if (result.failed === 0) this.toasts.success(this.bulkResult(result));
          this.clearSelection();
        },
        error: (error: unknown) => {
          this.actionPending.set(false);
          this.actionError.set(this.bulkError(error, 'Source discovery'));
        },
      });
  }

  private clearSelection() {
    this.selectionScope.set('none');
    this.selectedIds.set(new Set());
  }

  private resetExplicitSelectionForView() {
    if (this.selectionScope() === 'selected') this.clearSelection();
  }

  private bulkResult(result: {
    matched: number;
    accepted: number;
    alreadyQueued: number;
    skipped: number;
    failed: number;
    detailsTruncated: boolean;
  }): string {
    const suffix = result.detailsTruncated ? ' Some item details were truncated.' : '';
    return `${result.accepted} queued, ${result.alreadyQueued} already queued, ${result.skipped} skipped, ${result.failed} failed.${suffix}`;
  }

  private bulkError(error: unknown, action: string): string {
    const status =
      typeof error === 'object' && error !== null && 'status' in error ? Number(error.status) : 0;
    const definitiveClientError = [400, 401, 403, 404, 409, 422].includes(status);
    return definitiveClientError
      ? apiError(error, `${action} could not be queued.`)
      : `${action} request outcome is unknown${status ? ` (HTTP ${status})` : ''}; some work may have been accepted. Do not automatically replay it.`;
  }

  closeCreate() {
    this.createDialog()?.nativeElement.close();
  }

  create() {
    if (!this.createForm.name.trim() || this.pending()) return;
    this.pending.set(true);
    this.createError.set('');
    this.api
      .createTaxonomy({ name: this.createForm.name.trim(), kind: this.createForm.kind })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.pending.set(false);
          this.closeCreate();
          this.toasts.success(result.message);
          void this.router.navigate(['/taxonomy', result.taxonomy.id]);
        },
        error: (error: unknown) => {
          this.pending.set(false);
          this.createError.set(apiError(error, 'Topic could not be created.'));
        },
      });
  }
}
