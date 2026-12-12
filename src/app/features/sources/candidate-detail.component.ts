import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api/admin-api.service';
import { apiError } from '../../core/api/api-error';
import { ToastService } from '../../core/toast.service';
import { SourceCandidate } from '../../core/api/admin-source.models';

@Component({
  selector: 'app-candidate-detail',
  imports: [DatePipe, RouterLink],
  templateUrl: './candidate-detail.component.html',
  styleUrl: './source-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CandidateDetailComponent {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  readonly candidate = signal<SourceCandidate | null>(null);
  readonly loading = signal(true);
  readonly pending = signal(false);
  readonly error = signal('');
  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';

  constructor() {
    this.load();
  }

  label(value: string): string {
    return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  directions(values: string[] | null | undefined): string {
    return values?.length ? values.map((value) => this.label(value)).join(' · ') : 'None';
  }

  rejectionReason(code: string | null): string {
    if (!code) return 'None';
    const reasons: Record<string, string> = {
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
    return reasons[code] ?? this.label(code);
  }

  load() {
    this.loading.set(true);
    this.api
      .candidate(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (candidate) => {
          this.candidate.set(candidate);
          this.loading.set(false);
          this.error.set('');
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiError(error, 'The candidate could not be loaded.'));
        },
      });
  }

  retry() {
    if (this.pending()) return;
    this.pending.set(true);
    this.api
      .retryCandidate(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pending.set(false);
          this.toasts.success('Onboarding retry accepted.');
          this.load();
        },
        error: (error: unknown) => {
          this.pending.set(false);
          this.error.set(apiError(error, 'The retry could not be submitted.'));
        },
      });
  }
}
