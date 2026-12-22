import { Till } from "@/components/dashboard/PilotDesk";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Maximize2, Search, Volume2 } from "lucide-react";
import { Toggle } from "@/components/thaal/primitives";
import { useBranch } from "@/components/dashboard/BranchContext";
import { ServiceFeed, Ticket, useLiveOps, useNow } from "@/components/dashboard/LiveOps";
import { BOARD, nextStatus, playChime, unlockChime, type Order } from "@/lib/dashboard/orders";
import { planFeatures } from "@/lib/plan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/orders")({
  head: () => ({
    meta: [
      { title: "Live orders — Thaal" },
      {
        name: "description",
        content: "Your kitchen board: new, preparing and served orders in real time.",
      },
      { property: "og:title", content: "Live orders — Thaal" },
      { property: "og:description", content: "Your kitchen board in real time." },
    ],
  }),
  component: OrdersPage,
});

type Tab = "new" | "preparing" | "served" | "requests";

function OrdersPage() {
  const { restaurant } = Route.useRouteContext();
  const { branch } = useBranch();
  const branchId = branch?.id ?? "";
  const [search, find] = useState("");
  const [chime, setChime] = useState(false);
  const [kitchen, setKitchen] = useState(false);
  const [tab, setTab] = useState<Tab>("new");
  const now = useNow();
  const {
    orders,
    lastSync,
    loading,
    failed,
    retry,
    live,
    requests,
    fresh,
    updateOrder,
    resolveRequest,
  } = useLiveOps(branchId, { chime });

  useEffect(() => {
    setChime(localStorage.getItem("thaal.chime") === "1");
  }, []);
  const toggleChime = (v: boolean) => {
    if (v) unlockChime();
    setChime(v);
    localStorage.setItem("thaal.chime", v ? "1" : "0");
  };

  useEffect(() => {
    if (!kitchen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setKitchen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [kitchen]);

  const openKitchen = () => {
    setKitchen(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const closeKitchen = () => {
    setKitchen(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };

  useEffect(() => {
    find("");
    setTab("new");
  }, [branchId]);
  const col = (s: Order["status"]) => {
    const list = orders.filter(
      (o) =>
        o.status === s &&
        (kitchen ||
          [o.id, o.table_label, ...o.order_items.map((i) => i.name)]
            .join(" ")
            .toLowerCase()
            .includes(search.trim().toLowerCase())),
    );
    return s === "served" ? list.reverse() : list;
  };
  const openReq = requests.filter((r) => r.status === "open").length;
  const actions = (o: Order) => ({
    onAdvance: () => {
      const n = nextStatus(o.status);
      if (n) updateOrder.mutate({ order: o, branch: branchId, patch: { status: n } });
    },
    onCancel:
      restaurant.role !== "owner"
        ? undefined
        : (cancel_reason: string) =>
            updateOrder.mutate({
              order: o,
              branch: branchId,
              patch: { status: "cancelled", cancel_reason },
            }),
    onPaid: () =>
      updateOrder.mutate({ order: o, branch: branchId, patch: { payment_status: "paid" } }),
  });

  const unavailable = !branchId || loading || failed;
  const notice = !branchId ? (
    <p role="status" className="p-4 text-sm">
      Waiting for a branch. Check your branch settings if this continues.
    </p>
  ) : failed ? (
    <div
      role="alert"
      className="flex items-center justify-between gap-4 border-l-4 border-alert bg-card p-4 text-sm"
    >
      <p>Couldn’t refresh the kitchen board. Orders and table requests may be out of date.</p>
      <button
        type="button"
        className="shrink-0 rounded-md bg-ink px-4 py-3 text-paper"
        onClick={retry}
      >
        Retry
      </button>
    </div>
  ) : loading ? (
    <p role="status" className="p-4 text-sm">
      Loading kitchen board…
    </p>
  ) : !live ? (
    <p role="status" className="border-l-4 border-marigold px-3 py-1 text-sm">
      Connecting to live updates. Checking every 10 seconds.
    </p>
  ) : null;

  const serviceFeed = (big = false) =>
    unavailable && !requests.length ? null : (
      <ServiceFeed
        requests={requests}
        now={now}
        fresh={fresh}
        onDone={(id) => resolveRequest.mutate({ id, branch: branchId })}
        big={big}
        unavailable={unavailable}
      />
    );

  const column = (s: Order["status"], big = false) => (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {col(s).map((o) => (
          <Ticket
            key={o.id}
            order={o}
            currency={restaurant.currency}
            now={now}
            fresh={fresh.has(o.id)}
            big={big}
            {...actions(o)}
          />
        ))}
      </AnimatePresence>
      {!unavailable && col(s).length === 0 && (
        <p className="rounded-lg border border-dashed border-ink/20 px-4 py-7 text-center text-sm text-muted-foreground">
          {search.trim() && !kitchen
            ? "No matching orders"
            : s === "new"
              ? "No new orders"
              : s === "preparing"
                ? "No orders in preparation"
                : "No recently served orders"}
        </p>
      )}
    </div>
  );

  const controls = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <label className="flex items-center gap-2 text-muted-foreground">
        <Toggle checked={chime} onChange={toggleChime} label="Soft chime for new orders" />
        <span>Chime</span>
      </label>
      <button
        aria-label="Test sound"
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 underline underline-offset-4"
        onClick={() => {
          unlockChime();
          setTimeout(playChime, 150);
        }}
      >
        <Volume2 size={18} aria-hidden />{" "}
        <span className="sr-only min-[440px]:not-sr-only">Test sound</span>
      </button>
      {!kitchen && (
        <button
          type="button"
          onClick={openKitchen}
          className="flex min-h-11 items-center gap-1 rounded-lg bg-ink px-2.5 text-paper hover:bg-ink-hover sm:gap-2 sm:px-4"
        >
          <Maximize2 size={16} aria-hidden /> Kitchen mode
        </button>
      )}
    </div>
  );

  if (kitchen) {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col bg-background">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2 sm:px-6 sm:py-4">
          <p className="min-w-0 break-words font-display text-2xl">
            {branch?.name ?? restaurant.name}{" "}
            <span className="text-muted-foreground">· Kitchen</span>
          </p>
          <div className="flex flex-wrap items-center gap-2 sm:gap-6">
            {controls}
            <button
              type="button"
              onClick={closeKitchen}
              className="rounded-md border border-hairline px-4 py-2 text-sm"
            >
              Exit
            </button>
          </div>
        </header>
        {notice}
        <div className="grid min-h-0 flex-1 auto-rows-min divide-hairline overflow-y-auto lg:auto-rows-fr lg:grid-cols-3 lg:divide-x lg:overflow-hidden">
          {(["new", "preparing"] as const).map((s) => (
            <section key={s} className="min-h-0 p-5 lg:overflow-y-auto">
              <h2 className="mb-4 font-display text-2xl">
                {s === "new" ? "New" : "Preparing"}{" "}
                <span className="text-muted-foreground">{col(s).length}</span>
              </h2>
              {column(s, true)}
            </section>
          ))}
          <section className="min-h-0 p-5 lg:overflow-y-auto max-lg:border-t max-lg:border-hairline">
            <h2 className="mb-4 font-display text-2xl">
              Tables{" "}
              <span className={cn(openReq ? "text-highlight" : "text-muted-foreground")}>
                {openReq}
              </span>
            </h2>
            {serviceFeed(true)}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Orders{branch ? ` · ${branch.name}` : ""}</p>
          <h1 className="mt-3 text-5xl md:text-6xl">Kitchen orders</h1>
        </div>
        {controls}
      </div>

      {!planFeatures(restaurant.plan).ordering && restaurant.role === "owner" && (
        <p className="my-3 border-l-2 border-marigold pl-3 text-sm">
          Your free menu is for browsing.{" "}
          <Link to="/dashboard/billing" className="underline">
            See plans with table ordering
          </Link>
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Last ticket sync ·{" "}
        {lastSync ? new Date(lastSync).toLocaleTimeString() : "Waiting for connection"}
      </p>
      <div className="relative my-3">
        <Search className="absolute left-4 top-3.5 text-muted-foreground" size={17} aria-hidden />
        <input
          aria-label="Search board"
          className="h-11 w-full rounded-lg border border-hairline bg-card pl-11 pr-3 text-sm"
          type="search"
          value={search}
          onChange={(e) => find(e.target.value)}
          placeholder="Table, dish or ticket ID"
        />
      </div>
      {search && (
        <button className="underline" onClick={() => find("")}>
          Clear filter to see all orders
        </button>
      )}
      {notice}

      <div className="mt-3 xl:hidden">
        <div
          role="group"
          aria-label="Order status"
          className="grid grid-cols-4 rounded-lg border border-hairline bg-card p-1"
        >
          {[
            ...BOARD.map((b) => ({
              label: b.label,
              value: b.status as Tab,
              count: col(b.status).length,
            })),
            { label: "Tables", value: "requests" as Tab, count: openReq },
          ].map(({ label, value, count }) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-xs sm:flex-row sm:gap-2 sm:text-sm",
                tab === value ? "bg-ink text-paper" : "hover:bg-mist",
              )}
              onClick={() => setTab(value)}
            >
              <span className="font-display text-lg tabular-nums leading-5">{count}</span>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4">{tab === "requests" ? serviceFeed() : column(tab)}</div>
      </div>

      {/* Desktop: board + feed */}
      <div className="mt-7 hidden gap-4 xl:grid xl:grid-cols-4">
        {BOARD.map((b) => (
          <section key={b.status}>
            <h2 className="mb-4 flex flex-wrap items-center gap-2 border-b border-hairline pb-3 text-xl">
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  b.status === "new"
                    ? "bg-marigold"
                    : b.status === "preparing"
                      ? "bg-ink"
                      : "bg-teal",
                )}
              />
              {b.label}{" "}
              <span className="font-sans text-sm text-muted-foreground">
                {col(b.status).length}
              </span>
            </h2>
            {column(b.status)}
          </section>
        ))}
        <section className="border-l border-hairline pl-4">
          <h2 className="mb-4 flex flex-wrap items-center gap-2 border-b border-hairline pb-3 text-xl">
            Tables{" "}
            <span
              className={cn(
                "font-sans text-sm",
                openReq ? "text-highlight" : "text-muted-foreground",
              )}
            >
              {openReq} waiting
            </span>
          </h2>
          {serviceFeed()}
        </section>
      </div>
      {branch && restaurant.role === "owner" && (
        <Till key={branch.id} branch={branch.id} zone={branch.timezone} />
      )}
    </div>
  );
}
