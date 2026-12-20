-- Manwaar loyalty card (Bake Affair uses ns 'ba'). Private tables: only the functions below touch them.
create table if not exists public.loyalty_cfg (
  ns text primary key check (ns ~ '^[a-z0-9]{1,12}$'),
  goal int not null default 8 check (goal between 2 and 30),
  reward text not null default 'Free coffee' check (char_length(reward) between 1 and 40),
  updated_at timestamptz default now()
);
create table if not exists public.loyalty (
  ns text not null references public.loyalty_cfg(ns),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  name text check (char_length(name) <= 40),
  stamps int not null default 0,
  earned int not null default 0,      -- rewards unlocked so far
  redeemed int not null default 0,    -- rewards given at the counter
  visits int not null default 0,
  spent int not null default 0,
  last_at timestamptz,
  created_at timestamptz default now(),
  primary key (ns, phone)
);
create table if not exists public.loyalty_log (
  id bigserial primary key,
  ns text not null, phone text not null,
  kind text not null,                 -- stamp | add | undo | redeem
  amount int, tbl text,
  at timestamptz default now()
);
create index if not exists loyalty_log_idx on public.loyalty_log (ns, phone, at desc);
alter table public.loyalty_cfg enable row level security;
alter table public.loyalty enable row level security;
alter table public.loyalty_log enable row level security;
revoke all on public.loyalty_cfg, public.loyalty, public.loyalty_log from anon, authenticated;

insert into public.loyalty_cfg(ns, goal, reward) values ('ba', 8, 'Free coffee') on conflict (ns) do nothing;

create or replace function public.loyalty_json(r public.loyalty, c public.loyalty_cfg) returns json
language sql stable set search_path = public as $$
  select json_build_object('stamps', coalesce(r.stamps,0), 'goal', c.goal, 'reward', c.reward,
    'ready', coalesce(r.stamps,0) >= c.goal, 'earned', coalesce(r.earned,0), 'redeemed', coalesce(r.redeemed,0),
    'visits', coalesce(r.visits,0), 'member', r.phone is not null)
$$;

-- guest paid and left a number: one stamp (flood guard: 1 per 30 min, 4 per day)
create or replace function public.loyalty_stamp(p_ns text, p_phone text, p_name text, p_amount int, p_tbl text)
returns json language plpgsql security definer set search_path = public as $$
declare c loyalty_cfg; r loyalty; ph text := right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10);
        amt int := greatest(0, least(coalesce(p_amount,0), 1000000)); nm text := left(nullif(trim(p_name),''),40);
begin
  select * into c from loyalty_cfg where ns = p_ns; if not found then return null; end if;
  if ph !~ '^[6-9][0-9]{9}$' or amt < 1 then return null; end if;
  insert into loyalty(ns, phone, name) values (c.ns, ph, nm) on conflict (ns, phone) do nothing;
  select * into r from loyalty where ns = c.ns and phone = ph for update;
  if nm is not null and r.name is null then update loyalty set name = nm where ns = c.ns and phone = ph; end if;
  if r.last_at > now() - interval '30 minutes'
     or (select count(*) from loyalty_log where ns = c.ns and phone = ph and kind = 'stamp' and at > now() - interval '1 day') >= 4
     or r.stamps >= c.goal then
    return json_build_object('added', false) :: jsonb || loyalty_json(r, c)::jsonb;
  end if;
  update loyalty set stamps = stamps + 1, visits = visits + 1, spent = spent + amt, last_at = now(),
         earned = earned + case when stamps + 1 = c.goal then 1 else 0 end
   where ns = c.ns and phone = ph returning * into r;
  insert into loyalty_log(ns, phone, kind, amount, tbl) values (c.ns, ph, 'stamp', amt, left(p_tbl,10));
  return json_build_object('added', true)::jsonb || loyalty_json(r, c)::jsonb;
end $$;

-- guest opens their card by number (only counts are shown, never the name)
create or replace function public.loyalty_card(p_ns text, p_phone text)
returns json language plpgsql security definer set search_path = public as $$
declare c loyalty_cfg; r loyalty; ph text := right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10);
begin
  perform pg_sleep(0.2);
  select * into c from loyalty_cfg where ns = p_ns; if not found then return null; end if;
  select * into r from loyalty where ns = c.ns and phone = ph;
  return loyalty_json(r, c);
end $$;

-- public settings (goal + reward) for the card page and pay sheet
create or replace function public.loyalty_rules(p_ns text)
returns json language sql security definer set search_path = public as $$
  select json_build_object('goal', goal, 'reward', reward) from loyalty_cfg where ns = p_ns
$$;

-- counter (needs the owner PIN): list members
create or replace function public.loyalty_list(p_pin text, p_ns text)
returns setof public.loyalty language plpgsql security definer set search_path = public as $$
begin
  if not public.check_pin(p_pin) then return; end if;
  return query select * from loyalty where ns = p_ns order by (stamps >= (select goal from loyalty_cfg where ns = p_ns)) desc, last_at desc nulls last limit 5000;
end $$;

-- counter: +1 / -1 stamp by hand, or give the reward
create or replace function public.loyalty_staff(p_pin text, p_ns text, p_phone text, p_action text, p_name text default null)
returns json language plpgsql security definer set search_path = public as $$
declare c loyalty_cfg; r loyalty; ph text := right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10);
begin
  if not public.check_pin(p_pin) then return json_build_object('error','pin'); end if;
  select * into c from loyalty_cfg where ns = p_ns; if not found then return null; end if;
  if ph !~ '^[6-9][0-9]{9}$' then return json_build_object('error','phone'); end if;
  insert into loyalty(ns, phone, name) values (c.ns, ph, left(nullif(trim(p_name),''),40)) on conflict (ns, phone) do nothing;
  select * into r from loyalty where ns = c.ns and phone = ph for update;
  if p_action = 'add' and r.stamps < c.goal then
    update loyalty set stamps = stamps + 1, visits = visits + 1, last_at = now(),
           earned = earned + case when stamps + 1 = c.goal then 1 else 0 end where ns = c.ns and phone = ph returning * into r;
  elsif p_action = 'undo' and r.stamps > 0 then
    update loyalty set stamps = stamps - 1, visits = greatest(0, visits - 1),
           earned = earned - case when stamps = c.goal then 1 else 0 end where ns = c.ns and phone = ph returning * into r;
  elsif p_action = 'redeem' and r.stamps >= c.goal then
    update loyalty set stamps = stamps - c.goal, redeemed = redeemed + 1 where ns = c.ns and phone = ph returning * into r;
  else
    return json_build_object('error','nothing')::jsonb || loyalty_json(r, c)::jsonb;
  end if;
  insert into loyalty_log(ns, phone, kind) values (c.ns, ph, p_action);
  return loyalty_json(r, c);
end $$;

-- counter: change the rule
create or replace function public.loyalty_set(p_pin text, p_ns text, p_goal int, p_reward text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not public.check_pin(p_pin) then return json_build_object('error','pin'); end if;
  if p_goal not between 2 and 30 or char_length(trim(coalesce(p_reward,''))) not between 1 and 40 then return json_build_object('error','value'); end if;
  update loyalty_cfg set goal = p_goal, reward = trim(p_reward), updated_at = now() where ns = p_ns;
  return public.loyalty_rules(p_ns);
end $$;

revoke all on function public.loyalty_json(public.loyalty, public.loyalty_cfg) from public, anon, authenticated;
grant execute on function public.loyalty_stamp(text,text,text,int,text), public.loyalty_card(text,text), public.loyalty_rules(text),
  public.loyalty_list(text,text), public.loyalty_staff(text,text,text,text,text), public.loyalty_set(text,text,int,text) to anon, authenticated;
