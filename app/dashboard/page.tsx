import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { WorkspaceShell } from "./workspace-shell";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function markRead() {
  "use server";
  const { userId } = await auth();
  if (!userId) redirect("/login");
  const db = await createClient();
  const { data: id } = await db.rpc("cf_workspace_id");
  if (!id) throw new Error("Workspace unavailable");
  const { error } = await db
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", id)
    .is("read_at", null);
  if (error) throw new Error("Could not update notifications");
  revalidatePath("/dashboard");
}

async function Workspace({ searchParams }: Props) {
  const { userId } = await auth();
  if (!userId) redirect("/login");
  const db = await createClient();
  const { data: id, error } = await db.rpc("cf_ensure_workspace");
  if (error || !id)
    return (
      <p role="alert" className="p-8">
        Workspace unavailable. Check Clerk and Supabase. {error?.code}
      </p>
    );
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const filter = "%" + query.replace(/[\\%_]/g, "\\$&") + "%";
  const [
    profile,
    prefs,
    clients,
    projects,
    invoices,
    leads,
    alerts,
    tasks,
    activity,
  ] = await Promise.all([
    db.from("profiles").select("full_name").eq("id", id).single(),
    db
      .from("user_settings")
      .select("currency,timezone")
      .eq("user_id", id)
      .single(),
    db
      .from("clients")
      .select("id,name,status,company_name", { count: "exact" })
      .eq("user_id", id)
      .is("deleted_at", null)
      .ilike("name", filter)
      .order("created_at", { ascending: false })
      .limit(25),
    db
      .from("projects")
      .select("id,name,status,due_date", { count: "exact" })
      .eq("user_id", id)
      .is("deleted_at", null)
      .ilike("name", filter)
      .order("created_at", { ascending: false })
      .limit(25),
    db
      .from("invoice_summary")
      .select("id,title,invoice_code,payment_status", { count: "exact" })
      .eq("user_id", id)
      .ilike("title", filter)
      .order("created_at", { ascending: false })
      .limit(25),
    db
      .from("leads")
      .select("id,name,stage,company_name", { count: "exact" })
      .eq("user_id", id)
      .ilike("name", filter)
      .order("created_at", { ascending: false })
      .limit(25),
    db
      .from("notifications")
      .select("id,title,read_at")
      .eq("user_id", id)
      .order("read_at", { nullsFirst: true })
      .order("created_at", { ascending: false })
      .limit(10),
    db
      .from("tasks")
      .select("id,title,due_date")
      .eq("user_id", id)
      .is("deleted_at", null)
      .neq("status", "done")
      .not("due_date", "is", null)
      .order("due_date")
      .limit(6),
    db
      .from("activities")
      .select("id,action,entity_type,created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const groups = [
    {
      label: "Clients",
      count: clients.count,
      rows: (clients.data ?? []).map((r) => [r.name, r.company_name, r.status]),
    },
    {
      label: "Projects",
      count: projects.count,
      rows: (projects.data ?? []).map((r) => [r.name, r.due_date, r.status]),
    },
    {
      label: "Invoices",
      count: invoices.count,
      rows: (invoices.data ?? []).map((r) => [
        r.title,
        r.invoice_code,
        r.payment_status,
      ]),
    },
    {
      label: "Leads",
      count: leads.count,
      rows: (leads.data ?? []).map((r) => [r.name, r.company_name, r.stage]),
    },
  ];
  const issues = [
    profile,
    prefs,
    clients,
    projects,
    invoices,
    leads,
    alerts,
    tasks,
    activity,
  ].flatMap((r, i) =>
    r.error
      ? [
          [
            "Profile",
            "Preferences",
            "Clients",
            "Projects",
            "Invoices",
            "Leads",
            "Notifications",
            "Deadlines",
            "Activity",
          ][i],
        ]
      : [],
  );
  return (
    <WorkspaceShell
      workspace={id}
      currency={prefs.data?.currency ?? "INR"}
      key={JSON.stringify([params.view, query])}
      groups={groups}
      view={typeof params.view === "string" ? params.view : "Overview"}
      query={query}
      alerts={alerts.data ?? []}
      markRead={markRead}
      issues={issues}
    >
      <div className="grid gap-5 xl:grid-cols-2">
        {[
          {
            label: "Open task deadlines",
            items: tasks.data?.map((t) => [t.title, t.due_date]),
            empty: "No open tasks with due dates.",
          },
          {
            label: "Recent activity",
            items: activity.data?.map((a) => [
              (a.entity_type + " · " + a.action).replaceAll("_", " "),
              a.created_at.slice(0, 10),
            ]),
            empty: "New workspace events will appear here.",
          },
        ].map((s) => (
          <section key={s.label} className="rounded-2xl border bg-card p-5">
            <h2 className="mb-4 text-lg">{s.label}</h2>
            {s.items?.length ? (
              s.items.map(([name, date], i) => (
                <div
                  key={i}
                  className="flex justify-between gap-3 border-t py-3 text-sm"
                >
                  <span className="truncate capitalize">{name}</span>
                  <span className="shrink-0 text-muted-foreground">{date}</span>
                </div>
              ))
            ) : (
              <p className="rounded-xl bg-muted/50 p-6 text-sm text-muted-foreground">
                {s.items ? s.empty : "Could not load data."}
              </p>
            )}
          </section>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted-foreground">
        {profile.data?.full_name || "Personal workspace"} ·{" "}
        {prefs.data?.currency} · {prefs.data?.timezone}
      </p>
    </WorkspaceShell>
  );
}

export default function Dashboard(props: Props) {
  return (
    <Suspense fallback={<p className="p-8">Opening workspace…</p>}>
      <Workspace {...props} />
    </Suspense>
  );
}
