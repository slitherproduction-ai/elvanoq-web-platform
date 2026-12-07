(() => {
 'use strict';
 const form=document.getElementById('modelFilters');if(!form)return;
 const rows=Array.from(document.querySelectorAll('#modelRows tr'));
 const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const query=document.getElementById('modelQuery');
 const fields=[['category','modelCategory'],['brand','modelBrand'],['system','modelSystem'],['year','modelYear']].map(([key,id])=>({key,element:document.getElementById(id)}));
 fields.forEach(({key,element})=>Array.from(new Set(rows.map(row=>row.dataset[key]))).sort((a,b)=>key==='year'?Number(b)-Number(a):a.localeCompare(b,'pt-BR')).forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;element.append(option);}));
 const search=rows.map(row=>normalize(row.textContent));
 function filter(){const term=normalize(query.value);let count=0;rows.forEach((row,i)=>{row.hidden=!!((term&&!search[i].includes(term))||fields.some(({key,element})=>element.value&&row.dataset[key]!==element.value));if(!row.hidden)count++;});document.getElementById('modelCount').textContent=count+' de '+rows.length+' referências';document.getElementById('modelEmpty').hidden=count!==0;}
 form.addEventListener('submit',event=>event.preventDefault());form.addEventListener('input',filter);form.addEventListener('change',filter);form.addEventListener('reset',()=>{query.value='';fields.forEach(({element})=>element.value='');filter();});
 form.hidden=false;filter();
})();
