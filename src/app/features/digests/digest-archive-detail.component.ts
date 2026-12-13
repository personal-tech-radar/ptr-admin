import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api/admin-api.service';
import { DigestArchive } from '../../core/api/admin-digest.models';
import { apiError } from '../../core/api/api-error';

@Component({
  selector: 'app-digest-archive-detail',
  imports: [DatePipe, RouterLink],
  templateUrl: './digest-archive-detail.component.html',
  styleUrl: './digest-archive-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DigestArchiveDetailComponent {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly archive = signal<DigestArchive | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  constructor() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.api
      .digestArchive(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (archive) => {
          this.archive.set(archive);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(apiError(error, 'Archived digest could not be loaded.'));
          this.loading.set(false);
        },
      });
  }
}
