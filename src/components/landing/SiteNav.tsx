import { Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/thaal/Logo";
import { buttonVariants } from "@/components/thaal/primitives";

import { Menu, X } from "lucide-react";
import { useState } from "react";
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const links = [
    ["how", "How it works"],
    ["pricing", "Pricing"],
    ["questions", "FAQ"],
  ];
  return (
    <header
      className="site-width relative z-20 flex h-[4.75rem] items-center justify-between border-b border-hairline md:h-[5.5rem]"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          setOpen(false);
          document.getElementById("nav-trigger")?.focus();
        }
      }}
    >
      <Wordmark withMark className="text-[1.7rem] md:text-3xl" />
      <nav
        aria-label="Product"
        className="hidden items-center gap-9 text-[15px] font-semibold md:flex"
      >
        {links.map(([key, label]) => (
          <a key={key} href={"#" + key} className="py-3 hover:underline hover:underline-offset-4">
            {label}
          </a>
        ))}
      </nav>
      <div className="flex items-center gap-3 md:gap-7">
        <Link className="py-3 text-[15px] font-semibold hover:underline" to="/login">
          Log in
        </Link>
        <Link
          to="/signup"
          className="hidden h-11 items-center rounded-full bg-ink px-6 font-semibold text-paper hover:bg-ink-hover md:inline-flex"
        >
          Start free
        </Link>
        <button
          type="button"
          className="grid size-11 place-items-center rounded-full border border-ink/20 md:hidden"
          id="nav-trigger"
          aria-label="Navigation"
          aria-controls="mobile-nav"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {open && (
        <nav
          aria-label="Mobile"
          id="mobile-nav"
          className="absolute inset-x-0 top-full flex flex-col divide-y divide-hairline border-b border-hairline bg-paper px-5 pb-4 shadow-lg md:hidden"
        >
          {links.map(([key, label]) => (
            <a
              key={key}
              href={"#" + key}
              onClick={() => setOpen(false)}
              className="py-4 font-semibold"
            >
              {label}
            </a>
          ))}
          <Link to="/signup" className={buttonVariants()}>
            Create a free menu
          </Link>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-width">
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
