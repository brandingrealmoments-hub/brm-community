-- Durable per-user quote cooldown. This is separate from paper and live trade ledgers.
create table if not exists public.olympus_quote_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_request_at timestamptz not null
);

alter table public.olympus_quote_rate_limits enable row level security;
revoke all on table public.olympus_quote_rate_limits from public, anon, authenticated;

create or replace function public.olympus_consume_quote_rate_limit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'authenticated user required' using errcode = '28000';
  end if;

  insert into public.olympus_quote_rate_limits (user_id, last_request_at)
  values (v_user_id, clock_timestamp())
  on conflict (user_id) do update
    set last_request_at = excluded.last_request_at
    where public.olympus_quote_rate_limits.last_request_at
      <= clock_timestamp() - interval '2200 milliseconds';

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

revoke all on function public.olympus_consume_quote_rate_limit() from public, anon;
grant execute on function public.olympus_consume_quote_rate_limit() to authenticated;
