-- =====================================================================
-- Mökki Cafe: update v3 (drink options for ONLINE orders)
-- Safe to run on your CURRENT Supabase project: it only ADDS two tables
-- and one new function (place_order_v2). It does not touch your existing
-- tables, orders, menu or the original place_order function.
-- Run once: Supabase > SQL Editor > New query > paste all > Run.
-- Until you run this, the website simply shows no drink options.
-- =====================================================================

create table if not exists public.modifier_groups (
  id text primary key,
  name text not null,
  multi boolean not null default false,
  cats text[] not null,
  sort int not null default 0
);
create table if not exists public.modifier_options (
  group_id text not null references public.modifier_groups(id) on delete cascade,
  id text not null,
  name text not null,
  price numeric not null default 0,
  is_default boolean not null default false,
  available boolean not null default true,
  sort int not null default 0,
  primary key (group_id, id)
);

alter table public.modifier_groups enable row level security;
alter table public.modifier_options enable row level security;

drop policy if exists mg_read on public.modifier_groups;
create policy mg_read on public.modifier_groups for select to anon, authenticated using (true);
drop policy if exists mg_staff on public.modifier_groups;
create policy mg_staff on public.modifier_groups for all to authenticated
  using (public.am_i_staff()) with check (public.am_i_staff());
drop policy if exists mo_read on public.modifier_options;
create policy mo_read on public.modifier_options for select to anon, authenticated using (true);
drop policy if exists mo_staff on public.modifier_options;
create policy mo_staff on public.modifier_options for all to authenticated
  using (public.am_i_staff()) with check (public.am_i_staff());

grant select on public.modifier_groups, public.modifier_options to anon, authenticated;
grant insert, update, delete on public.modifier_groups, public.modifier_options to authenticated;

-- starter options (change prices any time in Table Editor > modifier_options)
insert into public.modifier_groups (id,name,multi,cats,sort) values
('milk','Milk',false,array['Iced Series','Hot Series','Latte','Cold Brew'],1),
('shots','Espresso',false,array['Iced Series','Hot Series','Cold Brew'],2),
('sugar','Sugar',false,array['Iced Series','Hot Series','Latte','Milk Tea','Fruit Tea & Soda','Frappe','Cold Brew'],3),
('ice','Ice',false,array['Iced Series','Latte','Milk Tea','Fruit Tea & Soda','Cold Brew'],4),
('addons','Add-ons',true,array['Iced Series','Hot Series','Latte','Milk Tea','Fruit Tea & Soda','Frappe','Cold Brew'],5)
on conflict (id) do nothing;

insert into public.modifier_options (group_id,id,name,price,is_default,sort) values
('milk','whole','Whole milk',0,true,1),
('milk','oat','Oat milk',30,false,2),
('milk','almond','Almond milk',40,false,3),
('shots','1','1 shot',0,true,1),
('shots','2','2 shots',50,false,2),
('shots','3','Extra shot (3)',100,false,3),
('sugar','0','0%',0,false,1),
('sugar','25','25%',0,false,2),
('sugar','50','50%',0,false,3),
('sugar','75','75%',0,false,4),
('sugar','100','100%',0,true,5),
('ice','reg','Regular ice',0,true,1),
('ice','less','Less ice',0,false,2),
('ice','none','No ice',0,false,3),
('addons','vanilla','Vanilla syrup',20,false,1),
('addons','caramel','Caramel syrup',20,false,2),
('addons','hazelnut','Hazelnut syrup',20,false,3),
('addons','boba','Boba',20,false,4),
('addons','cloud','Sea salt cream cloud',25,false,5)
on conflict (group_id,id) do nothing;

-- ---------- new ordering function that understands drink options ----------
create or replace function public.place_order_v2(
  p_name text, p_mobile text, p_instructions text, p_type text, p_seats int,
  p_arrival text, p_items jsonb, p_method text)
returns table(order_ref text, order_total numeric)
language plpgsql security definer set search_path = public as $$
declare
  sj jsonb;
  it jsonb; m public.menu_items%rowtype;
  g public.modifier_groups%rowtype; o public.modifier_options%rowtype;
  v_key text; v_idx int; v_qty int; v_price numeric; v_size text; v_extra numeric;
  v_sel jsonb; v_ids text[]; v_id text; v_labels text[];
  v_lines jsonb := '[]'::jsonb; v_total numeric := 0;
  v_ref text; v_status text; v_name text; v_mobile text;
  v_unpaid int; v_missed int; v_max numeric; v_block int; v_win int;
begin
  select to_jsonb(s) into sj from public.settings s where s.id = 1;
  if sj is null then raise exception 'STORE_CLOSED'; end if;
  if not (coalesce((sj->>'store_open')::boolean, true)
          or ((sj->>'store_reopen_at') is not null and now() >= (sj->>'store_reopen_at')::timestamptz)) then
    raise exception 'STORE_CLOSED';
  end if;

  v_name := trim(coalesce(p_name, ''));
  v_mobile := trim(coalesce(p_mobile, ''));
  if length(v_name) < 2 or length(v_name) > 80 then raise exception 'BAD_NAME'; end if;
  if v_mobile !~ '^09[0-9]{9}$' then raise exception 'BAD_MOBILE'; end if;

  if p_type not in ('pickup','dine_in') then raise exception 'BAD_ITEMS'; end if;
  if p_type = 'dine_in' then
    if not (coalesce((sj->>'dine_in_available')::boolean, true)
            or ((sj->>'dine_in_reopen_at') is not null and now() >= (sj->>'dine_in_reopen_at')::timestamptz)) then
      raise exception 'DINE_IN_UNAVAILABLE';
    end if;
    if p_seats is null or p_seats < 1 or p_seats > 20 then raise exception 'BAD_ITEMS'; end if;
  end if;

  if p_method not in ('gcash','maya','cash') then raise exception 'BAD_METHOD'; end if;
  if p_method = 'gcash' and not coalesce((sj->>'pay_gcash')::boolean, true) then raise exception 'BAD_METHOD'; end if;
  if p_method = 'maya' and not coalesce((sj->>'pay_maya')::boolean, false) then raise exception 'BAD_METHOD'; end if;
  if p_method = 'cash' and not coalesce((sj->>'pay_cash')::boolean, true) then raise exception 'BAD_METHOD'; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 60 then
    raise exception 'BAD_ITEMS';
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    v_key := it->>'k';
    v_idx := coalesce((it->>'s')::int, 0);
    v_qty := coalesce((it->>'q')::int, 0);
    if v_qty < 1 or v_qty > 20 then raise exception 'BAD_QTY'; end if;
    select * into m from public.menu_items where key = v_key;
    if not found or m.status <> 'on' then raise exception 'ITEM_UNAVAILABLE'; end if;
    if v_idx < 0 or v_idx >= coalesce(array_length(m.prices, 1), 0) then raise exception 'BAD_SIZE'; end if;
    v_price := m.prices[v_idx + 1];
    v_size := null;
    if array_length(m.prices, 1) > 1 then
      v_size := coalesce(nullif(m.labels[v_idx + 1], ''), case v_idx when 0 then '16oz' else '22oz' end);
    end if;

    -- drink options: only groups that apply to this item's category are allowed
    v_extra := 0; v_labels := '{}';
    v_sel := coalesce(it->'o', '{}'::jsonb);
    if jsonb_typeof(v_sel) <> 'object' then raise exception 'BAD_OPTION'; end if;
    if exists (select 1 from jsonb_object_keys(v_sel) k
               where not exists (select 1 from public.modifier_groups mg
                                 where mg.id = k and m.category = any(mg.cats))) then
      raise exception 'BAD_OPTION';
    end if;
    for g in select * from public.modifier_groups mg where m.category = any(mg.cats) order by mg.sort loop
      v_ids := '{}';
      if v_sel ? g.id then
        if jsonb_typeof(v_sel->g.id) <> 'array' then raise exception 'BAD_OPTION'; end if;
        select coalesce(array_agg(q.x order by q.n), '{}') into v_ids
          from (select t.x, min(t.n) as n from jsonb_array_elements_text(v_sel->g.id) with ordinality as t(x, n) group by t.x) q;
      end if;
      if not g.multi then
        if array_length(v_ids, 1) > 1 then raise exception 'BAD_OPTION'; end if;
        if coalesce(array_length(v_ids, 1), 0) = 0 then
          select id into v_id from public.modifier_options
            where group_id = g.id and is_default and available limit 1;
          if v_id is not null then v_ids := array[v_id]; end if;
        end if;
      end if;
      foreach v_id in array v_ids loop
        select * into o from public.modifier_options where group_id = g.id and id = v_id and available;
        if not found then raise exception 'BAD_OPTION'; end if;
        v_extra := v_extra + o.price;
        if g.multi then v_labels := v_labels || ('+' || o.name);
        elsif not o.is_default then
          v_labels := v_labels || (case when g.id = 'sugar' then o.name || ' sugar' else o.name end);
        end if;
      end loop;
    end loop;

    v_price := v_price + v_extra;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'name', m.name, 'size', v_size, 'qty', v_qty, 'price', v_price, 'opts', to_jsonb(v_labels)));
    v_total := v_total + v_price * v_qty;
  end loop;

  if p_method = 'cash' then
    if to_regprocedure('public.expire_counter_orders()') is not null then
      execute 'select public.expire_counter_orders()';
    end if;
    v_max := nullif(sj->>'counter_max_total', '')::numeric;
    v_block := coalesce(nullif(sj->>'counter_block_after', '')::int, 0);
    if v_max is not null and v_total > v_max then raise exception 'COUNTER_LIMIT'; end if;
    select count(*) into v_unpaid from public.orders where mobile = v_mobile and status = 'pay_at_counter';
    if v_unpaid > 0 then raise exception 'COUNTER_UNPAID'; end if;
    if v_block > 0 then
      select count(*) into v_missed from public.orders
        where mobile = v_mobile and expired_at is not null and created_at > now() - interval '24 hours';
      if v_missed >= v_block then raise exception 'COUNTER_BLOCKED'; end if;
    end if;
    v_status := 'pay_at_counter';
  else
    v_status := 'awaiting_payment';
  end if;

  loop
    v_ref := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.orders where ref = v_ref);
  end loop;

  insert into public.orders (ref, customer_name, mobile, instructions, order_type, seats,
                             arrival, items, total, payment_method, status)
  values (v_ref, v_name, v_mobile, left(coalesce(p_instructions, ''), 300), p_type,
          case when p_type = 'dine_in' then p_seats end, left(coalesce(p_arrival, ''), 40),
          v_lines, v_total, p_method, v_status);

  return query select v_ref, v_total;
end $$;

revoke all on function public.place_order_v2(text,text,text,text,int,text,jsonb,text) from public;
grant execute on function public.place_order_v2(text,text,text,text,int,text,jsonb,text) to anon, authenticated;
