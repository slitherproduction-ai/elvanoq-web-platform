-- Read-only panel snapshot. Callable only by the authenticated Edge Function's service role.
create or replace function public.portal_panel_overview_page(
 p_actor uuid, p_page integer default 1, p_size integer default 20,
 p_search text default '', p_code text default '', p_platform text default '',
 p_state text default '', p_include_removed boolean default false,
 p_devices_only boolean default false
) returns jsonb language plpgsql security invoker
set search_path = pg_catalog, public
set statement_timeout = '12s'
as $$
declare
 actor public.portal_staff; is_admin boolean; result jsonb;
 page_size integer := greatest(1,least(coalesce(p_size,20),100));
 page_number integer := greatest(1,coalesce(p_page,1));
 query_text text := lower(translate(trim(coalesce(p_search,'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'));
begin
 select * into actor from public.portal_staff where user_id=p_actor and active;
 if not found then raise exception 'STAFF_DEVICE_FORBIDDEN'; end if;
 is_admin := actor.role='admin';
 if actor.must_change_password then
  return jsonb_build_object('role',actor.role,'name',actor.display_name,'must_change_password',true,'devices','[]'::jsonb,'playlists','[]'::jsonb,'staff','[]'::jsonb);
 end if;
 with
 raw_devices as materialized (
  select d.id, d.created_at, d.active, d.server_code, d.reseller_id,
   d.mac, w.visual_code,
   coalesce(w.platform,d.platform,'android') as original_platform,
   d.display_name,
   jsonb_build_object('id',d.id,'display_name',d.display_name,'reseller_id',d.reseller_id,
    'created_by',d.created_by,'active',d.active,'expires_at',d.expires_at,'created_at',d.created_at,
    'archived_at',d.archived_at,'server_code',d.server_code,'first_code_login_at',d.first_code_login_at,
    'last_seen_at',d.last_seen_at,'app_version',d.app_version,
    'created_by_label',coalesce(creator.display_name,case when d.created_by is null then 'Aplicativo / cadastro anterior' else 'Conta anterior' end))
    || case when w.visual_code is null then jsonb_build_object('mac',d.mac) else jsonb_build_object('visual_code',w.visual_code) end as item,
   public.portal_effective_license(d.mac) as license
  from public.portal_managed_devices d
  left join lateral (
   select (case w.platform when 'titan' then 'TT-' when 'ios-msx' then 'IOS-' when 'samsung-msx' then 'SM-' when 'vidaa' then 'VD-' when 'vega' then 'VG-' when 'whale' then 'WH-' else 'LG-' end)||upper(left(w.lgudid_hash,12)) as visual_code,
    case w.platform when 'ios-msx' then 'ios' when 'samsung-msx' then 'samsung' else w.platform end as platform
   from public.portal_webos_devices w where w.managed_device_id=d.id order by w.created_at,w.id limit 1
  ) w on true
  left join public.portal_staff creator on creator.user_id=d.created_by
  where (is_admin or d.reseller_id=p_actor) and (p_include_removed or d.archived_at is null)
  union all
  select d.id,d.created_at,d.active,d.server_code,d.reseller_id,null,d.device_code,'roku',d.display_name,
   jsonb_build_object('id',d.id,'display_name',d.display_name,'reseller_id',d.reseller_id,'created_by',d.created_by,
    'active',d.active,'bound_at',d.bound_at,'trial_started_at',d.trial_started_at,'created_at',d.created_at,
    'last_seen_at',d.last_seen_at,'server_code',d.server_code,'visual_code',d.device_code,
    'created_by_label',coalesce(creator.display_name,case when d.created_by is null then 'Aplicativo / cadastro anterior' else 'Conta anterior' end)),
   public.portal_roku_license(d.id)
  from public.portal_roku_devices d left join public.portal_staff creator on creator.user_id=d.created_by
  where is_admin or d.reseller_id=p_actor
 ), normalized as materialized (
  select *,case
   when original_platform ~* 'roku' then 'roku'
   when original_platform ~* 'samsung|tizen' then 'samsung'
   when original_platform ~* 'webos|^lg' then 'webos'
   when original_platform ~* 'ios' then 'ios'
   when original_platform ~* 'whale' then 'whale'
   when original_platform ~* 'titan' then 'titan'
   when original_platform ~* 'vidaa' then 'vidaa'
   when original_platform ~* 'vega' then 'vega'
   when original_platform ~* 'fire|amazon' then 'firetv'
   when regexp_replace(original_platform,'[ _-]','','g') ~* 'androidtv|googletv' then 'androidtv'
   else coalesce(nullif(lower(original_platform),''),'android') end as platform,
   case when not active then 'blocked' when license->>'status' in ('expired','suspended','blocked') then 'expired' else 'active' end as state
  from raw_devices
 ), filtered as materialized (
  select * from normalized where
   (query_text='' or strpos(lower(translate(coalesce(display_name,'')||' '||coalesce(visual_code,mac,'')||' '||platform||' '||case platform when 'webos' then 'TV LG' when 'samsung' then 'TV Samsung' when 'androidtv' then 'Android TV Google TV' when 'firetv' then 'Fire TV' when 'vega' then 'Fire TV Vega OS' when 'ios' then 'iOS MSX' else platform end,'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc')),query_text)>0
    or (regexp_replace(query_text,'[:[:space:]-]','','g')<>'' and strpos(regexp_replace(lower(coalesce(visual_code,mac,'')),'[:[:space:]-]','','g'),regexp_replace(query_text,'[:[:space:]-]','','g'))>0))
   and (coalesce(p_code,'')='' or strpos(lower(coalesce(server_code,'')),lower(trim(p_code)))>0)
   and (coalesce(p_platform,'')='' or platform=p_platform)
   and (coalesce(p_state,'')='' or state=p_state)
 ), bounds as (
  select count(*) as total,least(page_number,greatest(1,ceil(count(*)::numeric/page_size)::integer)) as page from filtered
 ), page_devices as materialized (
  select * from filtered order by created_at desc,id desc
  limit page_size offset ((select page from bounds)-1)*page_size
 ), playlists as (
  select l.device_id,l.name,l.kind,l.updated_at from public.portal_playlists l join page_devices d on d.id=l.device_id and d.platform<>'roku'
  union all
  select l.device_id,l.name,l.kind,l.updated_at from public.portal_roku_playlists l join page_devices d on d.id=l.device_id and d.platform='roku'
 )
 select jsonb_build_object(
  'devices',coalesce((select jsonb_agg(item||jsonb_build_object('platform',platform,'license',license) order by created_at desc,id desc) from page_devices),'[]'::jsonb),
  'playlists',coalesce((select jsonb_agg(to_jsonb(l)) from playlists l),'[]'::jsonb),
  'pagination',(select jsonb_build_object('page',page,'size',page_size,'total',total,'pages',greatest(1,ceil(total::numeric/page_size))) from bounds),
  'metrics',(select jsonb_build_object('total',count(*),'enabled',count(*) filter(where active),'disabled',count(*) filter(where not active),'expired',count(*) filter(where license->>'status' in ('expired','suspended','blocked'))) from normalized),
  'platforms',coalesce((select jsonb_agg(platform order by platform) from (select distinct platform from normalized) p),'[]'::jsonb)
 ) into result;
 if p_devices_only then return result; end if;
 return result||jsonb_build_object(
  'role',actor.role,'name',actor.display_name,'email',null,'must_change_password',false,
  'partner_plan',jsonb_build_object('plan_name',actor.plan_name,'plan_type',actor.plan_type,'plan_expires_at',actor.plan_expires_at,'device_limit',actor.device_limit,'device_count',actor.device_count),
  'staff',case when is_admin then coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('email',s.user_id::text) order by s.created_at,s.user_id) from public.portal_staff s),'[]'::jsonb) else '[]'::jsonb end,
  'audit',case when is_admin then coalesce((select jsonb_agg(to_jsonb(a)) from (select a.id,case when w.visual_code is null then a.mac else null end as mac,w.visual_code,a.actor,a.action,a.reason,a.created_at,a.actor::text as actor_email from public.portal_license_audit a left join lateral (select (case w.platform when 'titan' then 'TT-' when 'ios-msx' then 'IOS-' when 'samsung-msx' then 'SM-' when 'vidaa' then 'VD-' when 'vega' then 'VG-' when 'whale' then 'WH-' else 'LG-' end)||upper(left(w.lgudid_hash,12)) as visual_code from public.portal_managed_devices d join public.portal_webos_devices w on w.managed_device_id=d.id where d.mac=a.mac order by w.created_at,w.id limit 1) w on true order by a.created_at desc,a.id desc limit 100) a),'[]'::jsonb) else '[]'::jsonb end,
  'pix_orders',case when is_admin then coalesce((select jsonb_agg(to_jsonb(o)) from (select o.id,case when w.visual_code is null then o.mac else null end as mac,w.visual_code,o.amount_cents,o.status,o.created_at,o.applied_at,o.license_until,o.review_required from public.portal_pix_orders o left join lateral (select (case w.platform when 'titan' then 'TT-' when 'ios-msx' then 'IOS-' when 'samsung-msx' then 'SM-' when 'vidaa' then 'VD-' when 'vega' then 'VG-' when 'whale' then 'WH-' else 'LG-' end)||upper(left(w.lgudid_hash,12)) as visual_code from public.portal_managed_devices d join public.portal_webos_devices w on w.managed_device_id=d.id where d.mac=o.mac order by w.created_at,w.id limit 1) w on true order by o.created_at desc,o.id desc limit 100) o),'[]'::jsonb) else '[]'::jsonb end,
  'server_codes',case when is_admin then coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('device_count',coalesce(u.device_count,0)) order by c.code) from (select code,host,active,created_at,updated_at,validity,expires_at,revoked,device_limit from public.portal_server_codes) c left join public.portal_server_code_usage u using(code)),'[]'::jsonb) else '[]'::jsonb end,
  'server_hosts',case when is_admin then coalesce((select jsonb_agg(jsonb_build_object('origin',origin,'code',code) order by origin) from public.portal_server_hosts),'[]'::jsonb) else '[]'::jsonb end
 );
end $$;
revoke all on function public.portal_panel_overview_page(uuid,integer,integer,text,text,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.portal_panel_overview_page(uuid,integer,integer,text,text,text,text,boolean,boolean) to service_role;
