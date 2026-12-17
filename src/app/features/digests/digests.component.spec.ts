import { ActivatedRoute, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdminApiService } from '../../core/api/admin-api.service';
import { ToastService } from '../../core/toast.service';
import {
  DigestsComponent,
  normalizedEmail,
  replayFridayValidationMessage,
  testDigestResultKind,
  testDigestDateValidation,
} from './digests.component';

describe('digest replay date validation', () => {
  it('accepts only real Fridays', () => {
    expect(replayFridayValidationMessage('2026-12-11')).toBe('');
    expect(replayFridayValidationMessage('2026-12-10')).toBe('Choose a Friday.');
    expect(replayFridayValidationMessage('2026-02-30')).toBe('Enter a real calendar date.');
  });

  it('does not report an error before a date is entered', () => {
    expect(replayFridayValidationMessage('')).toBe('');
  });
});

describe('test digest modal rules', () => {
  it('classifies failed, skipped, and accepted response states defensively', () => {
    expect(
      testDigestResultKind({
        accepted: false,
        digestId: 'failed-1',
        status: 'failed',
        queued: false,
        reused: true,
      }),
    ).toBe('failed');
    expect(
      testDigestResultKind({
        accepted: true,
        digestId: 'failed-2',
        status: 'FAILED',
        queued: false,
        reused: true,
      }),
    ).toBe('failed');
    expect(
      testDigestResultKind({
        accepted: false,
        digestId: 'skipped-1',
        status: 'skipped_empty',
        queued: false,
        reused: true,
      }),
    ).toBe('skipped');
    expect(
      testDigestResultKind({
        accepted: true,
        digestId: 'sent-1',
        status: 'sent',
        queued: false,
        reused: true,
      }),
    ).toBe('success');
  });

  it('normalizes email only for exact matching, never fuzzy matching', () => {
    expect(normalizedEmail('  User@Example.COM ')).toBe('user@example.com');
    const requested = normalizedEmail('user@example.com');
    const results = [{ email: 'user@example.com' }, { email: 'user@example.com+other' }];
    expect(results.find((user) => normalizedEmail(user.email) === requested)?.email).toBe(
      'user@example.com',
    );
    expect(results.find((user) => normalizedEmail(user.email) === 'user@exam')).toBeUndefined();
  });

  it('requires a completed date and Friday for Weekly in the user timezone', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T12:00:00Z'));
    try {
      expect(testDigestDateValidation('2026-12-16', 'daily', 'UTC')).toContain('completed');
      expect(testDigestDateValidation('2026-12-11', 'weekly', 'UTC')).toBe('');
      expect(testDigestDateValidation('2026-12-10', 'weekly', 'UTC')).toContain('Friday');
      expect(testDigestDateValidation('2026-12-11', 'weekly', 'Not/AZone')).toContain('timezone');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('DigestsComponent test digest request', () => {
  it('sends only the backend trigger contract after exact user lookup', async () => {
    const responses = [
      { accepted: true, digestId: 'digest-1', status: 'queued', queued: true, reused: false },
      { accepted: false, digestId: 'failed-1', status: 'failed', queued: false, reused: true },
      { accepted: true, digestId: 'failed-2', status: 'failed', queued: false, reused: true },
      { accepted: true, digestId: 'sent-1', status: 'sent', queued: false, reused: true },
      { accepted: true, digestId: 'draft-1', status: 'draft', queued: true, reused: false },
    ];
    const triggerDigest = vi.fn(() => of(responses.shift()!));
    const success = vi.fn();
    const user = {
      id: 'user-1',
      email: 'person@example.com',
      displayName: 'Person',
      timezone: 'UTC',
    };
    await TestBed.configureTestingModule({
      imports: [DigestsComponent],
      providers: [
        {
          provide: AdminApiService,
          useValue: {
            digests: () => of({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } }),
            users: () =>
              of({ data: [user], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } }),
            triggerDigest,
          },
        },
        { provide: ActivatedRoute, useValue: { queryParamMap: of({ get: () => null }) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        { provide: ToastService, useValue: { success } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DigestsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[name="recipient"]')).toBeNull();
    component.userSearch = ' PERSON@example.com ';
    component.testDate = '2026-12-11';
    component.previewType = 'weekly';
    component.sendTestDigest();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(triggerDigest).toHaveBeenCalledWith({
      userId: 'user-1',
      type: 'weekly',
      date: '2026-12-11',
    });
    expect(success).toHaveBeenCalledTimes(1);
    component.sendResult.set({
      accepted: true,
      digestId: 'failed-queued',
      status: 'failed',
      queued: true,
      reused: false,
    });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Delivery queued.');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Delivery was not queued.',
    );

    for (const expectedKind of ['failed', 'failed', 'success', 'success'] as const) {
      component.userSearch = ' PERSON@example.com ';
      component.sendTestDigest();
      expect(testDigestResultKind(component.sendResult()!)).toBe(expectedKind);
    }
    expect(success).toHaveBeenCalledTimes(3);

    component.userSearch = 'other@example.com';
    component.userEmailChanged();
    expect(component.selectedUser()).toBeNull();
    component.sendTestDigest();
    expect(triggerDigest).toHaveBeenCalledTimes(5);

    component.sendPending.set(true);
    fixture.detectChanges();
    expect(component.sendPending()).toBe(true);
    component.sendTestDigest();
    expect(triggerDigest).toHaveBeenCalledTimes(5);
  });
});
