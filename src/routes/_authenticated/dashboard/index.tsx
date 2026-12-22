import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { buttonVariants, Divider } from "@/components/thaal/primitives";
import { useBranch } from "@/components/dashboard/BranchContext";
import { supabase } from "@/integrations/supabase/client";
import { menuTreeQuery } from "@/lib/dashboard/menu-data";
import { formatPrice } from "@/lib/menu/types";
import { reportWindow } from "@/lib/dashboard/report-window";
import { planFeatures } from "@/lib/plan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/")({ component: Overview });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
}

function Overview() {
  const { restaurant } = Route.useRouteContext();
  const { branch } = useBranch();
  const branchId = branch?.id ?? "";

  const stats = useQuery({
    queryKey: ["overview", branchId, branch?.timezone],
    enabled: !!branchId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { from } = reportWindow(branch!.timezone, 1);
      const [orders, requests, tables] = await Promise.all([
        supabase
          .from("orders")
          .select("total, status")
          .eq("branch_id", branchId)
          .gte("created_at", from),
        supabase
          .from("service_requests")
          .select("type")
          .eq("branch_id", branchId)
          .eq("status", "open"),
        supabase
          .from("tables")
          .select("id", { count: "exact", head: true })
          .eq("branch_id", branchId),
      ]);
      for (const result of [orders, requests, tables]) if (result.error) throw result.error;
      const live = (orders.data ?? []).filter((o) => o.status !== "cancelled");
      return {
        orders: live.length,
        revenue: live.reduce((s, o) => s + Number(o.total), 0),
        waiter: (requests.data ?? []).filter((r) => r.type === "waiter").length,
        byStatus: {
          new: live.filter((o) => o.status === "new").length,
          preparing: live.filter((o) => o.status === "preparing").length,
          served: live.filter((o) => o.status === "served").length,
          cancelled: (orders.data ?? []).length - live.length,
        },
        bill: (requests.data ?? []).filter((r) => r.type === "bill").length,
        tables: tables.count ?? 0,
      };
    },
  });
  const tree = useQuery({ ...menuTreeQuery(branchId), enabled: !!branchId });

  const dishes = (tree.data ?? []).flatMap((m) => m.categories.flatMap((c) => c.dishes));
  const hoursSet = branch ? Object.values(branch.opening_hours ?? {}).some(Boolean) : false;
  const checklist = [
    { done: dishes.length > 0, label: "Add your first dishes", to: "/dashboard/menu" as const },
    {
      done: dishes.length > 0 && dishes.some((d) => d.photo_url),
      label: "Upload a few photos",
      to: "/dashboard/menu" as const,
    },
    { done: hoursSet, label: "Set your opening hours", to: "/dashboard/branches" as const },
    ...(planFeatures(restaurant.plan).tableQr
      ? [
          {
            done: (stats.data?.tables ?? 0) > 0,
            label: "Create your tables",
            to: "/dashboard/qr" as const,
          },
        ]
      : []),
    { done: restaurant.published, label: "Publish your menu", to: "/dashboard/profile" as const },
  ];
  const doneCount = checklist.filter((c) => c.done).length;
  const s = stats.data;
  const requests = (s?.waiter ?? 0) + (s?.bill ?? 0);

  return (
    <div className="max-w-5xl">
      <p className="eyebrow">Overview{branch ? ` · ${branch.name}` : ""}</p>
      <h1 className="mt-3 text-5xl leading-[0.95] md:text-7xl">
        {greeting()}, {restaurant.name}.
      </h1>
      <p className="mt-4 text-muted-foreground">
        {restaurant.published
          ? "Your menu is live."
          : "Your menu isn't published yet. Nobody can see it but you."}
      </p>

      {(stats.isError || tree.isError) && (
        <p role="alert" className="mt-6 text-alert">
          Some overview data could not refresh. Figures may be out of date.{" "}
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
      <div className="mt-12 grid grid-cols-2 border-y border-hairline md:grid-cols-3">
        <Stat label="Orders today" value={s ? String(s.orders) : "–"} />
        <Stat
          label="Order value today"
          note="Includes unpaid orders"
          value={s ? formatPrice(s.revenue, restaurant.currency) : "–"}
          className="border-l border-hairline pl-4 md:pl-6"
        />
        <Stat
          label="Open requests"
          value={s ? String(requests) : "–"}
          note={s && requests > 0 ? `${s.waiter} waiter · ${s.bill} bill` : s ? "All quiet" : ""}
          accent={requests > 0}
          className="col-span-2 border-t border-hairline md:col-span-1 md:border-t-0 md:border-l md:pl-6"
        />
      </div>

      {s && (
        <Link
          to="/dashboard/orders"
          aria-label="Today's orders by status"
          className="group mt-5 flex flex-wrap items-center gap-2 text-xs"
        >
          {(
            [
              ["new", "New", "bg-marigold text-ink"],
              ["preparing", "Preparing", "bg-ink text-paper"],
              ["served", "Served", "bg-teal-ink text-paper"],
              ["cancelled", "Cancelled", "border border-hairline text-muted-foreground"],
            ] as const
          ).map(([k, label, cls]) => (
            <span
              key={k}
              className={cn(
                "rounded-full px-3 py-1",
                s.byStatus[k] === 0 && k !== "served"
                  ? "border border-hairline bg-transparent text-muted-foreground"
                  : cls,
              )}
            >
              {s.byStatus[k]} {label.toLowerCase()}
            </span>
          ))}
          <span className="ml-1 text-muted-foreground transition-transform group-hover:translate-x-0.5">
            Open the board →
          </span>
        </Link>
      )}

      <div className="mt-14 grid gap-14 md:grid-cols-[1.3fr_1fr]">
        {tree.data && s && !tree.isError && !stats.isError && (
          <section>
            <div className="flex items-baseline justify-between">
              <h2 className="text-3xl">Getting set up</h2>
              <span className="text-sm text-muted-foreground">
                {doneCount} of {checklist.length}
              </span>
            </div>
            <ul className="mt-5">
              {checklist.map((c) => (
                <li key={c.label} className="border-t border-hairline last:border-b">
                  <Link to={c.to} className="group flex items-center gap-4 py-4">
                    <span
                      className={cn(
                        "grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px]",
                        c.done ? "border-teal bg-teal-ink text-paper" : "border-mist-deep",
                      )}
                    >
                      {c.done ? "✓" : ""}
                    </span>
                    <span
                      className={cn(
                        "flex-1",
                        c.done && "text-muted-foreground line-through decoration-1",
                      )}
                    >
                      {c.label}
                    </span>
                    <span className="text-sm text-muted-foreground transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2 className="text-3xl">Jump to</h2>
          <div className="mt-5 flex flex-col items-start gap-4">
            <Link
              to="/m/$slug"
              params={{ slug: restaurant.slug }}
              target="_blank"
              className={buttonVariants({ variant: "ink" })}
            >
              View your menu
            </Link>
            <Divider className="my-1" />
            <Link to="/dashboard/menu" className={buttonVariants({ variant: "link" })}>
              Edit dishes
            </Link>
            <Link to="/dashboard/orders" className={buttonVariants({ variant: "link" })}>
              See orders
            </Link>
            <Link to="/dashboard/branches" className={buttonVariants({ variant: "link" })}>
              Opening hours
            </Link>
            <Link to="/dashboard/profile" className={buttonVariants({ variant: "link" })}>
              Logo & cover photo
            </Link>
          </div>
        </section>
      </div>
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
    <div className={cn("py-6 pr-4", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-2 font-display text-4xl md:text-5xl", accent && "text-highlight")}>
        {value}
      </p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
