import { pilot } from "@/lib/pilot";
import { JoinTeam } from "@/components/dashboard/Team";
import { useEffect, useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/thaal/Logo";
import { Button, Input } from "@/components/thaal/primitives";
import { supabase } from "@/integrations/supabase/client";
import { CURRENCIES, fetchMyRestaurant, slugify } from "@/lib/restaurant";

import { menuOrigin } from "@/lib/qr/tables";

export const Route = createFileRoute("/_authenticated/onboarding")({
  beforeLoad: async ({ context }) => {
    if (await fetchMyRestaurant(context.user.id)) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Set up your restaurant — Thaal" },
      { name: "description", content: "A few details and your menu is ready to build." },
      { property: "og:title", content: "Set up your restaurant — Thaal" },
      { property: "og:description", content: "A few details and your menu is ready to build." },
    ],
  }),
  component: Onboarding,
});

function Onboarding() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [draftSlug, setDraftSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [currency, setCurrency] = useState("GBP");
  const [branch, setBranch] = useState("Main");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slug = slugify(slugTouched ? draftSlug : name);
  useEffect(() => {
    setAvailable(null);
    if (slug.length < 2) return;
    let current = true;
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc("slug_available", { _slug: slug });
      if (current && !error) setAvailable(!!data);
    }, 300);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [slug]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Enter a restaurant name.");
    if (!branch.trim()) return setError("Enter a branch name.");
    if (slug.length < 2)
      return setError("Enter at least two letters or numbers for the menu link.");
    if (available === false) return setError("That link is taken. Try another.");
    setBusy(true);
    try {
      const { error } = await pilot.rpc("start_restaurant", {
        p_name: name.trim(),
        p_slug: slug,
        p_currency: currency,
        p_branch: branch.trim(),
        p_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (error) throw error;
      navigate({ to: "/dashboard" });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
      setError(
        msg.includes("duplicate")
          ? "That link is taken. Try another."
          : "We couldn’t finish setup. Check your connection and try again.",
      );
      setBusy(false);
    }
  };

  const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
  const signOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) setError("We couldn’t sign you out. Check your connection and try again.");
    else await navigate({ to: "/login", replace: true });
  };
  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-5 py-5 sm:px-10 sm:py-8">
      <header className="flex items-center justify-between gap-4">
        <Wordmark withMark />
        <button
          type="button"
          disabled={busy}
          className="min-h-11 text-sm font-medium underline-offset-4 hover:underline"
          onClick={signOut}
        >
          Sign out
        </button>
      </header>
      <div className="mx-auto grid max-w-lg gap-8 py-8 sm:py-14 lg:max-w-none lg:grid-cols-[1fr_1.15fr] lg:gap-20 lg:py-[10vh]">
        <div className="min-w-0">
          <h1 className="text-[clamp(2.25rem,4vw,3.75rem)] leading-[1.03] text-balance">
            Set up your restaurant
          </h1>
          <p className="mt-4 max-w-sm text-base leading-relaxed text-muted-foreground">
            Start with your restaurant details. You’ll add dishes next. Your menu stays private
            until you publish it.
          </p>
          <div className="mt-6 border-y border-hairline py-2 font-medium [&_input]:text-base [&_summary]:min-h-11 [&_summary]:py-3">
            <JoinTeam />
          </div>
        </div>
        <form
          onSubmit={submit}
          className="min-w-0 space-y-6 [&_label>span]:text-sm [&_label>span]:font-medium [&_label>span]:text-foreground [&_input]:h-12 [&_input]:text-base [&_input]:focus:ring-2 [&_input]:focus:ring-ink/15"
          aria-busy={busy}
        >
          <Input
            label="Restaurant name"
            name="restaurant"
            autoComplete="organization"
            placeholder="e.g. Lemon & Rye"
            maxLength={120}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div>
            <Input
              label="Permanent menu link"
              name="slug"
              autoComplete="off"
              value={slugTouched ? draftSlug : slug}
              spellCheck={false}
              autoCapitalize="none"
              aria-describedby="preview slug-status"
              aria-invalid={available === false}
              placeholder="lemon-and-rye"
              onChange={(e) => {
                setSlugTouched(true);
                setDraftSlug(e.target.value);
              }}
              onBlur={() => setDraftSlug(slug)}
              required
            />
            <p id="preview" className="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {menuOrigin()}/m/
              <span className="font-medium text-foreground">{slug || "your-restaurant"}</span>
            </p>
            <p role="status" id="slug-status" className="mt-1 text-sm text-muted-foreground">
              {available === false ? (
                <span className="text-alert">That link is taken. Try adding your city.</span>
              ) : slug.length < 2 && (slugTouched || name.trim()) ? (
                "Use at least two letters or numbers from A–Z and 0–9."
              ) : available === true ? (
                <span className="font-medium text-teal-ink">Available. </span>
              ) : null}
              {available !== false && slug.length >= 2 && "You can’t change it after setup."}
            </p>
          </div>
          <div>
            <Input
              label="Branch name"
              placeholder="e.g. Main"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              name="branch"
              maxLength={120}
              required
              aria-describedby="branch-help"
            />
            <p id="branch-help" className="mt-2 text-sm text-muted-foreground">
              One location? Keep “Main” or use your neighbourhood.
            </p>
          </div>
          <label className="block min-w-0">
            <span className="mb-1.5 block">Menu currency</span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base focus:border-ink focus:ring-2 focus:ring-ink/15 focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} · {currencyNames.of(c)}
                </option>
              ))}
            </select>
          </label>
          {error && (
            <p role="alert" className="text-sm text-alert">
              {error}
            </p>
          )}
          <Button size="lg" className="w-full" type="submit" disabled={busy || available === false}>
            {busy ? "Creating restaurant…" : "Create restaurant"}{" "}
            {!busy && <ArrowRight size={18} aria-hidden />}
          </Button>
        </form>
      </div>
    </main>
  );
}
