-- Supabase Migration 001: Initial schema for Merlin SIMO Platform
-- Tables: newsletter_subscribers, contact_messages, article_metrics

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  interest text not null default 'general',
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null default 'Contact site',
  message text not null,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.article_metrics (
  slug text primary key,
  views bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.newsletter_subscribers enable row level security;
alter table public.contact_messages enable row level security;
alter table public.article_metrics enable row level security;

-- Public insert policies (anon key from Cloudflare Worker)
create policy "Allow public newsletter signup"
  on public.newsletter_subscribers
  for insert
  to anon
  with check (true);

create policy "Allow public contact submission"
  on public.contact_messages
  for insert
  to anon
  with check (true);

create policy "Allow public read of article metrics"
  on public.article_metrics
  for select
  to anon
  using (true);

-- Atomic view increment RPC
create or replace function public.increment_article_view(p_slug text)
returns bigint
language plpgsql
security definer
as $$
declare
  new_views bigint;
begin
  insert into public.article_metrics (slug, views, updated_at)
  values (p_slug, 1, now())
  on conflict (slug)
  do update set
    views = public.article_metrics.views + 1,
    updated_at = now()
  returning views into new_views;

  return new_views;
end;
$$;

grant execute on function public.increment_article_view(text) to anon;
