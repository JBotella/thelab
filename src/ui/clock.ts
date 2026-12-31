/** Una hora del día, de 0 a 24, como la da un reloj. */
export const clock = (hour: number): string => {
  const minutes = Math.floor(hour * 60 + 1e-3) % 1440;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
};

const CALENDAR = new Intl.DateTimeFormat('es', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
/** «2026-12-31» como se lee: jue, 31 de diciembre de 2026. */
export const calendar = (date: string): string => CALENDAR.format(new Date(`${date}T12:00:00Z`));
