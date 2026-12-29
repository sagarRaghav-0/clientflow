"use client";
import { openWorkspaceDialog } from "./dialog-utils";
import { useEffect, useId, useRef, useState } from "react";
import { FileCheck2, Wallet, Trash2, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";

type Decision = {
  kind: "issue" | "payment" | "trash";
  title: string;
  description: string;
  label: string;
  rows: [string, string][];
  run: () => Promise<void>;
};

export function useDecision() {
  const [action, ask] = useState<Decision | null>(null);
  return {
    ask,
    dialog: action ? (
      <ActionDialog action={action} dismiss={() => ask(null)} />
    ) : null,
  };
}

function ActionDialog({
  action,
  dismiss,
}: {
  action: Decision;
  dismiss: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const id = useId();
  const danger = action.kind === "trash";
  const Icon = danger ? Trash2 : action.kind === "issue" ? FileCheck2 : Wallet;
  useEffect(() => {
    const el = modal.current!;
    openWorkspaceDialog(el);
    cancel.current?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  function close() {
    modal.current?.close();
    dismiss();
  }
  async function commit() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await action.run();
    } catch {
      toast.error("Could not verify the change. Refresh before trying again.");
    } finally {
      close();
    }
  }
  return (
    <dialog
      ref={modal}
      aria-labelledby={id}
      aria-describedby={id + "-body"}
      onCancel={(e) => {
        e.preventDefault();
        if (!lock.current) close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        <div className="mb-5 flex items-start justify-between">
          <span
            className={
              "rounded-xl p-3 " +
              (danger
                ? "bg-destructive/10 text-destructive"
                : "bg-primary/10 text-primary")
            }
          >
            <Icon size={23} />
          </span>
          <button
            aria-label="Close"
            type="button"
            disabled={pending}
            onClick={close}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
          >
            <X size={18} />
          </button>
        </div>
        <h2 id={id} className="text-xl font-semibold">
          {action.title}
        </h2>
        <p
          id={id + "-body"}
          className="mt-2 text-sm leading-6 text-muted-foreground"
        >
          {action.description}
        </p>
        <dl className="mt-5 divide-y rounded-xl bg-muted/60 px-4">
          {action.rows.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 py-3 text-sm">
              <dt className="shrink-0 text-muted-foreground">{name}</dt>
              <dd className="break-all text-right font-medium tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <footer className="flex flex-wrap justify-end gap-3 border-t bg-muted/20 px-6 py-4 text-sm font-medium">
        <button
          type="button"
          ref={cancel}
          disabled={pending}
          onClick={close}
          className="rounded-lg border bg-background px-4 py-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={commit}
          className={
            "flex items-center gap-2 rounded-lg px-4 py-2 hover:opacity-90 disabled:opacity-60 " +
            (danger
              ? "bg-red-700 text-white"
              : "bg-primary text-primary-foreground")
          }
        >
          {pending && <LoaderCircle className="animate-spin" size={16} />}
          {pending ? "Saving…" : action.label}
        </button>
      </footer>
    </dialog>
  );
}
