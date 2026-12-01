const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-10-15" becomes "15 Oct 2026" */
export function prettyDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function rangeLabel(from, to) {
  return from === to ? prettyDate(from) : `${prettyDate(from)} to ${prettyDate(to)}`;
}

/** Client side mirror of the server rules, so people see errors before a round trip. */
export function validateReading({ date, slot, value }, today) {
  const errors = {};
  const v = String(value ?? "").trim();
  if (v === "") errors.value = "Please enter a glucose value.";
  else if (!/^\d+$/.test(v) || Number(v) < 40 || Number(v) > 600) errors.value = "Value must be between 40 and 600 mg/dl.";
  if (!slot) errors.slot = "Please choose a time slot.";
  if (!date) errors.date = "Please enter a valid date.";
  else if (today && date > today) errors.date = "Date cannot be in the future.";
  return errors;
}
