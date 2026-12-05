"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "./ui";

/** Richiesta di conferma per le azioni che non si possono annullare (o che cancellano molto lavoro). */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<unknown> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div
        role="alertdialog"
        aria-modal
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-sm flex-col gap-3 rounded-t-2xl border border-line-strong bg-raised p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-2xl"
      >
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {children && <div className="text-sm text-muted">{children}</div>}
        <div className="mt-1 flex justify-end gap-2 max-md:flex-col-reverse max-md:items-stretch">
          <Button autoFocus onClick={onClose} disabled={busy}>
            Annulla
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
                onClose();
              }
            }}
          >
            {busy ? "Attendi…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
