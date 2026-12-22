import { PilotDesk } from "@/components/dashboard/PilotDesk";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { BottomSheet, Button, Input } from "@/components/thaal/primitives";
import { PlanColumns } from "@/components/landing/Pricing";
import { supabase } from "@/integrations/supabase/client";
import { COMPARISON, formatPlanPrice, PLANS, planFeatures, planInfo, type Plan } from "@/lib/plan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard/billing")({
  head: () => ({
    meta: [
      { title: "Plan & billing — Thaal" },
      { name: "description", content: "Your Thaal plan, and how to upgrade." },
      { property: "og:title", content: "Plan & billing — Thaal" },
      { property: "og:description", content: "Your Thaal plan, and how to upgrade." },
    ],
  }),
  component: BillingPage,
});

const schema = z.object({
  contact: z
    .string()
    .trim()
    .max(40)
    .refine(
      (value) => /^\+?[0-9 ().-]+$/.test(value) && value.replace(/\D/g, "").length >= 5,
      "Add a phone or WhatsApp number we can reach",
    ),
  message: z.string().trim().max(1000, "Keep it under 1000 characters").optional(),
});

async function pendingRequest(restaurantId: string) {
  const { data, error } = await supabase
    .from("upgrade_requests")
    .select("plan, contact, created_at")
    .eq("restaurant_id", restaurantId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("We couldn't check for an existing request. Please try again.");
  return data;
}

function BillingPage() {
  const { restaurant } = Route.useRouteContext();
  const current = planInfo(restaurant.plan);
  const isOwner = restaurant.role === "owner";
  const [want, setWant] = useState<Plan | null>(null);
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const reqs = useQuery({
    queryKey: ["upgrade-requests", restaurant.id],
    enabled: isOwner,
    queryFn: async () => {
      const [pending, { data, error }] = await Promise.all([
        pendingRequest(restaurant.id),
        supabase
          .from("upgrade_requests")
          .select("id, plan, status, created_at")
          .eq("restaurant_id", restaurant.id)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      if (error) throw error;
      return { pending, history: data };
    },
  });

  const pending = reqs.data?.pending;
  const send = useMutation({
    mutationFn: async () => {
      if (!isOwner || !want || !reqs.isSuccess || pending)
        throw new Error("Check your request status before continuing.");
      const parsed = schema.safeParse({ contact, message: message || undefined });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      // Recheck before writing in case another tab submitted while the sheet was open.
      if (await pendingRequest(restaurant.id)) return false;
      const { error } = await supabase.from("upgrade_requests").insert({
        restaurant_id: restaurant.id,
        plan: want,
        contact: parsed.data.contact,
        message: parsed.data.message ?? null,
      });
      if (error) throw new Error("Couldn't send that. Try again in a moment.");
      return true;
    },
    onSuccess: (created) => {
      if (created) toast.success("Request received. We'll contact you to arrange activation.");
      else toast.info("You already have a pending request.");
      setWant(null);
      setMessage("");
      setErr(null);
    },
    onError: (e: Error) => setErr(e.message),
    onSettled: async () => {
      await reqs.refetch();
    },
  });

  const blocked = !isOwner || !reqs.isSuccess || !!pending || send.isPending;
  const rank = (p: string) => PLANS.findIndex((x) => x.id === p);

  return (
    <div className="max-w-6xl">
      <p className="eyebrow">Plan & billing</p>
      <h1 className="mt-3 text-5xl md:text-6xl">You're on {current.name}.</h1>
      <p className="mt-4 max-w-xl text-muted-foreground">
        Choose a plan and we’ll contact you to arrange payment. Your current plan stays active until
        we confirm the change.
      </p>
      <nav
        aria-label="Billing shortcuts"
        className="mt-3 flex flex-wrap gap-x-6 text-sm font-semibold"
      >
        <a
          href="#compare"
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Compare plans
        </a>
        {isOwner && (
          <a
            href="#support"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Support & data export
          </a>
        )}
      </nav>
      {isOwner && reqs.isPending && (
        <p role="status" className="mt-6 text-sm">
          Checking your requests…
        </p>
      )}
      {isOwner && reqs.isError && (
        <p role="alert" className="mt-6 text-sm text-alert">
          We couldn’t check your requests. Upgrades are paused until we can verify their status.{" "}
          <button
            type="button"
            className="underline"
            disabled={reqs.isFetching}
            onClick={() => void reqs.refetch()}
          >
            {reqs.isFetching ? "Checking…" : "Try again"}
          </button>
        </p>
      )}
      {isOwner && pending && (
        <p className="mt-6 border-l-2 border-marigold pl-3 text-sm">
          Your request for <strong className="font-medium">{planInfo(pending.plan).name}</strong> is
          with us (
          {new Date(pending.created_at).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
          })}
          ). We'll reach you on {pending.contact}.
        </p>
      )}

      <PlanColumns
        current={current.id}
        renderCta={(p) => {
          if (p.id === current.id)
            return (
              <p className="mt-10 py-3 text-center text-sm text-muted-foreground">
                Your current plan
              </p>
            );
          if (rank(p.id) < rank(current.id))
            return (
              <a
                href="#support"
                className="mt-10 py-3 text-center text-sm underline underline-offset-4"
              >
                Ask to switch to {p.name}
              </a>
            );
          if (!isOwner)
            return (
              <p className="mt-10 py-3 text-center text-sm text-muted-foreground">
                Ask the owner to upgrade
              </p>
            );
          if (pending)
            return (
              <p className="mt-10 py-3 text-center text-sm text-muted-foreground">
                {p.id === pending.plan ? "Request pending" : "Another request is pending"}
              </p>
            );
          return (
            <Button
              disabled={blocked}
              variant={p.highlight ? "accent" : "outline"}
              className="mt-10 w-full"
              onClick={() => {
                setErr(null);
                setWant(p.id);
              }}
            >
              Request {p.name}
            </Button>
          );
        }}
      />

      <section id="compare" className="mt-16 scroll-mt-24">
        <h2 className="text-3xl">Compare plans</h2>
        <div
          className="mt-6 overflow-x-auto"
          role="region"
          aria-label="Plan comparison"
          tabIndex={0}
        >
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                <th scope="col" className="py-3 font-medium text-muted-foreground">
                  Features
                </th>
                {PLANS.map((p) => (
                  <th
                    key={p.id}
                    className={cn(
                      "py-3 font-display text-xl font-normal",
                      p.highlight && "text-highlight",
                    )}
                  >
                    {p.name}{" "}
                    <span className="font-sans text-xs text-muted-foreground">
                      {formatPlanPrice(p)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label} className="border-b border-hairline">
                  <td className="py-3 pr-4 text-muted-foreground">{row.label}</td>
                  {PLANS.map((p) => {
                    const v = row.value(planFeatures(p.id));
                    return (
                      <td key={p.id} className="py-3">
                        {v === true ? (
                          "Yes"
                        ) : v === false ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          v
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Moving to a smaller plan never deletes anything. Extra menus, branches and themes simply
          pause until you upgrade again.
        </p>
      </section>

      {isOwner && reqs.data && reqs.data.history.length > 0 && (
        <section className="mt-16 max-w-2xl">
          <h2 className="text-3xl">Your requests</h2>
          <ul className="mt-4">
            {reqs.data.history.map((r) => (
              <li
                key={r.id}
                className="flex items-baseline justify-between gap-4 border-b border-hairline py-3 text-sm"
              >
                <span>
                  {planInfo(r.plan).name} ·{" "}
                  {new Date(r.created_at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                <span
                  className={cn(
                    r.status === "pending" ? "text-highlight" : "text-muted-foreground",
                  )}
                >
                  {r.status === "pending"
                    ? "Waiting on us"
                    : r.status === "done"
                      ? "Switched on"
                      : "Closed"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isOwner && (
        <PilotDesk id={restaurant.id} pending={!!pending} refresh={() => void reqs.refetch()} />
      )}
      <BottomSheet
        open={isOwner && !!want && !pending && reqs.isSuccess}
        onClose={() => setWant(null)}
        label="Request upgrade"
      >
        {want && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!blocked) send.mutate();
            }}
            className="space-y-5"
          >
            <div>
              <p className="eyebrow">
                {planInfo(want).name} · {formatPlanPrice(planInfo(want))} {planInfo(want).period}
              </p>
              <h2 className="mt-2 text-3xl">Request {planInfo(want).name}</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                We’ll use this number to discuss payment and activation. You won’t be charged here.
              </p>
            </div>
            <Input
              label="Phone or WhatsApp"
              type="tel"
              inputMode="tel"
              placeholder="Include country code"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              maxLength={40}
              required
              autoComplete="tel"
            />
            <label className="block">
              <span className="text-xs text-muted-foreground">
                Anything we should know? (optional)
              </span>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
                rows={3}
                className="mt-1.5 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus:border-ink focus:outline-none"
              />
            </label>
            {err && (
              <p role="alert" className="text-sm text-alert">
                {err}
              </p>
            )}
            <Button type="submit" variant="accent" className="w-full" disabled={blocked}>
              {send.isPending ? "Sending…" : "Send request"}
            </Button>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
