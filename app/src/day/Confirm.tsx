import { Sheet } from "@/ui";

export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet onClose={onCancel} title={title} closeLabel="Anuluj">
      <div className="stack">
        <p className="muted">{message}</p>
        <div className="actions">
          <button type="button" className="btn" onClick={onCancel}>
            Zostaw
          </button>
          <button type="button" className="btn danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
