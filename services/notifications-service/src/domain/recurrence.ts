export const day = (time = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time);
export const remaining = (date: string, deadline: Date) =>
  (Date.parse(day(deadline)) - Date.parse(date)) / 86400000;
export const threshold = (days: number) =>
  days > 0 ? [1, 3, 5, 10, 15].find((limit) => days <= limit) : undefined;
