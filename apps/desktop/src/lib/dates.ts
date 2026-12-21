/** Days are "2026-12-21" and moments "2026-12-21T10:00:00", both local, so they sort and compare as text. */
const two = (n: number) => String(n).padStart(2, "0");

export const toDay = (d: Date) => `${String(d.getFullYear()).padStart(4, "0")}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const toMoment = (d: Date) => `${toDay(d)}T${two(d.getHours())}:${two(d.getMinutes())}:00`;
/** Accepts days and moments. */
export function toDate(text: string): Date {
  const [y, m, d, h = 0, min = 0] = text.split(/[-T:]/).map(Number);
  return new Date(y, m - 1, d, h, min);
}
export const today = () => toDay(new Date());
export const dayOf = (moment: string) => moment.slice(0, 10);
export const timeOf = (moment: string) => moment.slice(11, 16);
export const at = (day: string, time = "00:00") => `${day}T${time}:00`;

export function addDays(day: string, n: number): string {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}
/** Stays in the month when it is shorter: a month after January 31 is February 28. */
export function addMonths(day: string, n: number): string {
  const d = toDate(day);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return toDay(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
}
export function addMinutes(moment: string, n: number): string {
  const d = toDate(moment);
  return toMoment(new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes() + n));
}
/** Whole days between two days, not affected by clock changes. */
export function daysBetween(from: string, to: string): number {
  const utc = (day: string) => {
    const d = toDate(day);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}
export const minutesBetween = (from: string, to: string) =>
  daysBetween(from, to) * 1440 + minuteOfDay(to) - minuteOfDay(from);
export const minuteOfDay = (moment: string) => Number(moment.slice(11, 13)) * 60 + Number(moment.slice(14, 16));

/** Monday of the week. */
export const weekStart = (day: string) => addDays(day, -((toDate(day).getDay() + 6) % 7));
export const monthStart = (day: string) => `${day.slice(0, 8)}01`;
export const range = (from: string, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i));

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("es", options);
  return (text: string) => f.format(toDate(text));
};
export const formatDay = formatter({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const formatLongDay = formatter({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const formatShortDay = formatter({ weekday: "short", day: "numeric", month: "short" });
export const formatWeekday = formatter({ weekday: "short" });
export const formatMonth = formatter({ month: "long", year: "numeric" });

/** Reads times as people type them: "9", "930", "9:30", "21.15". Null if it is not a time. */
export function parseTime(text: string): string | null {
  const match = /^(\d{1,2})(?:[:.h ]?(\d{2}))?h?$/.exec(text.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2] ?? 0)];
  return hours < 24 && minutes < 60 ? `${two(hours)}:${two(minutes)}` : null;
}
