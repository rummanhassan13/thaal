import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  QrCode,
  Palette,
  Utensils,
  Store,
} from "lucide-react";
import { ThaalMark } from "@/components/thaal/Logo";
import { sized } from "@/lib/unsplash";
import { openState } from "@/lib/menu/hours";
import { localClock } from "@/lib/menu/schedule";
import { useNow } from "@/components/dashboard/LiveOps";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { buttonVariants } from "@/components/thaal/primitives";
import { useBranch } from "@/components/dashboard/BranchContext";
import { pilot } from "@/lib/pilot";
import { menuTreeQuery } from "@/lib/dashboard/menu-data";
import { formatPrice } from "@/lib/menu/types";
import { reportWindow } from "@/lib/dashboard/report-window";
import { planFeatures } from "@/lib/plan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/")({ component: Overview });

function Overview() {
  const { restaurant, user } = Route.useRouteContext();
  const intent = localStorage.getItem("thaal.intent") ?? user.user_metadata?.["requested_plan"];
  const { branch } = useBranch();
  const branchId = branch?.id ?? "";

  const stats = useQuery({
    queryKey: ["overview", branchId, branch?.timezone],
    enabled: !!branchId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { from } = reportWindow(branch!.timezone, 1);
      const { data } = await pilot
        .rpc("overview_totals", { p_branch: branchId, p_from: from })
        .throwOnError();
      if (!data) throw Error("Overview unavailable");
      return data;
    },
  });
  const tree = useQuery({ ...menuTreeQuery(branchId), enabled: !!branchId });

  const dishes = (tree.data ?? []).flatMap((m) => m.categories.flatMap((c) => c.dishes));
  const hoursSet = branch ? Object.values(branch.opening_hours ?? {}).some(Boolean) : false;
  const paid = planFeatures(restaurant.plan).ordering;
  const now = new Date(useNow(30000));
  const zone = branch?.timezone ?? "UTC";
  const date = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: zone,
  });
  const hours = branch && hoursSet ? openState(branch.opening_hours, localClock(now, zone)) : null;
  const checklist = [
    { done: dishes.length > 0, label: "Add your first dish", to: "/dashboard/menu" as const },
    {
      done: dishes.length > 0 && dishes.some((d) => d.photo_url),
      label: "Add a dish photo",
      to: "/dashboard/menu" as const,
    },
    { done: hoursSet, label: "Set your opening hours", to: "/dashboard/branches" as const },
    ...(planFeatures(restaurant.plan).tableQr
      ? [
          {
            done: (stats.data?.tables ?? 0) > 0,
            label: "Create table QR codes",
            to: "/dashboard/qr" as const,
          },
        ]
      : []),
    { done: restaurant.published, label: "Publish your menu", to: "/dashboard/profile" as const },
  ];
  const doneCount = checklist.filter((c) => c.done).length;
  const s = stats.data;
  const requests = (s?.waiter ?? 0) + (s?.bill ?? 0);

  const ready = !!tree.data && !!s && !stats.isError && !tree.isError;
  const next = ready ? checklist.find((c) => !c.done) : undefined;
  const photo = restaurant.cover_url || dishes.find((d) => d.photo_url)?.photo_url;
  const action =
    next && !restaurant.published
      ? next
      : paid && restaurant.published
        ? { to: "/dashboard/orders" as const, label: "Open order board" }
        : { to: "/dashboard/menu" as const, label: "Edit menu" };

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">{date}</p>
          <h1 className="mt-2">{restaurant.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  restaurant.published ? "bg-teal" : "bg-marigold",
                )}
              />
              {restaurant.published ? "Menu published" : "Menu in draft"}
            </span>
            {branch && (
              <Link
                to="/dashboard/branches"
                className="flex items-center gap-1.5 text-muted-foreground hover:underline"
              >
                <Clock3 aria-hidden size={15} />
                {hours?.label ?? "Set opening hours"}
              </Link>
            )}
          </div>
        </div>
        <Link to={action.to} className={buttonVariants({ variant: "accent" })}>
          {action.label}
          <ArrowRight size={17} aria-hidden />
        </Link>
      </div>
      {(stats.isError || tree.isError) && (
        <p role="alert" className="mt-6 text-alert">
          Some data could not refresh. Figures may be out of date.{" "}
          <button
            className="underline"
            onClick={() => {
              void stats.refetch();
              void tree.refetch();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {paid && restaurant.published && (
        <section
          aria-label="Service today"
          className="mt-8 overflow-hidden rounded-xl border border-hairline bg-card"
        >
          <div className="grid grid-cols-2 sm:grid-cols-[1fr_1.35fr_1fr]">
            <Stat
              label="Orders today"
              value={s ? String(s.orders) : "—"}
              note={s ? s.byStatus.served + " served" : ""}
            />
            <Stat
              label="Order value"
              value={s ? formatPrice(s.revenue, restaurant.currency) : "—"}
              note="Includes unpaid orders"
              className="border-l border-hairline"
            />
            <Stat
              label="Open requests"
              value={s ? String(requests) : "—"}
              note={
                s && requests ? `${s.waiter} waiter · ${s.bill} bill` : s ? "No tables waiting" : ""
              }
              accent={requests > 0}
              className="col-span-2 border-t border-hairline sm:col-span-1 sm:border-l sm:border-t-0"
            />
          </div>
          {s && (
            <Link
              to="/dashboard/orders"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline bg-mist/35 px-4 py-3 text-sm sm:px-6"
            >
              {(
                [
                  ["new", "New", "bg-marigold"],
                  ["preparing", "Preparing", "bg-ink"],
                  ["served", "Served", "bg-teal"],
                  ["cancelled", "Cancelled", "bg-mist-deep"],
                ] as const
              ).map(([key, label, color]) => (
                <span key={key} className="flex items-center gap-2">
                  <span aria-hidden className={cn("size-2 rounded-full", color)} />
                  {label} <strong className="tabular-nums">{s.byStatus[key]}</strong>
                </span>
              ))}
              <ChevronRight className="ml-auto hidden sm:block" size={16} aria-hidden />
            </Link>
          )}
        </section>
      )}
      <div className="mt-8 grid items-start gap-7 md:grid-cols-[1.1fr_1fr] xl:gap-12">
        {ready && next ? (
          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl">Finish setup</h2>
              <span className="text-sm text-muted-foreground">
                {doneCount} of {checklist.length} done
              </span>
            </div>
            <div aria-hidden className="mt-4 flex gap-1">
              {checklist.map((c, i) => (
                <span
                  key={c.label}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    i < doneCount ? "bg-teal" : "bg-mist-deep",
                  )}
                />
              ))}
            </div>
            <ul className="mt-3 divide-y divide-hairline">
              {checklist.map((c) => (
                <li key={c.label}>
                  <Link to={c.to} className="group flex min-h-14 items-center gap-3 py-3">
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-content-center rounded-full border",
                        c.done ? "border-teal-ink bg-teal-ink text-paper" : "border-ink/35",
                      )}
                    >
                      {c.done && (
                        <>
                          <Check size={13} aria-hidden />
                          <span className="sr-only">Complete</span>
                        </>
                      )}
                    </span>
                    <span
                      className={cn(
                        "grow group-hover:underline",
                        c.done && "text-muted-foreground",
                      )}
                    >
                      {c.label}
                    </span>
                    <ChevronRight className="text-muted-foreground" size={16} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section>
            <h2 className="text-2xl">Manage your restaurant</h2>
            <div className="mt-4 divide-y divide-hairline border-y border-hairline">
              {(
                [
                  { label: "Dishes & prices", to: "/dashboard/menu", Icon: Utensils },
                  { label: "Menu design", to: "/dashboard/design", Icon: Palette },
                  { label: "Opening hours", to: "/dashboard/branches", Icon: Clock3 },
                  { label: "Restaurant details & staff", to: "/dashboard/profile", Icon: Store },
                ] as const
              ).map(({ label, to, Icon }) => (
                <Link key={to} to={to} className="flex min-h-14 items-center gap-3 hover:underline">
                  <Icon size={18} className="text-muted-foreground" aria-hidden />
                  {label}
                  <ChevronRight className="ml-auto text-muted-foreground" size={16} aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        )}
        <section className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-card">
          {photo ? (
            <img alt="" src={sized(photo, 920, 350)} className="h-32 w-full object-cover sm:h-36" />
          ) : (
            <div className="relative isolate flex h-28 items-center overflow-hidden bg-ink px-6">
              <p className="font-display text-3xl text-paper">Your menu</p>
              <ThaalMark className="absolute -right-9 size-52 rotate-12 opacity-95" />
            </div>
          )}
          <div className="p-5">
            <h2 className="text-xl">{photo ? "Your menu" : "Menu details"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {tree.data && !tree.isError
                ? `${dishes.length} ${dishes.length === 1 ? "dish" : "dishes"} · ${dishes.filter((d) => d.is_sold_out).length} sold out`
                : "Dishes and availability"}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                to="/dashboard/qr"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <QrCode size={16} aria-hidden />
                QR codes
              </Link>
              {restaurant.published ? (
                <Link
                  to="/m/$slug"
                  params={{ slug: restaurant.slug }}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-10 items-center gap-1 text-sm hover:underline"
                >
                  View menu
                  <ArrowUpRight aria-hidden size={16} />
                </Link>
              ) : (
                <Link to="/dashboard/design" className="text-sm hover:underline">
                  Preview design
                </Link>
              )}
            </div>
          </div>
        </section>
      </div>
      {!paid && (
        <Link
          to="/dashboard/billing"
          className="mt-7 flex items-center justify-between gap-3 border-t border-hairline py-5 text-sm hover:underline"
        >
          {intent === "pro" || intent === "business"
            ? `Continue with ${intent === "pro" ? "Pro" : "Business"} · Review pricing and request activation`
            : "Your free menu is browse-only. Compare plans for table ordering."}
          <ArrowRight size={17} aria-hidden />
        </Link>
      )}
    </div>
  );
}
function Stat({
  label,
  value,
  note,
  accent,
  className,
}: {
  label: string;
  value: string;
  note?: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 px-4 py-5 sm:px-6 sm:py-6", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 font-display text-[clamp(1.55rem,3vw,2.5rem)] [overflow-wrap:anywhere] tabular-nums",
          accent && "text-highlight",
        )}
      >
        {value}
      </p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
