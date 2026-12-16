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
import {
  EMPTY,
  Observable,
  TimeoutError,
  catchError,
  finalize,
  of,
  switchMap,
  timeout,
} from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import {
  AdminDigest,
  AdminPreviewResult,
  AdminReplayDailyResult,
  AdminReplayWorkweekResult,
} from '../../core/api/admin-digest.models';
import { AdminUser } from '../../core/api/admin-user.models';
import { apiError } from '../../core/api/api-error';
import { ToastService } from '../../core/toast.service';
import { TableRowLinkDirective } from '../../shared/directives/table-row-link.directive';

const filterKeys = [
  'status',
  'type',
  'email',
  'deliveryMode',
  'createdFrom',
  'createdTo',
  'sentFrom',
  'sentTo',
  'updatedFrom',
  'updatedTo',
];

export function replayFridayValidationMessage(value: string): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return 'Enter a date in YYYY-MM-DD format.';

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (year === 0 || month < 1 || month > 12 || day < 1 || day > daysInMonth) {
    return 'Enter a real calendar date.';
  }
  if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() !== 5) {
    return 'Choose a Friday.';
  }
  return '';
}

export function normalizedEmail(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function userLocalDate(timezone: string | null): string | null {
  if (!timezone) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values['year']}-${values['month']}-${values['day']}`;
  } catch {
    return null;
  }
}

export function testDigestDateValidation(
  value: string,
  type: 'daily' | 'weekly',
  timezone: string | null,
): string {
  if (!value) return 'Choose a completed date.';
  const calendarError = replayFridayValidationMessage(value);
  if (calendarError && calendarError !== 'Choose a Friday.') return calendarError;
  const today = userLocalDate(timezone);
  if (!today) return 'The selected user has no valid timezone.';
  if (value >= today) return 'Choose a completed date before today.';
  if (type === 'weekly' && new Date(`${value}T00:00:00Z`).getUTCDay() !== 5) {
    return 'Weekly test digests require a completed Friday.';
  }
  return '';
}

export type TestDigestResultKind = 'success' | 'failed' | 'skipped';

export function testDigestResultKind(result: AdminPreviewResult): TestDigestResultKind {
  const status = result.status.toLocaleLowerCase();
  if (status.includes('skipped')) return 'skipped';
  if (!result.accepted || status.includes('failed')) return 'failed';
  return 'success';
}

@Component({
  selector: 'app-digests',
  imports: [DatePipe, FormsModule, RouterLink, TableRowLinkDirective],
  templateUrl: './digests.component.html',
  styleUrl: './digests.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DigestsComponent {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  private readonly sendDialog = viewChild<ElementRef<HTMLDialogElement>>('sendDialog');
  readonly digests = signal<AdminDigest[]>([]);
  readonly users = signal<AdminUser[]>([]);
  readonly loading = signal(true);
  readonly pending = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  filters: Record<string, string> = {};
  userSearch = '';
  previewUserId = '';
  previewType: 'daily' | 'weekly' = 'daily';
  testDate = '';
  readonly selectedUser = signal<AdminUser | null>(null);
  readonly sendError = signal('');
  readonly sendResult = signal<AdminPreviewResult | null>(null);
  readonly sendPending = signal(false);
  replayDate = '';
  replayFriday = '';
  readonly replayFridayError = signal('');
  readonly dailyReplay = signal<AdminReplayDailyResult | null>(null);
  readonly workweekReplay = signal<AdminReplayWorkweekResult | null>(null);

  constructor() {
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          this.page.set(Math.max(1, Number(params.get('page')) || 1));
          this.filters = Object.fromEntries(filterKeys.map((key) => [key, params.get(key) ?? '']));
          this.loading.set(true);
          this.error.set('');
          return this.api.digests(this.query(params)).pipe(
            catchError((error: unknown) => {
              this.loading.set(false);
              this.error.set(apiError(error, 'Digests could not be loaded.'));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.digests.set(result.data);
        this.total.set(result.meta.total);
        this.totalPages.set(Math.max(1, result.meta.totalPages));
        this.loading.set(false);
      });
  }

  private query(params: ParamMap): Record<string, unknown> {
    const query: Record<string, unknown> = { page: this.page(), limit: 20 };
    for (const key of filterKeys) {
      const value = params.get(key);
      if (value) query[key] = value;
    }
    return query;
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

  openSendDialog() {
    if (this.sendPending()) return;
    this.userSearch = '';
    this.testDate = '';
    this.previewType = 'daily';
    this.selectedUser.set(null);
    this.sendError.set('');
    this.sendResult.set(null);
    this.sendDialog()?.nativeElement.showModal();
  }

  closeSendDialog() {
    if (this.sendPending()) return;
    this.sendDialog()?.nativeElement.close();
  }

  userEmailChanged() {
    this.selectedUser.set(null);
    this.previewUserId = '';
    this.sendResult.set(null);
    this.sendError.set('');
  }

  private lookupExactUser(email: string, page: number): Observable<AdminUser | null> {
    return this.api.users({ email, page, limit: 20 }).pipe(
      switchMap((result) => {
        const match = result.data.find((user) => normalizedEmail(user.email) === email);
        if (match) return of(match);
        return page < result.meta.totalPages ? this.lookupExactUser(email, page + 1) : of(null);
      }),
    );
  }

  validateTestDate() {
    const user = this.selectedUser();
    return testDigestDateValidation(this.testDate, this.previewType, user?.timezone ?? null);
  }

  openNativeDatePicker = (event: Event) => {
    if (this.sendPending()) return;
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement) || input.disabled || input.type !== 'date') return;
    if ('showPicker' in input && typeof input.showPicker === 'function') input.showPicker();
  };

  sendTestDigest() {
    const email = normalizedEmail(this.userSearch);
    if (!email || this.sendPending()) {
      this.sendError.set('Enter a user email address.');
      return;
    }
    this.sendPending.set(true);
    this.sendError.set('');
    this.sendResult.set(null);
    this.selectedUser.set(null);
    this.lookupExactUser(email, 1)
      .pipe(
        switchMap((user) => {
          if (!user) {
            this.sendError.set('No ordinary user matches that exact email address.');
            return EMPTY;
          }
          this.users.set([user]);
          this.previewUserId = user.id;
          this.selectedUser.set(user);
          const dateError = this.validateTestDate();
          if (dateError) {
            this.sendError.set(dateError);
            return EMPTY;
          }
          return this.api.triggerDigest({
            userId: user.id,
            type: this.previewType,
            date: this.testDate,
          });
        }),
        timeout({ first: 90000 }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.sendPending.set(false)),
      )
      .subscribe({
        next: (digest) => {
          this.sendResult.set(digest);
          if (testDigestResultKind(digest) === 'success') {
            this.toasts.success(
              digest.queued ? 'Test digest accepted and queued.' : 'Test digest accepted.',
            );
          }
        },
        error: (error: unknown) => {
          this.sendError.set(
            this.isUnknownDeliveryError(error)
              ? 'Delivery outcome is unknown. Check the digest list before retrying; no automatic retry was made.'
              : apiError(error, 'Test digest could not be sent.'),
          );
        },
      });
  }

  readonly testDigestResultKind = testDigestResultKind;

  private isUnknownDeliveryError(error: unknown): boolean {
    if (error instanceof TimeoutError) return true;
    if (!error || typeof error !== 'object' || !('status' in error)) return false;
    const status = error.status;
    return (
      status === 0 ||
      status === 408 ||
      status === 504 ||
      (typeof status === 'number' && status >= 500)
    );
  }

  preventDialogCancel(event: Event) {
    if (this.sendPending()) event.preventDefault();
  }

  replayDatedDaily() {
    if (!this.previewUserId || !this.replayDate || this.pending()) return;
    this.startReplay();
    this.api
      .replayDaily({ userId: this.previewUserId, date: this.replayDate })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.dailyReplay.set(result);
          this.pending.set(false);
          this.toasts.success(
            'Daily replay accepted. An existing snapshot was reused when available; delivery was queued only if needed.',
          );
        },
        error: (error: unknown) =>
          this.finishReplayError(error, 'Daily replay could not be created.'),
      });
  }

  replayWorkweek() {
    const fridayError = replayFridayValidationMessage(this.replayFriday);
    this.replayFridayError.set(fridayError);
    if (!this.previewUserId || !this.replayFriday || fridayError || this.pending()) return;
    this.startReplay();
    this.api
      .replayWorkweek({ userId: this.previewUserId, friday: this.replayFriday })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.workweekReplay.set(result);
          this.pending.set(false);
          this.toasts.success(
            'Workweek replay accepted. Existing snapshots were reused where available; delivery was queued only for unsent snapshots.',
          );
        },
        error: (error: unknown) =>
          this.finishReplayError(error, 'Workweek replay could not be created.'),
      });
  }

  private startReplay() {
    this.pending.set(true);
    this.error.set('');
    this.dailyReplay.set(null);
    this.workweekReplay.set(null);
  }

  private finishReplayError(error: unknown, fallback: string) {
    this.pending.set(false);
    this.error.set(apiError(error, fallback));
  }

  validateReplayFriday(value: string) {
    this.replayFridayError.set(replayFridayValidationMessage(value));
  }
}
