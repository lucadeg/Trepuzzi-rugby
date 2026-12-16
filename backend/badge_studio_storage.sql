begin;
create table public.game_staff(user_id uuid primary key references auth.users(id) on delete cascade);
create table public.badge_submissions(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,label text not null check(char_length(trim(label)) between 1 and 60),description text not null check(char_length(trim(description)) between 1 and 300),kind text not null check(kind in ('merito','goliardico')),image_path text not null unique,status text not null default 'pending' check(status in ('pending','approved','rejected')),created_at timestamptz not null default now(),check(image_path like user_id::text || '/%'));
alter table public.game_staff enable row level security;
alter table public.badge_submissions enable row level security;
revoke all on public.game_staff,public.badge_submissions from anon,authenticated;
grant select on public.game_staff,public.badge_submissions to authenticated;
create policy game_staff_self on public.game_staff for select to authenticated using(user_id=auth.uid());
create policy badge_submission_read on public.badge_submissions for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.game_staff s where s.user_id=auth.uid()));
-- Submission and moderation writes deliberately reserved for validated server endpoints.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('badge-drafts','badge-drafts',false,5242880,array['image/png']) on conflict(id) do nothing;
create policy badge_draft_read on storage.objects for select to authenticated using(bucket_id='badge-drafts' and ((storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.game_staff s where s.user_id=auth.uid())));
commit;