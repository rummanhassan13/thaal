-- Isolated integration fixture for Lovable review. Never run against the live project.
begin;
-- Atomic setup. Retry after a lost reply returns the original workspace.
create function public.start_restaurant(p_name text,p_slug text,p_currency text,p_branch text,p_zone text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid; bid uuid;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select restaurant_id into rid from restaurant_members where user_id=auth.uid() order by created_at limit 1;
 if found then return rid; end if;
 if length(trim(p_name)) not between 1 and 120 or length(trim(p_branch)) not between 1 and 120
 or p_currency !~ '^[A-Z]{3}$' or not exists(select from pg_timezone_names where name=p_zone)
 then raise exception 'Check your restaurant details'; end if;
 insert into restaurants(owner_id,name,slug,currency) values(auth.uid(),trim(p_name),p_slug,p_currency) returning id into rid;
 insert into branches(restaurant_id,name,slug,timezone) values(rid,trim(p_branch),'main',p_zone) returning id into bid;
 insert into themes(restaurant_id) values(rid);
 return rid;
end $$;
revoke insert on restaurants from authenticated;
revoke insert,update,delete on restaurant_members from authenticated;
alter policy "members update restaurant" on restaurants using(is_restaurant_owner(id)) with check(is_restaurant_owner(id));
alter policy "members read requests" on upgrade_requests using(is_restaurant_owner(restaurant_id));
alter policy "members delete reviews" on reviews using(is_restaurant_owner(restaurant_of_dish(dish_id)));
create unique index one_open_upgrade on upgrade_requests(restaurant_id) where status='pending';
create or replace function can_write_media(_path text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from restaurant_members where restaurant_id::text=split_part(_path,'/',1) and user_id=auth.uid() and role='owner')
$$;
do $$
declare p record;
begin
 for p in select * from pg_policies where schemaname='public' and policyname='members all'
 and tablename in ('branches','themes','menus','menu_schedules','categories','dishes','dish_addons','tables')
 loop
 execute format('create policy member_read on %I for select to authenticated using (%s)',p.tablename,p.qual);
 execute format('alter policy "members all" on %I using (%s) with check (%s)',p.tablename,replace(p.qual,'is_restaurant_member','is_restaurant_owner'),replace(p.with_check,'is_restaurant_member','is_restaurant_owner'));
 end loop;
end $$;
-- Printed addresses stay attached to their restaurant.
revoke update on restaurants from authenticated;
grant update(name,description,currency,logo_url,cover_url,published) on restaurants to authenticated;
create table staff_invites(
 id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references restaurants on delete cascade,
 email text not null check(email=lower(trim(email)) and length(email) between 3 and 254),
 expires_at timestamptz not null default now()+interval '48 hours',unique(restaurant_id,email));
alter table staff_invites enable row level security;
revoke all on staff_invites from public,anon,authenticated;
grant select,insert(restaurant_id,email),delete on staff_invites to authenticated;
create policy manage on staff_invites for all to authenticated using(is_restaurant_owner(restaurant_id)) with check(is_restaurant_owner(restaurant_id));
create function accept_staff(p_code uuid) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare rid uuid;
begin
 delete from staff_invites where id=p_code and expires_at>now() and email=(select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null) returning restaurant_id into rid;
 if not found then raise exception 'Check your verified email and invite code'; end if;
 insert into restaurant_members(restaurant_id,user_id) values(rid,auth.uid()) on conflict do nothing;
 return rid;
end $$;
create function team_list(p_id uuid) returns table(member_id uuid,email text) language sql stable security definer set search_path=public,pg_temp as $$
 select m.id,u.email::text from restaurant_members m join auth.users u on u.id=m.user_id
 where m.restaurant_id=p_id and m.role='staff' and is_restaurant_owner(p_id)
$$;
create function remove_staff(p_member uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 delete from staff_invites i using restaurant_members m,auth.users u where m.id=p_member and m.role='staff' and is_restaurant_owner(m.restaurant_id) and m.user_id=u.id and i.restaurant_id=m.restaurant_id and i.email=lower(u.email);
 delete from restaurant_members where id=p_member and role='staff' and is_restaurant_owner(restaurant_id);
 if not found then raise exception 'Staff member unavailable'; end if;
end $$;
-- A request key identifies one basket. Only the RPC can read its receipt.
create table checkout_keys(id uuid primary key, payload jsonb not null, ticket uuid unique references orders on delete cascade);
alter table checkout_keys enable row level security;
revoke all on checkout_keys from public,anon,authenticated;
revoke execute on function place_order(uuid,text,jsonb,payment_method,text) from public,anon,authenticated;
create function checkout(p_key uuid,p_branch uuid,p_table text,p_items jsonb,p_note text,p_currency text)
returns table(order_id uuid,tracking_token uuid,total numeric) language plpgsql security definer set search_path=public,pg_temp as $$
declare
 basket jsonb:=jsonb_build_array(p_branch,p_table,p_items,p_note,p_currency);
 receipt checkout_keys%rowtype; b branches%rowtype; r restaurants%rowtype;
 local_now timestamp; dow int; hr jsonb; active_id uuid; line jsonb; dish dishes%rowtype; result record; t tables%rowtype;
begin
 if p_key is null or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 or pg_column_size(basket)>65536 then raise exception 'Check your basket'; end if;
 insert into checkout_keys(id,payload) values(p_key,basket) on conflict do nothing;
 select * into receipt from checkout_keys where id=p_key for update;
 if receipt.payload<>basket then raise exception 'Check the earlier order with staff'; end if;
 if receipt.ticket is not null then
 return query select o.id,o.tracking_token,o.total from orders o where o.id=receipt.ticket; return;
 end if;
 select * into strict b from branches where id=p_branch for share;
 select * into r from restaurants where id=b.restaurant_id and published and plan in ('pro','business') for share;
 if not found or r.currency is distinct from p_currency or (r.plan='pro' and b.id<>(select id from branches where restaurant_id=r.id order by sort,created_at,id limit 1)) then raise exception 'Ordering unavailable. Refresh the menu.'; end if;
 select * into t from tables where branch_id=b.id and qr_code_token=p_table for share;
 if not found then raise exception 'Scan your table code again'; end if;
 local_now:=now() at time zone b.timezone;
 dow:=extract(dow from local_now);
 hr:=b.opening_hours->(array['sun','mon','tue','wed','thu','fri','sat'])[dow+1];
 if not coalesce(local_now::time >= (hr->>'open')::time and local_now::time < (hr->>'close')::time,false) then raise exception 'The kitchen is closed'; end if;
 select m.id into active_id from menus m left join menu_schedules s on s.menu_id=m.id
 where m.branch_id=b.id and m.active and (s.id is null or
 (s.start_time<s.end_time and dow=any(s.weekdays) and local_now::time>=s.start_time and local_now::time<s.end_time) or
 (s.start_time>s.end_time and ((dow=any(s.weekdays) and local_now::time>=s.start_time) or ((dow+6)%7=any(s.weekdays) and local_now::time<s.end_time))))
 order by s.id is null,m.sort,m.created_at,m.id limit 1 for share of m;
 for line in select * from jsonb_array_elements(p_items) loop
 select d.* into dish from dishes d join categories c on c.id=d.category_id
 where d.id=(line->>'dish_id')::uuid and c.menu_id=active_id and not d.is_sold_out for share;
 if not found or dish.price is distinct from (line->>'price')::numeric or length(line->>'note')>200 or jsonb_typeof(line->'addon_ids') is distinct from 'array' then raise exception 'Dish changed. Refresh and check your basket.'; end if;
 perform 1 from dish_addons where dish_id=dish.id for share;
 if (select count(*) from dish_addons a where a.dish_id=dish.id and (line->'addon_ids') ? a.id::text and a.price=(line->'prices'->>a.id::text)::numeric)<>jsonb_array_length(line->'addon_ids') then raise exception 'Extras changed. Refresh and check your basket.'; end if;
 end loop;
 select * into result from place_order(b.id,p_table,p_items,'counter',p_note);
 if not exists(select from orders where id=result.order_id and table_id=t.id) then raise exception 'Please ask staff to check this code';end if;
 update checkout_keys set ticket=result.order_id where id=p_key;
 return query select result.order_id,result.tracking_token,result.total;
end $$;
revoke insert,delete,update on orders,order_items,service_requests from authenticated,anon;
grant update(status,payment_status) on orders to authenticated;
grant update(status) on service_requests to authenticated;
create or replace function get_table_label(p_branch_id uuid,p_table text) returns text language sql stable security definer set search_path=public,pg_temp as $$
 select t.label from tables t where t.branch_id=p_branch_id and t.qr_code_token=p_table and is_restaurant_published(restaurant_of_branch(p_branch_id))
$$;
CREATE OR REPLACE FUNCTION public.request_service(p_branch_id uuid, p_table text, p_type public.service_type)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_table uuid; v_now timestamptz := now();
BEGIN
  IF NOT public.is_restaurant_published(public.restaurant_of_branch(p_branch_id)) THEN RAISE EXCEPTION 'Menu not found'; END IF;
  SELECT t.id INTO v_table FROM tables t WHERE t.branch_id = p_branch_id AND t.qr_code_token = p_table LIMIT 1 FOR UPDATE;
  IF v_table IS NULL THEN RAISE EXCEPTION 'Unknown table'; END IF;
  IF EXISTS (SELECT 1 FROM service_requests s WHERE s.table_id = v_table AND s.type = p_type AND s.created_at > v_now - interval '60 seconds') THEN
    RAISE EXCEPTION 'Already on its way';
  END IF;
  INSERT INTO service_requests (branch_id, table_id, type) VALUES (p_branch_id, v_table, p_type);
  RETURN v_now;
END $$;
-- Append-only settlement events, scoped to branch and local business date.
create table till_events(
 id uuid primary key default gen_random_uuid(),branch_id uuid not null references branches,
 ticket uuid not null references orders, kind text not null check(kind in ('paid','refund','cancelled')),
 amount numeric(10,2) not null, currency text not null, reason text, actor uuid not null,
 recorded_at timestamptz not null default now(),unique(ticket,kind));
create index till_by_branch on till_events(branch_id,recorded_at);
alter table till_events enable row level security;
revoke all on till_events from public,anon,authenticated;
grant select on till_events to authenticated;
create policy receipts on till_events for select to authenticated using(is_restaurant_owner(restaurant_of_branch(branch_id)));
alter table orders add column cancel_reason text;
grant update(cancel_reason) on orders to authenticated;
create function audit_ticket() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare c text;
begin
 if new.payment_status<>old.payment_status then
 if old.payment_status='paid' or old.status='cancelled' or old.payment_method<>'counter' or new.status<>old.status then raise exception 'Invalid settlement';end if;
 select currency into c from restaurants where id=restaurant_of_branch(old.branch_id);
 insert into till_events(branch_id,ticket,kind,amount,currency,actor) values(old.branch_id,old.id,'paid',old.total,c,auth.uid());
 end if;
 if new.status='cancelled' and old.status in ('new','preparing') then
 if old.payment_status='paid' or not is_restaurant_owner(restaurant_of_branch(old.branch_id)) or coalesce(length(trim(new.cancel_reason)),0) not between 3 and 200 then raise exception 'An owner must give a reason for an unpaid cancellation';end if;
 insert into till_events(branch_id,ticket,kind,amount,currency,actor,reason)
 select old.branch_id,old.id,'cancelled',0,currency,auth.uid(),new.cancel_reason from restaurants where id=restaurant_of_branch(old.branch_id);
 elsif new.cancel_reason is distinct from old.cancel_reason or (new.status<>old.status and not ((old.status='new' and new.status='preparing') or (old.status='preparing' and new.status='served'))) then raise exception 'Invalid status change';end if;
 return new;
end $$;
create trigger audit_ticket before update of status,payment_status,cancel_reason on orders for each row execute function audit_ticket();
create function record_refund(p_ticket uuid,p_reason text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(length(trim(p_reason)),0) not between 3 and 200 then raise exception 'Add a reason';end if;
 insert into till_events(branch_id,ticket,kind,amount,currency,actor,reason)
 select branch_id,ticket,'refund',-amount,currency,auth.uid(),p_reason from till_events
 where ticket=p_ticket and kind='paid' and is_restaurant_owner(restaurant_of_branch(branch_id));
 if not found then raise exception 'Receipt unavailable';end if;
end $$;
create function till_day(p_branch uuid,p_day date) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('day',d.day,'unpaid',(select count(*) from orders where branch_id=b.id and status<>'cancelled' and payment_status='unpaid'),
 'entries',coalesce((select jsonb_agg(jsonb_build_object('ticket',e.ticket,'kind',e.kind,'amount',e.amount,'currency',e.currency,'reason',e.reason,'at',e.recorded_at,'refunded',exists(select from till_events f where f.ticket=e.ticket and f.kind='refund')) order by recorded_at desc)
 from till_events e where e.branch_id=b.id and recorded_at>=d.day::timestamp at time zone b.timezone and recorded_at<(d.day+1)::timestamp at time zone b.timezone),'[]'))
 from branches b cross join lateral(select coalesce(p_day,(now() at time zone b.timezone)::date) as day)d where b.id=p_branch and is_restaurant_owner(b.restaurant_id)
$$;
-- Manual subscriptions. Operator verifies the external receipt before activation.
create table billing_log(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references restaurants,
 reference text unique not null check(length(trim(reference)) between 3 and 100),plan plan_tier not null,
 amount_gbp numeric(10,2) not null, recorded_at timestamptz not null default now(),paid_until timestamptz);
alter table billing_log enable row level security;
revoke all on billing_log from public,anon,authenticated;
grant select on billing_log to authenticated,service_role;
create policy billing_owner on billing_log for select to authenticated using(is_restaurant_owner(restaurant_id));
create function apply_subscription(p_id uuid,p_plan plan_tier,p_reference text,p_until timestamptz,p_amount numeric) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform 1 from restaurants where id=p_id for update;
 if not found or p_amount is distinct from (case p_plan when 'pro' then 19 when 'business' then 49 else 0 end)
 or (p_plan='free' and p_until is not null) or (p_plan<>'free' and (p_until is null or p_until<=now())) then raise exception 'Check plan, receipt and period';end if;
 insert into billing_log(restaurant_id,plan,reference,paid_until,amount_gbp) values(p_id,p_plan,trim(p_reference),p_until,p_amount);
 update restaurants set plan=p_plan,plan_status=case when p_plan='free' then 'cancelled' else 'active' end where id=p_id;
 update upgrade_requests set status=case when plan=p_plan then 'done' else 'declined' end where restaurant_id=p_id and status='pending';
end $$;
revoke all on function apply_subscription(uuid,plan_tier,text,timestamptz,numeric) from public,anon,authenticated;
grant execute on function apply_subscription(uuid,plan_tier,text,timestamptz,numeric) to service_role;
create table help_requests(id uuid primary key default gen_random_uuid(),restaurant_id uuid not null references restaurants,
 user_id uuid not null default auth.uid(),subject text not null check(subject in ('Help','Billing','Cancel plan','Delete data')),
 body text not null check(length(trim(body)) between 5 and 1500),reply text,created_at timestamptz not null default now());
alter table help_requests enable row level security;
revoke all on help_requests from public,anon,authenticated;
grant select,insert(restaurant_id,subject,body) on help_requests to authenticated;
grant select,update(reply) on help_requests to service_role;
create policy help_owner on help_requests for all to authenticated using(is_restaurant_owner(restaurant_id)) with check(is_restaurant_owner(restaurant_id) and user_id=auth.uid());
create function withdraw_upgrade(p_id uuid) returns void language sql security definer set search_path=public,pg_temp as $$
 update upgrade_requests set status='declined' where restaurant_id=p_id and status='pending' and is_restaurant_owner(p_id)
$$;
create function overview_totals(p_branch uuid,p_from timestamptz) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('orders',count(*) filter(where status<>'cancelled'),'revenue',coalesce(sum(total) filter(where status<>'cancelled'),0),
 'byStatus',jsonb_build_object('new',count(*) filter(where status='new'),'preparing',count(*) filter(where status='preparing'),'served',count(*) filter(where status='served'),'cancelled',count(*) filter(where status='cancelled')),
 'tables',(select count(*) from tables where branch_id=p_branch),
 'waiter',(select count(*) from service_requests where branch_id=p_branch and status='open' and type='waiter'),
 'bill',(select count(*) from service_requests where branch_id=p_branch and status='open' and type='bill'))
 from orders where branch_id=p_branch and created_at>=p_from having is_restaurant_owner(restaurant_of_branch(p_branch))
$$;
create function branch_starter() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare tier plan_tier;
begin
 select plan into tier from restaurants where id=new.restaurant_id for update;
 if tier<>'business' and exists(select from branches where restaurant_id=new.restaurant_id and id<>new.id) then raise exception 'Business required for additional branches';end if;
 insert into menus(branch_id,name) values(new.id,'All day');
 return new;
end $$;
create trigger branch_starter after insert on branches for each row execute function branch_starter();
alter policy "members mark reviews read" on reviews using(is_restaurant_owner(restaurant_of_dish(dish_id))) with check(is_restaurant_owner(restaurant_of_dish(dish_id)));
revoke update on reviews from authenticated;
grant update(read_at) on reviews to authenticated;
revoke delete on restaurants from authenticated;
create index order_dates on orders(branch_id,created_at);
create index open_tickets on orders(branch_id,id) where status in ('new','preparing') or (status='served' and payment_status='unpaid');
CREATE OR REPLACE FUNCTION public.get_branch_analytics(p_branch_id uuid, p_from timestamptz, p_to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tz text; hourly boolean; res jsonb;
BEGIN
  IF NOT EXISTS(select from restaurants where id=public.restaurant_of_branch(p_branch_id) and public.is_restaurant_owner(id) and plan in ('pro','business')) THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  SELECT timezone INTO tz FROM branches WHERE id = p_branch_id;
  hourly := (p_to - p_from) <= interval '1 day 1 hour';

  WITH o AS (
    SELECT * FROM orders WHERE branch_id = p_branch_id AND status <> 'cancelled' AND created_at >= p_from AND created_at < p_to
  ), e AS (
    SELECT * FROM menu_events WHERE branch_id = p_branch_id AND created_at >= p_from AND created_at < p_to
  ), buckets AS (
    SELECT b FROM generate_series(
      date_trunc(CASE WHEN hourly THEN 'hour' ELSE 'day' END, p_from AT TIME ZONE tz),
      date_trunc(CASE WHEN hourly THEN 'hour' ELSE 'day' END, (p_to - interval '1 second') AT TIME ZONE tz),
      CASE WHEN hourly THEN interval '1 hour' ELSE interval '1 day' END) b
  ), series AS (
    SELECT jsonb_agg(jsonb_build_object(
      'bucket', to_char(bk.b, 'YYYY-MM-DD"T"HH24:MI'),
      'scans', (SELECT count(*) FROM e WHERE e.type = 'scan' AND date_trunc(CASE WHEN hourly THEN 'hour' ELSE 'day' END, e.created_at AT TIME ZONE tz) = bk.b),
      'orders', (SELECT count(*) FROM o WHERE date_trunc(CASE WHEN hourly THEN 'hour' ELSE 'day' END, o.created_at AT TIME ZONE tz) = bk.b),
      'revenue', (SELECT coalesce(sum(total),0) FROM o WHERE date_trunc(CASE WHEN hourly THEN 'hour' ELSE 'day' END, o.created_at AT TIME ZONE tz) = bk.b)
    ) ORDER BY bk.b) s FROM buckets bk
  ), heat AS (
    SELECT coalesce(jsonb_agg(jsonb_build_object('dow', dow, 'hour', hr, 'orders', oc, 'scans', sc)), '[]') h FROM (
      SELECT dow, hr, sum(oc) oc, sum(sc) sc FROM (
        SELECT extract(isodow FROM created_at AT TIME ZONE tz)::int dow, extract(hour FROM created_at AT TIME ZONE tz)::int hr, 1 oc, 0 sc FROM o
        UNION ALL
        SELECT extract(isodow FROM created_at AT TIME ZONE tz)::int, extract(hour FROM created_at AT TIME ZONE tz)::int, 0, 1 FROM e WHERE type = 'scan'
      ) x GROUP BY 1, 2
    ) y
  ), views AS (
    SELECT dish_id, count(*) v FROM e WHERE type = 'dish_view' AND dish_id IS NOT NULL GROUP BY 1
  ), ordered AS (
    SELECT oi.dish_id, sum(oi.qty) q, count(DISTINCT oi.order_id) n FROM order_items oi JOIN o ON o.id = oi.order_id WHERE oi.dish_id IS NOT NULL GROUP BY 1
  ), dishstats AS (
    SELECT d.id, d.name, d.photo_url, coalesce(v.v,0) views, coalesce(od.q,0) qty, coalesce(od.n,0) orders
    FROM dishes d JOIN categories c ON c.id = d.category_id JOIN menus m ON m.id = c.menu_id
    LEFT JOIN views v ON v.dish_id = d.id LEFT JOIN ordered od ON od.dish_id = d.id
    WHERE m.branch_id = p_branch_id AND (v.v IS NOT NULL OR od.q IS NOT NULL)
  ), rv AS (
    SELECT r.rating FROM reviews r JOIN orders oo ON oo.id = r.order_id
    WHERE oo.branch_id = p_branch_id AND r.created_at >= p_from AND r.created_at < p_to
  )
  SELECT jsonb_build_object(
    'hourly', hourly,
    'scans', (SELECT count(*) FROM e WHERE type = 'scan'),
    'orders', (SELECT count(*) FROM o),
    'revenue', (SELECT coalesce(sum(total),0) FROM o),
    'series', coalesce((SELECT s FROM series), '[]'),
    'heatmap', (SELECT h FROM heat),
    'top_viewed', coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT * FROM dishstats WHERE views > 0 ORDER BY views DESC, qty DESC LIMIT 8) t), '[]'),
    'top_ordered', coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT * FROM dishstats WHERE qty > 0 ORDER BY qty DESC, views DESC LIMIT 8) t), '[]'),
    'rating_avg', (SELECT round(avg(rating)::numeric, 2) FROM rv),
    'rating_count', (SELECT count(*) FROM rv),
    'rating_dist', (SELECT jsonb_object_agg(s, (SELECT count(*) FROM rv WHERE rating = s)) FROM generate_series(1,5) s)
  ) INTO res;
  RETURN res;
END $$;
REVOKE ALL ON FUNCTION public.get_branch_analytics(uuid, timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_branch_analytics(uuid, timestamptz, timestamptz) TO authenticated;
create function find_receipt(p_key uuid,p_branch uuid,p_table text) returns table(id uuid,token uuid)
language sql stable security definer set search_path=public,pg_temp as $$
 select o.id,o.tracking_token from checkout_keys k join orders o on o.id=k.ticket
 where k.id=p_key and o.branch_id=p_branch and k.payload->>1=p_table
$$;
create function lock_currency() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.currency<>old.currency and exists(select from branches b join orders o on o.branch_id=b.id where b.restaurant_id=old.id) then raise exception 'Currency is locked after the first order';end if;
 return new;
end $$;
create trigger lock_currency before update of currency on restaurants for each row execute function lock_currency();
alter policy "members read members" on restaurant_members using(user_id=auth.uid() or is_restaurant_owner(restaurant_id));
alter policy "members read events" on menu_events using(is_restaurant_owner(restaurant_of_branch(branch_id)));
alter policy "members read reviews" on reviews using(is_restaurant_owner(restaurant_of_dish(dish_id)));
commit;
