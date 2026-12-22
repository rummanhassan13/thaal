import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  advanceLabel,
  canMarkPaid,
  fetchLiveOrders,
  fetchRequests,
  nextStatus,
  ordersKey,
  playChime,
  requestsKey,
  timeAgo,
  type Order,
  type OrderStatus,
  type ServiceRequest,
} from "@/lib/dashboard/orders";
import { formatPrice } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

export function useNow(ms = 20_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Orders + service requests for a branch, kept live via realtime. Returns ids that arrived since mount (for highlight). */
export function useLiveOps(branchId: string, opts: { chime?: boolean } = {}) {
  const qc = useQueryClient();
  const chimeRef = useRef(opts.chime);
  chimeRef.current = opts.chime;
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [liveBranch, setLiveBranch] = useState<string | null>(null);
  const live = liveBranch === branchId;
  const orders = useQuery({
    queryKey: ordersKey(branchId),
    queryFn: () => fetchLiveOrders(branchId),
    enabled: !!branchId,
    refetchInterval: live ? 60_000 : 10_000,
    retry: 1,
  });
  const requests = useQuery({
    queryKey: requestsKey(branchId),
    queryFn: () => fetchRequests(branchId),
    enabled: !!branchId,
    refetchInterval: live ? 60_000 : 10_000,
    retry: 1,
  });

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    const mark = (id: string) => {
      setFresh((s) => new Set(s).add(id));
      setTimeout(
        () =>
          setFresh((s) => {
            const n = new Set(s);
            n.delete(id);
            return n;
          }),
        6000,
      );
      if (chimeRef.current) playChime();
    };
    const ch = supabase
      .channel(`ops-${branchId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `branch_id=eq.${branchId}` },
        (p) => {
          if (p.eventType === "INSERT") mark((p.new as { id: string }).id);
          // order_items are written in the same transaction; a short delay lets them land before we refetch.
          setTimeout(
            () => qc.invalidateQueries({ queryKey: ordersKey(branchId) }),
            p.eventType === "INSERT" ? 400 : 0,
          );
          qc.invalidateQueries({ queryKey: ["overview", branchId] });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `branch_id=eq.${branchId}`,
        },
        (p) => {
          if (p.eventType === "INSERT") mark((p.new as { id: string }).id);
          qc.invalidateQueries({ queryKey: requestsKey(branchId) });
          qc.invalidateQueries({ queryKey: ["overview", branchId] });
        },
      )
      .subscribe((status) => {
        if (!active) return;
        setLiveBranch(status === "SUBSCRIBED" ? branchId : null);
        if (status === "SUBSCRIBED") {
          void qc.invalidateQueries({ queryKey: ordersKey(branchId) });
          void qc.invalidateQueries({ queryKey: requestsKey(branchId) });
        }
      });
    return () => {
      active = false;
      void supabase.removeChannel(ch);
    };
  }, [branchId, qc]);

  // Confirm changes against the state staff actually saw. Never replay a queued
  // payment or cancellation after reconnect, or roll back another till's work.
  const updateOrder = useMutation({
    networkMode: "always",
    mutationFn: async ({
      order,
      branch,
      patch,
    }: {
      order: Order;
      branch: string;
      patch: { status: OrderStatus; cancel_reason?: string } | { payment_status: "paid" };
    }) => {
      const { data, error } = await supabase
        .from("orders")
        .update(patch)
        .eq("branch_id", branch)
        .eq("id", order.id)
        .eq("status", order.status)
        .eq("payment_status", order.payment_status)
        .eq("payment_method", order.payment_method)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) toast.error("Order changed or unavailable. Check the refreshed ticket.");
    },
    onError: () => {
      toast.error("Order update unconfirmed. Refresh before trying again.");
    },
    onSettled: (_data, _error, { branch }) => qc.invalidateQueries({ queryKey: ordersKey(branch) }),
  });

  const resolveRequest = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, branch }: { id: string; branch: string }) => {
      const { data, error } = await supabase
        .from("service_requests")
        .update({ status: "done" })
        .eq("branch_id", branch)
        .eq("id", id)
        .eq("status", "open")
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) toast.error("Request already handled or unavailable.");
    },
    onError: () => {
      toast.error("Couldn't clear that request. Check the refreshed list.");
    },
    onSettled: (_data, _error, { branch }) =>
      qc.invalidateQueries({ queryKey: requestsKey(branch) }),
  });

  return {
    lastSync: orders.dataUpdatedAt,
    orders: orders.data ?? [],
    requests: requests.data ?? [],
    fresh,
    updateOrder,
    resolveRequest,
    live,
    loading: orders.isLoading || requests.isLoading,
    failed: orders.isError || requests.isError || orders.isPaused || requests.isPaused,
    retry: () => {
      void orders.refetch();
      void requests.refetch();
    },
  };
}

export function Ticket({
  order,
  currency,
  now,
  fresh,
  big,
  onAdvance,
  onCancel,
  onPaid,
}: {
  order: Order;
  currency: string;
  now: number;
  fresh: boolean;
  big?: boolean;
  onAdvance: () => void;
  onCancel: ((reason: string) => void) | undefined;
  onPaid: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");
  const [settle, setSettle] = useState(false);
  const next = nextStatus(order.status);
  const mins = (now - new Date(order.created_at).getTime()) / 60000;
  const late = order.status !== "served" && mins >= 15;
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className={cn(
        "rounded-lg border bg-card transition-colors duration-1000 [overflow-wrap:anywhere]",
        fresh ? "border-marigold bg-marigold/10" : "border-hairline",
        big ? "p-5" : "p-3.5",
      )}
      aria-label={`Order for ${order.table_label ? `table ${order.table_label}` : "counter"}`}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h3 className={cn("font-display leading-none", big ? "text-4xl" : "text-2xl")}>
          {order.table_label ? `Table ${order.table_label}` : "Counter"}
        </h3>
        <span
          className={cn(
            "tabular-nums",
            big ? "text-base" : "text-xs",
            late ? "text-alert" : "text-muted-foreground",
          )}
        >
          {late ? "Overdue · " : ""}
          {timeAgo(order.created_at, now)}
        </span>
      </header>
      <p className="mt-1 font-mono text-xs text-muted-foreground">#{order.id.slice(0, 6)}</p>
      <ul className={cn("mt-3 space-y-2", big ? "text-xl" : "text-sm")}>
        {order.order_items.map((it) => (
          <li key={it.id}>
            <p>
              <span className="font-bold tabular-nums">{it.qty}×</span> {it.name}
            </p>
            {it.addons?.length > 0 && (
              <p className={cn("pl-6 text-muted-foreground", big ? "text-base" : "text-xs")}>
                + {it.addons.map((a) => a.name).join(", ")}
              </p>
            )}
            {it.note && (
              <p
                className={cn(
                  "mt-1 rounded-md bg-marigold/10 px-2 py-1 font-medium text-highlight",
                  big ? "text-base" : "text-xs",
                )}
              >
                “{it.note}”
              </p>
            )}
          </li>
        ))}
      </ul>
      {order.customer_note && (
        <p className={cn("mt-3 border-l-2 border-marigold pl-3", big ? "text-base" : "text-xs")}>
          {order.customer_note}
        </p>
      )}
      <div
        className={cn(
          "mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3",
          big ? "text-base" : "text-xs",
        )}
      >
        <span className="font-medium tabular-nums">
          {formatPrice(Number(order.total), currency)}
        </span>
        <span
          className={cn(
            order.payment_status === "paid" ? "text-teal-ink" : "text-muted-foreground",
          )}
        >
          {order.payment_method === "counter" ? "Counter" : "Online"} ·{" "}
          {order.payment_status === "paid" ? "Paid" : "Unpaid"}
        </span>
      </div>
      {next && (
        <button
          type="button"
          onClick={onAdvance}
          className={cn(
            "mt-4 w-full rounded-md font-medium transition-transform active:scale-[0.98]",
            order.status === "new" ? "bg-marigold text-ink" : "bg-ink text-paper",
            big ? "h-16 text-xl" : "h-12 text-sm",
          )}
        >
          {advanceLabel(order.status)}
        </button>
      )}
      {canMarkPaid(order) && !confirm && settle && (
        <div className="mt-3 rounded-lg bg-mist p-3 text-sm">
          <p>Received {formatPrice(Number(order.total), currency)} at the counter?</p>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <button className="min-h-11 underline" onClick={() => setSettle(false)}>
              Back
            </button>
            <button
              className="min-h-11 font-semibold text-teal-ink"
              onClick={() => {
                setSettle(false);
                onPaid();
              }}
            >
              Confirm paid
            </button>
          </div>
        </div>
      )}
      {order.payment_status === "unpaid" &&
        !settle &&
        (confirm && onCancel && order.status !== "served" ? (
          <form
            className="mt-3 border-t border-hairline pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (reason.trim().length < 3) return;
              onCancel(reason.trim());
              setConfirm(false);
              setReason("");
            }}
          >
            <label className="text-sm">
              Reason for cancellation
              <input
                required
                minLength={3}
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-2 w-full rounded-md border bg-background p-2"
                placeholder="e.g. Wrong table"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <button
                type="button"
                onClick={() => {
                  setConfirm(false);
                  setReason("");
                }}
                className="min-h-11"
              >
                Keep order
              </button>
              <button
                type="submit"
                disabled={reason.trim().length < 3}
                className="min-h-11 font-semibold text-alert disabled:opacity-50"
              >
                Yes, cancel
              </button>
            </div>
          </form>
        ) : (
          <div
            className={cn(
              "mt-1 flex flex-wrap items-center justify-between gap-1",
              big ? "text-base" : "text-sm",
            )}
          >
            {canMarkPaid(order) && (
              <button
                type="button"
                onClick={() => setSettle(true)}
                className="min-h-11 underline underline-offset-4"
              >
                Mark paid
              </button>
            )}
            {onCancel && order.status !== "served" && (
              <button
                type="button"
                onClick={() => setConfirm(true)}
                className="min-h-11 text-muted-foreground hover:text-alert"
              >
                Cancel order
              </button>
            )}
          </div>
        ))}
    </motion.article>
  );
}

export function ServiceFeed({
  requests,
  now,
  fresh,
  onDone,
  big,
  unavailable,
}: {
  requests: ServiceRequest[];
  now: number;
  fresh: Set<string>;
  onDone: (id: string) => void;
  big?: boolean;
  unavailable: boolean;
}) {
  const open = requests.filter((r) => r.status === "open");
  const done = requests
    .filter((r) => r.status === "done")
    .reverse()
    .slice(0, 6);
  return (
    <div>
      {!unavailable && open.length === 0 && (
        <p className="py-4 text-sm text-muted-foreground">No open table requests</p>
      )}
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {open.map((r) => (
            <motion.li
              key={r.id}
              layout
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, height: 0 }}
              className={cn(
                "flex items-center gap-3 rounded-lg border-l-4 border-marigold p-3",
                fresh.has(r.id) ? "bg-marigold/20" : "bg-marigold/10",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className={cn("font-display leading-tight", big ? "text-2xl" : "text-lg")}>
                  {r.tables?.label ? `Table ${r.tables.label}` : "A table"}
                </p>
                <p className={cn("text-highlight", big ? "text-base" : "text-xs")}>
                  {r.type === "bill" ? "Wants the bill" : "Calling a waiter"} ·{" "}
                  {timeAgo(r.created_at, now)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDone(r.id)}
                className={cn(
                  "shrink-0 rounded-md bg-ink px-4 font-medium text-paper active:scale-95",
                  big ? "h-12 text-base" : "h-9 text-xs",
                )}
              >
                Done
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {done.length > 0 && (
        <>
          <p className="mt-6 text-xs text-muted-foreground">Recently handled</p>
          <ul className="mt-2">
            {done.map((r) => (
              <li
                key={r.id}
                className="flex justify-between border-t border-hairline py-2 text-xs text-muted-foreground"
              >
                <span>
                  {r.tables?.label ? `Table ${r.tables.label}` : "A table"} ·{" "}
                  {r.type === "bill" ? "Bill" : "Waiter"}
                </span>
                <span>{timeAgo(r.created_at, now)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export type { OrderStatus };
