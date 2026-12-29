"use client";
import { WaitPanel } from "./dashboard-state";
import "./pipeline.css";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, CalendarClock, Target, UserCheck, Percent } from "lucide-react";
import { useSupabase } from "@/lib/supabase/client";
import { useDecision } from "./action-dialog";

const stages = [
  "new",
  "contacted",
  "qualified",
  "proposal_sent",
  "negotiation",
  "won",
  "lost",
];
const states = [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "withdrawn",
  "expired",
];
const field =
  "w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm";
const btn =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";
const alt =
  "rounded-lg border bg-card px-3 py-2 text-sm hover:bg-accent disabled:opacity-50";
const label = (v: string) =>
  v.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const amount = (n: unknown, c: string) =>
  n == null
    ? "No estimate"
    : c + " " + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
function local(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
type Props = { workspace: string; currency: string };
export function Sales(props: Props) {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={cache}>
      <Pipeline {...props} />
    </QueryClientProvider>
  );
}
function Pipeline({ workspace, currency }: Props) {
  const db = useSupabase(),
    router = useRouter(),
    { ask, dialog } = useDecision();
  const [tab,setTab]=useState("Leads")
  const [statusFilter,setStatusFilter]=useState("all")
  const [offerQuery,setOfferQuery]=useState("")
  const [unit,setUnit]=useState(currency)
  const [filter, setFilter] = useState("all"),
    [query, search] = useState(""),
    [mode, show] = useState(""),
    [id, select] = useState(""),
    [pid, proposal] = useState(""),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const result = useQuery({
    queryKey: ["sales", workspace],
    refetchInterval: 60000,
    queryFn: async () => {
      const [a, b] = await Promise.all([
        db
          .from("leads")
          .select("*", { count: "exact" })
          .eq("user_id", workspace)
          .order("follow_up_at", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: false }),
        db
          .from("proposals")
          .select("*", { count: "exact" })
          .eq("user_id", workspace)
          .order("created_at", { ascending: false }),
      ]);
      if (
        a.error ||
        b.error ||
        !a.data ||
        !b.data ||
        a.data.length !== a.count ||
        b.data.length !== b.count
      )
        throw Error("Sales data unavailable or exceeds the API page limit.");
      return { leads: a.data, offers: b.data, now: Date.now() };
    },
  });
  const leads = result.data?.leads ?? [],
    offers = result.data?.offers ?? [];
  const lead = leads.find((l) => l.id === id),
    offer = offers.find((o) => o.id === pid);
  const due = (l: (typeof leads)[number]) =>
    !!l.follow_up_at &&
    !["won", "lost"].includes(l.stage) &&
    Date.parse(l.follow_up_at) <= (result.data?.now ?? 0);
  const won = leads.filter((l) => l.stage === "won").length;
  const matches = leads.filter(
    (l) =>
      (filter === "all" || (filter === "due" ? due(l) : filter === l.stage)) &&
      [l.name, l.email, l.company_name, l.source]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function open(next = "", lid = "", oid = "") {
    report("");
    select(lid);
    proposal(oid);
    show(next);
  }
  async function write(
    action: () => PromiseLike<{ error: unknown }>,
    message: string,
  ) {
    if (busy) return;
    wait(true);
    report("");
    try {
      const r = await action();
      if (r.error) throw Error();
      open();
      const refreshed = await result.refetch();
      if (refreshed.error)
        toast.warning("Saved. Refresh the page before continuing.");
      else toast.success(message);
      router.refresh();
    } catch {
      const m =
        "Could not confirm this change. Refresh and check the record before retrying.";
      report(m);
      toast.error(m);
    } finally {
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const v = (k: string) => String(data.get(k) ?? "").trim();
    const code = v("currency").toUpperCase();
    if (!v("name")) {
      report("Enter a name or title.");
      return;
    }
    if (mode === "lead") {
      const body = {
        name: v("name"),
        company_name: v("company_name") || null,
        email: v("email") || null,
        phone: v("phone") || null,
        source: v("source") || null,
        notes: v("notes") || null,
        stage: v("stage"),
        currency: code,
        estimated_value: v("value") ? Number(v("value")) : null,
        follow_up_at: v("follow") ? new Date(v("follow")).toISOString() : null,
      };
      void write(
        () =>
          (lead
            ? db
                .from("leads")
                .update(body)
                .eq("id", id)
                .eq("user_id", workspace)
                .neq("stage", "won")
            : db.from("leads").insert(body)
          )
            .select("id")
            .single(),
        lead ? "Lead updated" : "Lead added",
      );
    } else if (lead) {
      const body = {
        title: v("name"),
        amount: Number(v("value")),
        currency: code,
        scope: v("notes") || null,
        status: v("status"),
        valid_until: v("expiry") || null,
        sent_at:
          offer?.sent_at ??
          (v("status") === "sent" ? new Date().toISOString() : null),
      };
      void write(
        () =>
          (offer
            ? db
                .from("proposals")
                .update(body)
                .eq("id", pid)
                .eq("user_id", workspace)
            : db.from("proposals").insert({ ...body, lead_id: id })
          )
            .select("id")
            .single(),
        "Proposal saved",
      );
    }
  }
  if (result.isPending)
    return (
      <WaitPanel label="Loading sales" />
    );
  if (result.isError)
    return (
      <div className="cf-retry" role="alert"><span>Unable to load the full pipeline.</span><button disabled={result.isFetching} onClick={()=>void result.refetch()}>{result.isFetching?"Retrying…":"Retry"}</button></div>
    );
  const editingLead = mode === "lead";
  const contacts=new Map(leads.map(l=>[l.id,l]))
  const visibleOffers=offers.filter(o=>{
    const contact=contacts.get(o.lead_id??"")
    return (statusFilter==="all"||statusFilter===o.status)&&[o.title,contact?.name,contact?.company_name,o.scope].join(" ").toLowerCase().includes(offerQuery.trim().toLowerCase())
  })
  const activeDeals=leads.filter(l=>l.currency===unit&&!["lost","won"].includes(l.stage)&&l.estimated_value!=null)
  const estimated=activeDeals.reduce((sum,l)=>sum+Math.round(Number(l.estimated_value)*100),0)/100
  const units=Array.from(new Set([currency,...leads.map(l=>l.currency)]))
  return (
    <section className="cf-sales space-y-5">
      {dialog}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Sales pipeline</h1>
        {!mode && (
          <button className={btn} disabled={busy} onClick={() => open("lead")}>
            <Plus size={16} />
            New lead
          </button>
        )}
      </header>
      {mode ? (
        <form
          onSubmit={submit}
          className="grid gap-4 rounded-2xl border bg-card p-5 text-sm sm:grid-cols-2"
        >
          <h2 className="text-xl sm:col-span-2">
            {editingLead
              ? lead
                ? "Edit lead"
                : "New lead"
              : (offer ? "Edit proposal" : "New proposal") + " · " + lead?.name}
          </h2>
          <label className="grid gap-1">
            {editingLead ? "Contact name" : "Proposal title"}
            <input
              className={field}
              name="name"
              required
              defaultValue={editingLead ? lead?.name : offer?.title}
            />
          </label>
          {editingLead ? (
            <>
              <label className="grid gap-1">
                Stage
                <select
                  className={field}
                  name="stage"
                  defaultValue={lead?.stage ?? "new"}
                >
                  {stages
                    .filter((s) => s !== "won")
                    .map((s) => (
                      <option key={s} value={s}>
                        {label(s)}
                      </option>
                    ))}
                </select>
              </label>
              {(["company_name", "email", "phone", "source"] as const).map(
                (k) => (
                  <label key={k} className="grid gap-1">
                    {label(k)}
                    <input
                      name={k}
                      className={field}
                      type={k === "email" ? "email" : "text"}
                      defaultValue={lead?.[k] ?? ""}
                    />
                  </label>
                ),
              )}
              <label className="grid gap-1 sm:col-span-2">
                Follow-up · local time
                <input
                  name="follow"
                  className={field}
                  type="datetime-local"
                  defaultValue={local(lead?.follow_up_at)}
                />
              </label>
            </>
          ) : (
            <>
              <label className="grid gap-1">
                Proposal status
                <select
                  className={field}
                  name="status"
                  defaultValue={offer?.status ?? "draft"}
                >
                  {states.map((s) => (
                    <option key={s} value={s}>
                      {label(s)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 sm:col-span-2">
                Valid until
                <input
                  type="date"
                  name="expiry"
                  className={field}
                  defaultValue={offer?.valid_until ?? ""}
                />
              </label>
              <p className="text-muted-foreground sm:col-span-2">
                This records the proposal status. Sending the proposal and
                changing the lead stage are separate steps.
              </p>
            </>
          )}
          <label className="grid gap-1">
            {editingLead ? "Estimated deal value" : "Proposal amount"}
            <input
              type="number"
              min="0"
              step="0.01"
              name="value"
              className={field}
              required={!editingLead}
              defaultValue={offer?.amount ?? lead?.estimated_value ?? ""}
            />
          </label>
          <label className="grid gap-1">
            Currency
            <input
              required
              pattern="[A-Za-z]{3}"
              maxLength={3}
              name="currency"
              className={field}
              defaultValue={offer?.currency ?? lead?.currency ?? currency}
            />
          </label>
          <label className="grid gap-1 sm:col-span-2">
            {editingLead ? "Notes" : "Scope of work"}
            <textarea
              rows={4}
              name="notes"
              className={field}
              defaultValue={(editingLead ? lead?.notes : offer?.scope) ?? ""}
            />
          </label>
          {error && (
            <p className="text-destructive sm:col-span-2" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className={alt}
              onClick={() => open()}
            >
              Cancel
            </button>
            <button className={btn} disabled={busy}>
              {busy ? "Saving…" : editingLead ? "Save lead" : "Save proposal"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              {
                title: "All leads",
                value: leads.length,
                icon: Target,
                key: "all",
              },
              {
                title: "Follow-ups due",
                value: leads.filter(due).length,
                icon: CalendarClock,
                key: "due",
              },
              { title: "Won", value: won, icon: UserCheck, key: "won" },
              {
                title: "Won / all leads",
                value: leads.length
                  ? ((won * 100) / leads.length).toFixed(1) + "%"
                  : "—",
                icon: Percent,
                key: "all",
              },
            ].map(({ title, value, icon: Icon, key }) => (
              <button
                className="rounded-2xl border bg-card p-4 text-left hover:border-primary"
                key={title}
                onClick={() => {
                  setTab("Leads");setFilter(key);
                  search("");
                }}
              >
                <Icon size={19} className="mb-3 text-primary" />
                <strong className="text-2xl">{value}</strong>
                <p className="text-sm text-muted-foreground">{title}</p>
              </button>
            ))}
          </div>
          <section className="pipe-summary rounded-2xl border bg-card">
            <div className="pipe-estimate">
              <div><p>Estimated open pipeline</p><strong>{amount(estimated,unit)}</strong><p>{activeDeals.length} open deals with estimates</p></div>
              <select aria-label="Pipeline value currency" className={alt} value={unit} onChange={e=>setUnit(e.target.value)}>
                {units.map(code=><option key={code}>{code}</option>)}
              </select>
            </div>
            <div className="pipe-stages" aria-label="Lead counts across all currencies">
            {stages.map(stage=>{
              const count=leads.filter(l=>l.stage===stage).length
              return <button key={stage} data-phase={stage} aria-pressed={tab==="Leads"&&filter===stage} onClick={()=>{setTab("Leads");setFilter(filter===stage&&tab==="Leads"?"all":stage);search("")}}>
              <b>{count}</b>{label(stage)}<span><i style={{width:(leads.length?count*100/leads.length:0)+"%"}}/></span>
              </button>
            })}
            </div>
          </section>
          <div className="pipe-tabs" role="group" aria-label="Sales view">{["Leads","Proposals"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t} <span>{t==="Leads"?leads.length:offers.length}</span></button>)}</div>
          {tab==="Proposals"?<>
            <div className="pipe-tools">
              <input type="search" className={field} placeholder="Search proposal, company or scope" aria-label="Search proposals" value={offerQuery} onChange={e=>setOfferQuery(e.target.value)}/>
              <select className={alt} aria-label="Filter proposal status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{states.map(state=><option key={state} value={state}>{label(state)}</option>)}</select>
            </div>
            {!visibleOffers.length&&<p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{offers.length?<>No matching proposals. <button className="text-primary" onClick={()=>{setStatusFilter("all");setOfferQuery("")}}>Clear filters</button></>:"Open a lead and select New proposal to get started."}</p>}
            {visibleOffers.map(o=>{
              const contact=contacts.get(o.lead_id??"")
              return <article key={o.id} className="pipe-offer rounded-2xl border bg-card p-5">
              <div><span className="pipe-pill" data-phase={o.status}>{label(o.status)}</span><h2>{o.title}</h2>
              <p>{[contact?.name,contact?.company_name].filter(Boolean).join(" · ")||"Lead unavailable"}</p></div>
              <div><strong>{amount(o.amount,o.currency)}</strong><p>{o.valid_until?"Valid until "+o.valid_until:"No expiry date"}</p></div>
              {contact&&<button disabled={busy} className={alt} onClick={()=>open("proposal",contact.id,o.id)}>Edit proposal</button>}
              {o.scope&&<details><summary>Scope of work</summary><p className="whitespace-pre-wrap">{o.scope}</p></details>}
              </article>
            })}
          </>:<>
          <div className="pipe-tools">
            <input
              type="search"
              aria-label="Search leads"
              placeholder="Name, email, company or source"
              className={field + " flex-1 basis-56"}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              className={alt}
              aria-label="Lead stage"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">All stages</option>
              <option value="due">Follow-ups due</option>
              {stages.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </div>
          {!matches.length && (
            <p className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
              {leads.length
                ? <>{filter==="due"&&!leads.some(due)?"No follow-ups are due.":filter==="all"?"No leads match your search.":"No matches in "+label(filter)+"."} <button className="ml-2 font-medium text-primary" onClick={()=>{setFilter("all");search("")}}>Show all leads</button></>
                : "Add your first prospect to begin tracking deals."}
            </p>
          )}
          {matches.map((l) => {
            const proposals = offers.filter((o) => o.lead_id === l.id);
            return (
              <article
                key={l.id} data-due={due(l)}
                className="space-y-4 rounded-2xl border bg-card p-5 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="pipe-contact"><span aria-hidden="true">{l.name.slice(0,1).toUpperCase()}</span>{l.name}</h2>
                    <p className="break-all text-muted-foreground">
                      {[l.company_name, l.email, l.phone, l.source]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <strong>{amount(l.estimated_value, l.currency)}</strong>
                    <span className="pipe-pill" data-phase={l.stage}>
                      {label(l.stage)}
                    </span>
                  </div>
                </div>
                {l.follow_up_at && !["lost", "won"].includes(l.stage) && (
                  <p
                    className={
                      due(l) ? "text-warning" : "text-muted-foreground"
                    }
                  >
                    {due(l) ? "Follow-up due" : "Next follow-up"} ·{" "}
                    {new Date(l.follow_up_at).toLocaleString()}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {l.stage !== "won" ? (
                    <>
                      <button
                        disabled={busy}
                        className={alt}
                        onClick={() => open("lead", l.id)}
                      >
                        Edit lead
                      </button>
                      <button
                        disabled={busy}
                        className={alt}
                        onClick={() => open("proposal", l.id)}
                      >
                        New proposal
                      </button>
                      <button
                        className={btn}
                        disabled={busy}
                        onClick={() =>
                          ask({
                            kind: "issue",
                            title: "Convert to client?",
                            label: "Convert to client",
                            description:
                              "This creates a new client and permanently marks this lead as won. Check for an existing client first.",
                            rows: [
                              ["Name", l.name],
                              ["Company", l.company_name ?? "—"],
                              [
                                "Estimate",
                                amount(l.estimated_value, l.currency),
                              ],
                            ],
                            run: () =>
                              write(
                                () =>
                                  db
                                    .from("leads")
                                    .update({ stage: "won" })
                                    .eq("id", l.id)
                                    .eq("user_id", workspace)
                                    .neq("stage", "won")
                                    .select("id")
                                    .single(),
                                "Client created from lead",
                              ),
                          })
                        }
                      >
                        Convert to client
                      </button>
                    </>
                  ) : (
                    <a
                      className="text-primary underline"
                      href="/dashboard?view=Clients"
                    >
                      Open clients
                    </a>
                  )}
                </div>
                {proposals.length > 0 && (
                  <div className="divide-y border-t">
                    {proposals.map((o) => (
                      <button
                        key={o.id}
                        disabled={busy}
                        className="flex w-full flex-wrap justify-between gap-2 py-3 text-left hover:text-primary"
                        onClick={() => open("proposal", l.id, o.id)}
                      >
                        <span>
                          {o.title} · {label(o.status)}
                        </span>
                        <span>{amount(o.amount, o.currency)} · Edit</span>
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
          </>}
        </>
      )}
    </section>
  );
}
