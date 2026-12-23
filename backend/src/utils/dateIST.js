export const IST_TIMEZONE = 'Asia/Kolkata';

export function formatISTDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(date));
}

export function formatISTDateTime(date = new Date()) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(date));
}

export function getISTOrderPrefix() {
  const parts = formatISTDate().replaceAll('-', '');
  return `AST-${parts}`;
}

export function parseDateRangeIST(startDateStr, endDateStr) {
  const now = new Date();
  const start = startDateStr
    ? new Date(`${startDateStr}T00:00:00.000+05:30`)
    : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const end = endDateStr ? new Date(`${endDateStr}T23:59:59.999+05:30`) : now;
  return { start, end };
}
