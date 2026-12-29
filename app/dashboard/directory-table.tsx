"use client";
import { openWorkspaceDialog, useWorkspaceDialog } from "./dialog-utils";
import { useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from "@tanstack/react-table";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Pencil,
  Trash2,
  RotateCcw,
  X,
  Mail,
  Phone,
} from "lucide-react";
import { useSupabase } from "@/lib/supabase/client";
import "./directory.css";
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
type Props = {
  workspace: string;
  rows: Client[];
  busy: boolean;
  open: (r: Client) => void;
  trash: (r: Client) => void;
  order: string;
  sortBy: (s: string) => void;
};
function Identity({ row: r }: { row: Client }) {
  return (
    <div className="dir-person">
      <span>
        {r.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((s) => s[0])
          .join("")
          .toUpperCase()}
      </span>
      <div>
        <strong>{r.name}</strong>
        <small>{r.company_name || r.client_type}</small>
      </div>
    </div>
  );
}
export function DirectoryTable({
  rows,
  workspace,
  busy,
  open,
  trash,
  order,
  sortBy,
}: Props) {
  "use no memo";

  const modal = useWorkspaceDialog();
  const [id, choose] = useState("");
  const person = rows.find((r) => r.id === id);
  function heading(title: string, up: string, down: string) {
    const Icon =
      order === up ? ArrowUp : order === down ? ArrowDown : ArrowUpDown;
    return (
      <button onClick={() => sortBy(order === up ? down : up)}>
        {title}
        <Icon size={14} />
      </button>
    );
  }
  const columns: ColumnDef<Client>[] = [
    {
      id: "Client",
      header: () => heading("Client", "az", "za"),
      cell: ({ row }) => (
        <button
          className="dir-name"
          onClick={() => {
            choose(row.original.id);
            openWorkspaceDialog(modal.current);
          }}
        >
          <Identity row={row.original} />
        </button>
      ),
    },
    {
      id: "Contact",
      header: "Contact",
      cell: ({ row: { original: r } }) => (
        <div>
          {r.email ? <a href={"mailto:" + r.email}>{r.email}</a> : null}
          {r.phone ? (
            <small>
              <a href={"tel:" + r.phone}>{r.phone}</a>
            </small>
          ) : null}
          {!r.email && !r.phone ? "—" : null}
        </div>
      ),
    },
    {
      id: "Status",
      header: () => heading("Status", "status", "reverse"),
      cell: ({ row: { original: r } }) => (
        <span
          className="dir-badge"
          data-state={r.deleted_at ? "trash" : r.status}
        >
          {r.deleted_at ? "Trash" : r.status}
        </span>
      ),
    },
    {
      id: "Currency",
      header: "Currency",
      cell: ({ row }) => row.original.currency,
    },
    {
      id: "Actions",
      header: "Actions",
      cell: ({ row: { original: r } }) => (
        <div className="dir-actions">
          {!r.deleted_at && (
            <button
              title="Edit client"
              aria-label={"Edit " + r.name}
              disabled={busy}
              onClick={() => open(r)}
            >
              <Pencil size={16} />
            </button>
          )}
          <button
            disabled={busy}
            title={r.deleted_at ? "Restore" : "Move to trash"}
            aria-label={(r.deleted_at ? "Restore " : "Move to trash ") + r.name}
            onClick={() => trash(r)}
          >
            {r.deleted_at ? (
              <>
                <RotateCcw size={16} />
                Restore
              </>
            ) : (
              <Trash2 size={16} />
            )}
          </button>
        </div>
      ),
    },
  ];
 // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table v8 uses mutable table state.
const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (r) => r.id,
    manualSorting: true,
    manualPagination: true,
  });
  return (
    <>
      <table className="dir-table" aria-label="Clients">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((h) => (
                <th
                  key={h.id}
                  scope="col"
                  aria-sort={
                    (h.id === "Client" && order === "az") ||
                    (h.id === "Status" && order === "status")
                      ? "ascending"
                      : (h.id === "Client" && order === "za") ||
                          (h.id === "Status" && order === "reverse")
                        ? "descending"
                        : undefined
                  }
                >
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td data-label={cell.column.id} key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <dialog
        className="dir-panel"
        ref={modal}
        aria-label="Client profile"
        onClose={() => choose("")}
      >
        <header className="flex items-center justify-between">
          <h2>Client profile</h2>
          <button
            aria-label="Close profile"
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
        </header>
        {person ? (
          <>
            <Identity row={person} />
            <div className="grid gap-2 text-sm">
              {person.email && (
                <a href={"mailto:" + person.email}>
                  <Mail size={15} />
                  {person.email}
                </a>
              )}
              {person.phone && (
                <a href={"tel:" + person.phone}>
                  <Phone size={15} />
                  {person.phone}
                </a>
              )}
              {person.website && /^https?:\/\//i.test(person.website) && (
                <a
                  href={person.website}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {person.website}
                </a>
              )}
              <p className="capitalize">
                {person.client_type} ·{" "}
                {person.deleted_at ? "Trash" : person.status} ·{" "}
                {person.currency}
              </p>
              {person.notes && (
                <p className="whitespace-pre-wrap rounded-xl bg-muted p-3">
                  {person.notes}
                </p>
              )}
              {!person.deleted_at && (
                <button
                  className="mt-2 justify-self-start rounded-lg bg-primary px-4 py-2 text-primary-foreground"
                  onClick={() => {
                    modal.current?.close();
                    open(person);
                  }}
                >
                  Edit client
                </button>
              )}
            </div>
            <History key={person.id} workspace={workspace} client={person.id} />
          </>
        ) : (
          <p>Client no longer in this view.</p>
        )}
      </dialog>
    </>
  );
}
const tabs = ["Projects", "Payments", "Communications"] as const;
function History({ workspace, client }: { workspace: string; client: string }) {
  const db = useSupabase();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Projects");
  const [page, go] = useState(0);
  const query = useQuery({
    queryKey: ["clientHistory", workspace, client, tab, page],
    queryFn: async () => {
      const start = page * 8;
      if (tab === "Projects") {
        const { data, error } = await db
          .from("projects")
          .select("id,name,status,due_date")
          .eq("user_id", workspace)
          .eq("client_id", client)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, start + 8);
        if (error) throw error;
        return data.map((r) => ({
          id: r.id,
          title: r.name,
          text:
            r.status.replaceAll("_", " ") +
            (r.due_date ? " · Due " + r.due_date : ""),
        }));
      }
      if (tab === "Payments") {
        const { data, error } = await db
          .from("payments")
          .select(
            "id,payment_date,amount,invoices!inner(client_id,currency,title)",
          )
          .eq("user_id", workspace)
          .eq("invoices.client_id", client)
          .order("payment_date", { ascending: false })
          .order("id")
          .range(start, start + 8);
        if (error) throw error;
        return data.map((r) => {
          const inv = r.invoices as unknown as {
            title: string | null;
            currency: string;
          };
          return {
            id: r.id,
            title:
              inv.currency +
              " " +
              Number(r.amount).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
            text: [r.payment_date, inv.title].filter(Boolean).join(" · "),
          };
        });
      }
      const { data, error } = await db
        .from("communications")
        .select("*")
        .eq("user_id", workspace)
        .eq("client_id", client)
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + 8);
      if (error) throw error;
      return data.map((row) => {
        const r: Record<string, unknown> = row;
        const title = String(
          r.subject ||
            r.title ||
            r.channel ||
            r.communication_type ||
            r.type ||
            "Communication",
        );
        const text = Object.entries(r)
          .filter(
            ([k, v]) =>
              typeof v === "string" &&
              v &&
              v !== title &&
              !/(^id$|_id$|updated_at|deleted_at|user_id|token|secret)/i.test(
                k,
              ),
          )
          .map(([, v]) => String(v).replace(/^(\d{4}-\d\d-\d\d)T\d\d:.*/, "$1"))
          .join(" · ");
        return { id: String(r.id), title, text };
      });
    },
  });
  return (
    <section>
      <div className="dir-tabs">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              go(0);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {query.isPending ? (
        <p role="status">Loading…</p>
      ) : query.isError ? (
        <button onClick={() => void query.refetch()}>
          Couldn’t load {tab.toLowerCase()}. Retry
        </button>
      ) : (
        <>
          {query.data.length === 0 && (
            <p className="text-muted-foreground">
              No {tab.toLowerCase()} recorded.
            </p>
          )}
          {query.data.slice(0, 8).map((item) => (
            <div key={item.id} className="border-b py-3">
              <strong>{item.title}</strong>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {item.text}
              </p>
            </div>
          ))}
        </>
      )}
      <div className="mt-4 flex justify-between">
        {page > 0 && <button onClick={() => go(page - 1)}>Previous</button>}
        {(query.data?.length ?? 0) > 8 && (
          <button className="ml-auto" onClick={() => go(page + 1)}>
            Next
          </button>
        )}
      </div>
    </section>
  );
}
