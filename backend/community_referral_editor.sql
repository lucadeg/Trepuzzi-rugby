begin;
create policy codes_editor_read on public.referral_codes for select to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy conversions_editor_read on public.referral_conversions for select to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
-- No editor mutation grants: attribution, activation and verification remain server-only.
commit;