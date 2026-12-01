import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import ReadingForm from "../components/ReadingForm.jsx";
import ReadingList from "../components/ReadingList.jsx";
import Reports from "../components/Reports.jsx";

export default function Dashboard() {
  const [meta, setMeta] = useState(null);
  const [date, setDate] = useState("");
  const [readings, setReadings] = useState([]);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    api
      .meta()
      .then((m) => {
        setMeta(m);
        setDate(m.today);
      })
      .catch((e) => setError(e.message));
  }, []);

  const load = useCallback(async () => {
    if (!date) return;
    try {
      const r = await api.listReadings(date);
      setReadings(r.readings);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = async () => {
    await load();
    setRefreshKey((k) => k + 1);
  };

  if (!meta) return <p className="muted center">{error || "Loading..."}</p>;

  return (
    <div className="grid">
      <div className="col">
        <section className="card">
          <h2>Add a reading</h2>
          <ReadingForm
            slots={meta.slots}
            today={meta.today}
            onSubmit={async (payload) => {
              await api.createReading(payload);
              setDate(payload.date);
              await changed();
            }}
          />
        </section>
        <section className="card">
          <div className="between">
            <h2>Readings</h2>
            <label className="inline">
              Day
              <input type="date" value={date} max={meta.today} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </label>
          </div>
          {error && <div className="alert" role="alert">{error}</div>}
          <ReadingList
            readings={readings}
            slots={meta.slots}
            today={meta.today}
            onUpdate={async (id, payload) => {
              await api.updateReading(id, payload);
              await changed();
            }}
            onDelete={async (id) => {
              await api.deleteReading(id);
              await changed();
            }}
          />
        </section>
      </div>
      <div className="col">
        <Reports date={date} refreshKey={refreshKey} />
      </div>
    </div>
  );
}
