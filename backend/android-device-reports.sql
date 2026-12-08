-- Aplicada em produção em 2026-12-07 (migração android_device_reports).
create table if not exists public.android_device_reports (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  device_id text not null check (device_id ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'),
  reason text not null check (reason in ('crash','playback','daily')),
  device_name text not null default '',
  manufacturer text not null default '',
  model text not null default '',
  android_version text not null default '',
  ram_mb integer,
  device_tier text not null default '',
  is_tv boolean,
  app_version text not null default '',
  app_build text not null default '',
  server_host text not null default '',
  report text not null default ''
);
alter table public.android_device_reports enable row level security;
revoke all on public.android_device_reports from anon, authenticated;
create index if not exists android_device_reports_device_idx on public.android_device_reports(device_id, received_at desc);
create index if not exists android_device_reports_received_idx on public.android_device_reports(received_at desc);
select cron.schedule('android-device-reports-cleanup', '25 4 * * *',
  $$delete from public.android_device_reports where received_at < now() - interval '30 days'$$);
