import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../core/api/admin-api.service';
import { DashboardOverview } from '../../core/api/admin-dashboard.models';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  private readonly api = inject(AdminApiService);
  readonly overview = signal<DashboardOverview | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly period = signal<'24h' | '7d' | '30d'>('24h');

  constructor() {
    this.load();
  }

  private load() {
    this.loading.set(true);
    this.error.set('');
    this.api.dashboard(this.period()).subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('The dashboard could not be refreshed. Try again.');
      },
    });
  }

  refresh() {
    this.load();
  }

  setPeriod(value: string) {
    if (value === '7d' || value === '30d') this.period.set(value);
    else this.period.set('24h');
    this.load();
  }
}
