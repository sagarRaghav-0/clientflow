"use client";
import { WaitPanel } from "./dashboard-state";
import { InvoiceDownload } from "./invoice-download";
import "./invoice-ui.css";
import { toast } from "sonner";
import { useDecision } from "./action-dialog";
import { useState, type FormEvent } from "react";
import {
  QueryClientProvider,
  QueryClient,
  useQuery,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { useSupabase } from "@/lib/supabase/client";

type Props = { workspace: string; currency: string };
const field = "min-w-0 rounded-lg border bg-background px-3 py-2 text-sm";
const btn =
  "rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50";
const money = (n: unknown) =>
  (Number(n ?? 0) || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
function dateAfter(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function Billing(props: Props) {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={cache}>
      <Ledger {...props} />
    </QueryClientProvider>
  );
}
function Ledger({ workspace, currency }: Props) {
  const {ask,dialog}=useDecision();
  const db = useSupabase(),
    router = useRouter(),
    { user } = useUser();
  const [statusFilter,setStatusFilter]=useState("")
  const [id, choose] = useState(""),
    [client, pick] = useState(""),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  const [lines, setLines] = useState([0]),
    [filter, search] = useState("");
  const info = useQuery({
    queryKey: ["ledger", workspace],
    queryFn: async () => {
      const [a, b, c, d] = await Promise.all([
        db
          .from("invoice_summary")
          .select("*", { count: "exact" })
          .eq("user_id", workspace)
          .order("created_at", { ascending: false }),
        db
          .from("clients")
          .select("id,name,company_name,email,deleted_at,currency", {
            count: "exact",
          })
          .eq("user_id", workspace)
          .order("name"),
        db
          .from("projects")
          .select("id,name,client_id,deleted_at", { count: "exact" })
          .eq("user_id", workspace),
        db
          .from("profiles")
          .select("full_name,business_name")
          .eq("id", workspace)
          .single(),
      ]);
      if (
        a.error ||
        b.error ||
        c.error ||
        !a.data ||
        !b.data ||
        !c.data ||
        a.count !== a.data.length ||
        b.count !== b.data.length ||
        c.count !== c.data.length
      )
        throw Error("Ledger unavailable or too large");
      return {
        invoices: a.data,
        clients: b.data,
        projects: c.data,
        owner: d.data,
      };
    },
  });
  const details = useQuery({
    queryKey: ["invoice", workspace, id],
    enabled: !!id && id !== "new",
    queryFn: async () => {
      const [a, b] = await Promise.all([
        db
          .from("invoice_items")
          .select("*")
          .eq("user_id", workspace)
          .eq("invoice_id", id)
          .order("position"),
        db
          .from("payments")
          .select("*")
          .eq("user_id", workspace)
          .eq("invoice_id", id)
          .order("payment_date", { ascending: false }),
      ]);
      if (a.error || b.error || !a.data || !b.data)
        throw Error("Details unavailable");
      return { items: a.data, payments: b.data };
    },
  });
  const inv = info.data?.invoices.find((i) => i.id === id);
  const customer = info.data?.clients.find(
    (c) => c.id === (inv?.client_id ?? client),
  );
  function view(value: string) {
    choose(value);
    say("");
    setLines([0]);
    pick("");
  }
  async function write(fn: () => Promise<string>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      const target = await fn();
      const r = await info.refetch();
      if (r.error) {
        toast.warning("Saved. Refresh before continuing.");
        return;
      }
      if (target === id) await details.refetch();
      toast.success(!inv ? "Invoice draft saved" : inv.status === "draft" ? "Invoice issued" : "Payment recorded");
      view(target);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("exceeds outstanding") ? "Payment exceeds the remaining balance." : "Could not confirm the update. Refresh the invoice before retrying.");
    } finally {
      wait(false);
    }
  }
  function draft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    if (get("due") < get("issued")) {
      say("Due date must be on or after the issue date.");
      return;
    }
    const payload = {
      title: get("title"),
      client,
      project: get("project"),
      issued: get("issued"),
      due: get("due"),
      currency: get("currency").toUpperCase(),
      tax: get("tax"),
      discount: get("discount"),
      notes: get("notes"),
      items: lines.map((n) => ({
        description: get("description" + n),
        quantity: get("quantity" + n),
        rate: get("rate" + n),
      })),
    };
    void write(async () => {
      const { data, error } = await db.rpc("cf_create_draft", { payload });
      if (error || !data) throw Error(error?.message ?? "No draft returned");
      return data;
    });
  }
  function issue() {
    if(!inv) return;
    ask({kind:"issue",title:"Issue this invoice?",label:"Issue invoice",
      description:"Issuing locks the services and prices. You can record payments afterwards. No email will be sent.",
      rows:[["Invoice",inv.invoice_code??""],["Client",customer?.name??"—"],["Total",inv.currency+" "+money(inv.grand_total)]],
      run:()=>write(async () => {
      const { error } = await db
        .from("invoices")
        .update({ status: "issued" })
        .eq("user_id", workspace)
        .eq("id", id)
        .eq("status", "draft")
        .select("id")
        .single();
      if (error) throw Error(error.message);
      return id;
    })});
  }
  function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amount = Number(f.get("amount"));
    if(!inv) return;
    ask({kind:"payment",title:"Record this payment?",label:"Record payment",
      description:"Confirm that you received these funds. This entry cannot be edited.",
      rows:[["Invoice",inv.invoice_code??""],["Client",customer?.name??"—"],["Date",String(f.get("date"))],["Method",String(f.get("method")).replaceAll("_"," ")],["Received",inv.currency+" "+money(amount)],["Remaining",inv.currency+" "+money((Math.round(Number(inv.balance_due)*100)-Math.round(amount*100))/100)]],
      run:()=>write(async () => {
      const { error } = await db
        .from("payments")
        .insert({
          invoice_id: id,
          user_id: workspace,
          amount,
          payment_method: String(f.get("method")),
          payment_date: String(f.get("date")),
          reference_number: String(f.get("ref") || "") || null,
        });
      if (error) throw Error(error.message);
      return id;
    })});
  }
  if (info.isPending) return <WaitPanel label="Loading invoices" />;
  if (info.isError || !info.data)
    return (
      <div className="cf-retry" role="alert"><span>Could not load invoices.</span><button disabled={info.isFetching} onClick={()=>void info.refetch()}>{info.isFetching?"Retrying…":"Retry"}</button></div>
    );
  const { invoices, clients, projects, owner } = info.data;
  const shown=invoices.filter(row=>{
    const customerName=clients.find(c=>c.id===row.client_id)?.name
    return (!statusFilter||row.payment_status===statusFilter)&&[customerName,row.title,row.invoice_code,row.payment_status?.replaceAll("_"," ")].join(" ").toLowerCase().includes(filter.trim().toLowerCase().replaceAll("_"," "))
  })
  return (
    <section className="space-y-5">
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Invoices</h1>
        <button
          disabled={busy}
          className={btn}
          onClick={() => view(id ? "" : "new")}
        >
          {id ? "All invoices" : "+ New invoice"}
        </button>
      </div>
      {msg && (
        <p role="alert" className="text-destructive">
          {msg}
        </p>
      )}
      {!id ? (
        <>
          <div className="cf-bill-filter">
          <input type="search" aria-label="Search invoices" className={field} placeholder="Search by client, title or number" value={filter} onChange={e=>search(e.target.value)}/>
          <select aria-label="Payment status" className={field+" capitalize"} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {Array.from(new Set(invoices.map(r=>r.payment_status))).map(status=>status?<option key={status} value={status}>{status.replaceAll("_"," ")}</option>:null)}
          </select>
          <span aria-live="polite">{shown.length} of {invoices.length}</span></div>
          <div className="cf-ledger divide-y rounded-2xl border bg-card">
          {!shown.length&&<p className="p-6">{invoices.length?<>No matching invoices. <button className="text-primary" onClick={()=>{search("");setStatusFilter("")}}>Clear filters</button></>:"Create your first invoice to track payments."}</p>}
          {shown.map(i=>{
            const name=clients.find(c=>c.id===i.client_id)?.name
            return (
              <button
                  key={i.id} data-state={i.payment_status??""}
                  className="flex w-full flex-wrap items-center gap-4 p-5 text-left hover:bg-muted"
                  onClick={() => view(i.id ?? "")}
                >
                  <div className="min-w-0 flex-1">
                    <strong>
                      {i.invoice_code} · {name}
                    </strong>
                    <p className="truncate text-sm text-muted-foreground">
                      {i.title} · Due {i.due_date}
                    </p>
                  </div>
                  <span
                    className={
                      "rounded-full bg-muted px-3 py-1 text-xs capitalize " +
                      (i.payment_status === "overdue"
                        ? "text-destructive"
                        : i.payment_status === "paid"
                          ? "text-success"
                          : "")
                    }
                  >
                    {i.payment_status?.replaceAll("_", " ")}
                  </span>
                  <strong>
                    {i.currency} {money(i.grand_total)}
                  </strong>
                </button>
              );
            })}
          </div>
        </>
      ) : id === "new" ? (
        <form
          onSubmit={draft}
          className="grid gap-4 rounded-2xl border bg-card p-5 text-sm sm:grid-cols-2"
        >
          <label className="grid gap-1">
            Client
            <select
              required
              className={field}
              value={client}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Choose a client</option>
              {clients
                .filter((c) => !c.deleted_at)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="grid gap-1">
            Project
            <select key={client} className={field} name="project">
              <option value="">No project</option>
              {projects
                .filter((p) => !p.deleted_at && p.client_id === client)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="grid gap-1">
            Invoice title
            <input className={field} name="title" required />
          </label>
          <label className="grid gap-1">
            Currency
            <input
              key={client}
              className={field}
              name="currency"
              required
              pattern="[A-Za-z]{3}"
              defaultValue={customer?.currency ?? currency}
            />
          </label>
          <label className="grid gap-1">
            Issue date
            <input
              type="date"
              name="issued"
              required
              className={field}
              defaultValue={dateAfter(0)}
            />
          </label>
          <label className="grid gap-1">
            Due date
            <input
              type="date"
              name="due"
              required
              className={field}
              defaultValue={dateAfter(14)}
            />
          </label>
          <div className="space-y-3 sm:col-span-2">
            {lines.map((n) => (
              <div
                key={n}
                className="grid grid-cols-2 items-end gap-2 rounded-xl bg-muted p-3 md:grid-cols-[2fr_1fr_1fr_auto]"
              >
                <label className="grid gap-1">
                  Service
                  <input name={"description" + n} className={field} required />
                </label>
                <label className="grid gap-1">
                  Quantity
                  <input
                    name={"quantity" + n}
                    type="number"
                    step=".01"
                    min=".01"
                    className={field}
                    defaultValue="1"
                    required
                  />
                </label>
                <label className="grid gap-1">
                  Unit price
                  <input
                    name={"rate" + n}
                    type="number"
                    step=".01"
                    min="0"
                    className={field}
                    required
                  />
                </label>
                <button
                  type="button"
                  className={field}
                  disabled={lines.length === 1}
                  onClick={() => setLines(lines.filter((k) => k !== n))}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={lines.length >= 50}
              className="font-semibold text-primary"
              onClick={() => setLines([...lines, Math.max(...lines) + 1])}
            >
              + Add service
            </button>
          </div>
          {["discount", "tax"].map((k) => (
            <label className="grid gap-1 capitalize" key={k}>
              {k} (%)
              <input
                className={field}
                type="number"
                name={k}
                required
                min="0"
                max="100"
                step=".01"
                defaultValue="0"
              />
            </label>
          ))}
          <label className="grid gap-1 sm:col-span-2">
            Notes
            <textarea name="notes" className={field} />
          </label>
          <button disabled={busy} className={btn}>
            {busy ? "Saving…" : "Save draft & review"}
          </button>
        </form>
      ) : !inv || details.isError ? (
        <div role="alert" className="cf-retry">Invoice unavailable. <button onClick={()=>{void info.refetch();if(inv)void details.refetch()}}>Retry</button></div>
      ) : !details.data ? (
        <WaitPanel label="Loading invoice" />
      ) : (
        <>
          <style>
            {
              "@media print { @page { margin: 15mm } body * {visibility:hidden} #invoice-paper, #invoice-paper * {visibility:visible} #invoice-paper {position:absolute;top:0;left:0;width:100%;background:white;color:black;border:0;margin:0;padding:0} body:has(#invoice-paper) *:has(#invoice-paper){display:block!important;position:static!important;overflow:visible!important;min-height:0!important;padding:0!important;margin:0!important} body:has(#invoice-paper) *:has(#invoice-paper)>*:not(:has(#invoice-paper)):not(#invoice-paper){display:none!important} #invoice-paper tr{break-inside:avoid} }"
            }
          </style>
          <article
            id="invoice-paper"
            className="space-y-7 rounded-2xl border bg-card p-5 sm:p-9"
          >
            <div className="flex flex-wrap justify-between gap-4 border-b pb-6">
              <div>
                <p className="text-sm font-bold uppercase tracking-widest text-primary">
                  {inv.payment_status?.replaceAll("_", " ")}
                </p>
                <h2 className="mt-2 text-2xl">Invoice {inv.invoice_code}</h2>
                <p>{inv.title}</p>
              </div>
              <div className="text-sm">
                Issued {inv.issue_date}
                <br />
                Due {inv.due_date}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase">From</p>
                <strong>
                  {owner?.business_name ||
                    owner?.full_name ||
                    user?.fullName ||
                    "Freelancer"}
                </strong>
                <p>{user?.primaryEmailAddress?.emailAddress}</p>
              </div>
              <div>
                <p className="text-xs uppercase">Bill to</p>
                <strong>{customer?.name}</strong>
                <p>{customer?.company_name}</p>
                <p>{customer?.email}</p>
              </div>
            </div>
            <table className="w-full text-right text-sm">
              <thead>
                <tr>
                  <th className="text-left">Service</th>
                  <th>Qty</th>
                  <th>Rate</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {details.data.items.map((i) => (
                  <tr className="border-t" key={i.id}>
                    <td className="max-w-48 break-words py-3 text-left">
                      {i.description}
                    </td>
                    <td>{i.quantity}</td>
                    <td>{money(i.unit_price)}</td>
                    <td>{money(i.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto max-w-xs space-y-2">
              {Object.entries({
                Subtotal: inv.subtotal,
                Discount: -Number(inv.discount_amount),
                Tax: inv.tax_amount,
                Total: inv.grand_total,
                Received: inv.amount_paid,
                ...(inv.status === "issued"
                  ? { "Balance due": inv.balance_due }
                  : {}),
              }).map(([k, v]) => (
                <div
                  className="flex justify-between gap-2 last:border-t last:pt-3 last:font-bold"
                  key={k}
                >
                  <span>{k}</span>
                  <span>
                    {inv.currency} {money(v)}
                  </span>
                </div>
              ))}
            </div>
            <p className="whitespace-pre-wrap">{inv.notes}</p>
          </article>
          <div className="flex flex-wrap gap-3">
            <InvoiceDownload disabled={busy || details.isFetching || info.isFetching} data={{
            code:inv.invoice_code||"Invoice",status:inv.status==="draft"?"Draft":(inv.payment_status||inv.status||"").replaceAll("_"," "),
            title:inv.title||"",currency:inv.currency||"",dates:["Issued  "+(inv.issue_date||"—"),"Due  "+(inv.due_date||"—")],
            from:[owner?.business_name||owner?.full_name||user?.fullName||"Freelancer",user?.primaryEmailAddress?.emailAddress||""].filter(Boolean),
            to:[customer?.name||"—",customer?.company_name||"",customer?.email||""].filter(Boolean),
            rows:details.data.items.map(line=>[line.description||"",String(line.quantity),money(line.unit_price),money(line.line_total)]),
            totals:Object.entries({Subtotal:inv.subtotal,Discount:-Number(inv.discount_amount||0),Tax:inv.tax_amount,Total:inv.grand_total,Received:inv.amount_paid,...(inv.status==="issued"?{"Balance due":inv.balance_due}:{})}).map(([label,amount])=>[label,(inv.currency||"")+" "+money(amount)]),
            notes:inv.notes||""
            }}/>
            <button className={field} onClick={() => window.print()}>
              Print
            </button>
            {inv.status === "draft" && (
              <button
                className={btn}
                disabled={busy || !Number(inv.grand_total)}
                onClick={issue}
              >
                Issue invoice
              </button>
            )}
          </div>
          {Number(inv.balance_due) > 0 && (
            <form
              key={String(inv.balance_due)}
              className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 text-sm"
              onSubmit={pay}
            >
              <label className="grid gap-1">
                Amount received
                <input
                  className={field}
                  required
                  name="amount"
                  type="number"
                  min=".01"
                  max={Number(inv.balance_due)}
                  step=".01"
                  defaultValue={Number(inv.balance_due)}
                />
              </label>
              <label className="grid gap-1">
                Date
                <input
                  className={field}
                  required
                  type="date"
                  name="date"
                  defaultValue={dateAfter(0)}
                  max={dateAfter(0)}
                />
              </label>
              <select
                aria-label="Payment method"
                name="method"
                className={field}
              >
                {[
                  "bank_transfer",
                  "upi",
                  "cash",
                  "stripe",
                  "paypal",
                  "razorpay",
                  "other",
                ].map((m) => (
                  <option key={m} value={m}>
                    {m.replace("_", " ")}
                  </option>
                ))}
              </select>
              <input
                className={field}
                aria-label="Reference"
                name="ref"
                placeholder="Reference (optional)"
              />
              <button className={btn} disabled={busy}>
                Record payment
              </button>
            </form>
          )}
          <h2>Payment history</h2>
          {details.data.payments.length === 0 && <p>No payments recorded.</p>}
          {details.data.payments.map((p) => (
            <p key={p.id}>
              {p.payment_date} · {p.payment_method.replace("_", " ")} ·{" "}
              {inv.currency} {money(p.amount)} {p.reference_number}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
