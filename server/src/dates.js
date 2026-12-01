const TZ = () => process.env.APP_TIMEZONE || "Asia/Kolkata";

export function isValidDateString(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Today's calendar date (YYYY-MM-DD) in the app timezone. */
export function todayString(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isFuture(dateStr, now = new Date()) {
  return dateStr > todayString(now); // ISO dates compare correctly as strings
}

const pad = (n) => String(n).padStart(2, "0");

/** Report ranges for a selected date. All values are inclusive YYYY-MM-DD. */
export function reportRange(type, dateStr) {
  const [y, m] = dateStr.split("-").map(Number);
  if (type === "daily") return { from: dateStr, to: dateStr };
  if (type === "mtd") return { from: `${y}-${pad(m)}-01`, to: dateStr };
  if (type === "monthly") {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(last)}` };
  }
  return null;
}
