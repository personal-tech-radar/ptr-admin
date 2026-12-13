import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api/admin-api.service';
import { DigestArchiveSummary } from '../../core/api/admin-digest.models';
import { apiError } from '../../core/api/api-error';

@Component({
  selector: 'app-digest-archive',
  imports: [DatePipe, RouterLink],
  templateUrl: './digest-archive.component.html',
  styleUrl: './digest-archive.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DigestArchiveComponent {
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly archives = signal<DigestArchiveSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  constructor() {
    this.api
      // The archive is a read-only historical view without pagination controls. Load the full
      // retained history so older original email bodies remain discoverable from this screen.
      .digestArchives({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.archives.set(result.data);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(apiError(error, 'Digest archive could not be loaded.'));
          this.loading.set(false);
        },
      });
  }
}
