import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { api } from "../api.js";
import { prettyDate, rangeLabel } from "../format.js";

const TABS = [
  { key: "daily", label: "Daily" },
  { key: "mtd", label: "Month to date" },
  { key: "monthly", label: "Last month" },
];

export default function Reports({ date, refreshKey }) {
  const [tab, setTab] = useState("daily");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setError("");
    api
      .report(tab, date)
      .then((r) => live && setReport(r))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [tab, date, refreshKey]);

  return (
    <section className="card">
      <h2>Reports</h2>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? "tab active" : "tab"} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {report && report.type === tab && (
        <>
          <p className="muted">{rangeLabel(report.from, report.to)}</p>
          {report.count === 0 ? (
            <p className="empty">Nothing recorded in this period yet. Once you add readings, the numbers will show up here.</p>
          ) : (
            <>
              <div className="stats">
                <Stat label="Highest" value={report.highest} />
                <Stat label="Lowest" value={report.lowest} />
                <Stat label="Average" value={report.average.toFixed(1)} />
                <Stat label="Readings" value={report.count} unit="" />
              </div>
              {report.type === "daily" ? (
                <ul className="plain">
                  {report.readings.map((r) => (
                    <li key={r.id}>
                      <span>{r.slotLabel}</span>
                      <strong>{r.value} mg/dl</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <Chart points={report.points} average={report.average} />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function Stat({ label, value, unit = "mg/dl" }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {unit && <div className="stat-unit">{unit}</div>}
    </div>
  );
}

const SLOT_ORDER = ["morning_fasting", "after_breakfast", "after_lunch", "after_dinner"];
const dayNumber = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);
const shortDay = (n) => {
  const [, m, d] = new Date(n * 86400000).toISOString().slice(0, 10).split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
};

function Chart({ points, average }) {
  // x is a day number plus a small offset for the slot, so each reading gets its own spot on the line.
  const data = points.map((p) => ({
    x: dayNumber(p.date) + SLOT_ORDER.indexOf(p.slot) / 5,
    value: p.value,
    label: `${prettyDate(p.date)}, ${p.slotLabel}`,
  }));
  const first = Math.floor(data[0].x);
  const last = Math.floor(data[data.length - 1].x);
  const step = Math.max(1, Math.ceil((last - first + 1) / 6));
  const ticks = [];
  for (let d = first; d <= last; d += step) ticks.push(d);
  return (
    <div className="chart" aria-label="Readings chart">
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5ecea" />
          <XAxis type="number" dataKey="x" domain={[first, last + 1]} ticks={ticks} tickFormatter={shortDay} stroke="#7a8b88" />
          <YAxis domain={["dataMin - 10", "dataMax + 10"]} stroke="#7a8b88" width={40} />
          <Tooltip labelFormatter={(x) => data.find((d) => d.x === x)?.label ?? ""} formatter={(v) => [`${v} mg/dl`, "Reading"]} />
          <ReferenceLine y={average} stroke="#e08a3c" strokeDasharray="4 4" />
          <Line type="linear" dataKey="value" stroke="#0f8b7d" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <p className="muted small">Each dot is one reading. The orange line is the average.</p>
    </div>
  );
}
