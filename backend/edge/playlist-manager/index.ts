import {handlePlaylistManager} from './playlist-manager.ts';
const base=Deno.env.get('SUPABASE_URL')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const origins=new Set(['https://elvanoqplay.app','https://elvanoq-play-portal.slitherproduction.chatgpt.site']);
class ApiError extends Error{constructor(public status:number,message:string){super(message);}}
async function db(path:string,method='GET',body?:unknown){
 const r=await fetch(base+'/rest/v1/'+path,{method,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!r.ok){const e=await r.json().catch(()=>({}));const known:Record<string,string>={SERVER_CODE_CAPACITY_REACHED:'Este código atingiu o limite de aparelhos.',HOST_AMBIGUOUS:'O endereço está associado a mais de um código. Procure o suporte.',PLAYLIST_DEVICE_DISABLED:'Aparelho desativado.',ROKU_IDENTITY:'Aparelho indisponível.',DEVICE_BINDING_REQUIRED:'O vínculo do aparelho mudou. Entre novamente.'};throw new ApiError(400,known[e.message]||'Não foi possível salvar a lista. Confira os dados e tente novamente.');}
 return r.status===204?null:r.json();
}
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
function macOf(s:unknown){const m=String(s||'').replace(/[^0-9a-f]/gi,'').toUpperCase();if(!/^[A-F0-9]{12}$/.test(m))throw new ApiError(400,'MAC inválido.');return m.match(/.{2}/g)!.join(':');}
function text(s:unknown,max=100){if(typeof s!=='string'||!s.trim()||s.length>max)throw new ApiError(400,'Confira os campos informados.');return s.trim();}
function http(s:unknown){let u;try{u=new URL(text(s,4096));}catch{throw new ApiError(400,'Informe um endereço HTTP ou HTTPS válido.');}if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw new ApiError(400,'Endereço inválido.');return u.href;}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin')||'';const headers={'Content-Type':'application/json','Cache-Control':'no-store',Vary:'Origin',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Allow-Headers':'apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 try{
  if(origin&&!origins.has(origin))throw new ApiError(403,'Origem não autorizada.');if(req.method!=='POST')throw new ApiError(405,'Método não permitido.');
  const raw=await req.text();if(raw.length>16384)throw new ApiError(413,'Dados muito extensos.');let b;try{b=JSON.parse(raw);}catch{throw new ApiError(400,'Solicitação inválida.');}
  if(!b||!['playlist-manager-login','playlist-manager-read','playlist-manager-save'].includes(b.action))throw new ApiError(400,'Operação inválida.');
  if(b.action==='playlist-manager-login'&&Deno.env.get('TURNSTILE_ENABLED')==='true'){
   const secret=Deno.env.get('TURNSTILE_SECRET_KEY');if(!secret)throw new ApiError(503,'Verificação indisponível.');if(typeof b.captcha_token!=='string'||!b.captcha_token||b.captcha_token.length>2048)throw new ApiError(403,'Conclua a verificação de segurança.');
   const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,response:b.captcha_token}),signal:AbortSignal.timeout(10000)});const v=await r.json();
   if(!r.ok||v.success!==true||!['elvanoqplay.app','elvanoq-play-portal.slitherproduction.chatgpt.site'].includes(v.hostname)||v.action!=='playlist')throw new ApiError(403,'Verificação inválida ou expirada. Tente novamente.');
  }
  return reply(await handlePlaylistManager(req,b,{db,hash,ApiError,service,macOf,http,text}));
 }catch(e){return reply({message:e instanceof ApiError?e.message:'Não foi possível concluir a operação. Tente novamente.'},e instanceof ApiError?e.status:500);}
});
