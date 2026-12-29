"use client";
import { useState } from "react";
import { Layers, ArrowUpRight } from "lucide-react";
const samples = [
  {
    name: "Overview",
    label: "Payments received",
    value: "$8,450",
    note: "Jan – Jun",
    title: "Next deadlines",
    rows: [
      ["Brand guidelines", "Jun 24"],
      ["Website handoff", "Jun 28"],
    ],
  },
  {
    name: "Projects",
    label: "Tasks completed",
    value: "18 of 24",
    note: "75% complete",
    title: "Studio North · Website",
    rows: [
      ["Wireframes", "Done"],
      ["Homepage design", "In review"],
      ["Mobile layout", "In progress"],
      ["Final handoff", "To do"],
    ],
  },
  {
    name: "Invoices",
    label: "Balance due",
    value: "$1,250",
    note: "2 open invoices",
    title: "Outstanding balances",
    rows: [
      ["Studio North · INV-012", "$800"],
      ["Forma · INV-013", "$450"],
    ],
  },
];
export default function Preview() {
  const [index, show] = useState(0);
  const record = samples[index];
  return (
    <section className="fh-demo" aria-label="Interactive sample workspace">
      <div className="fh-bar">
        <Layers size={20} /> Workspace <small>Sample data</small>
      </div>
      <div className="fh-switch" role="group" aria-label="Preview section">
        {samples.map((s, i) => (
          <button
            type="button"
            key={s.name}
            aria-pressed={index === i}
            onClick={() => show(i)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="fh-screen" aria-live="polite">
        <div className="fh-total">
          <div>
            {record.label}
            <strong>{record.value}</strong>
          </div>
          <span>{record.note}</span>
        </div>
        {index === 0 ? (
          <div className="fh-bars">
            {[750, 1050, 900, 1650, 1800, 2300].map((v, i) => (
              <div key={i} title={"$" + v}>
                <i style={{ height: v / 24 + "%" }} />
                <small>{["Jan", "Feb", "Mar", "Apr", "May", "Jun"][i]}</small>
              </div>
            ))}
          </div>
        ) : index === 1 ? (
          <progress aria-label="Tasks completed" value={18} max={24} />
        ) : (
          <div className="fh-split" aria-hidden="true">
            <i />
          </div>
        )}
        <h3>{record.title}</h3>
        {record.rows.map(([title, value]) => (
          <div className="fh-row" key={title}>
            <span>{title}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <div className="fh-caption">
        <ArrowUpRight size={15} /> Select a tab to explore the sample workspace
      </div>
    </section>
  );
}
