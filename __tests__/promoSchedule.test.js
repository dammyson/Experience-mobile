import {buildSchedule, formatRun, runDays} from '../src/utilities/promoSchedule';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 11, 13, 15, 30);

describe('promo schedule', () => {
  it('starts now and runs for the chosen days', () => {
    const s = buildSchedule({start: 'now', days: 14, now});
    expect(s.startsAt.getTime()).toBe(now.getTime());
    expect(s.endsAt.getTime() - s.startsAt.getTime()).toBe(14 * DAY);
  });

  it('starts at midnight tomorrow or in a week', () => {
    expect(buildSchedule({start: 'tomorrow', days: 1, now}).startsAt).toEqual(new Date(2026, 11, 14));
    expect(buildSchedule({start: 'nextweek', days: 1, now}).startsAt).toEqual(new Date(2026, 11, 20));
  });

  it('keeps the current start when editing', () => {
    const current = '2026-12-01T09:00:00.000Z';
    const s = buildSchedule({start: 'keep', days: 7, current, now});
    expect(s.startsAt.toISOString()).toBe(current);
    expect(s.endsAt.toISOString()).toBe('2026-12-08T09:00:00.000Z');
  });

  it('needs at least one day and a start to keep', () => {
    expect(buildSchedule({start: 'now', days: 0, now})).toBeNull();
    expect(buildSchedule({start: 'keep', days: 7, current: null, now})).toBeNull();
  });

  it('reads the run length of an existing promo', () => {
    expect(runDays({starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-31T00:00:00Z'})).toBe(30);
    expect(runDays({starts_at: null, ends_at: '2026-12-31T00:00:00Z'})).toBeNull();
    expect(formatRun(new Date(2026, 11, 13), new Date(2027, 0, 12))).toBe('13 Dec – 12 Jan 2027');
  });
});
