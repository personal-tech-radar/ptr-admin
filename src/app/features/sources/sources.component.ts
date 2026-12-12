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
