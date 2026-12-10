import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { AdminDashboardOverviewDto } from '../../core/api/admin-dashboard.models';
import { DashboardComponent } from './dashboard.component';

const period = (registered: number) => ({
  users: { registered, verified: 0, onboarded: 0, dau: 0, wau: 0, mau: 0 },
  sources: { total: 0, active: 0, candidate: 0, degraded: 0, disabled: 0 },
  candidates: { total: 0, pending: 0, verified: 0, rejected: 0, active: 0 },
  sourceTypes: { rss: 0, atom: 0, web: 0 },
  articles: { discovered: 0, analyzed: 0, failed: 0, pending: 0 },
  digests: { sent: 0, failed: 0, skipped: 0, directions: { discover: 0, protect: 0 } },
  signals: { opens: 0, saves: 0, useful: 0, notUseful: 0 },
});

const overview: AdminDashboardOverviewDto = {
  selectedPeriod: '24h',
  users: 10,
  sources: 20,
  sourceCandidates: 3,
  articles: 40,
  digests: 5,
  failedJobs: 1,
  backendHealth: { status: 'ok', uptimeSeconds: 60 },
  queueHealth: {},
  directions: { discover: 1, protect: 2 },
  sourceMetrics: { total: 20, active: 10, candidate: 3, degraded: 1, disabled: 6 },
  candidateMetrics: { total: 3, pending: 1, verified: 1, rejected: 0, active: 1 },
  allTime: period(100),
  last24h: period(24),
  last7d: period(70),
  last30d: period(300),
  generatedAt: '2026-12-10T00:00:00.000Z',
};

describe('DashboardComponent', () => {
  it('switches the rendered metrics to the selected DTO period block', async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        { provide: AdminApiService, useValue: { dashboard: () => of(overview) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of({ get: () => '24h' }) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const component = fixture.componentInstance;
    expect(component.selectedMetrics()?.users.registered).toBe(24);
    component.period.set('7d');
    fixture.detectChanges();
    expect(component.selectedMetrics()?.users.registered).toBe(70);
    component.period.set('30d');
    fixture.detectChanges();
    expect(component.selectedMetrics()?.users.registered).toBe(300);
  });
});
