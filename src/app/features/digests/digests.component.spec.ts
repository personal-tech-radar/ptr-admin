import { replayFridayValidationMessage } from './digests.component';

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
