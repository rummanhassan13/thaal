import { pilot, pricedItems } from "@/lib/pilot";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useAnimationControls, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Flame,
  Leaf,
  MapPin,
  Plus,
  ReceiptText,
  Search,
} from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { addLine, cartCount, cartTotal, setLineNote, setQty, type CartLine } from "@/lib/menu/cart";
import { planFeatures } from "@/lib/plan";
import { friendlyTime, openState } from "@/lib/menu/hours";
import { localClock, pickActiveMenu } from "@/lib/menu/schedule";
import { themeStyle } from "@/lib/menu/theme";
import { formatPrice, type PublicDish, type PublicMenuData } from "@/lib/menu/types";
import { sized } from "@/lib/unsplash";
import { cn } from "@/lib/utils";
import { CartSheet } from "./CartSheet";
import { DishImage } from "./DishImage";
import { DishSheet } from "./DishSheet";
import { logEvent, logScanOnce } from "./events";
import { OrderStatusSheet, useOrderStatus, type StoredOrder } from "./OrderStatus";

const STICKY_H = 56;
const COOLDOWN_MS = 60_000;

function useClock(tz: string, initialIso: string) {
  const [now, setNow] = useState(() => new Date(initialIso));
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return useMemo(() => localClock(now, tz), [now, tz]);
}

export function CustomerMenu({ data, table }: { data: PublicMenuData; table: string | undefined }) {
  const reduceMotion = useReducedMotion();
  const r = data.restaurant;
  const cur = r.currency;
  const branchId = data.branch.id;
  const clock = useClock(data.branch.timezone, data.generatedAt);
  const hours = openState(data.branch.opening_hours, clock);

  // --- time-based menus ---
  const schedules = useMemo(
    () => data.menus.flatMap((m) => m.schedules.map((s) => ({ ...s, menu_id: m.id }))),
    [data.menus],
  );
  const activeMenuId = useMemo(
    () =>
      pickActiveMenu(
        data.menus.map((m, i) => ({ id: m.id, sort: i })),
        schedules,
        clock,
      ) ??
      data.menus[0]?.id ??
      "",
    [data.menus, schedules, clock],
  );
  const [viewMenuId, setViewMenuId] = useState<string | null>(null);
  const shownMenuId = viewMenuId ?? activeMenuId;
  const activeMenu = data.menus.find((m) => m.id === activeMenuId);
  const shownMenu = data.menus.find((m) => m.id === shownMenuId) ?? data.menus[0];
  const peeking = shownMenuId !== activeMenuId;
  const activeUntil = activeMenu?.schedules.find(
    (s) =>
      s.weekdays.includes(clock.weekday) && clock.time >= s.start_time && clock.time < s.end_time,
  )?.end_time;

  // --- live sold-out ---
  const [live, setLive] = useState<Record<string, { is_sold_out: boolean; is_special: boolean }>>(
    {},
  );
  useEffect(() => {
    const ids = new Set(
      data.menus.flatMap((m) => m.categories.flatMap((c) => c.dishes.map((d) => d.id))),
    );
    const ch = supabase
      .channel(`dishes-${r.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "dishes" }, (p) => {
        const row = p.new as { id: string; is_sold_out: boolean; is_special: boolean };
        if (ids.has(row.id))
          setLive((s) => ({
            ...s,
            [row.id]: { is_sold_out: row.is_sold_out, is_special: row.is_special },
          }));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [data.menus, r.id]);
  const isOut = useCallback((d: PublicDish) => live[d.id]?.is_sold_out ?? d.is_sold_out, [live]);
  const isSpecial = useCallback((d: PublicDish) => live[d.id]?.is_special ?? d.is_special, [live]);

  // --- filters ---
  const [veg, setVeg] = useState(false);
  const [spicy, setSpicy] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);
  const [showSearchShortcut, setShowSearchShortcut] = useState(false);
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const filtered = veg || spicy || !!term;
  const clearFilters = () => {
    setVeg(false);
    setSpicy(false);
    setSearch("");
  };
  const cats = useMemo(
    () =>
      (shownMenu?.categories ?? [])
        .map((c) => ({
          ...c,
          dishes: c.dishes.filter(
            (d) =>
              (!veg || d.is_veg) &&
              (!spicy || d.is_spicy) &&
              (!term ||
                [c.name, d.name, d.description, d.short_description, ...d.ingredients]
                  .join(" ")
                  .toLowerCase()
                  .includes(term)),
          ),
        }))
        .filter((c) => c.dishes.length),
    [shownMenu, veg, spicy, term],
  );
  const resultCount = cats.reduce((n, c) => n + c.dishes.length, 0);
  // --- table + ordering ---
  const [tableLabel, setTableLabel] = useState<string | null>(null);
  const [tableChecked, setTableChecked] = useState(!table);
  useEffect(() => {
    if (!table) return;
    supabase
      .rpc("get_table_label", { p_branch_id: branchId, p_table: table })
      .then(({ data: label }) => {
        setTableLabel(label ?? null);
        setTableChecked(true);
      });
  }, [table, branchId]);
  const ordersOn = planFeatures(r.plan).ordering;
  const scheduled =
    !!activeMenu &&
    (!activeMenu.schedules.length ||
      pickActiveMenu(
        data.menus.map((m, i) => ({ id: m.id, sort: i })),
        schedules,
        clock,
        true,
      ) !== null);
  const canOrder = scheduled && hours.open && !!tableLabel && ordersOn && !peeking;
  const blockedReason = !ordersOn
    ? "Order directly with the restaurant."
    : !hours.open || !scheduled
      ? "Ordering is closed. You can still browse the menu."
      : peeking
        ? `Preview only. Switch to ${activeMenu?.name} to order.`
        : !table
          ? "Scan the QR code at your table to order."
          : !tableChecked
            ? "Checking your table…"
            : "We couldn’t verify your table. Scan again or ask a member of staff.";

  // --- events ---
  useEffect(() => {
    logScanOnce(branchId);
  }, [branchId]);

  // --- cart ---
  const [lines, setLines] = useState<CartLine[]>([]);
  const scope = JSON.stringify([r.id, branchId, table]);
  const cartKey = `thaal:cart:${scope}`;
  useEffect(() => {
    try {
      const s = sessionStorage.getItem(cartKey);
      if (s) setLines(JSON.parse(s));
    } catch {
      /* ignore */
    }
  }, [cartKey]);
  useEffect(() => {
    try {
      sessionStorage.setItem(cartKey, JSON.stringify(lines));
    } catch {
      /* ignore */
    }
  }, [lines, cartKey]);
  const bounce = useAnimationControls();
  const [openDish, setOpenDish] = useState<PublicDish | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const openSheet = (d: PublicDish) => {
    setOpenDish(d);
    logEvent(branchId, "dish_view", d.id);
  };
  const add = (d: PublicDish, addonIds: string[], qty: number, note: string) => {
    setLines((ls) =>
      addLine(ls, {
        dishId: d.id,
        name: d.name,
        basePrice: d.price,
        addons: d.addons.filter((a) => addonIds.includes(a.id)),
        qty,
        note,
      }),
    );
    logEvent(branchId, "add_to_cart", d.id);
    setOpenDish(null);
    if (!reduceMotion)
      setTimeout(
        () => bounce.start({ scale: [1, 1.08, 0.97, 1], transition: { duration: 0.45 } }),
        60,
      );
  };

  // --- placed order ---
  const orderKey = `thaal:order:${scope}`;
  const [history, setHistory] = useState<StoredOrder[]>([]);
  const pendingKey = cartKey + ":pending";
  const pending = useRef(false);
  useEffect(() => {
    try {
      setHistory(JSON.parse(localStorage.getItem(orderKey + ":history") || "[]"));
    } catch {
      /* optional history */
    }
  }, [orderKey]);
  const [order, setOrder] = useState<StoredOrder | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  useEffect(() => {
    try {
      const s = localStorage.getItem(orderKey);
      if (s) setOrder(JSON.parse(s));
      else {
        const old = localStorage.getItem("thaal:order:" + r.slug);
        if (old) {
          const previous = JSON.parse(old);
          localStorage.setItem(orderKey, old);
          localStorage.removeItem("thaal:order:" + r.slug);
          setOrder(previous);
        }
      }
    } catch {
      /* ignore */
    }
  }, [orderKey, r.slug]);
  // Look up a lost acknowledgement even when service ended during the outage.
  useEffect(() => {
    let active = true;
    async function recover() {
      try {
        const raw = sessionStorage.getItem(pendingKey);
        if (!table || !raw || pending.current) return;
        const { data } = await pilot.rpc("find_receipt", {
          p_key: JSON.parse(raw).p_key,
          p_branch: branchId,
          p_table: table,
        });
        const receipt = data?.[0];
        if (!active || !receipt || pending.current || sessionStorage.getItem(pendingKey) !== raw)
          return;
        setOrder(receipt);
        setStatusOpen(true);
        setCartOpen(false);
        setLines([]);
        sessionStorage.removeItem(pendingKey);
        sessionStorage.removeItem(cartKey);
        localStorage.setItem(orderKey, JSON.stringify(receipt));
        const prior: StoredOrder[] = JSON.parse(
          localStorage.getItem(orderKey + ":history") || "[]",
        );
        const recent = [receipt, ...prior.filter((o) => o.id !== receipt.id)].slice(0, 5);
        setHistory(recent);
        localStorage.setItem(orderKey + ":history", JSON.stringify(recent));
      } catch {
        /* Keep the same request ID for a manual retry. */
      }
    }
    void recover();
    window.addEventListener("online", recover);
    return () => {
      active = false;
      window.removeEventListener("online", recover);
    };
  }, [branchId, table, pendingKey, cartKey, orderKey]);
  const { info, missing, reconnecting } = useOrderStatus(order);
  useEffect(() => {
    if (missing) {
      setOrder(null);
      setStatusOpen(false);
      try {
        localStorage.removeItem(orderKey);
      } catch {
        /* ignore */
      }
    }
  }, [missing, orderKey]);

  const place = async (note: string) => {
    if (!table || placing || pending.current || !lines.length) return;
    if (!navigator.onLine) return setPlaceError("Offline. Reconnect to confirm this order.");
    if (!hours.open || !scheduled || peeking) return setPlaceError(blockedReason);
    if (!ordersOn || !tableLabel)
      return setPlaceError("Scan your table code again to confirm your order.");
    const dishes = activeMenu?.categories.flatMap((category) => category.dishes) ?? [];
    for (const line of lines) {
      const dish = dishes.find((d) => d.id === line.dishId);
      if (!dish || isOut(dish))
        return setPlaceError(`${line.name} is unavailable. Remove it to continue.`);
      if (
        dish.price !== line.basePrice ||
        line.addons.some((a) => !dish.addons.some((b) => b.id === a.id && b.price === a.price))
      ) {
        return setPlaceError(
          `${line.name} has changed. Remove it and add it again to review the price.`,
        );
      }
    }
    pending.current = true;
    setPlacing(true);
    setPlaceError(null);
    try {
      const prior = sessionStorage.getItem(pendingKey);
      const payload = {
        p_branch: branchId,
        p_table: table,
        p_items: pricedItems(lines),
        p_note: note || null,
        p_currency: cur,
      };
      const request = prior ? JSON.parse(prior) : { ...payload, p_key: crypto.randomUUID() };
      if (
        prior &&
        JSON.stringify(request) !== JSON.stringify({ ...payload, p_key: request.p_key })
      ) {
        if (
          !window.confirm(
            "Your last order is unconfirmed. Check with staff first. Have they confirmed it was NOT received?",
          )
        )
          return;
        sessionStorage.removeItem(pendingKey);
        return setPlaceError("Review the new basket before sending.");
      }
      sessionStorage.setItem(pendingKey, JSON.stringify(request));
      const { data: res, error } = await pilot.rpc("checkout", request);
      const row = res?.[0];
      if (error?.code === "P0001") {
        sessionStorage.removeItem(pendingKey);
        return setPlaceError(error.message);
      }
      if (!row || error) throw new Error();
      const stored = { id: row.order_id, token: row.tracking_token };
      setOrder(stored);
      try {
        localStorage.setItem(orderKey, JSON.stringify(stored));
        const recent = [stored, ...history.filter((o) => o.id !== stored.id)].slice(0, 5);
        setHistory(recent);
        localStorage.setItem(orderKey + ":history", JSON.stringify(recent));
      } catch {
        /* ignore */
      }
      sessionStorage.removeItem(cartKey);
      sessionStorage.removeItem(pendingKey);
      setLines([]);
      setCartOpen(false);
      setStatusOpen(true);
    } catch {
      setPlaceError(
        "Order unconfirmed. Keep this tab open and retry the same basket or check with staff.",
      );
    } finally {
      pending.current = false;
      setPlacing(false);
    }
  };
  const newOrder = () => {
    setOrder(null);
    setStatusOpen(false);
    try {
      localStorage.removeItem(orderKey);
    } catch {
      /* ignore */
    }
  };

  // --- service requests ---
  const [cooldown, setCooldown] = useState<Record<string, number>>({});
  const [, tick] = useState(0);
  useEffect(() => {
    try {
      setCooldown(JSON.parse(localStorage.getItem(`thaal:svc:${scope}`) ?? "{}"));
    } catch {
      /* ignore */
    }
  }, [scope]);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);
  const callService = async (type: "waiter" | "bill") => {
    if (!table) return;
    const until = Date.now() + COOLDOWN_MS;
    const next = { ...cooldown, [type]: until };
    setCooldown(next);
    try {
      localStorage.setItem(`thaal:svc:${scope}`, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    const { error } = await supabase.rpc("request_service", {
      p_branch_id: branchId,
      p_table: table,
      p_type: type,
    });
    if (error && !error.message.includes("on its way")) {
      toast("Couldn’t send the request. Try again or ask a member of staff.");
      setCooldown((c) => ({ ...c, [type]: 0 }));
      return;
    }
    toast(type === "waiter" ? "Waiter request sent." : "Bill requested.");
  };
  const cooling = (t: string) => (cooldown[t] ?? 0) > Date.now();

  // --- scroll spy + pill row auto-scroll ---
  const sections = useRef<Record<string, HTMLElement | null>>({});
  const pillRow = useRef<HTMLDivElement>(null);
  const [activeCat, setActiveCat] = useState(cats[0]?.id ?? "");
  const lock = useRef(0);
  useEffect(() => {
    setActiveCat(cats[0]?.id ?? "");
  }, [cats]);
  useEffect(() => {
    const onScroll = () => {
      setShowSearchShortcut((searchBox.current?.getBoundingClientRect().bottom ?? 1) < 0);
      if (Date.now() < lock.current) return;
      let id = cats[0]?.id ?? "";
      for (const c of cats) {
        const el = sections.current[c.id];
        if (el && el.getBoundingClientRect().top <= STICKY_H + 24) id = c.id;
      }
      setActiveCat(id);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [cats]);
  useEffect(() => {
    const row = pillRow.current;
    const btn = row?.querySelector<HTMLElement>(`[data-pill="${activeCat}"]`);
    if (row && btn)
      row.scrollTo?.({
        left: btn.offsetLeft - row.clientWidth / 2 + btn.clientWidth / 2,
        behavior: reduceMotion ? "instant" : "smooth",
      });
  }, [activeCat, reduceMotion]);
  const jump = (id: string) => {
    setActiveCat(id);
    const el = sections.current[id];
    if (!el) return;
    lock.current = Date.now() + (reduceMotion ? 0 : 700);
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - STICKY_H - 8,
      behavior: reduceMotion ? "instant" : "smooth",
    });
  };

  const theme = data.theme;
  const dark = theme?.mode === "dark";
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    return () => document.documentElement.classList.remove("dark");
  }, [dark]);
  const cover = theme?.cover_url ?? r.cover_url;
  const logo = theme?.logo_url ?? r.logo_url;
  const initials = r.name
    .split(/\s|&/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("&");
  const count = cartCount(lines);
  const firstDishId = cats[0]?.dishes[0]?.id;
  const [brokenCover, setBrokenCover] = useState("");
  const [brokenLogo, setBrokenLogo] = useState("");
  const hasCover = cover && cover !== brokenCover;
  const track = !!order && !statusOpen;
  const hasCart = !!tableLabel && count > 0;

  return (
    <div
      style={themeStyle(theme)}
      className={cn(
        "min-h-dvh bg-background text-foreground font-sans [overflow-wrap:anywhere]",
        dark && "dark",
      )}
    >
      <div
        className={cn(
          "relative mx-auto max-w-5xl md:px-8",
          tableLabel || track ? "pb-[calc(9rem+env(safe-area-inset-bottom))]" : "pb-8",
        )}
      >
        <header
          className={cn("md:pt-8", hasCover && "md:grid md:grid-cols-2 md:items-center md:gap-8")}
        >
          {hasCover && (
            <img
              alt=""
              src={sized(cover, 900, 675)}
              fetchPriority="high"
              onError={() => setBrokenCover(cover)}
              className="h-32 w-full object-cover min-[375px]:h-36 sm:h-52 md:order-2 md:h-60 md:rounded-xl"
            />
          )}
          <div className={cn("relative px-5 md:px-0", hasCover ? "-mt-7 md:mt-0" : "pt-6 md:pt-0")}>
            <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
              {logo && logo !== brokenLogo ? (
                <img
                  src={sized(logo, 144, 144)}
                  alt=""
                  onError={() => setBrokenLogo(logo)}
                  className="size-16 rounded-full border-4 border-background bg-card object-cover"
                />
              ) : (
                <div
                  aria-hidden
                  className="grid size-16 place-items-center rounded-full border-4 border-background bg-marigold font-display text-lg text-accent-foreground"
                >
                  {initials}
                </div>
              )}
              <p className="mb-1 flex min-h-6 items-center gap-2 text-sm font-medium">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    hours.open ? "bg-teal" : "bg-muted-foreground",
                  )}
                  aria-hidden
                />
                {hours.label}
              </p>
            </div>
            <h1 className="mt-3 text-[2.25rem] leading-[1.02] md:text-5xl">{r.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin size={15} aria-hidden className="shrink-0" />
              {data.branch.name}
              {tableLabel && <strong className="text-foreground">· Table {tableLabel}</strong>}
            </p>
            {r.description && (
              <p className="mt-3 max-w-prose text-[15px] leading-snug text-muted-foreground">
                {r.description}
              </p>
            )}
          </div>
        </header>
        <div className="mx-5 mt-4 border-t border-hairline pt-3 md:mx-0 md:mt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {data.menus.length > 1 ? (
              <label className="relative flex max-w-full items-center">
                <select
                  aria-label="Choose menu"
                  value={shownMenuId}
                  className="h-11 max-w-full appearance-none truncate rounded-lg border border-input bg-card pr-9 pl-3 font-medium"
                  onChange={(e) => {
                    setViewMenuId(e.target.value === activeMenuId ? null : e.target.value);
                    clearFilters();
                  }}
                >
                  {data.menus.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.id === activeMenuId && scheduled && hours.open ? " · Serving now" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden
                  size={17}
                  className="pointer-events-none absolute right-3"
                />
              </label>
            ) : (
              <span className="font-semibold">{shownMenu?.name ?? "Menu"}</span>
            )}
            {!peeking && activeUntil && hours.open && (
              <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                <Clock3 size={15} aria-hidden />
                Until {friendlyTime(activeUntil)}
              </span>
            )}
          </div>
          <p role="status" className="mt-1 text-sm text-muted-foreground">
            {canOrder
              ? "Choose a dish to customise your order. Pay at the counter."
              : blockedReason}
          </p>
          {history.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer py-2">
                Recent orders at this table ({history.length})
              </summary>
              {history.map((o, i) => (
                <button
                  key={o.id}
                  className="mr-5 inline-flex min-h-11 items-center gap-1 underline underline-offset-4"
                  onClick={() => {
                    setOrder(o);
                    setStatusOpen(true);
                  }}
                >
                  {i === 0 ? "Latest" : "Order"} · {o.id.slice(0, 6)}
                </button>
              ))}
            </details>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="flex min-h-11 min-w-0 flex-[1_1_7rem] items-center gap-2 rounded-lg border border-input bg-card px-3 focus-within:ring-2 focus-within:ring-foreground">
              <Search size={17} className="shrink-0 text-muted-foreground" aria-hidden />
              <input
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                ref={searchBox}
                aria-label="Search dishes and ingredients"
                type="search"
                value={search}
                placeholder="Search"
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="flex gap-2">
              {(
                [
                  ["Veg", veg, setVeg, Leaf],
                  ["Spicy", spicy, setSpicy, Flame],
                ] as const
              ).map(([label, on, set, Icon]) => (
                <button
                  key={label}
                  aria-label={label === "Veg" ? "Vegetarian" : label}
                  aria-pressed={on}
                  onClick={() => set(!on)}
                  className={cn(
                    "flex min-h-11 items-center gap-1.5 rounded-lg border px-2 min-[375px]:px-2.5 text-sm font-medium transition-colors",
                    on ? "border-ink bg-ink text-paper" : "border-input hover:bg-secondary",
                  )}
                >
                  <Icon
                    aria-hidden
                    size={15}
                    className={on ? "text-paper" : label === "Veg" ? "text-teal-ink" : "text-alert"}
                  />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div role="status" className="text-sm text-muted-foreground">
            {filtered && (
              <div className="flex items-center justify-between">
                <span>
                  {resultCount} {resultCount === 1 ? "dish" : "dishes"} found
                </span>
                <button
                  onClick={clearFilters}
                  className="min-h-11 text-foreground underline underline-offset-4"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>
        </div>
        {(cats.length > 1 || resultCount > 6) && (
          <nav
            aria-label="Menu sections"
            className="sticky top-0 z-20 mt-2 flex items-center border-b border-hairline bg-background/95 backdrop-blur-md"
            style={{ height: STICKY_H }}
          >
            <div
              ref={pillRow}
              className="no-scrollbar relative flex h-full min-w-0 flex-1 gap-6 overflow-x-auto px-5 md:px-0"
            >
              {cats.map((c) => (
                <button
                  key={c.id}
                  data-pill={c.id}
                  aria-current={activeCat === c.id ? "location" : undefined}
                  onClick={() => jump(c.id)}
                  className={cn(
                    "relative shrink-0 text-sm font-semibold focus-visible:outline-offset-[-3px]",
                    activeCat === c.id
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c.name}
                  {activeCat === c.id && (
                    <span
                      aria-hidden
                      className="absolute inset-x-0 bottom-0 h-[3px] rounded-t bg-marigold"
                    />
                  )}
                </button>
              ))}
            </div>
            {showSearchShortcut && (
              <button
                aria-label="Jump to menu search"
                onClick={() => {
                  searchBox.current?.focus({ preventScroll: true });
                  searchBox.current?.scrollIntoView({
                    block: "center",
                    behavior: reduceMotion ? "instant" : "smooth",
                  });
                }}
                className="grid size-11 shrink-0 place-items-center border-l border-hairline"
              >
                <Search size={18} aria-hidden />
              </button>
            )}
          </nav>
        )}
        {cats.length === 0 ? (
          <div className="mx-5 my-8 border-y border-hairline py-10 md:mx-0">
            <p className="font-display text-2xl">
              {filtered ? "No matching dishes" : "No dishes on this menu yet"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {filtered
                ? "Try a different name or clear the filters."
                : "Ask the staff what’s available today."}
            </p>
          </div>
        ) : (
          cats.map((c) => (
            <section
              key={c.id}
              ref={(el) => {
                sections.current[c.id] = el;
              }}
              className="mx-5 pt-6 md:mx-0 md:pt-8"
              aria-labelledby={`cat-${c.id}`}
            >
              <h2
                id={`cat-${c.id}`}
                className="flex items-baseline gap-2 text-[1.65rem] leading-tight md:text-3xl"
              >
                {c.name}
                <span className="font-sans text-sm font-normal tracking-normal text-muted-foreground">
                  {c.dishes.length}
                </span>
              </h2>
              <div className="mt-1 grid gap-x-10 md:grid-cols-2">
                {c.dishes.map((d) => {
                  const out = isOut(d);
                  return (
                    <button
                      key={d.id}
                      onClick={() => openSheet(d)}
                      aria-haspopup="dialog"
                      className="group flex min-w-0 items-center gap-4 border-b border-hairline py-4 text-left focus-visible:outline-offset-4"
                    >
                      <span className="min-w-0 flex-1">
                        {isSpecial(d) && !out && (
                          <span className="mb-1 block text-xs font-semibold text-highlight">
                            Today’s special
                          </span>
                        )}
                        <span
                          className={cn(
                            "block font-display text-xl leading-tight",
                            out && "text-muted-foreground",
                          )}
                        >
                          {d.name}
                        </span>
                        {d.short_description && (
                          <span className="mt-1 line-clamp-2 text-sm leading-snug text-muted-foreground">
                            {d.short_description}
                          </span>
                        )}
                        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-semibold tabular-nums">
                            {formatPrice(d.price, cur)}
                          </span>
                          {out && (
                            <span className="text-sm font-semibold text-alert">Sold out</span>
                          )}
                          {d.is_veg && (
                            <span className="inline-flex items-center gap-1 text-xs text-teal-ink">
                              <Leaf size={13} aria-hidden />
                              Veg
                            </span>
                          )}
                          {d.is_spicy && (
                            <span className="inline-flex items-center gap-1 text-xs text-alert">
                              <Flame size={13} aria-hidden />
                              Spicy
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="relative shrink-0 min-w-9 min-h-9">
                        {d.photo_url && (
                          <DishImage
                            key={d.photo_url}
                            url={d.photo_url}
                            alt=""
                            w={360}
                            ratio={1}
                            sizes="(max-width: 400px) 27vw, 128px"
                            eager={d.id === firstDishId}
                            dim={out}
                            className="w-[clamp(5.4rem,27vw,8rem)] rounded-xl"
                          />
                        )}
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-9 place-items-center rounded-full border border-hairline bg-card shadow-sm transition-colors group-hover:bg-ink group-hover:text-paper",
                            d.photo_url && "absolute -right-1 -bottom-1",
                          )}
                        >
                          {canOrder && !out ? <Plus size={18} /> : <ChevronRight size={17} />}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
        <footer className="mt-10 text-center text-xs text-muted-foreground">
          <div className="truck-border mx-auto mb-3 w-28" />
          Powered by Thaal
        </footer>
      </div>
      {(tableLabel || track) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-background/95 backdrop-blur-lg">
          <div className="mx-auto max-w-5xl px-4 pb-[max(.5rem,env(safe-area-inset-bottom))] md:px-8">
            {tableLabel && (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="max-w-[32%] truncate font-semibold">Table {tableLabel}</span>
                <div className="flex gap-4">
                  <ServiceButton
                    label="Call waiter"
                    cooling={cooling("waiter")}
                    onClick={() => callService("waiter")}
                    icon={BellRing}
                  />
                  <ServiceButton
                    label="Get bill"
                    cooling={cooling("bill")}
                    onClick={() => callService("bill")}
                    icon={ReceiptText}
                  />
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <AnimatePresence>
                {track && (
                  <motion.button
                    key="order"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setStatusOpen(true)}
                    className={cn(
                      "flex min-h-12 items-center justify-center gap-2 rounded-lg border border-ink px-3 text-sm font-semibold",
                      !hasCart && "flex-1",
                      !tableLabel && "mt-2",
                    )}
                  >
                    <span>Track order</span>
                    {!hasCart && (
                      <span role="status" className="font-normal text-muted-foreground">
                        ·{" "}
                        {reconnecting
                          ? "Reconnecting…"
                          : info?.status === "new"
                            ? "Received"
                            : (info?.status ?? "Checking…")}
                      </span>
                    )}
                  </motion.button>
                )}
                {hasCart && (
                  <motion.button
                    key="cart"
                    animate={bounce}
                    onClick={() => setCartOpen(true)}
                    className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-between gap-1 rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-paper"
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full bg-paper text-xs text-ink">
                        {count}
                      </span>
                      View cart
                    </span>
                    <span className="tabular-nums">{formatPrice(cartTotal(lines), cur)}</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}
      <DishSheet
        dish={openDish ? { ...openDish, is_special: isSpecial(openDish) } : openDish}
        currency={cur}
        canOrder={canOrder && !!openDish && !isOut(openDish)}
        blockedReason={openDish && isOut(openDish) ? "This dish is sold out." : blockedReason}
        onClose={() => setOpenDish(null)}
        onAdd={add}
      />
      {tableLabel && lines.length > 0 && (
        <CartSheet
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          lines={lines}
          currency={cur}
          tableLabel={tableLabel}
          onQty={(k, q) => {
            setPlaceError(null);
            if (q <= 0 && lines.length === 1) {
              setCartOpen(false);
              setPlaceError(null);
            }
            setLines((ls) => setQty(ls, k, q));
          }}
          onNote={(k, n) => {
            setPlaceError(null);
            const edited = setLineNote(lines, k, n);
            if (edited) setLines(edited);
            else toast("Note unchanged. Reduce the quantity to combine up to 20 identical items.");
          }}
          onPlace={(n) => place(n)}
          placing={placing}
          error={placeError}
          blockedReason={canOrder ? null : blockedReason}
        />
      )}
      {order && (
        <OrderStatusSheet
          open={statusOpen}
          onClose={() => setStatusOpen(false)}
          order={order}
          info={info}
          reconnecting={reconnecting}
          currency={cur}
          onNewOrder={newOrder}
        />
      )}
    </div>
  );
}

function ServiceButton({
  label,
  cooling,
  onClick,
  icon: Icon,
}: {
  label: string;
  cooling: boolean;
  onClick: () => void;
  icon: typeof BellRing;
}) {
  return (
    <button
      onClick={onClick}
      disabled={cooling}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 text-sm font-medium",
        cooling ? "text-teal-ink" : "hover:underline underline-offset-4",
      )}
    >
      {cooling ? <Check size={16} aria-hidden /> : <Icon size={16} aria-hidden />}
      {cooling ? (label === "Call waiter" ? "Waiter called" : "Bill requested") : label}
    </button>
  );
}
