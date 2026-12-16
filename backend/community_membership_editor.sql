begin;
grant insert(slug,name,description,price_cents,currency,billing_interval,active),update(slug,name,description,price_cents,currency,billing_interval,active) on public.membership_plans to authenticated;
create policy plans_editor_read on public.membership_plans for select to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy plans_editor_insert on public.membership_plans for insert to authenticated with check(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy plans_editor_update on public.membership_plans for update to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
commit;