import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  distinctUntilChanged,
  map,
  merge,
  switchMap,
  timer,
  of,
} from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { QueueName } from '../../core/api/admin-job.models';
import {
  AdminDashboardOverviewDto,
  AdminDashboardPeriodMetrics,
  AdminPeriod,
} from '../../core/api/admin-dashboard.models';

type SourceGroup = 'rss' | 'atom' | 'web';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refreshRequest = new Subject<void>();

  readonly periods: { value: AdminPeriod; label: string }[] = [
    { value: '24h', label: '24 hours' },
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' },
  ];
  readonly sourceGroupOrder: SourceGroup[] = ['rss', 'atom', 'web'];
  readonly sourceGroupLabels: Record<SourceGroup, string> = {
    rss: 'RSS',
    atom: 'Atom',
    web: 'Web',
  };
  readonly sourceGroupDescriptions: Record<SourceGroup, string> = {
    rss: 'Sources using RSS feeds.',
    atom: 'Sources using Atom feeds.',
    web: 'Sources discovered from websites.',
  };
  readonly period = signal<AdminPeriod>('24h');
  readonly overview = signal<AdminDashboardOverviewDto | null>(null);
  readonly selectedMetrics = computed<AdminDashboardPeriodMetrics | null>(() => {
    const data = this.overview();
    if (!data) return null;
    return this.period() === '7d'
      ? data.last7d
      : this.period() === '30d'
        ? data.last30d
        : data.last24h;
  });
  readonly loading = signal(true);
  readonly error = signal('');
  readonly lastUpdated = signal<Date | null>(null);
  readonly queueNames: QueueName[] = [
    'feed-fetch',
    'web-source-browser-fetch',
    'article-analysis',
    'taxonomy-source-discovery',
    'digest',
  ];
  readonly queueLabels: Record<QueueName, string> = {
    'feed-fetch': 'Feed fetch',
    'web-source-browser-fetch': 'Web source fetch',
    'article-analysis': 'Article analysis',
    'taxonomy-source-discovery': 'Source discovery',
    digest: 'Digest delivery',
  };

  constructor() {
    this.route.queryParamMap
      .pipe(
        map((params): AdminPeriod => {
          const requested = params.get('period');
          return requested === '7d' || requested === '30d' ? requested : '24h';
        }),
        distinctUntilChanged(),
        switchMap((period) => {
          this.period.set(period);
          this.overview.set(null);
          return merge(of(null), timer(10000, 10000), this.refreshRequest).pipe(
            switchMap(() => {
              this.loading.set(this.overview() === null);
              return this.api.dashboard(period).pipe(
                catchError(() => {
                  this.loading.set(false);
                  this.error.set('The dashboard could not be refreshed. Try again.');
                  return EMPTY;
                }),
              );
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((overview) => {
        this.overview.set(overview);
        this.lastUpdated.set(new Date());
        this.loading.set(false);
        this.error.set('');
      });
  }

  setPeriod(value: string) {
    if (value === '24h' || value === '7d' || value === '30d') {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { period: value } });
    }
  }

  refresh() {
    this.refreshRequest.next();
  }

  uptime(seconds: number): string {
    return `${Math.floor(seconds / 86400)}d ${Math.floor(seconds / 3600) % 24}h ${Math.floor(seconds / 60) % 60}m`;
  }
}
