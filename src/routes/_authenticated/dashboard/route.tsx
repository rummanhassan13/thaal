import { JoinTeam, WorkspaceSelect } from "@/components/dashboard/Team";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  CookingPot,
  Utensils,
  QrCode,
  Star,
  ChartNoAxesColumn,
  Palette,
  Store,
  Settings2,
  CreditCard,
  LogOut,
  ArrowUpRight,
  Ellipsis,
  MapPin,
  UserRound,
  ChevronDown,
} from "lucide-react";
import { BottomSheet } from "@/components/thaal/primitives";
import { Wordmark } from "@/components/thaal/Logo";
import { InstallBanner } from "@/components/thaal/InstallBanner";
import { BranchProvider, useBranch } from "@/components/dashboard/BranchContext";
import { supabase } from "@/integrations/supabase/client";
import { fetchMyRestaurant } from "@/lib/restaurant";
import { cn } from "@/lib/utils";

const NAV = [
  {
    to: "/dashboard",
    label: "Overview",
    mobile: true,
    icon: LayoutDashboard,
    group: "Daily service",
  },
  {
    to: "/dashboard/orders",
    label: "Orders",
    mobile: true,
    icon: CookingPot,
    group: "Daily service",
  },
  { to: "/dashboard/reviews", label: "Reviews", mobile: false, icon: Star, group: "Daily service" },
  {
    to: "/dashboard/analytics",
    label: "Analytics",
    mobile: false,
    icon: ChartNoAxesColumn,
    group: "Daily service",
  },
  { to: "/dashboard/menu", label: "Menu", mobile: true, icon: Utensils, group: "Menu & tables" },
  {
    to: "/dashboard/design",
    label: "Menu design",
    mobile: false,
    icon: Palette,
    group: "Menu & tables",
  },
  { to: "/dashboard/qr", label: "QR codes", mobile: true, icon: QrCode, group: "Menu & tables" },
  {
    to: "/dashboard/branches",
    label: "Branches & hours",
    mobile: false,
    icon: MapPin,
    group: "Restaurant",
  },
  {
    to: "/dashboard/profile",
    label: "Profile & team",
    mobile: false,
    icon: Settings2,
    group: "Restaurant",
  },
  {
    to: "/dashboard/billing",
    label: "Plan & billing",
    mobile: false,
    icon: CreditCard,
    group: "Restaurant",
  },
] as const;

export const Route = createFileRoute("/_authenticated/dashboard")({
  beforeLoad: async ({ context, location }) => {
    const restaurant = await fetchMyRestaurant(context.user.id);
    if (!restaurant) throw redirect({ to: "/onboarding" });
    if (restaurant.role === "staff" && location.pathname.replace(/\/$/, "") !== "/dashboard/orders")
      throw redirect({ to: "/dashboard/orders" });
    return { restaurant };
  },
  head: () => ({
    meta: [
      { title: "Dashboard — Thaal" },
      { name: "description", content: "Manage your menu, orders and design." },
      { property: "og:title", content: "Dashboard — Thaal" },
      { property: "og:description", content: "Manage your menu, orders and design." },
    ],
  }),
  component: DashboardLayout,
});

function BranchSwitcher() {
  const { branches, branch, setBranchId } = useBranch();
  if (branches.length < 2)
    return branch ? (
      <span className="truncate text-sm text-muted-foreground">{branch.name}</span>
    ) : null;
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <select
        aria-label="Branch"
        value={branch?.id ?? ""}
        onChange={(e) => setBranchId(e.target.value)}
        className="h-10 min-w-0 max-w-[11rem] truncate rounded-md border border-hairline bg-card px-2 text-sm text-foreground focus:border-ink focus:outline-none"
      >
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function DashboardLayout() {
  const { restaurant, queryClient, user } = Route.useRouteContext();
  const items = restaurant.role === "staff" ? NAV.filter((n) => n.to === "/dashboard/orders") : NAV;
  const navigate = useNavigate();
  const router = useRouter();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const isActive = (to: string) =>
    to === "/dashboard"
      ? pathname === "/dashboard" || pathname === "/dashboard/"
      : pathname.startsWith(to);
  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      window.alert("Sign out failed. Please retry before leaving this device.");
      return;
    }
    await router.invalidate();
    navigate({ to: "/login", replace: true });
  };

  const owner = restaurant.role === "owner";
  const accountButton = (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => setMore(true)}
      className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-mist"
    >
      <span className="grid size-9 shrink-0 place-content-center rounded-full bg-ink text-paper">
        <UserRound size={18} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {owner ? "Owner" : "Kitchen staff"}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
      </span>
      <ChevronDown size={16} aria-hidden />
    </button>
  );
  return (
    <BranchProvider restaurantId={restaurant.id}>
      <div className="min-h-screen lg:grid lg:grid-cols-[234px_minmax(0,1fr)] [&_a:focus-visible]:outline-2 [&_button:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-offset-2">
        <a
          href="#workspace"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:z-50 focus:rounded-md focus:bg-ink focus:p-3 focus:text-paper"
        >
          Skip to content
        </a>
        <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-hairline bg-card px-4 lg:flex">
          <div className="flex min-h-18 items-center px-3">
            <Wordmark withMark />
          </div>
          <nav aria-label="Dashboard" className="mb-7 text-sm">
            {items.map(({ to, label, group, icon: Icon }, i) => (
              <div key={to}>
                {group !== items[i - 1]?.group && <p className="eyebrow mb-2 mt-6 px-3">{group}</p>}
                <Link
                  to={to}
                  activeOptions={{ exact: true }}
                  className={cn(
                    "mb-1 flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium transition-colors",
                    isActive(to) ? "bg-ink text-paper" : "hover:bg-mist",
                  )}
                >
                  <Icon
                    aria-hidden
                    size={18}
                    strokeWidth={1.75}
                    className={isActive(to) ? "text-marigold" : "text-muted-foreground"}
                  />
                  {label}
                </Link>
              </div>
            ))}
          </nav>
          <div className="mt-auto border-t border-hairline py-2">{accountButton}</div>
        </aside>
        <div className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0">
          <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-hairline bg-background/95 px-4 backdrop-blur-sm sm:px-7 lg:min-h-18 xl:px-10">
            <div className="flex min-w-0 items-center gap-2.5">
              <Store
                size={18}
                aria-hidden
                className="hidden shrink-0 text-muted-foreground lg:block"
              />
              <Wordmark className="shrink-0 text-lg lg:hidden" />
              <span
                className="hidden max-w-[24vw] truncate font-medium sm:block"
                title={restaurant.name}
              >
                {restaurant.name}
              </span>
              <span className="h-4 w-px shrink-0 bg-mist-deep" aria-hidden />
              <BranchSwitcher />
            </div>
            {restaurant.published ? (
              <Link
                to="/m/$slug"
                params={{ slug: restaurant.slug }}
                target="_blank"
                rel="noopener"
                className="flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium hover:underline"
              >
                <span aria-hidden className="size-2 rounded-full bg-teal" />
                View menu
                <ArrowUpRight size={16} aria-hidden />
              </Link>
            ) : owner ? (
              <Link
                to="/dashboard/profile"
                className="flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium hover:underline"
              >
                <span aria-hidden className="size-2 rounded-full bg-marigold" />
                Publish menu
              </Link>
            ) : (
              <span className="shrink-0 text-sm">Menu offline</span>
            )}
          </header>
          <main
            id="workspace"
            tabIndex={-1}
            className="mx-auto max-w-[1600px] px-4 py-7 outline-none sm:px-7 sm:py-9 xl:px-10 [&_h1]:text-4xl sm:[&_h1]:text-5xl [&_h1]:leading-[1.08] [&_h1]:[overflow-wrap:anywhere] [&_input:not([type=checkbox])]:max-sm:text-base [&_textarea]:max-sm:text-base"
          >
            <Outlet />
          </main>
        </div>
        <nav
          aria-label="Mobile dashboard"
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 grid border-t border-hairline bg-card pb-[env(safe-area-inset-bottom)] lg:hidden",
            owner ? "grid-cols-5" : "grid-cols-2",
          )}
        >
          {items
            .filter((n) => n.mobile)
            .map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true }}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-xs",
                  isActive(to)
                    ? "border-marigold font-semibold text-ink"
                    : "border-transparent text-muted-foreground",
                )}
              >
                <Icon size={19} aria-hidden />
                {label}
              </Link>
            ))}
          <button
            aria-haspopup="dialog"
            onClick={() => setMore(true)}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-xs",
              items.some((n) => !n.mobile && isActive(n.to))
                ? "border-marigold font-semibold"
                : "border-transparent text-muted-foreground",
            )}
          >
            <Ellipsis size={19} aria-hidden />
            More
          </button>
        </nav>
        <InstallBanner className="bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-5" />
        <BottomSheet open={more} onClose={() => setMore(false)} label="Restaurant and account">
          <div className="flex items-center justify-between gap-4">
            <h2 className="min-w-0 break-words text-2xl">{restaurant.name}</h2>
          </div>
          <p className="mb-4 break-words text-sm text-muted-foreground">
            {owner ? "Owner" : "Kitchen staff"} · {user.email}
          </p>
          <WorkspaceSelect current={restaurant.id} choices={restaurant.workspaces} />
          <nav className="my-3 lg:hidden">
            {items
              .filter((n) => !n.mobile)
              .map(({ to, label, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMore(false)}
                  className={cn(
                    "flex min-h-12 items-center gap-3 border-b border-hairline text-sm",
                    isActive(to) && "font-bold",
                  )}
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </Link>
              ))}
          </nav>
          <div className="mt-4 border-b border-hairline py-3">
            <JoinTeam />
          </div>
          <button
            onClick={signOut}
            className="mt-2 flex min-h-12 items-center gap-3 text-sm text-alert"
          >
            <LogOut size={18} aria-hidden />
            Sign out
          </button>
        </BottomSheet>
      </div>
    </BranchProvider>
  );
}
