begin;
insert into public.tags(slug,label) select distinct lower(replace(category,' ','-')),category from public.articles where published and category in ('Club','Giovanili','Seniores','Under 14') on conflict(slug) do nothing;
insert into public.article_tags(article_id,tag_id) select a.id,t.id from public.articles a join public.tags t on t.slug=lower(replace(a.category,' ','-')) where a.published and a.category in ('Club','Giovanili','Seniores','Under 14') on conflict do nothing;
commit;