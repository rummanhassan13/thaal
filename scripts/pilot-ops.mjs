// Operator only. Run from a trusted terminal with server-side credentials.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key || !url.startsWith("https://"))
  throw Error("Supply an HTTPS project URL and operator credential in the server environment.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const [cmd, confirm] = process.argv.slice(2);
const check = async (q) => {
  const { data, error } = await q;
  if (error) throw Error(error.message);
  return data;
};
if (cmd === "queue") {
  for (const [table, query] of [
    [
      "Upgrades",
      db
        .from("upgrade_requests")
        .select("id,restaurant_id,plan,contact,message,created_at")
        .eq("status", "pending"),
    ],
    [
      "Support",
      db.from("help_requests").select("id,restaurant_id,subject,body,created_at").is("reply", null),
    ],
    [
      "Subscriptions",
      db
        .from("billing_log")
        .select("restaurant_id,reference,plan,paid_until,recorded_at")
        .order("recorded_at", { ascending: false }),
    ],
  ]) {
    const records = await check(query.limit(500));
    console.log(table);
    console.table(
      table === "Subscriptions"
        ? [
            ...new Map(
              records
                .slice()
                .reverse()
                .map((r) => [r.restaurant_id, r]),
            ).values(),
          ]
        : records,
    );
    if (records.length === 500)
      console.warn("Showing a limited queue. Inspect the full table before reconciliation.");
  }
} else if (["reply", "settle"].includes(cmd)) {
  const record = JSON.parse(readFileSync(0, "utf8"));
  if (!record.restaurant_id) throw Error("Restaurant ID required");
  const restaurant = await check(
    db.from("restaurants").select("id,name,plan").eq("id", record.restaurant_id).single(),
  );
  console.log(restaurant);
  if (cmd === "reply") {
    if (!record.id || !record.reply?.trim() || record.reply.length > 1500)
      throw Error("Check ticket ID and reply");
    const q = () => db.from("help_requests");
    const restrict = (q) =>
      q.eq("id", record.id).eq("restaurant_id", restaurant.id).is("reply", null);
    console.log(await check(restrict(q().select("subject,body")).single()));
    if (confirm === "--apply")
      await check(
        restrict(q().update({ reply: record.reply }))
          .select("id")
          .single(),
      );
  } else {
    const { plan, reference, paid_until, amount_gbp } = record;
    if (
      !["pro", "business", "free"].includes(plan) ||
      !reference?.trim() ||
      amount_gbp !== { pro: 19, business: 49, free: 0 }[plan] ||
      (plan === "free" ? paid_until !== null : !(Date.parse(paid_until) > Date.now()))
    )
      throw Error("Invalid plan, end date, GBP amount or reference");
    console.log({ plan, reference, paid_until, amount_gbp });
    if (confirm === "--apply")
      await check(
        db.rpc("apply_subscription", {
          p_id: restaurant.id,
          p_plan: plan,
          p_reference: reference,
          p_until: paid_until,
          p_amount: amount_gbp,
        }),
      );
  }
  console.log(
    confirm === "--apply"
      ? "Recorded"
      : "Preview only. Verify the restaurant and receipt before using --apply.",
  );
} else throw Error("Choose queue, reply or settle");
