import { useState } from "react";
import { validateReading } from "../format.js";

export default function ReadingForm({ slots, today, initial, onSubmit, onCancel, submitLabel = "Save reading" }) {
  const [form, setForm] = useState({
    date: initial?.date ?? today,
    slot: initial?.slot ?? "",
    value: initial?.value ?? "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const local = validateReading(form, today);
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await onSubmit({ date: form.date, slot: form.slot, value: Number(form.value) });
      if (!initial) setForm({ ...form, slot: "", value: "" });
    } catch (err) {
      setErrors(Object.keys(err.errors || {}).length ? err.errors : { form: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="reading-form" aria-label="Reading form">
      <label>
        Date
        <input type="date" value={form.date} max={today} onChange={set("date")} aria-invalid={Boolean(errors.date)} />
        {errors.date && <span className="field-error">{errors.date}</span>}
      </label>
      <label>
        Time slot
        <select value={form.slot} onChange={set("slot")} aria-invalid={Boolean(errors.slot)}>
          <option value="">Choose a slot</option>
          {slots.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        {errors.slot && <span className="field-error">{errors.slot}</span>}
      </label>
      <label>
        Glucose (mg/dl)
        <input inputMode="numeric" value={form.value} onChange={set("value")} placeholder="e.g. 110" aria-invalid={Boolean(errors.value)} />
        {errors.value && <span className="field-error">{errors.value}</span>}
      </label>
      {errors.form && <div className="alert" role="alert">{errors.form}</div>}
      <div className="row">
        <button className="btn primary" disabled={busy}>{busy ? "Saving..." : submitLabel}</button>
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
