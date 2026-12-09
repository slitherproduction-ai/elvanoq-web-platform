import {saveVisualPlaylist} from './visual-playlist.ts';
const encoder=new TextEncoder();
const encode=(v:string)=>btoa(v).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const decode=(v:string)=>atob(v.replace(/-/g,'+').replace(/_/g,'/'));
async function signingKey(secret:string){return crypto.subtle.importKey('raw',encoder.encode('playlist-manager-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
export async function sessionToken(payload:any,secret:string){const body=encode(JSON.stringify(payload));const signature=new Uint8Array(await crypto.subtle.sign('HMAC',await signingKey(secret),encoder.encode(body)));return body+'.'+encode(String.fromCharCode(...signature));}
export async function readSession(token:any,secret:string,ApiError:any){
 try{if(typeof token!=='string'||token.length>2048)throw 0;const [body,sig,extra]=token.split('.');if(extra||!body||!sig)throw 0;
 const valid=await crypto.subtle.verify('HMAC',await signingKey(secret),Uint8Array.from(decode(sig),x=>x.charCodeAt(0)),encoder.encode(body));if(!valid)throw 0;
 const p=JSON.parse(decode(body));if(p.scope!=='playlist-manager'||!Number.isFinite(p.exp)||p.exp<=Date.now()||typeof p.identity!=='string'||typeof p.id!=='string')throw 0;return p;
 }catch{throw new ApiError(401,'A sessão do aparelho expirou. Entre novamente com o código.');}
}
export async function managerDevice(raw:any,c:any){
 const {db,ApiError,macOf}=c;const identity=String(raw||'').replace(/\s/g,'').toUpperCase();
 if(identity.startsWith('VD-'))throw new ApiError(403,'A plataforma VIDAA está desativada.');
 let rows:any[],action:string,fields:any;
 if(/^ROKU-[A-Z0-9]{8}-[A-Z0-9]{8}$/.test(identity)){
  rows=await db('portal_roku_devices?device_code=eq.'+encodeURIComponent(identity)+'&select=id,key_hash,active&limit=1');action='roku-playlist';fields={deviceCode:identity};
 }else if(/^(LG|SM|IOS|TT|VD|VG|WH)-[A-F0-9]{12}$/.test(identity)){
  const platform:any={LG:'webos',SM:'samsung-msx',IOS:'ios-msx',TT:'titan',VD:'vidaa',VG:'vega',WH:'whale'};
  const links=await db('portal_webos_devices?lgudid_hash=like.'+identity.split('-')[1].toLowerCase()+'*&platform=eq.'+platform[identity.split('-')[0]]+'&select=managed_device_id,device_key_hash');
  if(links.length!==1)throw new ApiError(403,'Aparelho não encontrado ou indisponível. Confira o código e abra o aplicativo.');
  rows=await db('portal_managed_devices?id=eq.'+links[0].managed_device_id+'&select=id,mac,key_hash,active,archived_at&limit=1');
  if(rows[0]?.key_hash!==links[0].device_key_hash)throw new ApiError(403,'Aparelho indisponível.');action='webos-playlist';fields={tv_code:identity};
 }else{
  if(!/^(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}$|^[0-9A-F]{12}$/.test(identity))throw new ApiError(400,'Informe o código completo da TV ou o MAC exibido no aplicativo.');
  const mac=macOf(identity);rows=await db('portal_managed_devices?mac=eq.'+encodeURIComponent(mac)+'&select=id,mac,key_hash,active,archived_at&limit=1');action='playlist';fields={mac};
 }
 const d=rows[0];if(!d||!d.active||d.archived_at||!d.key_hash)throw new ApiError(403,'Aparelho não encontrado ou indisponível. Confira o código e abra o aplicativo.');
 return {...d,identity,action,fields,table:action==='roku-playlist'?'portal_roku_playlists':'portal_playlists'};
}
export function publicPlaylist(p:any){return p?{name:p.name,kind:p.kind,updated_at:p.updated_at,has_credentials:true}:null;}
export async function handlePlaylistManager(req:Request,b:any,c:any){
 const {db,hash,ApiError,service,text,http}=c;
 const limit=async(bucket:string,max:number)=>{if(await db('rpc/portal_rate_limit','POST',{p_bucket:await hash('playlist-manager:'+bucket),p_limit:max,p_seconds:900})!==true)throw new ApiError(429,'Muitas tentativas. Aguarde alguns minutos.');};
 const login=b.action==='playlist-manager-login';let session:any;
 if(login){await limit('ip:'+(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown'),40);await limit('identity:'+String(b.identity||'').toUpperCase().replace(/\s/g,''),15);}
 else{session=await readSession(b.manager_token,service,ApiError);await limit('session:'+session.id,60);}
 const d=await managerDevice(login?b.identity:session.identity,c);
 if(!login&&(session.id!==d.id||session.binding!==await hash(d.key_hash)))throw new ApiError(401,'O vínculo do aparelho mudou. Entre novamente.');
 const read=async()=> (await db(d.table+'?device_id=eq.'+d.id+'&select=name,kind,credentials,updated_at&limit=1'))[0]||null;
 if(login){const token=await sessionToken({scope:'playlist-manager',identity:d.identity,id:d.id,binding:await hash(d.key_hash),exp:Date.now()+30*60*1000},service);return {manager_token:token,identity:d.identity,playlist:publicPlaylist(await read()),expires_in:1800};}
 if(b.action==='playlist-manager-read')return {identity:d.identity,playlist:publicPlaylist(await read())};
 if(b.action!=='playlist-manager-save')throw new ApiError(400,'Operação inválida.');
 const previous=await read();if((previous?.updated_at||null)!==(b.expected_updated_at||null))throw new ApiError(409,'A lista mudou em outra sessão. Atualize a página antes de editar.');
 let data:any={name:text(b.name,100)};
 if(b.keep_connection===true){if(!previous)throw new ApiError(400,'Cadastre os dados de conexão.');data={...data,kind:previous.kind,...previous.credentials};}
 else if(b.kind==='server-code'){
  const code=String(b.code||'').trim().toLowerCase();if(!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(code))throw new ApiError(400,'Confira o código do servidor.');
  const server=(await db('portal_server_codes?code=eq.'+encodeURIComponent(code)+'&select=host,active,revoked,validity,expires_at&limit=1'))[0];
  if(!server||!server.active||server.revoked||(server.validity==='annual'&&(!server.expires_at||Date.parse(server.expires_at)<=Date.now())))throw new ApiError(403,'Código de servidor indisponível.');
  data={...data,kind:'xtream',host:http(server.host),username:text(b.username,256),password:text(b.password,1024)};
 }else if(b.kind==='xtream')data={...data,kind:'xtream',host:http(b.host),username:text(b.username,256),password:text(b.password,1024)};
 else if(b.kind==='m3u')data={...data,kind:'m3u',url:http(b.url)};
 else throw new ApiError(400,'Tipo de conexão inválido.');
 await saveVisualPlaylist({...data,...d.fields,action:d.action},c);
 return {message:'Lista salva. Abra Listas Salvas no aplicativo para sincronizar.',identity:d.identity,playlist:publicPlaylist(await read())};
}
