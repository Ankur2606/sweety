import { useState } from "react";
import ReadingForm from "./ReadingForm.jsx";
import { prettyDate } from "../format.js";

export default function ReadingList({ readings, slots, today, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(null);
  if (!readings.length) return <p className="empty">No readings for this day yet. Add your first one above.</p>;
  return (
    <ul className="readings">
      {readings.map((r) => (
        <li key={r.id}>
          {editing === r.id ? (
            <ReadingForm
              slots={slots}
              today={today}
              initial={r}
              submitLabel="Update"
              onCancel={() => setEditing(null)}
              onSubmit={async (payload) => {
                await onUpdate(r.id, payload);
                setEditing(null);
              }}
            />
          ) : (
            <div className="reading">
              <div>
                <strong>{r.slotLabel}</strong>
                <span className="muted small">{prettyDate(r.date)}</span>
              </div>
              <div className="value">{r.value} <small>mg/dl</small></div>
              <div className="row">
                <button className="btn ghost" onClick={() => setEditing(r.id)}>Edit</button>
                <button className="btn danger" onClick={() => window.confirm("Delete this reading?") && onDelete(r.id)}>Delete</button>
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
