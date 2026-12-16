alter table public.articles drop constraint articles_source_key;
alter table public.articles add unique(source,published_on,title);
alter table public.matches drop constraint matches_source_opponent_category_key;
alter table public.matches add unique(source,opponent,category,report_date);
