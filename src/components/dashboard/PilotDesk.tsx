import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { pilot, type Day } from "@/lib/pilot";
import { Button } from "@/components/thaal/primitives";
import { formatPrice } from "@/lib/menu/types";
import { supabase } from "@/integrations/supabase/client";

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function totals(day: Day) {
  const sums: Record<string, number> = {};
  for (const e of day.entries)
    sums[e.currency] = (sums[e.currency] ?? 0) + Math.round(e.amount * 100);
  return (
    Object.entries(sums)
      .map(([c, n]) => formatPrice(n / 100, c))
      .join(" · ") || "No payments"
  );
}
export function Till({ branch, zone }: { branch: string; zone: string }) {
  const [date, setDate] = useState("");
  const q = useQuery({
    queryKey: ["till", branch, date],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data } = await pilot
        .rpc("till_day", { p_branch: branch, p_day: date || null })
        .throwOnError();
      if (!data) throw Error();
      return data;
    },
  });
  const day = q.data;
  return (
    <details className="my-6 rounded-lg border border-hairline p-4 text-sm">
      <summary className="cursor-pointer font-medium">Counter reconciliation · {zone}</summary>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <input
          aria-label="Business date"
          className="rounded-md border bg-card p-2"
          type="date"
          value={date || day?.day || ""}
          onChange={(e) => setDate(e.target.value)}
        />
        <button onClick={() => setDate("")} className="underline">
          Today
        </button>
        <button className="underline" onClick={() => q.refetch()}>
          Refresh
        </button>
      </div>
      {q.isError ? (
        <p role="alert">Couldn’t confirm the till. Refresh before closing.</p>
      ) : !day ? (
        <p>Checking receipts…</p>
      ) : (
        <>
          <h3 className="mt-5 text-2xl">{totals(day)}</h3>
          <p className="mb-4">
            Net counter receipts for {day.day} · {day.unpaid} unpaid orders across all dates
          </p>
          <button
            className="underline"
            onClick={() => download("till-" + branch + "-" + day.day, day)}
          >
            Export this day
          </button>
          <ul className="mt-3 max-h-72 divide-y divide-hairline overflow-auto">
            {day.entries.map((e) => (
              <li
                key={e.ticket + e.kind}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span>
                  {new Date(e.at).toLocaleTimeString("en-GB", { timeZone: zone })} ·{" "}
                  {e.ticket.slice(0, 6)} · {e.kind} {e.reason}
                </span>
                <strong>{formatPrice(e.amount, e.currency)}</strong>
                {e.kind === "paid" &&
                  (e.refunded ? (
                    <span>Refund recorded</span>
                  ) : (
                    <button
                      className="underline"
                      onClick={async () => {
                        const reason = prompt(
                          "Only after returning the full payment at the counter, enter your reason. This records the refund and does not transfer funds.",
                        );
                        if (!reason) return;
                        const { error } = await pilot.rpc("record_refund", {
                          p_ticket: e.ticket,
                          p_reason: reason,
                        });
                        if (error)
                          toast.error(
                            "Could not record refund. Check the receipt and enter 3–200 characters.",
                          );
                        await q.refetch();
                      }}
                    >
                      Record refund
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
async function exportData(id: string) {
  const { data: restaurant } = await supabase
    .from("restaurants")
    .select(
      "id,name,slug,description,currency,plan,branches(id,name,timezone,opening_hours,address,phone,menus(id,name,active,menu_schedules(*),categories(id,name,dishes(*,dish_addons(*)))))",
    )
    .eq("id", id)
    .single()
    .throwOnError();
  const orders = [];
  for (const branch of restaurant.branches) {
    let after = "";
    for (;;) {
      const query = supabase
        .from("orders")
        .select(
          "id,branch_id,table_label,created_at,status,total,payment_status,payment_method,order_items(name,qty,unit_price,addons)",
        )
        .eq("branch_id", branch.id)
        .order("id")
        .limit(200);
      const { data } = await (after ? query.gt("id", after) : query).throwOnError();
      if (!data.length) break;
      orders.push(...data);
      after = data[data.length - 1]!.id;
    }
  }
  download("thaal-" + restaurant.slug, { restaurant, orders });
}
export function PilotDesk({
  id,
  pending,
  refresh,
}: {
  id: string;
  pending: boolean;
  refresh: () => void;
}) {
  const [busy, wait] = useState(false);
  const q = useQuery({
    queryKey: ["help", id],
    queryFn: async () => {
      const [{ data: help }, { data: log }] = await Promise.all([
        pilot
          .from("help_requests")
          .select("*")
          .eq("restaurant_id", id)
          .order("created_at", { ascending: false })
          .throwOnError(),
        pilot
          .from("billing_log")
          .select("*")
          .eq("restaurant_id", id)
          .order("recorded_at", { ascending: false })
          .throwOnError(),
      ]);
      return { help, log };
    },
  });
  return (
    <section
      id="support"
      className="mt-10 scroll-mt-24 max-w-xl space-y-5 rounded-xl border border-hairline bg-card p-5 text-sm"
    >
      <h2 className="text-3xl">Account & support</h2>
      {pending && (
        <button
          className="underline"
          onClick={async () => {
            if (confirm("Withdraw this plan request?")) {
              const { error } = await pilot.rpc("withdraw_upgrade", { p_id: id });
              if (error) toast.error("Couldn’t withdraw request.");
              refresh();
            }
          }}
        >
          Withdraw pending upgrade
        </button>
      )}
      {q.isError && <p role="alert">Couldn’t load billing and support history.</p>}
      {q.data?.log.map((l) => (
        <p key={l.id}>
          {l.reference} · {l.plan} · £{l.amount_gbp}{" "}
          {l.paid_until
            ? " · Paid through " + new Date(l.paid_until).toLocaleDateString()
            : " · Cancelled"}
        </p>
      ))}
      <button
        className="underline"
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            await exportData(id);
          } catch {
            toast.error("Export failed. Please retry.");
          } finally {
            wait(false);
          }
        }}
      >
        Export menu and order data (JSON)
      </button>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fields = new FormData(form);
          wait(true);
          const { error } = await pilot.from("help_requests").insert({
            restaurant_id: id,
            subject: String(fields.get("subject")),
            body: String(fields.get("body")).trim(),
          });
          wait(false);
          if (error)
            return void toast.error("Request failed. Include at least five characters and retry.");
          form.reset();
          toast.success("Request received. Replies appear here.");
          await q.refetch();
        }}
      >
        <select
          className="rounded-md border bg-background p-2"
          name="subject"
          aria-label="Request type"
        >
          {["Help", "Billing", "Cancel plan", "Delete data"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <textarea
          className="block w-full rounded-md border bg-background p-3"
          aria-label="Support request"
          name="body"
          required
          minLength={5}
          maxLength={1500}
          placeholder="Tell us what you need. Leave out passwords and card details."
        />
        <p>
          Cancellation and deletion requests need manual confirmation. Check this page for replies.
        </p>
        <Button type="submit" disabled={busy}>
          Send to support
        </Button>
      </form>
      <button className="underline" onClick={() => q.refetch()}>
        Refresh replies
      </button>
      {q.data?.help.map((t) => (
        <div className="break-words border-t border-hairline pt-4" key={t.id}>
          <strong>{t.subject}</strong> · {new Date(t.created_at).toLocaleDateString()}
          <p>{t.body}</p>
          <p className="mt-1 text-teal-ink">{t.reply || "Awaiting reply"}</p>
        </div>
      ))}
    </section>
  );
}
