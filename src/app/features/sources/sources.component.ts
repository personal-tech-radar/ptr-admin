import { DatePipe } from '@angular/common';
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
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { EMPTY, Observable, catchError, switchMap } from 'rxjs';
import { AdminApiService, Page } from '../../core/api/admin-api.service';
import { apiError } from '../../core/api/api-error';
import { ToastService } from '../../core/toast.service';
import { TableRowLinkDirective } from '../../shared/directives/table-row-link.directive';
import {
  AdminSource,
  CreateSource,
  SourceCandidate,
  SourceDirection,
  SourcePage,
  SourceType,
} from '../../core/api/admin-source.models';
import { AdminBulkSelection } from '../../core/api/admin-bulk.models';

type SourceTab = 'sources' | 'candidates';
type SourceFilters = Record<string, string>;
const sourceFilterKeys = ['status', 'type', 'enabled', 'includeDeleted'];
const candidateFilterKeys = ['status'];

@Component({
  selector: 'app-sources',
  imports: [DatePipe, FormsModule, RouterLink, TableRowLinkDirective],
  templateUrl: './sources.component.html',
  styleUrl: './sources.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SourcesComponent {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  private readonly createDialog = viewChild<ElementRef<HTMLDialogElement>>('createDialog');
  private readonly actionDialog = viewChild<ElementRef<HTMLDialogElement>>('actionDialog');

  readonly tab = signal<SourceTab>('sources');
  readonly sources = signal<AdminSource[]>([]);
  readonly candidates = signal<SourceCandidate[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly filterOptionsError = signal('');
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly createdId = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly createError = signal('');
  readonly selectedIds = signal<Set<string>>(new Set());
  readonly actionPending = signal(false);
  readonly actionError = signal('');
  readonly actionResult = signal('');
  readonly actionDetails = signal<string[]>([]);
  readonly selectionScope = signal<'none' | 'selected' | 'all'>('none');
  actionScope: AdminBulkSelection = 'selected';
  filters: SourceFilters = {};
  createForm: CreateSource = {
    name: '',
    url: '',
    type: 'rss',
  };

  readonly sourceTypes: SourceType[] = ['rss', 'atom', 'web'];

  constructor() {
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          const tab: SourceTab = params.get('tab') === 'candidates' ? 'candidates' : 'sources';
          this.tab.set(tab);
          if (tab === 'candidates') this.clearSelection();
          else this.resetExplicitSelectionForView();
          this.page.set(Math.max(1, Number(params.get('page')) || 1));
          const keys = tab === 'sources' ? sourceFilterKeys : candidateFilterKeys;
          this.filters = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? '']));
          this.loading.set(true);
          this.error.set('');
          const query = this.query(params, keys);
          const request: Observable<SourcePage | Page<SourceCandidate>> =
            tab === 'sources' ? this.api.sources(query) : this.api.candidates(query);
          return request.pipe(
            catchError((error: unknown) => {
              this.loading.set(false);
              this.error.set(apiError(error, 'The list could not be loaded.'));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (this.tab() === 'sources') {
          const page = result as SourcePage;
          this.sources.set(page.data);
          this.resetExplicitSelectionForView();
        } else {
          this.candidates.set((result as Page<SourceCandidate>).data);
        }
        this.total.set(result.meta.total);
        this.totalPages.set(Math.max(1, result.meta.totalPages));
        this.loading.set(false);
      });
  }

  private query(params: ParamMap, keys: string[]): Record<string, unknown> {
    const query: Record<string, unknown> = { page: this.page(), limit: 20 };
    for (const key of keys) {
      const value = params.get(key);
      if (value) query[key] = value;
    }
    return query;
  }

  setTab(tab: SourceTab) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: tab === 'candidates' ? { tab } : {},
    });
  }

  applyFilters() {
    const queryParams = Object.fromEntries(
      Object.entries(this.filters).filter(([, value]) => value),
    );
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        ...queryParams,
        ...(this.tab() === 'candidates' ? { tab: 'candidates' } : {}),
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

  openIngestion() {
    this.actionError.set('');
    this.actionResult.set('');
    this.actionDetails.set([]);
    this.actionScope =
      this.selectionScope() === 'all' ? 'all' : this.selectedIds().size ? 'selected' : 'all';
    this.actionDialog()?.nativeElement.showModal();
  }

  closeIngestion() {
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
        this.sources()
          .map((source) => source.id)
          .filter((sourceId) => sourceId !== id),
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
    const count = this.sources().filter((source) => this.isSelected(source.id)).length;
    return count === 0 ? 'none' : 'some';
  }

  ingestSelected() {
    const ids = [...this.selectedIds()];
    if (this.actionPending() || (this.actionScope === 'selected' && !ids.length)) return;
    this.actionPending.set(true);
    this.actionError.set('');
    this.actionResult.set('');
    this.actionDetails.set([]);
    this.api
      .ingestSourcesBulk(this.actionScope, this.actionScope === 'selected' ? ids : undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.actionPending.set(false);
          this.actionResult.set(this.bulkResult(result));
          this.actionDetails.set(
            result.details.map(
              (detail) =>
                `${this.sources().find((source) => source.id === detail.id)?.name ?? detail.id}: ${detail.outcome} — ${detail.reason}`,
            ),
          );
          if (result.failed === 0) this.toasts.success(this.bulkResult(result));
          this.clearSelection();
        },
        error: (error: unknown) => {
          this.actionPending.set(false);
          this.actionError.set(this.bulkError(error, 'Ingestion'));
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
    if (this.submitting()) return;
    this.submitting.set(true);
    this.createError.set('');
    this.api
      .createSource(this.createForm)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (source) => {
          this.submitting.set(false);
          this.closeCreate();
          this.createdId.set(source.id);
          this.toasts.success(`Created ${source.name}.`);
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { q: source.name, page: 1 },
          });
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.createError.set(apiError(error, 'The source could not be created.'));
        },
      });
  }

  engagement(source: AdminSource): string {
    return source.includedSignalCount > 0 ? String(source.interactionScore) : '—';
  }

  label(value: string): string {
    return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  maturityLabel(maturity: AdminSource['maturity']): string {
    return maturity === 'active' ? 'Promoted' : 'Trial source';
  }

  healthLabel(status: AdminSource['status']): string {
    switch (status) {
      case 'active':
        return 'Fetching';
      case 'degraded':
        return 'Needs attention';
      case 'disabled':
        return 'Disabled';
    }
  }

  candidateStatusLabel(status: SourceCandidate['status']): string {
    switch (status) {
      case 'active':
        return 'Activated';
      case 'verified':
        return 'Verified';
      case 'rejected':
        return 'Rejected';
      case 'pending':
        return 'Pending';
    }
  }

  directions(values: SourceDirection[] | null | undefined): string {
    return values?.length ? values.map((value) => this.label(value)).join(' · ') : 'None';
  }

  coverage(source: AdminSource): string {
    const entries = [...source.associatedTechnologies, ...source.associatedInterests].map(
      (entry) => entry.name,
    );
    return entries.length ? entries.join(' · ') : 'No taxonomy coverage';
  }

  candidateReason(candidate: SourceCandidate): string {
    if (candidate.rejectionCode) {
      const rejectionReasons: Record<string, string> = {
        duplicate_source: 'Already represented by an existing source',
        duplicate: 'Already represented by an existing source',
        invalid_url: 'Use a valid public source URL',
        inaccessible: 'Could not reach the source; check the URL or availability',
        unreachable: 'Could not reach the source; check the URL or availability',
        timeout: 'The source timed out; retry when it is available',
        unsupported_type: 'The source type is not supported',
        no_publications: 'No eligible publications were found',
        no_articles: 'No eligible articles were found',
        extraction_failed: 'Publication content could not be extracted',
        taxonomy_mismatch: 'The source did not match the requested taxonomy',
        processing_failed: 'Verification processing failed; retry the candidate',
        invalid_entry_point: 'The proposed URL is not a valid source entry point',
        blocked: 'The source blocked verification',
      };
      return rejectionReasons[candidate.rejectionCode] ?? this.label(candidate.rejectionCode);
    }
    if (candidate.validationError) return 'Validation failed';
    if (candidate.status === 'pending') return 'Awaiting verification';
    if (candidate.status === 'active') return 'Accepted and activated';
    return 'Verified';
  }
}
