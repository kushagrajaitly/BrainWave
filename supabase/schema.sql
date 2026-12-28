-- BrainWave web version. Paste into the Supabase SQL Editor and press Run. Safe to run again.
-- Uses its own bw_ tables and does not touch the older private "brainwave" schema.
-- Only the server's secret key can read or change anything here.

create table if not exists public.bw_courses (
  id uuid primary key,
  name text not null
);

create table if not exists public.bw_documents (
  course_id uuid not null references public.bw_courses(id) on delete cascade,
  id text not null check (id ~ '^[a-f0-9]{64}$'),
  name text not null,
  relative_path text not null,
  name_terms text[] not null,
  category text not null,
  size bigint not null default 0,
  sections int not null default 0,
  empty_sections int not null default 0,
  chunk_count int not null,
  ready boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (course_id, id)
);

create table if not exists public.bw_passages (
  course_id uuid not null,
  doc_id text not null,
  idx int not null,
  label text not null,
  body text not null,
  terms text[] not null,
  primary key (course_id, doc_id, idx),
  foreign key (course_id, doc_id) references public.bw_documents(course_id, id) on delete cascade
);
create index if not exists bw_passages_terms on public.bw_passages using gin (terms);

alter table public.bw_courses enable row level security;
alter table public.bw_documents enable row level security;
alter table public.bw_passages enable row level security;
revoke all on public.bw_courses, public.bw_documents, public.bw_passages from public, anon, authenticated;
grant select, insert, update, delete on public.bw_courses, public.bw_documents, public.bw_passages to service_role;

-- Reading ------------------------------------------------------------------

create or replace function public.bw_library() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'files', (
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'relativePath', d.relative_path,
      'sourceType', d.category, 'size', d.size, 'sections', d.sections,
      'emptySections', d.empty_sections, 'chunkCount', d.chunk_count) order by d.relative_path), '[]')
    from public.bw_documents d where d.course_id = c.id and d.ready)) order by c.name), '[]')
  from public.bw_courses c
$$;

create or replace function public.bw_course_documents(p_course uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'relativePath', d.relative_path,
    'sourceType', d.category, 'emptySections', d.empty_sections, 'chunkCount', d.chunk_count,
    'chunks', case when d.category in ('handout', 'paper') then (
      select coalesce(jsonb_agg(jsonb_build_object('label', p.label, 'text', p.body) order by p.idx), '[]')
      from public.bw_passages p where p.course_id = d.course_id and p.doc_id = d.id) else '[]' end) order by d.id), '[]')
  from public.bw_documents d where d.course_id = p_course and d.ready
$$;

-- The same word scoring the app uses (BM25), over the whole course. Returns the best passages for
-- each source type plus their neighbours on the same page, and the counts the app needs to finish.
create or replace function public.bw_search(p_course uuid, p_words text[], p_weights real[], p_module text,
  p_chapters text[], p_skip text[], p_limit int) returns jsonb language sql stable set search_path = '' as $$
  with docs as materialized (
    select d.id, d.name, d.category, d.name_terms from public.bw_documents d
    where d.course_id = p_course and d.ready and d.id <> all (p_skip)
  ), passages as materialized (
    select p.doc_id, p.idx, p.label, p.body, p.terms, cardinality(p.terms) as len, d.category, d.name
    from public.bw_passages p join docs d on d.id = p.doc_id where p.course_id = p_course
  ), stats as materialized (
    select count(*)::int as n, greatest(coalesce(avg(len), 1), 1)::float8 as mean from passages
  ), hits as materialized (
    select p.doc_id, p.idx, p.len, t.word, count(*)::float8 as tf
    from passages p cross join lateral unnest(p.terms) as t(word)
    where p.terms && p_words and t.word = any (p_words) group by 1, 2, 3, 4
  ), freq as materialized (
    select word, count(*)::int as n from hits group by word
  ), query as materialized (
    select w.word, w.weight * ln(1 + (s.n - coalesce(f.n, 0) + 0.5) / (coalesce(f.n, 0) + 0.5)::float8) as value
    from unnest(p_words, p_weights) as w(word, weight) cross join stats s left join freq f on f.word = w.word
  ), body_score as (
    select h.doc_id, h.idx, sum(q.value * h.tf * 2.2 / (h.tf + 1.2 * (0.25 + 0.75 * h.len / s.mean))) as score
    from hits h join query q on q.word = h.word cross join stats s group by 1, 2
  ), name_score as (
    select d.id, sum(q.value * 0.35) as score from docs d join query q on q.word = any (d.name_terms) group by 1
  ), scored as (
    select p.doc_id, p.idx, p.category, coalesce(b.score, 0) + coalesce(n.score, 0)
      + case when p_module ~ '^\d+$' and p.body || ' ' || p.name ~* ('\mmodule\s*' || p_module || '\M') then 4 else 0 end
      + case when exists (select 1 from unnest(p_chapters) c where c ~ '^\d+$'
          and p.body || ' ' || p.name ~* ('\m(?:chapter|ch\.?)\s*0*' || c || '\M')) then 2.5 else 0 end as score
    from passages p left join body_score b on b.doc_id = p.doc_id and b.idx = p.idx
      left join name_score n on n.id = p.doc_id
    where p.category not in ('handout', 'paper')
  ), best as (
    select doc_id, idx from (
      select *, row_number() over (partition by category order by score desc, doc_id, idx) as place from scored where score > 0
    ) x where place <= least(greatest(p_limit, 1), 300)
  ), wanted as (
    select doc_id, idx from best
    union
    select n.doc_id, n.idx from best b join passages p on p.doc_id = b.doc_id and p.idx = b.idx
      join passages n on n.doc_id = b.doc_id and n.idx in (b.idx - 1, b.idx + 1) and n.label = p.label
  )
  select jsonb_build_object(
    'rows', (select n from stats), 'avg', (select mean from stats),
    'df', (select coalesce(jsonb_object_agg(word, n), '{}') from freq),
    'chunks', (select coalesce(jsonb_agg(jsonb_build_object('doc', p.doc_id, 'idx', p.idx, 'label', p.label, 'text', p.body)
      order by p.doc_id, p.idx), '[]') from wanted w join passages p on p.doc_id = w.doc_id and p.idx = w.idx))
$$;

create or replace function public.bw_size() returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(pg_catalog.pg_database_size(pg_catalog.current_database()))
$$;

-- Writing (used by the upload from the owner's computer, never by the website) ------

create or replace function public.bw_put_course(p_id uuid, p_name text) returns void language sql set search_path = '' as $$
  insert into public.bw_courses values (p_id, p_name) on conflict (id) do update set name = excluded.name
$$;

-- A document stays hidden until every passage has arrived, so a broken upload is never shown.
create or replace function public.bw_begin_document(p_course uuid, p_doc jsonb) returns void language plpgsql set search_path = '' as $$
begin
  delete from public.bw_documents where course_id = p_course and id = p_doc->>'id';
  insert into public.bw_documents (course_id, id, name, relative_path, name_terms, category, size, sections, empty_sections, chunk_count)
  values (p_course, p_doc->>'id', p_doc->>'name', p_doc->>'relativePath',
    array(select jsonb_array_elements_text(p_doc->'nameTerms')), p_doc->>'category',
    (p_doc->>'size')::bigint, (p_doc->>'sections')::int, (p_doc->>'emptySections')::int, (p_doc->>'chunkCount')::int);
end $$;

create or replace function public.bw_add_passages(p_course uuid, p_doc text, p_rows jsonb) returns void language sql set search_path = '' as $$
  insert into public.bw_passages
  select p_course, p_doc, (r->>'idx')::int, r->>'label', r->>'text', array(select jsonb_array_elements_text(r->'terms'))
  from jsonb_array_elements(p_rows) r
$$;

-- Publishing also retires the previous version of the same file.
create or replace function public.bw_publish_document(p_course uuid, p_doc text) returns void language plpgsql set search_path = '' as $$
declare d public.bw_documents; found_rows int;
begin
  select * into strict d from public.bw_documents where course_id = p_course and id = p_doc;
  select count(*) into found_rows from public.bw_passages where course_id = p_course and doc_id = p_doc;
  if found_rows <> d.chunk_count then raise exception 'Expected % passages, found %', d.chunk_count, found_rows; end if;
  delete from public.bw_documents where course_id = p_course and relative_path = d.relative_path and id <> p_doc;
  update public.bw_documents set ready = true, updated_at = now() where course_id = p_course and id = p_doc;
end $$;

create or replace function public.bw_rename_document(p_course uuid, p_doc text, p_meta jsonb) returns void language sql set search_path = '' as $$
  update public.bw_documents set name = p_meta->>'name', relative_path = p_meta->>'relativePath',
    category = p_meta->>'category', name_terms = array(select jsonb_array_elements_text(p_meta->'nameTerms')), updated_at = now()
  where course_id = p_course and id = p_doc
$$;

create or replace function public.bw_remove_document(p_course uuid, p_doc text) returns void language sql set search_path = '' as $$
  delete from public.bw_documents where course_id = p_course and id = p_doc
$$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'bw\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
