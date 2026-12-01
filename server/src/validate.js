import { SLOT_KEYS, SLOTS, MIN_VALUE, MAX_VALUE, MAX_READINGS_PER_DAY } from "./slots.js";
import { isValidDateString, isFuture } from "./dates.js";

/**
 * Checks the shape of a reading payload. Returns { errors, clean }.
 * errors is an object keyed by field name, so the UI can show a message next to the field.
 */
export function validateReadingInput(body) {
  const errors = {};
  const clean = {};

  const rawValue = body?.value;
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
    errors.value = "Please enter a glucose value.";
  } else {
    const n = typeof rawValue === "number" ? rawValue : Number(String(rawValue).trim());
    if (!Number.isInteger(n) || n < MIN_VALUE || n > MAX_VALUE) {
      errors.value = `Value must be between ${MIN_VALUE} and ${MAX_VALUE} mg/dl.`;
    } else {
      clean.value = n;
    }
  }

  if (!SLOT_KEYS.includes(body?.slot)) {
    errors.slot = "Please choose a time slot.";
  } else {
    clean.slot = body.slot;
  }

  if (!isValidDateString(body?.date)) {
    errors.date = "Please enter a valid date.";
  } else if (isFuture(body.date)) {
    errors.date = "Date cannot be in the future.";
  } else {
    clean.date = body.date;
  }

  return { errors, clean };
}

export const slotLabel = (key) => SLOTS[key];
export const dailyLimitMessage = `You can add only ${MAX_READINGS_PER_DAY} readings per day.`;
export function duplicateSlotMessage(slot) {
  const label = SLOTS[slot];
  const article = /^[aeiou]/i.test(label) ? "an" : "a";
  return `You already have ${article} ${label} reading for this date.`;
}
