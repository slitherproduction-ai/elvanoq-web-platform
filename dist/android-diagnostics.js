(() => {
 'use strict';
 // Diagnóstico Android: relatórios que o app Android (edição de teste) envia sozinho
 // (fechou sozinho, falhas seguidas de vídeo, resumo diário). Só administrador.
 const root=document.getElementById('view-diagnostico-android'),link=document.getElementById('androidDiagnosticsLink');
 if(!root||!link||document.body.dataset.page!=='administrador')return;
 const endpoint='https://xrrgjssvdqvtrqhxpask.supabase.co/functions/v1/android-diagnostics';
 const reasons={crash:'Fechou / tela de erro',playback:'Falhas de vídeo',daily:'Resumo diário'};
 const tiers={low:'Básico (pouca memória)',standard:'Padrão',high:'Alto'};
 const make=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
 const time=v=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString('pt-BR'):'—';};
 root.innerHTML=`<div class="diag-heading"><div><p class="eyebrow">SUPORTE</p><h2 tabindex="-1">Diagnóstico Android</h2><p>Relatórios enviados sozinhos pelo app Android quando ele fecha, quando o vídeo falha várias vezes e uma vez por dia. Sem usuário, senha ou endereço da lista. Guardados por 30 dias.</p></div></div><form id="adiagFilters" class="diag-filters adiag-filters"><label>Identificação Android<input id="adiagDevice" placeholder="AA:BB:CC:DD:EE:FF" maxlength="17" autocomplete="off" spellcheck="false"><small>A mesma da lista de dispositivos. Vazio mostra todos.</small></label><label>Motivo<select id="adiagReason"><option value="">Todos</option></select></label><label>Período<select id="adiagDays"><option value="1">24 h</option><option value="7" selected>7 dias</option><option value="30">30 dias</option></select></label><button type="submit" id="adiagRefresh">Consultar</button></form><p id="adiagStatus" role="status" aria-live="polite"></p><p id="adiagError" class="message" role="alert" hidden></p><div id="adiagList"></div>`;
 const $=id=>document.getElementById(id);
 for(const [v,t]of Object.entries(reasons)){const o=make('option',t);o.value=v;$('adiagReason').append(o);}
 let access=null,controller=null,loaded=false;
 const open=()=>access?.role==='admin'&&!root.hidden&&!document.hidden;
 function error(message){$('adiagError').textContent=message;$('adiagError').hidden=!message;}
 function fact(label,value){const p=make('p','','adiag-fact');p.append(make('span',label),make('strong',value||'—'));return p;}
 function render(rows){const list=$('adiagList');list.replaceChildren();
  if(!rows.length){list.append(make('p','Nenhum relatório neste recorte.','management-empty'));return;}
  for(const r of rows){const card=make('details','','diag-block adiag-card'),summary=make('summary','','adiag-summary');
   const name=r.device_name||[r.manufacturer,r.model].filter(Boolean).join(' ')||'Aparelho Android';
   const badge=make('span',reasons[r.reason]||r.reason,'adiag-badge');badge.dataset.reason=r.reason;
   const title=make('span','','adiag-title');title.append(make('strong',name),make('span',r.device_id));
   summary.append(badge,title,make('span',time(r.received_at)+' · v'+(r.app_version||'?'),'adiag-when'));card.append(summary);
   const facts=make('div','','adiag-facts');
   facts.append(fact('Aparelho',[r.manufacturer,r.model].filter(Boolean).join(' ')),fact('Nome no Android',r.device_name),fact('Android',r.android_version),fact('Memória',r.ram_mb?r.ram_mb+' MB':''),fact('Perfil',tiers[r.device_tier]||r.device_tier),fact('Tipo',r.is_tv===true?'TV / TV box':r.is_tv===false?'Celular / tablet':''),fact('App',(r.app_version||'')+(r.app_build?' ('+r.app_build+')':'')),fact('Servidor',r.server_host));
   const actions=make('div','','adiag-actions'),filter=make('button','Ver só este aparelho','compact-button');filter.type='button';filter.onclick=()=>{$('adiagDevice').value=r.device_id;refresh();};
   const copy=make('button','Copiar relatório','compact-button');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(r.report||'');copy.textContent='Copiado';setTimeout(()=>copy.textContent='Copiar relatório',1500);}catch{copy.textContent='Não foi possível copiar';}};
   actions.append(filter,copy);
   card.append(facts,actions,make('pre',r.report||'(relatório vazio)','adiag-report'));list.append(card);}
 }
 async function refresh(){if(!open())return;controller?.abort();const abort=new AbortController();controller=abort;error('');
  const device=$('adiagDevice').value.trim().toUpperCase();
  if(device&&!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(device)){error('Informe a identificação Android completa, no formato AA:BB:CC:DD:EE:FF.');return;}
  $('adiagRefresh').disabled=true;root.setAttribute('aria-busy','true');const timeout=setTimeout(()=>abort.abort(),20000);
  try{const token=await access.token();const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'list',device_id:device||null,reason:$('adiagReason').value||null,days:Number($('adiagDays').value)||7}),signal:abort.signal,cache:'no-store'});
   let body={};try{body=await response.json();}catch{}
   if(response.status===401){const expired=access.expired;access=null;$('adiagList').replaceChildren();error(body.error||'Sessão expirada. Entre novamente.');expired?.(body.error);return;}
   if(response.status===403){access=null;link.hidden=true;link.dataset.accessPending='true';$('adiagList').replaceChildren();error(body.error||'Acesso permitido somente a administradores.');return;}
   if(!response.ok)throw new Error(body.error||'Não foi possível consultar os relatórios.');
   const rows=Array.isArray(body.reports)?body.reports:[];render(rows);loaded=true;
   $('adiagStatus').textContent=rows.length+(rows.length===1?' relatório':' relatórios')+(rows.length>=100?' (os 100 mais recentes)':'')+' · atualizado às '+new Date().toLocaleTimeString('pt-BR');
  }catch(e){if(controller!==abort)return;error(e.name==='AbortError'?'A consulta demorou a responder. Tente novamente.':e.message);}
  finally{clearTimeout(timeout);if(controller===abort)controller=null;$('adiagRefresh').disabled=false;root.removeAttribute('aria-busy');}
 }
 function route(){if(open()&&!loaded&&!controller)refresh();}
 // Encadeia com o Diagnóstico de reprodução: app.js chama um único setAccess.
 const previous=window.ELVANOQ_DIAGNOSTICS;
 window.ELVANOQ_DIAGNOSTICS={setAccess(value){try{previous?.setAccess(value);}finally{access=value?.role==='admin'?value:null;link.dataset.accessPending=access?'false':'true';link.hidden=!access;if(!access){loaded=false;$('adiagList').replaceChildren();}route();}}};
 $('adiagFilters').addEventListener('submit',e=>{e.preventDefault();refresh();});
 for(const id of ['adiagReason','adiagDays'])$(id).addEventListener('change',()=>refresh());
 new MutationObserver(route).observe(root,{attributes:true,attributeFilter:['hidden']});window.addEventListener('hashchange',route);document.addEventListener('visibilitychange',route);
})();
