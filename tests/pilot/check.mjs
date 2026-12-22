import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = async (q) => {
  try {
    return (await db.exec(q)).at(-1)?.rows;
  } catch (e) {
    console.error(
      e.message,
      e.detail,
      e.where,
      q.slice(Math.max(0, Number(e.position || 0) - 100), Number(e.position || 0) + 120),
    );
    process.exit(1);
  }
};
await sql(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.uid',true),'')::uuid$$;
create function auth.role() returns text language sql as $$select current_setting('request.role',true)$$;
grant usage on schema auth to anon,authenticated,service_role;
create schema storage;create table storage.objects(bucket_id text,name text);
create publication supabase_realtime;`);
for (const file of readdirSync("drizzle/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort())
  await sql(readFileSync("drizzle/migrations/" + file, "utf8"));
await sql(readFileSync("tests/pilot/contract.sql", "utf8"));
console.log("Schema loaded");
const owner = "10000000-0000-4000-8000-000000000001",
  staff = "10000000-0000-4000-8000-000000000002",
  other = "10000000-0000-4000-8000-000000000003";
const as = async (id) => {
  let role = id === "admin" ? "postgres" : id ? "authenticated" : "anon";
  await sql(
    `reset role;set request.uid='${role === "authenticated" ? id : ""}';set request.role='${role}';set role ${role}`,
  );
};
const deny = async (q, pattern) => assert.rejects(db.exec(q), pattern);
const val = async (q) => Object.values((await sql(q))[0])[0];
await sql(
  `insert into auth.users values('${owner}','a@test.co',now()),('${staff}','s@test.co',now()),('${other}','b@test.co',now())`,
);
await as(owner);
const setup = "select start_restaurant('Café','cafe','GBP','City','Asia/Karachi')";
const rid = await val(setup);
assert.equal(await val(setup), rid);
const bid = await val("select id from branches where restaurant_id='" + rid + "'");
await sql(`update restaurants set published=true where id='${rid}';
insert into categories(name,menu_id) select 'Tea',id from menus where branch_id='${bid}';
insert into dishes(category_id,name,price) select id,'Chai',4 from categories where name='Tea';
insert into tables(branch_id,label,qr_code_token) values('${bid}','3','table-secret')`);
const dish = await val("select id from dishes where name='Chai'");
const invite = await val(
  `insert into staff_invites(restaurant_id,email) values('${rid}','s@test.co') returning id`,
);
const join = `select accept_staff('${invite}')`;
await as(other);
await deny(join, /verified/);
await as(staff);
assert.equal(await val(join), rid);
await deny(join, /verified/);
assert.equal(
  (await sql(`update restaurants set name='Oops' where id='${rid}' returning id`)).length,
  0,
);
assert.equal((await sql(`update dishes set price=0 where id='${dish}' returning id`)).length, 0);
const activate = `select apply_subscription('${rid}','pro','invoice-001',now()+interval '1 month',19)`;
await deny(activate, /permission/);
const order = `select * from checkout('60000000-0000-4000-8000-000000000001','${bid}','table-secret','[{"dish_id":"${dish}","price":4,"qty":2,"addon_ids":[]}]',null,'GBP')`;
await as(null);
await deny(order, /unavailable/);
await deny("select * from orders", /permission/);
await as("admin");
await sql("set role service_role;set request.role='service_role'")
await sql(activate);
assert.equal(await val("select count(*)::int from billing_log"),1)
await deny(activate, /duplicate/);
await as(null);
await deny(order, /closed/);
await as(owner);
await sql(
  `update branches set opening_hours=jsonb_build_object(lower(to_char(now() at time zone timezone,'Dy')),jsonb_build_object('open','00:00','close','24:00')) where id='${bid}'`,
);
await as(null);
await deny(order.replace("table-secret", "3"), /Scan/);
await deny(order.replace('"price":4', '"price":5'), /changed/);
const ticket = (await sql(order))[0];
assert.equal(Number(ticket.total), 8);
const receipt = `select token from find_receipt('60000000-0000-4000-8000-000000000001','${bid}','table-secret')`;
assert.equal(await val(receipt), ticket.tracking_token);
assert.equal((await sql(receipt.replace("table-secret", "wrong"))).length, 0);
assert.deepEqual((await sql(order))[0], ticket);
await deny(order.replace('"qty":2', '"qty":3'), /earlier/);
await as(staff);
await sql(
  `update orders set status='preparing' where id='${ticket.order_id}';update orders set payment_status='paid' where id='${ticket.order_id}'`,
);
const refund = `select record_refund('${ticket.order_id}','Returned meal')`;
await deny(refund, /unavailable/);
await as(owner);
await deny(`update restaurants set currency='EUR' where id='${rid}'`, /locked/);
await sql(refund);
await deny(refund, /duplicate/);
const day = await val(`select till_day('${bid}',null)`);
assert.equal(day.entries.length, 2);
assert.equal(
  day.entries.reduce((n, e) => n + e.amount, 0),
  0,
);
await sql(`select remove_staff(member_id) from team_list('${rid}')`);
await as(staff);
assert.equal(await val("select count(*)::int from orders"), 0);
await as(other);
assert.equal(await val(`select till_day('${bid}',null)`), null);
await as(owner);
assert.equal(await val(`select count(*)::int from menus where branch_id='${bid}'`), 1);
await deny(
  `insert into branches(restaurant_id,name,slug)values('${rid}','North','north')`,
  /Business/,
);
await deny(`update restaurants set slug='new-slug' where id='${rid}'`, /permission/);
const upgrade = `insert into upgrade_requests(restaurant_id,plan,contact)values('${rid}','business','1234567')`;
await sql(upgrade);
await deny(upgrade, /duplicate/);
await sql(`select withdraw_upgrade('${rid}')`);
await sql(upgrade);
const help = await val(
  `insert into help_requests(restaurant_id,subject,body) values('${rid}','Billing','Need receipt') returning id`,
);
await as(other);
assert.equal(await val("select count(*)::int from help_requests"), 0);
await deny(`update help_requests set reply='Done' where id='${help}'`, /permission/);
await as("admin");
await sql(`update help_requests set reply='Reconciled' where id='${help}'`);
await sql(
  `select apply_subscription('${rid}','business','invoice-002',now()+interval '1 month',49)`,
);
await as(owner);
assert.equal(await val("select reply from help_requests"), "Reconciled");
assert.equal(await val("select count(*)::int from upgrade_requests where status='done'"), 1);
await sql(`insert into branches(restaurant_id,name,slug)values('${rid}','North','north')`);
await sql(
  `insert into menu_schedules(menu_id,weekdays,start_time,end_time) select id,'{}','01:00','02:00' from menus where branch_id='${bid}'`,
);
const second = order.replace("60000000", "70000000");
await as(null);
await deny(second, /Dish changed/);
await deny(
  second.replace('"addon_ids":[]', '"addon_ids":["unlisted"]'),
  /Dish changed/,
);
await as(owner);
await sql(
  `delete from menu_schedules where menu_id in (select id from menus where branch_id='${bid}')`,
);
await as(null);
await deny(second.replace('"addon_ids":[]', '"addon_ids":["unlisted"]'), /Extras changed/);
const next = (await sql(second))[0];
await as(owner);
await deny(`update orders set status='cancelled' where id='${next.order_id}'`, /reason/);
await sql(
  `update orders set status='cancelled',cancel_reason='Wrong table' where id='${next.order_id}'`,
);
await as("admin");
await sql(`insert into orders(branch_id,total) select '${bid}',2 from generate_series(1,1100)`);
await as(owner);
const summary = await val(`select overview_totals('${bid}',now()-interval '1 day')`);
assert.equal(summary.orders, 1101);
assert.equal(summary.revenue, 2208);
assert.equal(summary.byStatus.cancelled, 1);
await as("admin");
await sql(`select apply_subscription('${rid}','free','cancel-003',null,0)`);
await as(null);
await deny(order.replace("60000000", "80000000"), /unavailable/);
assert.deepEqual((await sql(order))[0], ticket);
await as("admin");
const backup = await db.dumpDataDir();
const restored = new PGlite({ loadDataDir: backup });
assert.equal(
  (await restored.query(`select count(*)::int as n from orders where branch_id='${bid}'`)).rows[0]
    .n,
  1102,
);
assert.equal(
  (await restored.query(`select count(*)::int as n from till_events where branch_id='${bid}'`))
    .rows[0].n,
  3,
);
await restored.close();
console.log("Pilot transactions, 1,102-ticket totals and local backup restore passed");
await db.close();
