"use client";
import { openWorkspaceDialog, useWorkspaceDialog } from "./dialog-utils";
import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Paperclip, CloudUpload, Download, Trash2, Eye, X } from "lucide-react";
import Image from "next/image";

type Props = {
  workspace: string;
  project: string;
  tasks: readonly { id: string; title: string }[];
};
const formats: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const button =
  "inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 hover:bg-muted disabled:opacity-50";
export function ProjectFiles({ workspace, project, tasks }: Props) {
  const db = useSupabase();
  const bucket = db.storage.from("project-files");
  const prefix = workspace + "/" + project + "/";
  const [task, select] = useState("");
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [preview, setPreview] = useState("");
  const [target, setTarget] = useState("");
  const dialog = useWorkspaceDialog();
  const picker = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const object = useRef("");
  useEffect(() => {
    const ref = object;
    return () => {
      if (ref.current) URL.revokeObjectURL(ref.current);
    };
  }, []);
  const files = useQuery({
    queryKey: ["attachments", workspace, project],
    queryFn: async () => {
      const { data, error } = await db
        .from("attachments")
        .select("id,file_path,file_name,file_size,mime_type,task_id,created_at")
        .eq("user_id", workspace)
        .eq("project_id", project)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  type Row = NonNullable<typeof files.data>[number];
  const current = files.data?.find((f) => f.id === target);
  const taskId = tasks.some((t) => t.id === task) ? task : "";
  function unlock() {
    locked.current = false;
    setBusy("");
    setProgress({ done: 0, total: 0 });
  }
  async function upload(list: File[]) {
    if (locked.current || !list.length) return;
    if (list.length > 10)
      return void toast.error("Choose up to 10 files at once.");
    locked.current = true;
    let saved = 0;
    for (const [i, file] of list.entries()) {
      setBusy("Uploading " + file.name);
      setProgress({ done: i, total: list.length });
      try {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        if (
          !file.name.includes(".") ||
          !Object.hasOwn(formats, ext) ||
          !file.size ||
          file.size > 5 * 1024 * 1024
        )
          throw Error("Choose a supported, nonempty file up to 5 MB.");
        const path = prefix + crypto.randomUUID() + "." + ext;
        const { error } = await bucket.upload(path, file, {
          contentType: formats[ext],
          upsert: false,
        });
        if (error) throw Error(error.message);
        const row = await db
          .from("attachments")
          .insert({
            user_id: workspace,
            project_id: project,
            task_id: taskId || null,
            file_name: file.name,
            file_path: path,
            file_size: file.size,
            mime_type: formats[ext],
          });
        if (row.error) {
          if (row.error.code && /^[A-Z0-9]{5}$/.test(row.error.code)) {
            const cleanup = await bucket.remove([path]);
            if (cleanup.error)
              throw Error("Link failed. Check Storage for an unlinked upload.");
          }
          throw Error(
            "Could not confirm the file link. Refresh before retrying.",
          );
        }
        saved++;
      } catch (err) {
        toast.error(
          file.name +
            " — " +
            (err instanceof Error ? err.message : "Upload failed"),
        );
      }
    }
    setProgress({ done: list.length, total: list.length });
    if (saved) {
      toast.success(
        saved === 1 ? "1 file attached" : saved + " files attached",
      );
      await files.refetch();
    }
    unlock();
  }
  function valid(row: Row) {
    return (
      row.file_path.startsWith(prefix) &&
      /^[A-Za-z0-9_.-]+$/.test(row.file_path.slice(prefix.length)) &&
      !row.file_path.includes("..")
    );
  }
  async function open(row: Row, show: boolean) {
    if (locked.current) return;
    if (!valid(row)) return void toast.error("Unexpected file location.");
    locked.current = true;
    setBusy("Loading file…");
    try {
      const { data, error } = await bucket.download(row.file_path);
      if (error) throw error;
      if (
        show &&
        !["image/png", "image/jpeg", "image/webp"].includes(data.type)
      )
        throw Error();
      if (show && !dialog.current) return;
      const url = URL.createObjectURL(data);
      if (show) {
        object.current = url;
        setPreview(url);
        setTarget(row.id);
        openWorkspaceDialog(dialog.current);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = row.file_name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      toast.error("Unable to open this file. Check access and try again.");
    } finally {
      unlock();
    }
  }
  async function remove(row: Row) {
    if (locked.current) return;
    if (!valid(row)) return void toast.error("Unexpected file location.");
    locked.current = true;
    setBusy("Removing…");
    let removed = false;
    try {
      const result = await bucket.remove([row.file_path]);
      if (result.error) throw result.error;
      if (!result.data.length) {
        const check = await bucket.list(prefix.slice(0, -1), {
          search: row.file_path.slice(prefix.length),
        });
        if (check.error || check.data.length) throw Error();
      }
      removed = true;
      const r = await db
        .from("attachments")
        .delete()
        .eq("user_id", workspace)
        .eq("project_id", project)
        .eq("id", row.id)
        .eq("file_path", row.file_path)
        .select("id")
        .single();
      if (r.error) throw r.error;
      dialog.current?.close();
      toast.success("File removed");
      await files.refetch();
    } catch {
      toast.error(
        removed
          ? "Storage cleared. Refresh and retry removing the remaining entry."
          : "Could not confirm deletion. Refresh and try again.",
      );
    } finally {
      unlock();
    }
  }
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Paperclip size={19} className="text-primary" />
          Project files
        </h2>
        <label className="flex max-w-full items-center gap-2">
          Attach to
          <select
            disabled={!!busy}
            className="min-w-0 max-w-56 rounded-lg border bg-background p-2"
            value={taskId}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Entire project</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      </header>
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        accept={Object.keys(formats)
          .map((x) => "." + x)
          .join(",")}
        onChange={(e) => {
          void upload(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={!!busy}
        onClick={() => picker.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(Array.from(e.dataTransfer.files));
        }}
        className="grid w-full justify-items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-6 hover:bg-primary/10"
      >
        <CloudUpload className="text-primary" />
        <span className="font-medium">Drop files here or browse</span>
        <span className="text-xs text-muted-foreground">
          PNG, JPG, WebP, PDF, DOCX, XLSX, CSV or TXT · 5 MB each · Up to 10
          files
        </span>
      </button>
      {busy && (
        <div role="status" className="break-all">
          {busy}
          {progress.total > 0 && (
            <div>
              {progress.done} of {progress.total} processed{" "}
              <progress
                className="w-full accent-primary"
                value={progress.done}
                max={progress.total}
              />
            </div>
          )}
        </div>
      )}
      {files.isError ? (
        <button onClick={() => void files.refetch()}>
          Could not load files. Retry
        </button>
      ) : files.isPending ? (
        <p>Loading files…</p>
      ) : !files.data.length ? (
        <p className="text-muted-foreground">No files attached yet.</p>
      ) : null}
      <ul className="divide-y">
        {files.data?.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-40">
              <p className="break-all font-medium">{row.file_name}</p>
              <p className="text-xs text-muted-foreground">
                {row.task_id
                  ? (tasks.find((t) => t.id === row.task_id)?.title ??
                    "Linked task")
                  : "Entire project"}{" "}
                · {Math.ceil(Number(row.file_size) / 1024)} KB
              </p>
            </div>
            {["image/png", "image/jpeg", "image/webp"].includes(
              row.mime_type,
            ) && (
              <button
                disabled={!!busy}
                className={button}
                aria-label={"Preview " + row.file_name}
                onClick={() => void open(row, true)}
              >
                <Eye size={16} />
              </button>
            )}
            <button
              disabled={!!busy}
              className={button}
              aria-label={"Download " + row.file_name}
              onClick={() => void open(row, false)}
            >
              <Download size={16} />
            </button>
            <button
              disabled={!!busy}
              className={button + " text-destructive"}
              aria-label={"Remove " + row.file_name}
              onClick={() => {
                setTarget(row.id);
                openWorkspaceDialog(dialog.current);
              }}
            >
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-labelledby="file-dialog"
        className="m-auto w-[92vw] max-w-lg space-y-4 rounded-2xl border bg-card p-6 text-foreground backdrop:bg-black/60"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          if (object.current) URL.revokeObjectURL(object.current);
          object.current = "";
          setPreview("");
          setTarget("");
        }}
      >
        <div className="flex justify-between gap-3">
          <h3 id="file-dialog" className="break-all text-lg font-semibold">
            {preview ? current?.file_name : "Remove attachment?"}
          </h3>
          <button
            disabled={!!busy}
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {preview ? (
          <Image
            unoptimized
            src={preview}
            alt={current?.file_name ?? "Preview"}
            width={800}
            height={600}
            className="max-h-[65vh] w-full object-contain"
          />
        ) : (
          <>
            <p className="break-all">
              Permanently delete {current?.file_name} from this project and
              storage? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                className={button}
                disabled={!!busy}
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-red-600 px-4 py-2 text-white"
                disabled={!!busy || !current}
                onClick={() => current && void remove(current)}
              >
                {busy || "Delete file"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
