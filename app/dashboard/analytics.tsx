"use client";
import { WaitPanel } from "./dashboard-state";
import "./insights.css";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { toast } from "sonner";
import { useDecision } from "./action-dialog";
import { useSupabase } from "@/lib/supabase/client";
import { period, summarize, type Entry } from "./metrics";
type Props = { workspace: string; currency: string };
const field = "min-w-0 rounded-lg border bg-background px-3 py-2 text-sm";
const button =
  "rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";
const box = "min-w-0 rounded-2xl border bg-card p-5";
const cents = (n: unknown) => Math.round(Number(n ?? 0) * 100);
function day(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
async function pages<T>(
  get: (
    i: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>,
) {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await get(rows.length);
    if (error || !data || count === null) throw Error("Load failed");
    rows.push(...data);
    if (rows.length >= count) return rows;
    if (!data.length) throw Error("Incomplete results");
  }
}
export function Analytics(props: Props) {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={cache}>
      <Report {...props} />
    </QueryClientProvider>
  );
}
function Report({ workspace, currency }: Props) {
  const db = useSupabase(),
    router = useRouter(),
    { ask, dialog } = useDecision();
  const [today] = useState(() => day()),
    [from, start] = useState(today.slice(0, 4) + "-01-01"),
    [to, end] = useState(today),
    [unit, change] = useState(currency),
    [annual, group] = useState(false),
    [editing, edit] = useState(""),
    [busy, wait] = useState(false);
  const report = useQuery({
    queryKey: ["financial-report", workspace],
    queryFn: async () => {
      const [invoices, payments, expenses, projects, clients, leads] =
        await Promise.all([
          pages((i) =>
            db
              .from("invoice_summary")
              .select(
                "id,currency,project_id,balance_due,payment_status,invoice_code,due_date",
                { count: "exact" },
              )
              .eq("user_id", workspace)
              .order("id")
              .range(i, i + 499),
          ),
          pages((i) =>
            db
              .from("payments")
              .select("id,invoice_id,payment_date,amount", { count: "exact" })
              .eq("user_id", workspace)
              .order("id")
              .range(i, i + 499),
          ),
          pages((i) =>
            db
              .from("expenses")
              .select(
                "id,project_id,expense_date,amount,currency,title,category",
                { count: "exact" },
              )
              .eq("user_id", workspace)
              .is("deleted_at", null)
              .order("expense_date", { ascending: false })
              .order("id")
              .range(i, i + 499),
          ),
          pages((i) =>
            db
              .from("projects")
              .select("id,name", { count: "exact" })
              .eq("user_id", workspace)
              .order("id")
              .range(i, i + 499),
          ),
          pages((i) =>
            db
              .from("clients")
              .select("id,created_at", { count: "exact" })
              .eq("user_id", workspace)
              .is("deleted_at", null)
              .order("id")
              .range(i, i + 499),
          ),
          pages((i) =>
            db
              .from("leads")
              .select("id,created_at,stage", { count: "exact" })
              .eq("user_id", workspace)
              .order("id")
              .range(i, i + 499),
          ),
        ]);
      const map = new Map(invoices.map((x) => [x.id, x]));
      const entries: Entry[] = payments.map((x) => {
        const inv = map.get(x.invoice_id);
        if (!inv?.currency) throw Error("Missing invoice");
        return {
          day: x.payment_date,
          value: cents(x.amount),
          project: inv.project_id ?? "",
          currency: inv.currency,
          expense: false,
        };
      });
      for (const x of expenses)
        entries.push({
          day: x.expense_date,
          value: cents(x.amount),
          project: x.project_id ?? "",
          currency: x.currency,
          expense: true,
        });
      return {
        invoices,
        expenses,
        projects,
        entries,
        clients: clients.map((x) => day(new Date(x.created_at))),
        leads: leads.map((x) => ({
          day: day(new Date(x.created_at)),
          won: x.stage === "won",
        })),
      };
    },
  });
  if (report.isPending)
    return (
      <WaitPanel label="Preparing report" />
    );
  if (report.isError || !report.data)
    return (
      <div className="cf-retry" role="alert"><span>Could not load the full report.</span><button disabled={report.isFetching} onClick={()=>void report.refetch()}>{report.isFetching?"Retrying…":"Retry"}</button></div>
    );
  const { invoices, expenses, projects, entries, clients, leads } = report.data;
  const current = expenses.find((e) => e.id === editing);
  const options = Array.from(
    new Set([
      unit,
      currency,
      "USD",
      "INR",
      "EUR",
      "GBP",
      ...entries.map((e) => e.currency),
      ...invoices.map((i) => i.currency ?? currency),
    ]),
  );
  const fmt = (v: number) =>
    unit +
    " " +
    (v / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const open = invoices.filter(
    (i) => i.currency === unit && Number(i.balance_due) > 0,
  );
  const due = open.reduce((s, i) => s + cents(i.balance_due), 0);
  const cohort = leads.filter((l) => l.day >= from && l.day <= to);
  const won = cohort.filter((l) => l.won).length;
  const inRange = expenses.filter(
    (e) =>
      e.currency === unit && e.expense_date >= from && e.expense_date <= to,
  );
  const valid =
    period(from, to) && Number(to.slice(0, 4)) - Number(from.slice(0, 4)) <= 10;
  const data = valid
    ? summarize(entries, from, to, unit, annual, clients)
    : null;
  const breakdown = data
    ? Array.from(data.projects, ([id, p]) => [
        projects.find((x) => x.id === id)?.name ?? "Unassigned",
        fmt(p.income),
        fmt(p.cost),
        fmt(p.income - p.cost),
      ])
    : [];
  const summary = data
    ? [
        ["Payments received", fmt(data.income)],
        ["Expenses", fmt(data.cost)],
        ["Net cash flow", fmt(data.net)],
        ["Outstanding today", fmt(due)],
      ]
    : [];
  async function save(op: () => PromiseLike<{ error: unknown }>, note: string, savedCurrency?: string) {
    if (busy) return;
    wait(true);
    try {
      const r = await op();
      if (r.error) throw Error();
      edit("");
      if (savedCurrency) change(savedCurrency);
      const fresh = await report.refetch();
      if (fresh.error) toast.warning("Saved. Reload the report.");
      else toast.success(note);
      router.refresh();
    } catch {
      toast.error("Could not confirm the change. Refresh before retrying.");
    } finally {
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const v = (k: string) => String(form.get(k) ?? "").trim();
    if (!v("title")) {
      toast.error("Enter an expense name.");
      return;
    }
    const row = {
      title: v("title"),
      amount: Number(v("amount")),
      expense_date: v("date"),
      currency: v("expense_currency"),
      project_id: v("project") || null,
      category: v("category"),
    };
    void save(
      () =>
        (current
          ? db
              .from("expenses")
              .update(row)
              .eq("id", current.id)
              .eq("user_id", workspace)
          : db.from("expenses").insert({ ...row, user_id: workspace })
        )
          .select("id")
          .single(),
      current ? "Expense updated" : "Expense recorded", row.currency,
    );
  }
  function csv() {
    if (!data) return;
    const rows = [
      ["ClientFlow", from, to, unit],
      ...summary,
      ["Prior receipts", data.prev.previous, data.prev.until, fmt(data.prior)],
      ["Leads", cohort.length, "Won", won],
      ["Period", "Received", "Expenses", "New clients"],
      ...data.series.map((p) => [p.date, p.Received, p.Expenses, p.Clients]),
      ["Project", "Received", "Spent", "Net"],
      ...breakdown,
      ["Invoice", "Due", "Balance today"],
      ...open.map((i) => [
        i.invoice_code,
        i.due_date,
        fmt(cents(i.balance_due)),
      ]),
      ["Expense", "Date", "Amount"],
      ...inRange.map((e) => [e.title, e.expense_date, fmt(cents(e.amount))]),
    ];
    const body = rows
      .map((r) =>
        r
          .map((v) => {
            const s = String(v ?? "");
            return (
              '"' +
              (/^\s*[=+@-]/.test(s) ? "'" : "") +
              s.replaceAll('"', '""') +
              '"'
            );
          })
          .join(","),
      )
      .join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["\ufeff", body], { type: "text/csv;charset=utf-8" }),
    );
    link.download = "ClientFlow-" + unit + "-" + from + "-" + to + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section id="cf-report" className="min-w-0 space-y-5">
      {dialog}
      <style>
        {
          "@media print {body:has(#cf-report) *:has(#cf-report)>*:not(:has(#cf-report)):not(#cf-report){display:none!important} body:has(#cf-report) *:has(#cf-report){display:block!important;overflow:visible!important;padding:0!important} #cf-report {color:black;background:white;--card:white;--foreground:black;--muted-foreground:#444} #cf-report article,#cf-report tr{break-inside:avoid} #cf-report button{display:none} }"
        }
      </style>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-3xl">Analytics</h1>
        <button disabled={!data} className={field} onClick={csv}>
          Export CSV
        </button>
        <button
          className={field}
          disabled={!data}
          onClick={() => window.print()}
        >
          Save PDF
        </button>
        <button
          className={button}
          disabled={!data || !!editing}
          onClick={() => edit("new")}
        >
          + Expense
        </button>
      </div>
      <fieldset
        disabled={!!editing}
        className="flex min-w-0 flex-wrap items-end gap-3 text-sm print:hidden"
      >
        <div className="ins-period">
          {[["Month to date",today.slice(0,7)+"-01",today],
          ["Last 30 days",new Date(Date.parse(today)-29*86400000).toISOString().slice(0,10),today],
          ["Year to date",today.slice(0,4)+"-01-01",today],
          ["Last year",(Number(today.slice(0,4))-1)+"-01-01",(Number(today.slice(0,4))-1)+"-12-31"]].map(([name,a,b])=>
            <button type="button" key={name} aria-pressed={from===a&&to===b&&!annual} onClick={()=>{start(a);end(b);group(false)}}>{name}</button>)}
        </div>
        <label className="grid gap-1">
          From
          <input
            type="date"
            className={field}
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          Through
          <input
            type="date"
            className={field}
            value={to}
            onChange={(e) => end(e.target.value)}
          />
        </label>
        <select
          aria-label="Report currency"
          className={field}
          value={unit}
          onChange={(e) => change(e.target.value)}
        >
          {options.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Chart interval"
          className={field}
          value={annual ? "Year" : "Month"}
          onChange={(e) => group(e.target.value === "Year")}
        >
          <option>Month</option>
          <option>Year</option>
        </select>
        <button
          className={field}
          onClick={() => {
            start(Number(today.slice(0, 4)) - 2 + "-01-01");
            end(today);
            group(true);
          }}
        >
          3 calendar years
        </button>
      </fieldset>
      {editing && (
        <form
          className={box + " grid gap-3 text-sm sm:grid-cols-2 print:hidden"}
          onSubmit={submit}
        >
          <label className="grid gap-1">
            Expense name
            <input
              name="title"
              className={field}
              required
              defaultValue={current?.title}
            />
          </label>
          <label className="grid gap-1">
            Expense currency
            <select name="expense_currency" required className={field} defaultValue={current?.currency ?? unit}>
              {options.map(c => <option key={c}>{c}</option>)}
            </select>
            <span className="text-xs text-muted-foreground">Changing currency keeps the number you enter. No exchange rate is applied.</span>
          </label>
          <label className="grid gap-1">
            Amount
            <input
              type="number"
              min=".01"
              step=".01"
              className={field}
              required
              name="amount"
              defaultValue={current?.amount}
            />
          </label>
          <label className="grid gap-1">
            Date
            <input
              type="date"
              className={field}
              name="date"
              required
              min={from}
              max={to}
              defaultValue={
                current?.expense_date ??
                (today >= from && today <= to ? today : to)
              }
            />
          </label>
          <label className="grid gap-1">
            Category
            <select
              className={field}
              name="category"
              defaultValue={current?.category ?? "software"}
            >
              {[
                "software",
                "hosting",
                "domain",
                "hardware",
                "marketing",
                "travel",
                "internet",
                "freelancer",
                "subscription",
                "office",
                "education",
                "other",
              ].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Project
            <select
              name="project"
              className={field}
              defaultValue={current?.project_id ?? ""}
            >
              <option value="">General business</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button className={button} disabled={busy}>
              Save expense
            </button>
            <button
              className={field}
              disabled={busy}
              type="button"
              onClick={() => edit("")}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {!data ? (
        <p role="alert">
          Choose a valid range spanning up to 11 calendar years.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {from} – {to} · {unit} only · Cash basis
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summary.map(([k, v]) => (
              <article key={k} className={box+" ins-stat"}>
                <p className="text-sm text-muted-foreground">{k}</p>
                <strong className="mt-3 block break-words text-xl tabular-nums">
                  {v}
                </strong>
              </article>
            ))}
          </div>
          <article className={box}>
            <div className="ins-compare"><h2>Cash flow</h2><span data-sign={Math.sign(data.income-data.prior)}>
              {data.prior>0?((data.income>data.prior?"+":"")+((data.income-data.prior)*100/data.prior).toFixed(1)+"% receipts vs previous period"):"No receipts in prior period"}
            </span></div>
            <p className="my-3 text-sm">
              Received {fmt(data.prior)} during {data.prev.previous} –{" "}
              {data.prev.until} · Change {fmt(data.income - data.prior)}
            </p>
            <p className="mb-4 text-sm">
              <span className="text-primary">● Received</span>　
              <span className="text-success">● Expenses</span>
            </p>
            <div className="h-60 print:hidden">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.series}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis
                    width={48}
                    fontSize={11}
                    tickFormatter={(v) =>
                      Intl.NumberFormat("en", { notation: "compact" }).format(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{ background: "var(--card)" }}
                    cursor={{ fill: "var(--muted)" }}
                  />
                  <Bar
                    dataKey="Received"
                    fill="var(--primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="Expenses"
                    fill="var(--success)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
          <article className={box}>
            <h2>Client acquisition & conversion</h2>
            <p className="my-3 text-sm">
              {data.series.reduce((s, p) => s + p.Clients, 0)} new clients ·{" "}
              {won} of {cohort.length} leads opened in this period now won{" "}
              {cohort.length
                ? "(" + ((100 * won) / cohort.length).toFixed(1) + "%)"
                : ""}{" "}
              · All currencies
            </p>
            <div className="h-36 print:hidden">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.series}>
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis allowDecimals={false} width={32} />
                  <Tooltip contentStyle={{ background: "var(--card)" }} />
                  <Bar
                    dataKey="Clients"
                    fill="var(--primary)"
                    maxBarSize={50}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
          {[
            {
              title: "Project cash flow",
              head: ["Project", "Received", "Spent", "Net"],
              rows: breakdown,
            },
            {
              title: "Outstanding today · All issue dates",
              head: ["Invoice", "Due", "Status", "Balance"],
              rows: open.map((i) => [
                i.invoice_code,
                i.due_date,
                i.payment_status,
                fmt(cents(i.balance_due)),
              ]),
            },
            {
              title: "Period breakdown",
              head: ["Period", "Received", "Expenses", "Clients"],
              rows: data.series.map((p) => [
                p.date,
                fmt(cents(p.Received)),
                fmt(cents(p.Expenses)),
                String(p.Clients),
              ]),
            },
          ].map((t) => (
            <div
              className={box + " overflow-x-auto print:overflow-visible"}
              key={t.title}
            >
              <h2 className="mb-4">{t.title}</h2>
              {!t.rows.length ? (
                <p>No matching records.</p>
              ) : (
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr>
                      {t.head.map((h) => (
                        <th className="p-2 first:text-left" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.rows.map((row, i) => (
                      <tr key={i} className="border-t">
                        {row.map((v, j) => (
                          <td key={j} className="p-2 first:text-left">
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
          <div className={box}>
            <h2 className="mb-4">Expenses</h2>
            {!inRange.length && <p>No expenses in this period.</p>}
            {inRange.map((e) => (
              <div
                className="flex flex-wrap items-center gap-2 border-t py-3 text-sm"
                key={e.id}
              >
                <span className="mr-auto">
                  {e.title} · {e.expense_date} · {e.category}
                </span>
                <strong>{fmt(cents(e.amount))}</strong>
                <button
                  disabled={!!editing || busy}
                  className={field}
                  onClick={() => {
                    edit(e.id);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
                <button
                  disabled={!!editing || busy}
                  className="text-destructive"
                  onClick={() =>
                    ask({
                      kind: "trash",
                      title: "Remove this expense?",
                      description:
                        "It will be excluded from cash flow and project totals.",
                      label: "Remove expense",
                      rows: [
                        ["Expense", e.title],
                        ["Amount", fmt(cents(e.amount))],
                      ],
                      run: () =>
                        save(
                          () =>
                            db
                              .from("expenses")
                              .update({ deleted_at: new Date().toISOString() })
                              .eq("user_id", workspace)
                              .eq("id", e.id)
                              .select("id")
                              .single(),
                          "Expense removed",
                        ),
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
