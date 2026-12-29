"use client";
import { openWorkspaceDialog, useWorkspaceDialog } from "./dialog-utils";
import { WaitPanel } from "./dashboard-state";
import "./board.css";
import { CalendarDays, Columns3, List, Search } from "lucide-react";
import { ProjectFiles } from "./project-files";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  useDroppable,
  useDraggable,
} from "@dnd-kit/core";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { GripVertical, Plus, X } from "lucide-react";
import { useSupabase } from "@/lib/supabase/client";

const lanes = ["backlog", "todo", "in_progress", "in_review", "done"];
const states = [
  "planning",
  "in_progress",
  "on_hold",
  "completed",
  "cancelled",
  "archived",
];
const text = (s: string) => (s === "todo" ? "To do" : s.replaceAll("_", " "));
const input =
  "min-w-0 rounded-lg border bg-background px-3 py-2 text-sm text-foreground";
const button =
  "flex items-center justify-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";
type Props = { workspace: string; currency: string };
type Task = {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  due_date: string | null;
  status: string;
  position: number;
};
type Actions = {
  busy: boolean;
  move: (task: Task, status: string) => void;
  edit: (task: Task) => void;
};

function Card({ task, busy, edit, move }: Actions & { task: Task }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: busy,
  });
  return (
    <article data-level={task.priority}
      ref={setNodeRef}
      className={
        "rounded-xl border bg-card p-3 shadow-sm " +
        (isDragging ? "opacity-40" : "")
      }
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => edit(task)}
          className="break-words text-left text-sm font-semibold hover:underline"
        >
          {task.title}
        </button>
        <button
          {...attributes}
          {...listeners}
          className="touch-none cursor-grab p-1"
          aria-label={"Drag " + task.title}
        >
          <GripVertical size={17} />
        </button>
      </div>
      {task.description?.trim()&&<p className="line-clamp-2 text-xs text-muted-foreground">{task.description}</p>}
      <div className="cf-card-meta my-3 flex items-center justify-between text-xs">
        <span
          className={
            "rounded-md px-2 py-1 capitalize " +
            (task.priority === "urgent"
              ? "bg-destructive/10 text-destructive"
              : task.priority === "high"
                ? "bg-warning/10 text-warning"
                : "bg-accent text-accent-foreground")
          }
        >
          {task.priority}
        </span>
        {task.due_date&&<time dateTime={task.due_date} title={task.due_date}><CalendarDays size={13}/>{new Date(task.due_date+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"})}</time>}
      </div>
      <select
        aria-label={"Move " + task.title}
        className="w-full rounded-md border bg-background p-1 text-xs capitalize"
        disabled={busy}
        value={task.status}
        onChange={(e) => move(task, e.target.value)}
      >
        {lanes.map((s) => (
          <option key={s} value={s}>
            {text(s)}
          </option>
        ))}
      </select>
    </article>
  );
}
function Lane({
  status,
  tasks,
  ...actions
}: Actions & { status: string; tasks: Task[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef} data-stage={status}
      className={
        "min-h-48 min-w-0 space-y-3 rounded-2xl p-3 " +
        (isOver
          ? "bg-primary/15 ring-2 ring-inset ring-primary"
          : "bg-muted/70")
      }
    >
      <h2 className="flex items-center justify-between text-sm capitalize">
        {text(status)}
        <span className="text-muted-foreground">{tasks.length}</span>
      </h2>
      {tasks.map((t) => (
        <Card key={t.id} task={t} {...actions} />
      ))}
      {!tasks.length && (
        <p className="rounded-xl border border-dashed p-5 text-center text-xs text-muted-foreground">
          Drop task here
        </p>
      )}
    </section>
  );
}
export function Projects(props: Props) {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={cache}>
      <Board {...props} />
    </QueryClientProvider>
  );
}
function Board({ workspace, currency }: Props) {
  const db = useSupabase(),
    router = useRouter();
  const [term,setTerm]=useState("")
  const [priority,setPriority]=useState("")
  const [layout,setLayout]=useState("board")
  const [selected, pick] = useState(""),
    [mode, setMode] = useState(""),
    [item, setItem] = useState<Task | null>(null),
    [drag, setDrag] = useState("");
  const [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  const dialog = useWorkspaceDialog();
  const info = useQuery({
    queryKey: ["projects", workspace],
    queryFn: async () => {
      const [a, b] = await Promise.all([
        db
          .from("clients")
          .select("id,name,currency", { count: "exact" })
          .eq("user_id", workspace)
          .is("deleted_at", null)
          .order("name"),
        db
          .from("projects")
          .select(
            "id,name,client_id,description,status,priority,budget,currency,due_date,start_date",
            { count: "exact" },
          )
          .eq("user_id", workspace)
          .is("deleted_at", null)
          .order("created_at", { ascending: false }),
      ]);
      if (
        a.error ||
        b.error ||
        !a.data ||
        !b.data ||
        a.count !== a.data.length ||
        b.count !== b.data.length
      )
        throw Error("Directory unavailable or exceeds API page size");
      return { clients: a.data, projects: b.data };
    },
  });
  const clients = info.data?.clients ?? [],
    projects = info.data?.projects ?? [];
  const project = projects.find((p) => p.id === selected) ?? projects[0];
  const projectId = project?.id;
  const tasksQuery = useQuery({
    queryKey: ["board", workspace, projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error, count } = await db
        .from("tasks")
        .select("id,title,description,status,priority,due_date,position", {
          count: "exact",
        })
        .eq("user_id", workspace)
        .eq("project_id", projectId)
        .is("deleted_at", null)
        .order("position")
        .order("id");
      if (error || !data || data.length !== count)
        throw Error("Task list unavailable or exceeds API page size");
      return data;
    },
  });
  const tasks: Task[] = tasksQuery.data ?? [];
  const isProject = mode.includes("project"),
    updating = mode.startsWith("Edit");
  const existing = isProject ? (updating ? project : null) : item;
  function show(next: string, t: Task | null = null) {
    warn("");
    setItem(t);
    setMode(next);
    openWorkspaceDialog(dialog.current);
  }
  const endPosition = (s: string) =>
    Math.max(
      0,
      ...tasks.filter((t) => t.status === s).map((t) => Number(t.position)),
    ) + 1000;
  async function write(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    warn("");
    try {
      await fn();
      dialog.current?.close();
      setMode("");
      router.refresh();
    } catch {
      warn(
        "Could not save. Check your dates, client and connection, then retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function move(t: Task, status: string) {
    if (!lanes.includes(status) || t.status === status) return;
    void write(async () => {
      const { error } = await db
        .from("tasks")
        .update({ status, position: endPosition(status) })
        .eq("user_id", workspace)
        .eq("project_id", projectId)
        .eq("id", t.id)
        .select("id")
        .single();
      if (error) throw error;
      await tasksQuery.refetch();
    });
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const val = (k: string) => String(f.get(k) ?? "").trim();
    if (!val("name")) {
      warn("Enter a name.");
      return;
    }
    if (isProject && val("start") && val("due") && val("start") > val("due")) {
      warn("Choose a deadline after the start date.");
      return;
    }
    void write(async () => {
      const fields = {
        priority: val("priority"),
        status: val("status"),
        due_date: val("due") || null,
        description: val("description") || null,
      };
      if (isProject) {
        const body = {
          ...fields,
          name: val("name"),
          budget: val("budget") ? Number(val("budget")) : null,
          currency: val("currency").toUpperCase(),
          start_date: val("start") || null,
        };
        const op = updating
          ? db
              .from("projects")
              .update(body)
              .eq("id", projectId)
              .eq("user_id", workspace)
          : db
              .from("projects")
              .insert({
                ...body,
                client_id: val("client"),
                user_id: workspace,
              });
        const { data, error } = await op.select("id").single();
        if (error || !data) throw Error();
        await info.refetch();
        pick(data.id);
      } else {
        const body = {
          ...fields,
          title: val("name"),
          position:
            item?.status === fields.status
              ? item.position
              : endPosition(fields.status),
        };
        const op = item
          ? db
              .from("tasks")
              .update(body)
              .eq("id", item.id)
              .eq("user_id", workspace)
              .eq("project_id", projectId)
          : db
              .from("tasks")
              .insert({ ...body, project_id: projectId, user_id: workspace });
        const { error } = await op.select("id").single();
        if (error) throw error;
        await tasksQuery.refetch();
      }
    });
  }
  if (info.isPending) return <WaitPanel label="Loading projects" />;
  if (info.isError)
    return (
      <div className="cf-retry" role="alert"><span>Could not load projects.</span><button disabled={info.isFetching} onClick={()=>void info.refetch()}>{info.isFetching?"Retrying…":"Retry"}</button></div>
    );
  const visible=tasks.filter(t=>(!priority||t.priority===priority)&&
    [t.title,t.description].some(v=>v?.toLowerCase().includes(term.trim().toLowerCase())))
  const done = tasks.filter((t) => t.status === "done").length;
  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Projects</h1>
        <button
          className={button}
          disabled={busy || !clients.length}
          onClick={() => show("New project")}
        >
          <Plus size={16} />
          New project
        </button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!project ? (
        <div className="rounded-xl border bg-card p-8">
          {clients.length
            ? "Create a project to start your board."
            : "Add a client first."}
        </div>
      ) : (
        <>
          <div className="cf-project-info space-y-4 rounded-2xl border bg-card p-5">
            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Project"
                className={input + " max-w-full flex-1"}
                disabled={busy}
                value={projectId}
                onChange={(e) => {
                  pick(e.target.value); setTerm("");setPriority("");
                  warn("");
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                className={input}
                disabled={busy}
                onClick={() => show("Edit project")}
              >
                Edit project
              </button>
              <button
                className={button}
                disabled={busy || !tasksQuery.data}
                onClick={() => show("New task")}
              >
                <Plus size={16} />
                Add task
              </button>
            </div>
            <div className="flex flex-wrap gap-4 text-sm capitalize">
              <strong>
                {clients.find((c) => c.id === project.client_id)?.name ??
                  "Client unavailable"}
              </strong>
              <span>{text(project.status)}</span>
              <span>{project.priority} priority</span>
              <span>
                {project.budget == null
                  ? "No budget"
                  : project.currency +
                    " " +
                    Number(project.budget).toLocaleString("en-IN")}
              </span>
              <span>Due {project.due_date ?? "—"}</span>
            </div>
            {tasksQuery.data && (
              <div>
                <p className="text-xs text-muted-foreground">
                  {done} of {tasks.length} tasks complete <strong className="float-right text-primary">{tasks.length?Math.round(100*done/tasks.length):0}%</strong>
                </p>
                <progress
                  className="h-2 w-full accent-primary"
                  aria-label="Completed tasks"
                  max={tasks.length || 1}
                  value={done}
                />
              </div>
            )}
          </div>
          {tasksQuery.isError ? (
            <div className="cf-retry" role="alert"><span>Could not load tasks.</span><button disabled={tasksQuery.isFetching} onClick={()=>void tasksQuery.refetch()}>{tasksQuery.isFetching?"Retrying…":"Retry"}</button></div>
          ) : tasksQuery.isPending ? (
            <WaitPanel label="Loading tasks" />
          ) : (
            <DndContext
              id="project-board"
              onDragStart={(e) => setDrag(String(e.active.id))}
              onDragCancel={() => setDrag("")}
              onDragEnd={(e) => {
                setDrag("");
                const t = tasks.find((t) => t.id === e.active.id);
                if (t && e.over) move(t, String(e.over.id));
              }}
            >
              <div className="cf-board" data-layout={layout}>
                <div className="cf-controls">
                  <label><Search size={16}/><input type="search" placeholder="Find a task" aria-label="Find a task" value={term} onChange={e=>setTerm(e.target.value)}/></label>
                  <select aria-label="Filter task priority" value={priority} onChange={e=>setPriority(e.target.value)}>
                    <option value="">All priorities</option>
                    {["urgent","high","medium","low"].map(level=><option key={level} value={level}>{level.charAt(0).toUpperCase()+level.slice(1)}</option>)}
                  </select>
                  <div role="group" aria-label="Task layout">
                    <button aria-pressed={layout==="board"} onClick={()=>setLayout("board")}><Columns3 size={15}/> Board</button>
                    <button aria-pressed={layout==="list"} onClick={()=>setLayout("list")}><List size={15}/> List</button>
                  </div>
                </div>
                {(term||priority)&&<p className="my-3 text-sm text-muted-foreground" role="status">{visible.length} of {tasks.length} tasks shown <button className="ml-2 text-primary" onClick={()=>{setTerm("");setPriority("")}}>Clear filters</button></p>}
                <div className="cf-scroll"><div className="cf-lanes">
                  {lanes.map((s) => (
                    <Lane
                      key={s}
                      status={s}
                      tasks={visible.filter((t) => t.status === s)}
                      busy={busy}
                      move={move}
                      edit={(t) => show("Edit task", t)}
                    />
                  ))}
                </div>
              </div>
              </div>
              <DragOverlay>
                {drag ? (
                  <div className="rounded-xl border bg-card p-4 shadow-lg">
                    {tasks.find((t) => t.id === drag)?.title}
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
          <ProjectFiles key={project.id} workspace={workspace} project={project.id} tasks={tasks} />
        </>
      )}
      <dialog
        ref={dialog}
        aria-label={mode}
        onClose={() => setMode("")}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        className="m-auto max-h-[92dvh] w-[94%] max-w-lg overflow-auto rounded-2xl border bg-card p-6 text-foreground backdrop:bg-black/50"
      >
        <form
          key={mode}
          onSubmit={submit}
          className="grid gap-4 text-sm sm:grid-cols-2"
        >
          <div className="flex justify-between sm:col-span-2">
            <h2 className="text-xl">{mode}</h2>
            <button
              aria-label="Close"
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <label className="grid gap-1 sm:col-span-2">
            Name
            <input
              className={input}
              name="name"
              required
              maxLength={180}
              defaultValue={
                isProject ? (updating ? project?.name : "") : item?.title
              }
            />
          </label>
          {isProject && (
            <>
              {!updating && (
                <label className="grid gap-1 sm:col-span-2">
                  Client
                  <select className={input} name="client" required>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="grid gap-1">
                Budget
                <input
                  className={input}
                  type="number"
                  min="0"
                  step="0.01"
                  name="budget"
                  defaultValue={updating ? (project?.budget ?? "") : ""}
                />
              </label>
              <label className="grid gap-1">
                Currency
                <input
                  className={input}
                  name="currency"
                  required
                  pattern="[a-zA-Z]{3}"
                  defaultValue={updating ? project?.currency : currency}
                />
              </label>
              <label className="grid gap-1">
                Start
                <input
                  className={input}
                  type="date"
                  name="start"
                  defaultValue={updating ? (project?.start_date ?? "") : ""}
                />
              </label>
            </>
          )}
          <label className="grid gap-1">
            Deadline
            <input
              className={input}
              type="date"
              name="due"
              defaultValue={existing?.due_date ?? ""}
            />
          </label>
          <label className="grid gap-1">
            Status
            <select
              className={input + " capitalize"}
              name="status"
              defaultValue={
                existing?.status ?? (isProject ? "planning" : "todo")
              }
            >
              {(isProject ? states : lanes).map((s) => (
                <option key={s} value={s}>
                  {text(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Priority
            <select
              className={input}
              name="priority"
              defaultValue={existing?.priority ?? "medium"}
            >
              {["low", "medium", "high", "urgent"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 sm:col-span-2">
            Description
            <textarea
              className={input}
              name="description"
              defaultValue={existing?.description ?? ""}
            />
          </label>
          {error && (
            <span role="alert" className="text-destructive sm:col-span-2">
              {error}
            </span>
          )}
          <button className={button + " sm:col-span-2"} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      </dialog>
    </section>
  );
}
