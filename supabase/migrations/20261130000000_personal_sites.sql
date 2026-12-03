-- Personal web page ("Mi sitio"): editable marketing/personal page published on a custom domain.
-- Private draft stays owner-only via RLS; public resolution only reads the sanitized public_payload
-- for an exact published custom_domain via security definer RPC (so domains cannot be enumerated).

create table public.personal_sites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null default 'main',
  published boolean not null default false,
  custom_domain text not null default '',
  data jsonb not null default '{}',
  public_payload jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create unique index personal_sites_custom_domain_unique
  on public.personal_sites (lower(custom_domain))
  where custom_domain <> '';

alter table public.personal_sites enable row level security;

create policy "Owners manage their personal site"
  on public.personal_sites for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.personal_sites from anon;
grant select, insert, update, delete on table public.personal_sites to authenticated;
alter publication supabase_realtime add table public.personal_sites;

create or replace function public.get_published_site(p_domain text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select ps.public_payload
  from public.personal_sites ps
  where ps.published = true
    and ps.custom_domain <> ''
    and lower(ps.custom_domain) = lower(trim(p_domain))
  limit 1;
$$;

revoke all on function public.get_published_site(text) from public;
grant execute on function public.get_published_site(text) to anon, authenticated;
