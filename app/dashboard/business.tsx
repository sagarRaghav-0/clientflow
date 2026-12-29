"use client";
import { openWorkspaceDialog, useWorkspaceDialog } from "./dialog-utils";
import { WaitPanel } from "./dashboard-state";
import { DirectoryTable } from "./directory-table";
import { toast } from "sonner";
import { useDecision } from "./action-dialog";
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
  const modal = useWorkspaceDialog();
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
        .order(order === "new" || order === "old" ? "created_at" : order === "status" || order === "reverse" ? "status" : "name", {
          ascending: ["az","old","status"].includes(order),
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
    openWorkspaceDialog(modal.current);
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
        <div><h1 className="text-3xl">Clients</h1><p className="mt-1 text-sm text-muted-foreground">Select a name for history and payments.</p></div>
        <button
          disabled={busy}
          className={btn + " flex items-center gap-2"}
          onClick={() => open(null)}
        >
          <Plus size={16} />
          Add client
        </button>
      </div>
      <div className="dir-toolbar flex flex-wrap gap-2">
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
          <option value="new">Newest first</option><option value="old">Oldest first</option><option value="status">Status A–Z</option><option value="reverse">Status Z–A</option>
          <option value="az">Name A–Z</option>
          <option value="za">Name Z–A</option>
        </select>
      </div>

      <div className="dir-wrap overflow-hidden rounded-2xl border bg-card">
        {result.isPending ? (
          <WaitPanel label="Loading clients" />
        ) : result.isError ? (
          <div className="cf-retry" role="alert"><span>Unable to load clients.</span><button disabled={result.isFetching} onClick={()=>void result.refetch()}>{result.isFetching?"Retrying…":"Retry"}</button></div>
        ) : total === 0 ? (
          <p className="p-8 text-center text-muted-foreground">
            {q || filter !== "all"
              ? <>No matches in this view. <button className="text-primary" onClick={()=>{search("");select("all");go(0)}}>Show all clients</button></>
              : "Add your first client to start your directory."}
          </p>
        ) : (
          <DirectoryTable rows={result.data.rows} workspace={workspace} busy={busy} open={open} trash={trash} order={order} sortBy={(value)=>{sort(value);go(0)}} />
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
      // Billing and Analytics use browser-local calendar days for date-only payments.
      const now = new Date();
      const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString().slice(0, 10);
      const period = Array.from({ length: 24 }, (_, i) =>
        new Date(Date.UTC(now.getFullYear(), now.getMonth() - 23 + i, 1))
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
          .lte("payment_date", today)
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
      const balances:Record<string,{value:number;open:number}> = {}
      for(let offset=0;;offset+=500){
        const {data,error}=await db.from("invoice_summary")
          .select("id,currency,balance_due,payment_status")
          .eq("user_id",workspace).gt("balance_due",0).order("id").range(offset,offset+499)
        if(error) throw Error("Invoice balances unavailable")
        for(const invoice of data){
          if(!invoice.currency || ["draft","void","voided","cancelled","canceled","paid"].includes(String(invoice.payment_status).toLowerCase()))continue
          const bucket=balances[invoice.currency]??={value:0,open:0}
          bucket.value+=Math.round(Number(invoice.balance_due)*100)
          bucket.open++
        }
        if(data.length<500)break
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
      return { period, amounts, statuses, counts, balances };
    },
  });
  if (info.isPending)
    return (
      <WaitPanel label="Loading overview" />
    );
  if (info.isError)
    return (
      <div className="cf-retry" role="alert"><span>Analytics unavailable.</span><button disabled={info.isFetching} onClick={()=>void info.refetch()}>{info.isFetching?"Retrying…":"Retry"}</button></div>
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
  const totalFor=(keys:string[])=>keys.reduce((v,key)=>v+(amounts[unit]?.[key]??0),0)
  const current=totalFor(period.slice(-months))
  const prior=totalFor(period.slice(-months*2,-months))
  const sum=current/100
  const cash=(value:number)=>unit+" "+(value/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})
  const due=info.data.balances[unit]??{value:0,open:0}
  const delta=prior>0?((current-prior)*100/prior):null
  const previous=period.slice(-months*2,-months)
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[1.7fr_1fr]">
      <section className="min-w-0 rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Cash overview</h2>
          <div className="flex gap-2">
            <select
              className={field}
              value={unit}
              aria-label="Currency"
              onChange={(e) => change(e.target.value)}
            >
              {Array.from(
                new Set([unit, currency, ...Object.keys(amounts), ...Object.keys(info.data.balances)]),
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
        <div className="cf-money">
          <div><span>Payments received</span><strong>{cash(current)}</strong>
            <small>{delta===null?"No prior receipts":(delta>0?"+":"")+delta.toFixed(1)+"% vs prior period"}</small></div>
          <div><span>Previous {months} months</span><strong>{cash(prior)}</strong><small>{previous[0]} – {previous[previous.length-1]}</small></div>
          <div><span>Outstanding today</span><strong>{cash(due.value)}</strong><small>{due.open} open {due.open===1?"invoice":"invoices"} · All dates</small></div>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">Payments by month · Current month to date</p>
        {sum === 0 ? (
          <div className="grid h-44 place-items-center rounded-xl bg-muted/50 p-5 text-center text-sm text-muted-foreground">
            No payments recorded in {unit} for this period.
          </div>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows}><defs><linearGradient id="cf-revenue" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--primary)"/><stop offset="100%" stopColor="var(--primary)" stopOpacity={0.54}/></linearGradient></defs>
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
                  formatter={(value)=>[cash(Math.round(Number(value)*100)),"Received"]}
                  cursor={{ fill: "var(--muted)" }}
                  contentStyle={{
                    background: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Bar
                  dataKey="received"
                  name="Received"
                  fill="url(#cf-revenue)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={46}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      <section className="rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2>Project completion</h2><span className="text-xs text-muted-foreground">All time</span></div>
<div className="cf-progress">
  <div className="cf-donut" style={{background: total ? "conic-gradient("+counts.map((count,i)=>{
    const before=counts.slice(0,i).reduce((a,v)=>a+v,0)
    return "var(--cf-stage-"+i+") "+before*100/total+"% "+(before+count)*100/total+"%"
  }).join(",")+")" : "var(--muted)"}}>
  <div><strong>{total?Math.round(100*counts[3]/total)+"%":"—"}</strong><span>{total?"Completed":"No projects"}</span></div></div>
  <ul>{statuses.map((status,i)=><li key={status}><span style={{background:"var(--cf-stage-"+i+")"}}/>{status.replaceAll("_"," ")}<b>{counts[i]}</b></li>)}</ul>
</div>
      </section>
    </div>
  );
}
