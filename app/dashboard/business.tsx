"use client";
import { toast } from "sonner";
import { useDecision } from "./action-dialog";
import { useState, useRef, type FormEvent } from "react";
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
import { Plus, X } from "lucide-react";
import { useSupabase } from "@/lib/supabase/client";

type Props = { workspace: string; currency: string; clients?: boolean };
type Client = {
  id: string;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  status: string;
  currency: string;
  notes: string | null;
  client_type: string;
  deleted_at: string | null;
};
const field = "rounded-lg border bg-background px-3 py-2 text-sm min-w-0";
const btn =
  "rounded-lg bg-primary px-4 py-2 text-primary-foreground text-sm font-medium disabled:opacity-50";
export function Business(props: Props) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      {props.clients ? <Directory {...props} /> : <Charts {...props} />}
    </QueryClientProvider>
  );
}

function Directory({ workspace, currency }: Props) {
  const {ask,dialog}=useDecision();
  const db = useSupabase(),
    router = useRouter();
  const [q, search] = useState(""),
    [filter, select] = useState("all"),
    [order, sort] = useState("new"),
    [page, go] = useState(0);
  const [editing, edit] = useState<Client | null>(null),
    [busy, setBusy] = useState(false),
    [message, notify] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const result = useQuery({
    queryKey: ["clients", workspace, q, filter, order, page],
    queryFn: async () => {
      let request = db
        .from("clients")
        .select(
          "id,name,company_name,email,phone,website,status,currency,notes,client_type,deleted_at",
          { count: "exact" },
        )
        .eq("user_id", workspace);
      request =
        filter === "trash"
          ? request.not("deleted_at", "is", null)
          : request.is("deleted_at", null);
      if (["active", "inactive", "archived"].includes(filter))
        request = request.eq("status", filter);
      const term = q.replace(/[^\p{L}\p{N} @.\-+]/gu, "").trim();
      if (term)
        request = request.or(
          ["name", "company_name", "email", "phone"]
            .map((k) => k + ".ilike.%" + term + "%")
            .join(","),
        );
      const { data, count, error } = await request
        .order(order === "new" ? "created_at" : "name", {
          ascending: order === "az",
        })
        .order("id")
        .range(page * 10, page * 10 + 9);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });
  function open(row: Client | null) {
    edit(row);
    notify("");
    modal.current?.showModal();
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const eventForm = event.currentTarget;
    const form = new FormData(eventForm);
    const val = (key: string) => String(form.get(key) ?? "").trim();
    const item = {
      name: val("name"),
      email: val("email") || null,
      company_name: val("company_name") || null,
      phone: val("phone") || null,
      website: val("website") || null,
      notes: val("notes") || null,
      status: val("status"),
      client_type: val("client_type"),
      currency: val("currency").toUpperCase(),
    };
    if (!item.name) {
      notify("Enter a client name.");
      return;
    }
    if (item.website && !/^https?:\/\//i.test(item.website)) {
      notify("Use a website beginning with https:// or http://");
      return;
    }
    setBusy(true);
    notify("");
    try {
      const req = editing
        ? db
            .from("clients")
            .update(item)
            .eq("user_id", workspace)
            .eq("id", editing.id)
        : db.from("clients").insert({ ...item, user_id: workspace });
      const { error } = await req.select("id").single();
      if (error) throw error;
      eventForm.reset();
      modal.current?.close();
      go(0);
      search("");
      select("all");
      sort("new");
      notify(""); toast.success(editing ? "Client updated." : "Client created.");
      await result.refetch();
      router.refresh();
    } catch {
      notify("Could not save. Check your fields and session, then retry.");
    } finally {
      setBusy(false);
    }
  }
  function trash(row:Client){
    if(row.deleted_at) return void applyTrash(row);
    ask({kind:"trash",title:"Move client to Trash?",label:"Move to Trash",
      description:"The client will be hidden from your directory. You can restore them from Trash.",
      rows:[["Client",row.name],["Company",row.company_name||"—"]],run:()=>applyTrash(row)});
  }
  async function applyTrash(row:Client){
    setBusy(true);
    try {
      const { error } = await db
        .from("clients")
        .update({
          deleted_at: row.deleted_at ? null : new Date().toISOString(),
        })
        .eq("user_id", workspace)
        .eq("id", row.id)
        .select("id")
        .single();
      if (error) throw error;
      if (result.data?.rows.length === 1 && page > 0) go(page - 1);
      notify(""); toast.success(row.deleted_at ? "Client restored." : "Moved to Trash.");
      await result.refetch();
      router.refresh();
    } catch {
      toast.error("Unable to change this client.");
    } finally {
      setBusy(false);
    }
  }
  const total = result.data?.count ?? 0;
  return (
    <section className="space-y-5">
      {dialog}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl">Clients</h1>
        <button
          disabled={busy}
          className={btn + " flex items-center gap-2"}
          onClick={() => open(null)}
        >
          <Plus size={16} />
          Add client
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go(0);
            search(String(new FormData(e.currentTarget).get("q") ?? ""));
          }}
        >
          <input
            key={q}
            defaultValue={q}
            name="q"
            aria-label="Search clients"
            type="search"
            maxLength={80}
            placeholder="Name, company, email or phone"
            className={field + " w-full"}
          />
          <button className={field}>Search</button>
        </form>
        <select
          aria-label="Client status"
          className={field}
          value={filter}
          onChange={(e) => {
            select(e.target.value);
            go(0);
          }}
        >
          {["all", "active", "inactive", "archived", "trash"].map((k) => (
            <option key={k} value={k}>
              {k === "all" ? "All clients" : k[0].toUpperCase() + k.slice(1)}
            </option>
          ))}
        </select>
        <select
          className={field}
          aria-label="Sort clients"
          value={order}
          onChange={(e) => {
            sort(e.target.value);
            go(0);
          }}
        >
          <option value="new">Newest first</option>
          <option value="az">Name A–Z</option>
          <option value="za">Name Z–A</option>
        </select>
      </div>

      <div className="rounded-2xl border bg-card p-4">
        {result.isPending ? (
          <p>Loading clients…</p>
        ) : result.isError ? (
          <button onClick={() => result.refetch()}>
            Unable to load clients. Retry
          </button>
        ) : total === 0 ? (
          <p className="p-8 text-center text-muted-foreground">
            {q || filter !== "all"
              ? "No matches in this view."
              : "Add your first client to start your directory."}
          </p>
        ) : (
          result.data.rows.map((row) => (
            <article
              key={row.id}
              className="flex flex-wrap items-center gap-4 border-b py-4 last:border-0"
            >
              <div className="flex size-10 items-center justify-center rounded-full bg-accent font-bold text-accent-foreground">
                {row.name[0]?.toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 basis-36">
                <h2 className="truncate">{row.name}</h2>
                <p className="truncate text-sm text-muted-foreground">
                  {[row.company_name, row.email, row.phone]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs capitalize">
                {row.deleted_at ? "Trash" : row.status}
              </span>
              {!row.deleted_at && (
                <button
                  className={field}
                  disabled={busy}
                  onClick={() => open(row)}
                >
                  View / edit
                </button>
              )}
              <button
                className="text-sm text-primary"
                disabled={busy}
                onClick={() => trash(row)}
              >
                {row.deleted_at ? "Restore" : "Move to trash"}
              </button>
            </article>
          ))
        )}
      </div>
      <div className="flex items-center justify-between text-sm">
        <button className={field} disabled={!page} onClick={() => go(page - 1)}>
          Previous
        </button>
        {total} {total === 1 ? "client" : "clients"} · Page {page + 1}
        <button
          className={field}
          disabled={(page + 1) * 10 >= total}
          onClick={() => go(page + 1)}
        >
          Next
        </button>
      </div>
      <dialog
        ref={modal}
        aria-label="Client details"
        className="m-auto max-h-[90dvh] w-[94%] max-w-xl overflow-auto rounded-2xl border bg-card p-6 text-foreground backdrop:bg-black/50"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form
          key={editing?.id ?? "new"}
          onSubmit={save}
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="flex items-center justify-between sm:col-span-2">
            <h2 className="text-xl">
              {editing ? "Client details" : "New client"}
            </h2>
            <button
              type="button"
              disabled={busy}
              aria-label="Close"
              onClick={() => {
                modal.current?.close();
                notify("");
              }}
            >
              <X />
            </button>
          </div>
          {(
            [
              "name",
              "company_name",
              "email",
              "phone",
              "website",
              "currency",
            ] as const
          ).map((k) => (
            <label key={k} className="grid gap-1 text-sm capitalize">
              {k.replace("_", " ")}
              <input
                className={field}
                name={k}
                required={k === "name" || k === "currency"}
                defaultValue={
                  editing?.[k] ?? (k === "currency" ? currency : "")
                }
                type={
                  k === "email" ? "email" : k === "website" ? "url" : "text"
                }
                pattern={k === "currency" ? "[A-Za-z]{3}" : undefined}
                maxLength={k === "currency" ? 3 : 250}
              />
            </label>
          ))}
          <label className="grid gap-1 text-sm">
            Type
            <select
              className={field}
              name="client_type"
              defaultValue={editing?.client_type ?? "individual"}
            >
              <option value="individual">Individual</option>
              <option value="company">Company</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Status
            <select
              className={field}
              name="status"
              defaultValue={editing?.status ?? "active"}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm sm:col-span-2">
            Notes
            <textarea
              name="notes"
              className={field}
              defaultValue={editing?.notes ?? ""}
            />
          </label>
          <p role="status" className="text-sm">
            {message}
          </p>
          <button disabled={busy} className={btn}>
            {busy ? "Saving…" : "Save client"}
          </button>
        </form>
      </dialog>
    </section>
  );
}

function Charts({ workspace, currency }: Props) {
  const db = useSupabase();
  const [months, range] = useState(6),
    [unit, change] = useState(currency);
  const info = useQuery({
    queryKey: ["charts", workspace],
    queryFn: async () => {
      const now = new Date();
      const period = Array.from({ length: 12 }, (_, i) =>
        new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1))
          .toISOString()
          .slice(0, 7),
      );
      const amounts: Record<string, Record<string, number>> = {};
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await db
          .from("payments")
          .select("amount,payment_date,invoices!inner(currency)")
          .eq("user_id", workspace)
          .gte("payment_date", period[0] + "-01")
          .lte("payment_date", now.toISOString().slice(0, 10))
          .order("id")
          .range(offset, offset + 499);
        if (error || !data) throw Error("Payments unavailable");
        for (const row of data) {
          const inv = row.invoices as unknown as { currency: string };
          const key = String(row.payment_date).slice(0, 7);
          const series = (amounts[inv.currency] ??= {});
          series[key] =
            (series[key] ?? 0) + Math.round(Number(row.amount) * 100);
        }
        if (data.length < 500) break;
      }
      const statuses = [
        "planning",
        "in_progress",
        "on_hold",
        "completed",
        "cancelled",
        "archived",
      ];
      const counts = await Promise.all(
        statuses.map(async (status) => {
          const { count, error } = await db
            .from("projects")
            .select("id", { head: true, count: "exact" })
            .eq("user_id", workspace)
            .eq("status", status)
            .is("deleted_at", null);
          if (error || count === null) throw Error("Projects unavailable");
          return count;
        }),
      );
      return { period, amounts, statuses, counts };
    },
  });
  if (info.isPending)
    return (
      <p role="status" className="rounded-xl bg-muted p-5">
        Loading analytics…
      </p>
    );
  if (info.isError)
    return (
      <button className={field} onClick={() => info.refetch()}>
        Analytics unavailable. Retry
      </button>
    );
  const { period, amounts, statuses, counts } = info.data;
  const rows = period
    .slice(-months)
    .map((key) => ({
      month: new Date(key + "-01T00:00:00Z").toLocaleDateString("en", {
        month: "short",
        timeZone: "UTC",
      }),
      received: (amounts[unit]?.[key] ?? 0) / 100,
    }));
  const sum = rows.reduce((s, r) => s + r.received, 0);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[1.7fr_1fr]">
      <section className="min-w-0 rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Payments received</h2>
          <div className="flex gap-2">
            <select
              className={field}
              value={unit}
              aria-label="Currency"
              onChange={(e) => change(e.target.value)}
            >
              {Array.from(
                new Set([unit, currency, ...Object.keys(amounts)]),
              ).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              className={field}
              value={months}
              aria-label="Revenue period"
              onChange={(e) => range(Number(e.target.value))}
            >
              {[3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  {n} months
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="my-4 text-2xl font-semibold">
          {unit}{" "}
          {sum.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>
        {sum === 0 ? (
          <div className="grid h-44 place-items-center rounded-xl bg-muted/50 p-5 text-center text-sm text-muted-foreground">
            No payments recorded in {unit} for this period.
          </div>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                />
                <YAxis
                  width={46}
                  tickFormatter={(v) =>
                    Intl.NumberFormat("en", { notation: "compact" }).format(v)
                  }
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={{
                    background: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Bar
                  dataKey="received"
                  name={unit}
                  fill="var(--primary)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={46}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      <section className="rounded-2xl border bg-card p-5">
        <h2>Project completion · All time</h2>
        <p className="my-4 text-2xl font-semibold">
          {total
            ? Math.round((counts[3] * 100) / total) + "%"
            : "No projects yet"}
        </p>
        {statuses.map((status, i) => (
          <div
            key={status}
            className="my-3 grid grid-cols-[6rem_1fr_2rem] items-center gap-2 text-xs capitalize"
          >
            <span>{status.replace("_", " ")}</span>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={i === 3 ? "h-full bg-success" : "h-full bg-primary"}
                style={{ width: (total ? (counts[i] * 100) / total : 0) + "%" }}
              />
            </div>
            <span className="text-right">{counts[i]}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
