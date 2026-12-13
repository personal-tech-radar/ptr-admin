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
