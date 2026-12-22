import { useState } from "react";
import { BottomSheet, Button, Divider } from "@/components/thaal/primitives";
import { cartTotal, lineTotal, type CartLine } from "@/lib/menu/cart";
import { formatPrice } from "@/lib/menu/types";
import { ReceiptText } from "lucide-react";

export function CartSheet({
  open,
  onClose,
  lines,
  currency,
  tableLabel,
  onQty,
  onNote,
  onPlace,
  placing,
  blockedReason,
  error,
}: {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  currency: string;
  tableLabel: string;
  onQty: (key: string, qty: number) => void;
  onNote: (key: string, note: string) => void;
  onPlace: (note: string, method: "counter") => void;
  placing: boolean;
  blockedReason?: string | null;
  error: string | null;
}) {
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const total = cartTotal(lines);

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!placing) onClose();
      }}
      label="Review your order"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 [overflow-wrap:anywhere]">
        <h2 className="text-3xl">Your cart</h2>
        <span className="text-sm font-semibold">Table {tableLabel}</span>
      </div>

      {lines.length === 0 ? (
        <p className="py-10 text-sm text-muted-foreground">
          Nothing here yet. Hungry? Start with the menu.
        </p>
      ) : (
        <fieldset disabled={placing} className="min-w-0 [overflow-wrap:anywhere]">
          <ul className="mt-5">
            {lines.map((l) => (
              <li key={l.key} className="border-t border-hairline py-4 first:border-t-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-display text-lg leading-tight">{l.name}</p>
                    {l.addons.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        + {l.addons.map((a) => a.name).join(", ")}
                      </p>
                    )}
                    {editing === l.key ? (
                      <input
                        aria-label={`Kitchen note for ${l.name}`}
                        autoFocus
                        defaultValue={l.note}
                        placeholder="No onions, please"
                        maxLength={200}
                        onBlur={(e) => {
                          onNote(l.key, e.target.value.trim());
                          setEditing(null);
                        }}
                        onKeyDown={(e) =>
                          e.key === "Enter" && (e.target as HTMLInputElement).blur()
                        }
                        className="mt-1.5 h-11 w-full rounded-md border border-input bg-card px-2.5 text-base focus:border-ink focus:outline-none"
                      />
                    ) : (
                      <button
                        onClick={() => setEditing(l.key)}
                        className="min-h-10 text-left text-sm text-muted-foreground underline-offset-4 hover:underline"
                      >
                        {l.note ? `“${l.note}”` : "Add a note"}
                      </button>
                    )}
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {formatPrice(lineTotal(l), currency)}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-4 text-sm">
                  <div className="flex h-11 items-center rounded-md border border-hairline">
                    <button
                      aria-label={`One less ${l.name}`}
                      onClick={() => onQty(l.key, l.qty - 1)}
                      className="h-full w-11 text-lg disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="w-5 text-center tabular-nums">{l.qty}</span>
                    <button
                      disabled={l.qty >= 20}
                      aria-label={`One more ${l.name}`}
                      onClick={() => onQty(l.key, l.qty + 1)}
                      className="h-full w-11 text-lg disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <button
                    onClick={() => onQty(l.key, 0)}
                    aria-label={`Remove ${l.name}`}
                    className="min-h-11 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <Divider className="my-4" />
          <label className="block">
            <span className="eyebrow mb-2 block">Order note (optional)</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 500))}
              rows={2}
              placeholder="For example, bring all dishes together"
              className="w-full resize-none rounded-lg border border-input bg-card px-3.5 py-2.5 text-base placeholder:text-muted-foreground/70 focus:border-ink focus:outline-none"
            />
          </label>

          <div className="sticky bottom-0 -mx-5 mt-5 border-t border-hairline bg-background px-5 pt-3 pb-1">
            {(error || blockedReason) && (
              <p role="alert" className="mb-3 text-sm text-alert">
                {blockedReason || error}
              </p>
            )}
            <p className="mb-3 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <ReceiptText aria-hidden size={16} />
              Pay at the counter
            </p>
            <Button
              variant="accent"
              size="lg"
              className="w-full whitespace-normal px-3"
              disabled={placing || !!blockedReason}
              onClick={() => onPlace(note.trim(), "counter")}
            >
              {placing
                ? "Sending to the kitchen…"
                : `Place order · ${formatPrice(total, currency)}`}
            </Button>
            <button
              disabled={placing}
              className="min-h-11 w-full text-sm font-medium underline underline-offset-4"
              onClick={onClose}
            >
              Back to menu
            </button>
          </div>
        </fieldset>
      )}
    </BottomSheet>
  );
}
