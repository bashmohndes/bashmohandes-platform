alter table public.site_items add column if not exists category text;
alter table public.site_items drop constraint if exists site_items_category_check;
alter table public.site_items add constraint site_items_category_check
  check (category is null or category in ('thoughts','poetry','essays','quotes','novels'));
notify pgrst, 'reload schema';
