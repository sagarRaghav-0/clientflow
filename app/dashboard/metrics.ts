export type Entry = {
  day: string;
  currency: string;
  project: string;
  value: number;
  expense: boolean;
};
export function period(from: string, to: string) {
  const start = Date.parse(from),
    end = Date.parse(to);
  if (
    !Number.isFinite(start + end) ||
    end < start ||
    from < "1901-01-01" ||
    to > "9999-12-31"
  )
    return null;
  const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
  const annual = from.endsWith("-01-01") && to === from.slice(0, 4) + "-12-31";
  return {
    previous: annual
      ? String(Number(from.slice(0, 4)) - 1) + "-01-01"
      : iso(start - (end - start + 86400000)),
    until: iso(start - 86400000),
  };
}
export function summarize(
  entries: Entry[],
  from: string,
  to: string,
  currency: string,
  annual: boolean,
  clients: string[],
) {
  const prev = period(from, to)!;
  const series = new Map<
    string,
    { date: string; Received: number; Expenses: number; Clients: number }
  >();
  const projects = new Map<string, { income: number; cost: number }>();
  const width = annual ? 4 : 7;
  for (let d = from.slice(0, 7); d <= to.slice(0, 7);) {
    const date = d.slice(0, width);
    series.set(date, { date, Received: 0, Expenses: 0, Clients: 0 });
    const y = Number(d.slice(0, 4)),
      m = Number(d.slice(5));
    if (y === 9999 && m === 12) break;
    d = m === 12 ? y + 1 + "-01" : y + "-" + String(m + 1).padStart(2, "0");
  }
  for (const day of clients)
    if (day >= from && day <= to) series.get(day.slice(0, width))!.Clients++;
  let income = 0,
    cost = 0,
    prior = 0;
  for (const e of entries) {
    if (e.currency !== currency) continue;
    if (!e.expense && e.day >= prev.previous && e.day <= prev.until)
      prior += e.value;
    if (e.day < from || e.day > to) continue;
    const point = series.get(e.day.slice(0, width))!;
    const p = projects.get(e.project) ?? { income: 0, cost: 0 };
    if (e.expense) {
      p.cost += e.value;
      cost += e.value;
      point.Expenses += e.value;
    } else {
      p.income += e.value;
      income += e.value;
      point.Received += e.value;
    }
    projects.set(e.project, p);
  }
  return {
    income,
    cost,
    prior,
    net: income - cost,
    prev,
    projects,
    series: Array.from(series.values(), (p) => ({
      ...p,
      Received: p.Received / 100,
      Expenses: p.Expenses / 100,
    })),
  };
}
