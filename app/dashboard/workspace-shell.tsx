"use client";
import { SettingsPanel } from "./settings";
import { Settings } from "lucide-react";
import { Analytics } from "./analytics";
import { ChartColumn } from "lucide-react";
import { Sales } from "./sales";
import { Billing } from "./billing";
import { Projects } from "./projects";
import { Business } from "./business";
import Link from "next/link";
import { UserButton, useUser } from "@clerk/nextjs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Layers,
  Bell,
  Search,
  PanelLeft,
  Users,
  FolderKanban,
  FileText,
  Target,
  LayoutDashboard,
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";
import { ThemeToggle } from "@/components/shared/theme-toggle";

const icons = [Users, FolderKanban, FileText, Target, ChartColumn, Settings];
type Props = {
  workspace: string;
  currency: string;
  groups: { label: string; count: number | null; rows: (string | null)[][] }[];
  alerts: { id: string; title: string; read_at: string | null }[];
  view: string;
  query: string;
  issues: string[];
  markRead: () => Promise<void>;
  children: ReactNode;
};
const url = (name: string) =>
  name === "Overview" ? "/dashboard" : "/dashboard?view=" + name;
export function WorkspaceShell({
  workspace,
  currency,
  groups,
  alerts,
  view,
  query,
  issues,
  markRead,
  children,
}: Props) {
  const [small, toggle] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLDialogElement>(null);
  const { user } = useUser();
  const names = ["Overview", ...groups.map((g) => g.label), "Analytics", "Settings"];
  const active = query ? "Search" : names.includes(view) ? view : "Overview";
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        menu.current?.close();
        search.current?.showModal();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const nav = (compact: boolean) => (
    <nav aria-label="Workspace" className="space-y-1 p-3">
      {names.map((name, i) => {
        const Icon = i === 0 ? LayoutDashboard : icons[i - 1];
        return (
          <Link
            href={url(name)}
            key={name}
            title={name}
            aria-label={name}
            aria-current={name === active ? "page" : undefined}
            onClick={() => menu.current?.close()}
            className={
              "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium " +
              (active === name
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent")
            }
          >
            <Icon size={18} />
            {!compact && name}
          </Link>
        );
      })}
    </nav>
  );
  const brand = (
    <Link
      href="/dashboard"
      className="flex h-16 items-center gap-2 px-5 text-lg font-bold"
    >
      <Layers className="text-primary" />
      ClientFlow
    </Link>
  );
  return (
    <div className="flex min-h-dvh">
      <aside
        className={
          "hidden shrink-0 border-r bg-sidebar lg:block " +
          (small ? "w-[70px]" : "w-56")
        }
      >
        <div className="sticky top-0">
          {small ? <Layers className="mx-auto my-5 text-primary" /> : brand}
          {nav(small)}
        </div>
      </aside>
      <dialog
        aria-label="Navigation"
        ref={menu}
        className="m-0 h-dvh max-h-none w-64 bg-card text-foreground backdrop:bg-black/40"
      >
        <button
          aria-label="Close navigation"
          onClick={() => menu.current?.close()}
          className="absolute right-3 top-5"
        >
          <X />
        </button>
        {brand}
        {nav(false)}
      </dialog>
      <dialog
        aria-label="Search workspace"
        ref={search}
        className="m-auto w-[92%] max-w-lg rounded-2xl border bg-card p-6 text-foreground backdrop:bg-black/40"
      >
        <div className="mb-4 flex justify-between">
          <h2>Search workspace</h2>
          <button
            aria-label="Close search"
            onClick={() => search.current?.close()}
          >
            <X />
          </button>
        </div>
        <form action="/dashboard" method="get" className="flex gap-2">
          <input
            name="q"
            aria-label="Search names and titles"
            placeholder="Search names and titles"
            defaultValue={query}
            maxLength={80}
            required
            className="min-w-0 flex-1 rounded-lg border bg-background p-3"
          />
          <button className="rounded-lg bg-primary px-4 text-primary-foreground">
            Search
          </button>
        </form>
      </dialog>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b bg-card px-3 sm:gap-4 sm:px-6">
          <button
            className="lg:hidden"
            aria-label="Open navigation"
            onClick={() => menu.current?.showModal()}
          >
            <Menu size={20} />
          </button>
          <button
            className="hidden lg:block"
            aria-label="Toggle sidebar"
            onClick={() => toggle(!small)}
          >
            <PanelLeft size={19} />
          </button>
          <div className="hidden text-sm md:block">
            <Link className="text-muted-foreground" href="/dashboard">
              Workspace
            </Link>{" "}
            / {active}
          </div>
          <button
            aria-label="Search workspace"
            onClick={() => search.current?.showModal()}
            className="ml-auto flex items-center gap-3 rounded-lg p-1 text-sm text-muted-foreground xl:bg-muted xl:px-3 xl:py-2"
          >
            <Search size={18} />
            <span className="hidden xl:inline">Search · Ctrl K</span>
          </button>
          <details className="relative">
            <summary
              className="relative flex cursor-pointer list-none"
              aria-label="Notifications"
            >
              <Bell size={19} />
              {alerts.some((a) => !a.read_at) && (
                <span className="absolute right-0 top-0 size-2 rounded-full bg-primary" />
              )}
            </summary>
            <div className="fixed right-3 top-16 max-h-[70vh] w-80 max-w-[92vw] overflow-auto rounded-xl border bg-card p-4 shadow-xl">
              <h2>Notifications</h2>
              {alerts.map((a) => (
                <p
                  key={a.id}
                  className={
                    "mt-3 border-t pt-3 text-sm " +
                    (a.read_at ? "text-muted-foreground" : "font-semibold")
                  }
                >
                  {a.title}
                </p>
              ))}
              {!alerts.length && (
                <p className="mt-3 text-sm">
                  {issues.includes("Notifications")
                    ? "Could not load notifications."
                    : "No notifications yet."}
                </p>
              )}
              {alerts.some((a) => !a.read_at) && (
                <form action={markRead}>
                  <button className="mt-3 text-sm text-primary">
                    Mark all as read
                  </button>
                </form>
              )}
            </div>
          </details>
          <ThemeToggle />
          <UserButton />
        </header>
        <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
          {issues.length > 0 && (
            <p role="alert" className="text-destructive">
              Could not load: {issues.join(", ")}
            </p>
          )}
          {active === "Settings" ? <SettingsPanel key={workspace} workspace={workspace} /> : active === "Analytics" ? <Analytics key={workspace} workspace={workspace} currency={currency} /> : active === "Leads" ? <Sales workspace={workspace} currency={currency} key={workspace} /> : active === "Invoices" ? <Billing workspace={workspace} currency={currency} key={workspace} /> : active === "Projects" ? <Projects key={workspace} workspace={workspace} currency={currency} /> : active === "Clients" ? (
            <Business
              key={workspace}
              workspace={workspace}
              currency={currency}
              clients
            />
          ) : active === "Overview" ? (
            <>
              <div className="relative overflow-hidden rounded-2xl bg-indigo-950 p-7 text-white">
                <div
                  aria-hidden
                  className="absolute -right-10 -top-24 size-72 rotate-45 rounded-[30%] border-[35px] border-indigo-500/30 ring-[32px] ring-indigo-400/10"
                />
                <p className="relative text-xs font-semibold uppercase tracking-widest text-indigo-200">
                  Workspace overview
                </p>
                <h1 className="relative mt-3 text-3xl font-semibold">
                  Welcome{user?.firstName ? ", " + user.firstName : ""}
                </h1>
              </div>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {groups.map((g, i) => {
                  const Icon = icons[i];
                  return (
                    <Link
                      key={g.label}
                      href={url(g.label)}
                      className="rounded-2xl border bg-card p-4 hover:border-primary"
                    >
                      <div className="flex justify-between text-primary">
                        <Icon size={21} />
                        <ArrowUpRight size={16} />
                      </div>
                      <p className="mt-5 text-sm text-muted-foreground">
                        {g.label}
                      </p>
                      <strong className="text-3xl">{g.count ?? "—"}</strong>
                    </Link>
                  );
                })}
              </div>
              <Business
                key={workspace}
                workspace={workspace}
                currency={currency}
              />
              {children}
            </>
          ) : (
            <>
              <h1 className="break-words text-2xl">
                {query ? "Results for “" + query + "”" : active}
              </h1>
              {groups
                .filter((g) => query || active === g.label)
                .map((g) => (
                  <section
                    className="rounded-2xl border bg-card p-5"
                    key={g.label}
                  >
                    <h2 className="mb-4">
                      {g.label} · {g.count ?? "Unavailable"}
                    </h2>
                    {g.rows.map(([name, detail, status], i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-3 border-t py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{name}</p>
                          <p className="truncate text-muted-foreground">
                            {detail}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-accent px-2 py-1 capitalize text-accent-foreground">
                          {status?.replaceAll("_", " ")}
                        </span>
                      </div>
                    ))}
                    {g.count === 0 && (
                      <p className="text-sm text-muted-foreground">
                        {query ? "No matches." : "No records yet."}
                      </p>
                    )}
                    {(g.count ?? 0) > 25 && (
                      <p className="text-sm">
                        Showing the newest 25. Search to narrow results.
                      </p>
                    )}
                  </section>
                ))}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
