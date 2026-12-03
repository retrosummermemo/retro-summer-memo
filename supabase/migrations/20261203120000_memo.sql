-- The Memo: what the user tells their assistant about their professional life (a side project,
-- a book they are writing, a course, an achievement), one fact per row, with where it was filed
-- (sections, entries, experiences, profile). Pending rows wait for the user's yes.
create table public.memo_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  at timestamptz not null default now(),       -- when it was told
  happened_on text not null default '',        -- when it happened, as told: 'yyyy-mm-dd', 'yyyy-mm', 'yyyy' or ''
  kind text not null default 'note',           -- achievement, project, interest, learning, role, education, skill, goal, milestone, note… or any other
  text text not null default '',
  source text not null default '',             -- chatgpt, claude, gemini, web…
  context text not null default '',            -- the conversation or material it came from
  status text not null default 'saved',        -- saved, pending, dismissed
  filed jsonb not null default '[]',           -- [{ type: section|entry|experience|profile, id, label }]
  extra jsonb not null default '{}',           -- the filing plan of a pending fact, and anything else
  primary key (user_id, id)
);

-- What the user drops in the web onboarding (notes, links, dictations, files) for their assistant
-- to read through the MCP and turn into the Memo. Files live in the private bucket memo-inbox,
-- under a folder named after the user.
create table public.memo_inbox (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  kind text not null default 'text',           -- text, link, dictation, file
  name text not null default '',
  text text not null default '',               -- the note, the link, or the text read from the file
  mime_type text not null default '',
  size bigint not null default 0,
  storage_path text not null default '',       -- '<user id>/<id>/<file name>' in memo-inbox, or ''
  status text not null default 'new',          -- new, processed
  processed_at timestamptz,
  extra jsonb not null default '{}',
  primary key (user_id, id)
);

do $$
declare
  t text;
begin
  foreach t in array array['memo_entries', 'memo_inbox']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Owners manage their rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t
    );
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('memo-inbox', 'memo-inbox', false, 26214400)
on conflict (id) do nothing;

create policy "Owners read their inbox files" on storage.objects for select to authenticated
  using (bucket_id = 'memo-inbox' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners add inbox files" on storage.objects for insert to authenticated
  with check (bucket_id = 'memo-inbox' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners delete their inbox files" on storage.objects for delete to authenticated
  using (bucket_id = 'memo-inbox' and (storage.foldername(name))[1] = (select auth.uid())::text);
