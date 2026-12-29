"use client";
import { WaitPanel } from "./dashboard-state";
import "./insights.css";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useTheme } from "next-themes";
import { useSupabase } from "@/lib/supabase/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Building2, SlidersHorizontal, ArrowUpRight } from "lucide-react";

type Props = { workspace: string };
const field =
  "mt-1.5 block w-full rounded-lg border bg-background px-3 py-2 font-normal";
const box =
  "grid gap-5 rounded-2xl border bg-card p-5 text-sm shadow-sm sm:p-6";
const notices = [
  ["email_notifications", "Email notifications"],
  ["push_notifications", "Push notifications"],
  ["payment_reminders", "Payment reminders"],
  ["deadline_reminders", "Deadline reminders"],
] as const;
export function SettingsPanel(props: Props) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Preferences {...props} />
    </QueryClientProvider>
  );
}
function Preferences({ workspace }: Props) {
  const db = useSupabase();
  const router = useRouter();
  const { openUserProfile } = useClerk();
  const { setTheme } = useTheme();
  const [panel,choosePanel]=useState("profile")
  const [busy, setBusy] = useState("");
  const query = useQuery({
    queryKey: ["settings", workspace],
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      const [profile, prefs] = await Promise.all([
        db
          .from("profiles")
          .select("full_name,business_name,phone,website")
          .eq("id", workspace)
          .single(),
        db
          .from("user_settings")
          .select(
            "currency,theme,invoice_prefix,email_notifications,push_notifications,payment_reminders,deadline_reminders",
          )
          .eq("user_id", workspace)
          .single(),
      ]);
      if (profile.error || prefs.error) throw Error();
      return { p: profile.data, s: prefs.data };
    },
  });
  if (!query.data)
    return query.isError ? (
      <div role="alert">
        Unable to load settings.{" "}
        <button
          className="text-primary underline"
          onClick={() => void query.refetch()}
        >
          Retry
        </button>
      </div>
    ) : (
      <WaitPanel label="Loading settings" />
    );
  const { p, s } = query.data;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const section = event.currentTarget.id;
    const data = new FormData(event.currentTarget);
    const get = (k: string) => String(data.get(k) ?? "").trim();
    if (section === "profile" && !get("full_name")) {
      toast.error("Enter your name.");
      return;
    }
    setBusy(section);
    try {
      if (section === "profile") {
        const r = await db
          .from("profiles")
          .update({
            full_name: get("full_name"),
            business_name: get("business_name") || null,
            phone: get("phone") || null,
            website: get("website") || null,
          })
          .eq("id", workspace)
          .select("id")
          .single();
        if (r.error) throw r.error;
      } else {
        const theme = get("theme");
        const table = db.from("user_settings");
        const update =
          section === "defaults"
            ? table.update({
                theme,
                currency: get("currency").toUpperCase(),
                invoice_prefix: get("invoice_prefix").toUpperCase(),
              })
            : table.update({
                email_notifications: data.has("email_notifications"),
                push_notifications: data.has("push_notifications"),
                payment_reminders: data.has("payment_reminders"),
                deadline_reminders: data.has("deadline_reminders"),
              });
        const r = await update
          .eq("user_id", workspace)
          .select("user_id")
          .single();
        if (r.error) throw r.error;
        if (section === "defaults") setTheme(theme);
      }
      const fresh = await query.refetch();
      if (fresh.error) toast.warning("Saved. Reload to check your settings.");
      else toast.success("Settings saved");
      router.refresh();
    } catch {
      toast.error(
        "Could not confirm the update. Reload to check your settings.",
      );
    } finally {
      setBusy("");
    }
  }
  function save(id: string, label: string) {
    return (
      <button
        type="submit"
        disabled={!!busy}
        className="justify-self-start rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50"
      >
        {busy === id ? "Saving…" : label}
      </button>
    );
  }
  return (
    <section className="ins-settings" data-panel={panel}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <button
          type="button"
          className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
          onClick={() => openUserProfile()}
        >
          Manage sign-in & security <ArrowUpRight size={16} />
        </button>
      </header>
      <nav aria-label="Settings sections">{[["profile","Business profile"],["defaults","Workspace defaults"],["notifications","Notifications"]].map(([key,title])=>
        <button key={key} type="button" aria-controls={key} aria-pressed={panel===key} onClick={()=>choosePanel(key)}>{title}</button>)}</nav>
      <form className={box} id="profile" onSubmit={submit}>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Building2 className="text-primary" size={20} />
          Business profile
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Full name
            <input
              required
              className={field}
              name="full_name"
              autoComplete="name"
              defaultValue={p.full_name ?? ""}
            />
          </label>
          <label>
            Business name
            <input
              className={field}
              name="business_name"
              autoComplete="organization"
              defaultValue={p.business_name ?? ""}
            />
          </label>
          <label>
            Phone
            <input
              type="tel"
              className={field}
              name="phone"
              autoComplete="tel"
              defaultValue={p.phone ?? ""}
            />
          </label>
          <label>
            Website
            <input
              type="url"
              placeholder="https://example.com"
              className={field}
              name="website"
              defaultValue={p.website ?? ""}
            />
          </label>
        </div>
        {save("profile", "Save profile")}
      </form>
      <div className="ins-pages">
        <form className={box} id="defaults" onSubmit={submit}>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <SlidersHorizontal className="text-primary" size={20} />
            Workspace defaults
          </h2>
          <label>
            Default currency
            <input
              name="currency"
              className={field + " uppercase"}
              pattern="[A-Za-z]{3}"
              title="Use a three-letter currency code such as USD"
              maxLength={3}
              required
              defaultValue={s.currency}
            />
          </label>
          <label>
            Invoice prefix
            <input
              name="invoice_prefix"
              className={field + " uppercase"}
              required
              pattern="[A-Za-z0-9]+"
              maxLength={10}
              defaultValue={s.invoice_prefix}
            />
          </label>
          <label>
            Theme
            <select className={field} name="theme" defaultValue={s.theme}>
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <p className="text-muted-foreground">
            Existing invoices and expenses keep their original currencies.
          </p>
          {save("defaults", "Save defaults")}
        </form>
        <form className={box} id="notifications" onSubmit={submit}>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Bell className="text-primary" size={20} />
            Notifications
          </h2>
          {notices.map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 border-b pb-4"
            >
              {label}
              <input
                className="size-5 accent-primary"
                type="checkbox"
                name={key}
                defaultChecked={Boolean(s[key])}
              />
            </label>
          ))}
          <p className="text-muted-foreground">
            Preferences are saved here. Automatic delivery is pending setup.
          </p>
          {save("notifications", "Save preferences")}
        </form>
      </div>
    </section>
  );
}
