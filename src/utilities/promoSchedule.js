// When a promotion runs. The API requires starts_at and ends_at on every promotion, and a
// merchant can have only one ACTIVE promotion running at a time.

export const START_OPTIONS = [
  {id: 'now', label: 'Now'},
  {id: 'tomorrow', label: 'Tomorrow'},
  {id: 'nextweek', label: 'In a week'},
];

export const DURATION_OPTIONS = [7, 14, 30, 90];

const DAY = 24 * 60 * 60 * 1000;

const startOfDay = date => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const parse = value => {
  if (!value) {
    return null;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Start and end for a promotion.
 *   start  'keep' (the promo's current start) | 'now' | 'tomorrow' | 'nextweek'
 *   days   how many days it runs (≥ 1)
 *   current the promo's current starts_at, for 'keep'
 * Returns {startsAt: Date, endsAt: Date} or null when it can't be worked out.
 */
export const buildSchedule = ({start, days, current, now = new Date()}) => {
  const length = Math.floor(Number(days));
  if (!(length >= 1)) {
    return null;
  }
  let startsAt;
  if (start === 'keep') {
    startsAt = parse(current);
  } else if (start === 'tomorrow') {
    startsAt = new Date(startOfDay(now).getTime() + DAY);
  } else if (start === 'nextweek') {
    startsAt = new Date(startOfDay(now).getTime() + 7 * DAY);
  } else {
    startsAt = new Date(now);
  }
  if (!startsAt) {
    return null;
  }
  return {startsAt, endsAt: new Date(startsAt.getTime() + length * DAY)};
};

/** Whole days between a promo's start and end, for editing; null if either is missing. */
export const runDays = promo => {
  const s = parse(promo?.starts_at);
  const e = parse(promo?.ends_at);
  if (!s || !e || e <= s) {
    return null;
  }
  return Math.max(1, Math.round((e - s) / DAY));
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = d => `${d.getDate()} ${MONTHS[d.getMonth()]}`;

/** "13 Dec – 12 Jan 2027" */
export const formatRun = (startsAt, endsAt) => {
  const s = parse(startsAt);
  const e = parse(endsAt);
  if (!s || !e) {
    return '';
  }
  return `${short(s)} – ${short(e)} ${e.getFullYear()}`;
};
