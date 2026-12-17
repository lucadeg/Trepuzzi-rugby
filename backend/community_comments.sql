begin;
create table public.article_comments(id uuid primary key default gen_random_uuid(),article_id bigint not null references public.articles(id) on delete cascade,author_id uuid not null references auth.users(id) on delete cascade,body text not null check(length(trim(body)) between 1 and 2000),status text not null default 'pending' check(status in ('pending','approved','rejected')),created_at timestamptz not null default now());
create index article_comments_article_idx on public.article_comments(article_id,status,created_at);
alter table public.article_comments enable row level security;
revoke all on public.article_comments from public,anon,authenticated;
grant select(id,article_id,body,status,created_at) on public.article_comments to anon,authenticated;
grant insert(article_id,author_id,body) on public.article_comments to authenticated;
grant update(status) on public.article_comments to authenticated;
create policy comments_public on public.article_comments for select to anon,authenticated using(status='approved' and exists(select 1 from public.articles a where a.id=article_id and a.published));
create policy comments_own on public.article_comments for select to authenticated using(author_id=(select auth.uid()));
create policy comments_editor_read on public.article_comments for select to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy comments_editor_update on public.article_comments for update to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
-- Submission intentionally disabled until eligibility and rate-limit controls are approved.
commit;