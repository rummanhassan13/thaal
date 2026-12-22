import { Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/thaal/Logo";
import { buttonVariants } from "@/components/thaal/primitives";

export function SiteNav() {
  return (
    <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 md:px-10">
      <Wordmark withMark />
      <nav className="flex items-center gap-6 text-sm">
        <a href="#how" className="hidden text-muted-foreground hover:text-foreground md:inline">
          How it works
        </a>
        <a href="#pricing" className="hidden text-muted-foreground hover:text-foreground md:inline">
          Pricing
        </a>
        <Link to="/login" className="text-muted-foreground hover:text-foreground">
          Log in
        </Link>
        <Link to="/signup" className={buttonVariants({ variant: "ink", size: "sm" })}>
          Create your menu
        </Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-7xl px-5 md:px-10">
      <div aria-hidden className="truck-border" />
      <div className="flex flex-col gap-6 py-10 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
          <Wordmark className="text-xl text-foreground" />
          <span>Named after the big shared platter at the centre of every Pakistani table.</span>
        </div>
        <div className="flex flex-wrap gap-4">
          <a href="#how" className="hover:text-foreground">
            How it works
          </a>
          <a href="#pricing" className="hover:text-foreground">
            Pricing
          </a>
          <Link to="/login" className="hover:text-foreground">
            Log in
          </Link>
          <span>© 2026</span>
        </div>
      </div>
      <div className="grid gap-5 border-t border-hairline py-8 text-sm md:grid-cols-3">
        <details>
          <summary className="cursor-pointer">Help & contact</summary>
          <p className="mt-3">
            Owners can open a support request in{" "}
            <Link className="underline" to="/dashboard/billing">
              Plan & billing
            </Link>{" "}
            and read replies there. For login trouble, use Forgot password. For a missing order or
            refund, speak directly to the restaurant.
          </p>
        </details>
        <details>
          <summary className="cursor-pointer">Pilot terms</summary>
          <p className="mt-3">
            Restaurants manage their menus, availability, allergen information and prices. Diners
            order from the venue and pay at its counter. Confirm allergies with staff. If a ticket
            is unconfirmed, check with staff before resending. Paid plans start after manual
            activation. Request cancellation in Plan & billing.
          </p>
        </details>
        <details>
          <summary className="cursor-pointer">Privacy overview</summary>
          <p className="mt-3">
            Thaal uses account details to sign you in, stores menu content and team access, and
            records table orders, notes, reviews and service requests for the venue. Menu visits and
            dish interactions help owners understand demand. This browser remembers baskets and
            recent tracking links. Keep links private and clear site data on shared phones. Owners
            can request an export or deletion in Plan & billing. Diners should contact their venue.
          </p>
        </details>
      </div>
    </footer>
  );
}
