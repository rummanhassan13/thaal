/** Inclusive calendar days in the branch's time zone, including today. */
export function reportWindow(zone: string, days: 1 | 7 | 30, now = new Date()) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const day = 86_400_000;
  const target = Date.parse(formatter.format(now)) - (days - 1) * day;
  const date = new Date(target).toISOString().slice(0, 10);
  // Find the first instant of this local date, even when clocks skip midnight.
  let lo = target - day;
  let hi = target + day;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (formatter.format(mid) < date) lo = mid + 1;
    else hi = mid;
  }
  return { from: new Date(lo).toISOString(), to: now.toISOString() };
}
