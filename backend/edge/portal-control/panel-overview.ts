// The caller must authenticate the user and validate portal_staff before invoking this handler.
export async function panelOverviewPage(b:any,ctx:any){
 const {db,base,service,user,apk,ApiError}=ctx;
 const integer=(v:any,fallback:number,max:number)=>{const n=Number(v??fallback);if(!Number.isInteger(n)||n<1||n>max)throw new ApiError(400,'Paginação inválida.');return n;};
 const filter=(v:any,max=120)=>{if(v==null)return '';if(typeof v!=='string'||v.length>max)throw new ApiError(400,'Filtro inválido.');return v.trim();};
 const state=filter(b.state),platform=filter(b.platform,32);
 if(state&&!['active','expired','blocked'].includes(state))throw new ApiError(400,'Situação inválida.');
 const data=await db('rpc/portal_panel_overview_page','POST',{p_actor:user.id,p_page:integer(b.page,1,1000000),p_size:integer(b.size,20,100),p_search:filter(b.search),p_code:filter(b.code,32),p_platform:platform,p_state:state,p_include_removed:b.include_removed===true,p_devices_only:b.devices_only===true});
 if(b.devices_only===true)return data;
 data.email=user.email;data.apk=apk;
 // Fetch only referenced accounts, with bounded concurrency; never enumerate all Auth users.
 const ids=[...new Set<string>([...(data.staff||[]).map((s:any)=>s.user_id),...(data.audit||[]).map((a:any)=>a.actor)].filter(Boolean))];
 const emails=new Map<string,string>([[user.id,user.email]]);let cursor=0;
 await Promise.all(Array.from({length:Math.min(4,ids.length)},async()=>{
  while(cursor<ids.length){const id=ids[cursor++];if(emails.has(id))continue;
   const r=await fetch(base+'/auth/v1/admin/users/'+encodeURIComponent(id),{headers:{apikey:service,Authorization:'Bearer '+service},signal:AbortSignal.timeout(8000)});
   if(r.status===404)continue;
   if(!r.ok)throw new ApiError(503,'Não foi possível consultar as contas. Tente novamente.');
   const account=await r.json();if(account.email)emails.set(id,account.email);
  }
 }));
 for(const s of data.staff||[])s.email=emails.get(s.user_id)||s.user_id;
 for(const a of data.audit||[])a.actor_email=emails.get(a.actor)||a.actor;
 return data;
}
