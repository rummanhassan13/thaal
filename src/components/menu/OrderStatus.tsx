import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { BottomSheet, Button, Divider } from "@/components/thaal/primitives";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

export type StoredOrder = { id: string; token: string };
type Status = "new" | "preparing" | "served" | "cancelled";
type OrderInfo = {
  status: Status;
  paid?: boolean;
  total: number;
  table_label: string | null;
  items: {
    dish_id: string | null;
    name: string;
    qty: number;
    unit_price?: number;
    addons?: { name: string }[];
  }[];
};

const STEPS: { key: Status; label: string; copy: string }[] = [
  { key: "new", label: "Received", copy: "The kitchen has your order." },
  { key: "preparing", label: "Preparing", copy: "Your order is being prepared." },
  { key: "served", label: "Served", copy: "Your order has been served." },
];

/** Live order status via the private tracking token: broadcast doorbell + gentle polling fallback. */
export function useOrderStatus(order: StoredOrder | null) {
  const [snapshot, setSnapshot] = useState<{
    id: string;
    info: OrderInfo | null;
    missing: boolean;
    reconnecting: boolean;
  } | null>(null);
  const id = order?.id;
  const token = order?.token;
  useEffect(() => {
    setSnapshot(null);
    if (!id || !token) return;
    let alive = true;
    let latest = 0;
    const load = async () => {
      const request = ++latest;
      try {
        const { data, error } = await supabase.rpc("get_order_status", {
          p_order_id: id,
          p_token: token,
        });
        if (!alive || request !== latest) return;
        // Only a successful empty lookup should retire the stored tracking token.
        if (error || !Array.isArray(data)) throw new Error("Order status unavailable");
        const row = data[0];
        const info = row
          ? {
              status: row.status,
              paid: row.payment_status === "paid",
              total: Number(row.total),
              table_label: row.table_label,
              items: (row.items as OrderInfo["items"]) ?? [],
            }
          : null;
        setSnapshot({ id, info, missing: !row, reconnecting: false });
      } catch {
        if (!alive || request !== latest) return;
        setSnapshot((last) => ({
          id,
          info: last?.id === id ? last.info : null,
          missing: false,
          reconnecting: true,
        }));
      }
    };
    void load();
    const ch = supabase
      .channel(`order-${token}`, { config: { private: false } })
      .on("broadcast", { event: "status" }, () => void load())
      .subscribe();
    const poll = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [id, token]);
  return snapshot && snapshot.id === id
    ? snapshot
    : { info: null, missing: false, reconnecting: false };
}

export function OrderStatusSheet({
  open,
  onClose,
  order,
  info,
  reconnecting,
  currency,
  onNewOrder,
}: {
  open: boolean;
  onClose: () => void;
  order: StoredOrder;
  info: OrderInfo | null;
  reconnecting: boolean;
  currency: string;
  onNewOrder: () => void;
}) {
  const idx = info ? STEPS.findIndex((s) => s.key === info.status) : 0;
  return (
    <BottomSheet open={open} onClose={onClose} label="Your order status">
      <p className="eyebrow">
        Order #{order.id.slice(0, 6)} {info?.table_label ? `· Table ${info.table_label}` : ""}
      </p>
      {reconnecting && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          Connection interrupted. We’ll retry automatically. No need to order again.
        </p>
      )}
      <div aria-live="polite">
        {!info ? (
          <h2 className="mt-2 text-3xl">Checking your order…</h2>
        ) : info.status === "cancelled" ? (
          <h2 className="mt-2 text-3xl">This order was cancelled.</h2>
        ) : (
          <h2 className="mt-2 text-3xl">{STEPS[Math.max(0, idx)]?.copy ?? "Sending…"}</h2>
        )}
      </div>
      {info && info.status !== "cancelled" && (
        <ol aria-label="Order progress" className="mt-6 grid grid-cols-3 gap-2">
          {STEPS.map((s, i) => (
            <li key={s.key} aria-current={i === idx ? "step" : undefined}>
              <div className="relative h-1.5 overflow-hidden rounded-full bg-mist">
                {i <= idx && (
                  <motion.div
                    className="absolute inset-0 bg-marigold"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    style={{ originX: 0 }}
                    transition={{ type: "spring", stiffness: 160, damping: 24 }}
                  />
                )}
              </div>
              <p
                className={cn(
                  "mt-2 text-xs",
                  i <= idx ? "text-foreground font-semibold" : "text-muted-foreground",
                )}
              >
                {s.label}
              </p>
            </li>
          ))}
        </ol>
      )}

      {info && (
        <>
          <ul className="mt-6 space-y-3 text-sm">
            {info.items.map((it, i) => (
              <li key={i} className="flex justify-between gap-3 [overflow-wrap:anywhere]">
                <span>
                  {it.qty} × {it.name}
                  {!!it.addons?.length && (
                    <span className="mt-1 block text-muted-foreground">
                      {it.addons.map((a) => a.name).join(", ")}
                    </span>
                  )}
                </span>
                {typeof it.unit_price === "number" && (
                  <span className="shrink-0 tabular-nums">
                    {formatPrice(it.unit_price * it.qty, currency)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-hairline pt-3 text-sm">
            <span className="text-muted-foreground">
              {info.status === "cancelled"
                ? "Cancelled order total"
                : info.paid
                  ? "Payment recorded"
                  : "Total · pay at the counter"}
            </span>
            <span className="tabular-nums">{formatPrice(info.total, currency)}</span>
          </div>
          {info.status !== "cancelled" && dedupe(info.items).length > 0 && (
            <>
              <Divider className="my-6" />
              <details open={info.status === "served"}>
                <summary className="cursor-pointer py-3 text-sm font-semibold">
                  Rate your food
                </summary>
                <div className="divide-y divide-hairline">
                  {dedupe(info.items).map((it) => (
                    <ReviewRow
                      key={order.id + it.dish_id}
                      order={order}
                      dishId={it.dish_id!}
                      name={it.name}
                    />
                  ))}
                </div>
              </details>
            </>
          )}
        </>
      )}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <Button variant="link" onClick={onNewOrder}>
          Start a new order
        </Button>
        <Button variant="ink" onClick={onClose}>
          Back to the menu
        </Button>
      </div>
    </BottomSheet>
  );
}

function dedupe(items: OrderInfo["items"]) {
  const seen = new Set<string>();
  return items.filter((i) => i.dish_id && !seen.has(i.dish_id) && (seen.add(i.dish_id), true));
}

function ReviewRow({ order, dishId, name }: { order: StoredOrder; dishId: string; name: string }) {
  const key = `thaal:review:${order.id}:${dishId}`;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(key)) setDone(true);
    } catch {
      /* ignore */
    }
  }, [key]);

  const send = async () => {
    setBusy(true);
    setErr(null);
    const args = {
      p_order_id: order.id,
      p_token: order.token,
      p_dish_id: dishId,
      p_rating: rating,
      ...(comment.trim() ? { p_comment: comment.trim() } : {}),
    };
    const { error } = await supabase.rpc("submit_review", args);
    setBusy(false);
    if (error) return setErr("Couldn't send that. Try again?");
    setDone(true);
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-base">{name}</span>
        {done ? (
          <span className="text-xs text-teal-ink">Thanks!</span>
        ) : (
          <div className="flex" role="group" aria-label={`Rate ${name}`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <button
                key={i}
                aria-pressed={rating === i}
                aria-label={`${i} star${i > 1 ? "s" : ""}`}
                onClick={() => setRating(i)}
                className={cn(
                  "size-11 text-2xl transition-transform active:scale-90",
                  i <= rating ? "text-highlight" : "text-mist-deep",
                )}
              >
                ★
              </button>
            ))}
          </div>
        )}
      </div>
      {!done && rating > 0 && (
        <div className="mt-2 flex gap-2">
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 300))}
            aria-label={`Review of ${name}`}
            placeholder="Anything to add? (optional)"
            className="h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-2.5 text-base focus:border-ink focus:outline-none"
          />
          <Button size="sm" variant="ink" disabled={busy} onClick={send}>
            Send
          </Button>
        </div>
      )}
      {err && <p className="mt-1 text-xs text-alert">{err}</p>}
    </div>
  );
}
