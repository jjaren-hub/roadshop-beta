'use strict';
const $ = id => document.getElementById(id);
const phone = window.Phone;
const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const localDate = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let rows=[], editing=null, pending=null, timer, healthy=true, savingEntry=false;
function notifyUser(msg){$('message').textContent=msg;$('message').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('message').hidden=true,5000)}
window.notifyUser=notifyUser;
async function save(list){try{if(!healthy)throw Error();const checked=validate(list);const data=JSON.stringify(checked);if(phone){if(!phone.save(data))throw Error()}else await BookStore.setItem('roadshop-ledger-v1',data);rows=checked;render();return true}catch(error){alert(error.message || 'Could not save. Check your connection, space and entry details.');return false}}
function line(container,label,detail,value,action){const el=document.createElement(action?'button':'div');el.className='row';const wrap=document.createElement('span'),sub=document.createElement('small'),amount=document.createElement('b');wrap.textContent=label;sub.textContent=detail;wrap.append(sub);amount.textContent=value;el.append(wrap,amount);if(action)el.onclick=action;container.append(el)}
function ledgerRows(){
  const payments=WorkPayments.rows(JSON.parse(BookStore.getItem('roadshop-quotes-v1')||'[]'));
  const indexed=new Map(rows.map(row=>[row.id,row]));
  for(const payment of payments)indexed.set(payment.id,payment);
  return Array.from(indexed.values());
}
window.addEventListener('storage',event=>{if(event.key==='roadshop-quotes-v1')render()});
window.addEventListener('pageshow',event=>{if(event.persisted)render()});
function visibleLedgerRows(){return ledgerRows().filter(r=>r.date.startsWith($('month').value+'-')&&($('scope').value==='All trades'||r.trade===$('scope').value)).sort((a,b)=>b.date.localeCompare(a.date));}
function render(){
  const list=visibleLedgerRows();
  const t=totals(list);for(const k of ['income','expense','net'])$(k).textContent=money(t[k]);
  const ledger=$('rows'),cats=$('breakdown');ledger.replaceChildren();cats.replaceChildren();const sums=new Map();
  for(const r of list){line(ledger,r.category,[r.date,r.trade,r.ref,r.note].filter(Boolean).join(' · '),(r.type==='Expense'?'−':r.type==='Income'?'+':'↔ ')+money(r.cents*(r.sign||1)),()=>edit(r));for(const l of Finance.lines(r)){const key=l.classification+' · '+l.category;sums.set(key,(sums.get(key)||0)+l.cents*(r.sign||1))}}
  for(const [k,v] of [...sums].sort())line(cats,k,k.startsWith('Transfer')?'Excluded from profit':'',money(v));
  if(!list.length){ledger.textContent='No entries for this month.';cats.textContent='Category totals appear as you add entries.'}
}
function page(settings){$('book').hidden=settings;$('settings').hidden=!settings;$('home').setAttribute('aria-current',String(!settings));$('account').setAttribute('aria-current',String(settings));window.scrollTo(0,0);showPlan()}
function showPlan(){$('plan').textContent=phone?phone.plan():'All ledger features are unlocked during testing.';const p=phone?phone.monthlyPrice():'';$('price').textContent=p?p+' per month. Renews until canceled.':'Beta billing is disabled. See Billing for subscription status and exports.';for(const k of ['buy','refresh','manage'])$(k).hidden=!phone||phone.plan()==='Development edition';if(phone&&phone.canWrite())$('buy').hidden=true}
window.showPlan=showPlan;
const businessProfile=JSON.parse(BookStore.getItem(Planning.key)||'null');
const workspaceTrade=Planning.registry[businessProfile?.job]?.trade;
if(workspaceTrade){
  for(const id of ['scope','trade']){
    const select=$(id);select.replaceChildren(new Option(workspaceTrade,workspaceTrade));
    select.disabled=true;
  }
}
function customCategoryVisibility(focus=false){
  const field=$('custom-category'),show=$('category').value===''&&!$('category').disabled;
  $('custom-category-label').hidden=!show;field.disabled=!show;field.required=show;
  if(focus&&show)field.focus();
}
function options(){const cat=$('category');cat.replaceChildren();for(const s of entryCategoryOptions($('trade').value,$('type').value,rows))cat.add(new Option(s,s));cat.add(new Option('+ Add custom category',''));$('custom-category').value='';customCategoryVisibility();}
$('category').onchange=()=>customCategoryVisibility(true);
function edit(r){
  if(!healthy)return notifyUser('Local records could not be read. Export a backup first.');
  if(phone&&!phone.canWrite()&&!r){page(true);return}
  const mode=r?Finance.entryMode(r,businessProfile,rows):'simple';
  editing=r?.id??null;$('title').textContent=r?(mode==='linked'?'Entry details':'Edit entry'):'New entry';
  const tr=r?.trade??workspaceTrade??($('scope').value==='Mechanic'?'Mechanic':'Trucking');
  if(!Array.from($('trade').options).some(o=>o.value===tr))$('trade').add(new Option(tr,tr));
  $('trade').value=tr;$('type').value=r?.type??'Income';options();
  if(r&&!Array.from($('category').options).some(o=>o.value===r.category))$('category').add(new Option(r.category,r.category));
  if(r)$('category').value=r.category;
  $('amount').value=r?(r.cents/100).toFixed(2):'';const today=localDate();$('date').value=r?.date??(today.startsWith($('month').value)?today:$('month').value+'-01');$('ref').value=r?.ref??'';$('note').value=r?.note??'';
  const locked=mode!=='simple'||!!(phone&&!phone.canWrite());
  for(const k of ['trade','type','category','amount','date','ref','note'])$(k).disabled=locked||(k==='trade'&&!!workspaceTrade);
  customCategoryVisibility();
  const quotePayment=!!r&&r.id.startsWith('payment-');
  $('saveEntry').hidden=locked;$('remove').hidden=!r||!!(phone&&!phone.canWrite())||(!quotePayment&&!Finance.canDeleteMistake(r,businessProfile,rows));
  $('remove').textContent=quotePayment?'Delete mistaken payment':r&&Finance.canDeleteMistake(r,businessProfile,rows)&&Finance.deletionIds(r,businessProfile,rows).length===2?'Delete correction pair':'Delete entry';
  $('entryNotice').hidden=!locked;$('entryNotice').textContent=quotePayment?'Payment from a quote. Delete mistaken payment will undo the full receipt, not just this category.':mode==='linked'?'Linked or reversed entry. Correct it in its original module.':mode==='advanced'?'Special accounting details or split amounts. Open the full editor to change this safely.':'Read-only entry.';
  $('fullEntry').hidden=!r||mode==='simple';$('fullEntry').href='finance.html?tab=ledger&entry='+encodeURIComponent(r?.id||'');$('fullEntry').textContent=mode==='linked'?'View full transaction details':'Open full editor';
  $('editor').showModal();
}
function ask(title,detail,fn){$('question').textContent=title;$('detail').textContent=detail;pending=fn;$('confirm').showModal()}
function receiveBackup(raw){try{const obj=JSON.parse(raw);if(obj.format!=='roadshop-v1')throw Error();const incoming=validate(obj.entries),known=new Set(rows.map(r=>r.id)),fresh=incoming.filter(r=>!known.has(r.id));if(!fresh.length)return notifyUser('No new entries in this backup.');ask('Import '+fresh.length+' entries?',(incoming.length-fresh.length)+' matching entries will keep their current version.',async()=>{if(await save([...rows,...fresh]))notifyUser('Backup imported.')})}catch{notifyUser('Invalid backup. Your current records are safe.')}}
window.receiveBackup=receiveBackup;
async function commitLedgerEntry(r,entryId){if(!Finance.day(r.date)||r.date>localDate())return alert('Enter actual transaction date.');const old=entryId?rows.find(x=>x.id===entryId):null;if(entryId&&(!old||Finance.entryMode(old,businessProfile,rows)!=='simple'))return notifyUser('This entry must be corrected in its original module.');let next=r;try{if(old)next=Finance.editSimple(old,r,businessProfile,rows)}catch(e){return alert(e.message)}if(Finance.duplicate(next,ledgerRows().filter(x=>x.id!==r.id))&&!confirm('Possible duplicate. Confirm this is a separate transaction.'))return;if(await save(entryId?rows.map(old=>old.id===entryId?next:old):[...rows,next])){$('month').value=r.date.slice(0,7);if($('scope').value!=='All trades')$('scope').value=r.trade;render();return true}}
$('form').onsubmit=async e=>{e.preventDefault();if(savingEntry||$('saveEntry').hidden)return;savingEntry=true;$('saveEntry').disabled=true;$('remove').disabled=true;try{const cents=parseAmount($('amount').value);if(!cents)return alert('Enter a positive amount with up to two decimal places.');const r={id:editing??crypto.randomUUID(),cents};for(const k of ['trade','type','category','date','ref','note'])r[k]=$(k).value.trim();if(!r.category){r.category=$('custom-category').value.trim();if(!r.category||r.category.length>100){$('custom-category').focus();return alert('Enter a category name of 1–100 characters.');}}if(await commitLedgerEntry(r,editing))$('editor').close();}finally{savingEntry=false;$('saveEntry').disabled=false;$('remove').disabled=false}};
$('remove').onclick=()=>{if(savingEntry||!healthy||phone&&!phone.canWrite())return;
  const projected=ledgerRows().find(x=>x.id===editing&&x.id.startsWith('payment-'));
  if(projected){ask('Delete mistaken quote payment?',WorkPayments.correctionMessage,async()=>{if(savingEntry)return;savingEntry=true;$('remove').disabled=true;try{
    const next=WorkPayments.correct(JSON.parse(BookStore.getItem('roadshop-quotes-v1')||'[]'),projected.ref,rows,JSON.parse(BookStore.getItem(Planning.key)||'null'));
    next.forEach(q=>Q.validate(q,true));await BookStore.setItem('roadshop-quotes-v1',JSON.stringify(next));$('editor').close();render();notifyUser('Mistaken payment removed. Quote is unpaid.');
  }catch(e){alert(e.message)}finally{savingEntry=false;$('remove').disabled=false}});return;}
  const r=rows.find(x=>x.id===editing);if(!r||!Finance.canDeleteMistake(r,businessProfile,rows))return notifyUser('This entry cannot be removed here.');const pair=Finance.deletionIds(r,businessProfile,rows).length===2;ask(pair?'Delete correction pair?':'Delete this entry?',pair?'The original and mistaken correction will both be permanently removed. Totals will stay the same.':'This permanently removes the mistaken entry and updates totals. This cannot be undone.',async()=>{if(savingEntry)return;savingEntry=true;try{if(await save(Finance.deleteMistake(r,businessProfile,rows)))$('editor').close()}catch(e){alert(e.message)}finally{savingEntry=false}})};
$('cancel').onclick=()=>$('confirm').close();$('accept').onclick=()=>{$('confirm').close();pending?.();pending=null};
$('filter-ledger').onclick=()=>{location.href='finance.html?tab=ledger';};
$('export-ledger').onclick=()=>{try{if(!healthy)throw Error('Ledger could not be read.');const columns=['id','date','trade','classification','category','amount','party','method','ref','note','vehicle','equipment','settlement','job','source','externalId','sign','billKey','reversalOf','splits'];const data=visibleLedgerRows().map(r=>columns.map(k=>k==='amount'?(r.cents/100).toFixed(2):k==='sign'?(r.sign===-1?'-1':'1'):Finance.csvCell(k==='classification'?Finance.kind(r):k==='splits'?JSON.stringify(r.splits||[]):r[k]??'')).join(','));const a=document.createElement('a'),url=URL.createObjectURL(new Blob([columns.join(',')+'\r\n'+data.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='earnkeep-ledger-'+$('month').value+'.csv';a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notifyUser('CSV exported.')}catch(e){notifyUser(e.message||'Could not export ledger.')}};
$('backup').onclick=()=>{if(phone)return phone.backup();const a=document.createElement('a');a.download='earnkeep-backup.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'roadshop-v1',entries:rows})],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('restore').onclick=()=>{if(phone&&!phone.canWrite())return notifyUser('An active subscription is required to import entries.');if(phone)phone.restore();else $('file').click()};
$('file').onchange=async()=>{const f=$('file').files[0];if(f&&f.size<=12*1024*1024+128)receiveBackup(await f.text());else notifyUser('File is too large.');$('file').value=''};
$('add').onclick=()=>{
  edit(null);if(!$('editor').open)return;
  const description=$('short-description').value.trim();
  $('type').value=$('short-type').value;options();
  if(description){$('category').value=[...$('category').options].some(o=>o.value===description)?description:'';customCategoryVisibility();$('custom-category').value=description;}
  $('amount').value=$('short-amount').value;
};$('close').onclick=()=>$('editor').close();$('trade').onchange=$('type').onchange=options;$('scope').onchange=$('month').onchange=render;$('account').onclick=()=>page(true);$('home').onclick=()=>page(false);$('buy').onclick=()=>phone.subscribe();$('manage').onclick=()=>phone.manage();$('refresh').onclick=()=>phone.refreshPlan();
$('month').value=localDate().slice(0,7);try{rows=validate(JSON.parse(phone?phone.read():BookStore.getItem('roadshop-ledger-v1')||'[]'))}catch{healthy=false;notifyUser('Could not read the ledger. Editing is disabled to protect existing records.')}page(new URLSearchParams(location.search).get('settings')==='1');render();

function shortTrade(){return workspaceTrade||($('scope').value==='Mechanic'?'Mechanic':'Trucking');}
function suggestCategories(){
  const choices=entryCategoryOptions(shortTrade(),$('short-type').value,rows);
  $('short-categories').replaceChildren(...choices.map(value=>new Option(value,value)));
}
$('short-type').addEventListener('change',suggestCategories);
$('scope').addEventListener('change',suggestCategories);
suggestCategories();
$('inline-entry').onsubmit=async event=>{
  event.preventDefault();
  if(savingEntry||!healthy)return;
  if(BookStore.readOnly||phone&&!phone.canWrite())return notifyUser('An active subscription is required to add entries.');
  const category=$('short-description').value.trim(),cents=parseAmount($('short-amount').value);
  if(!category){$('short-description').focus();return notifyUser('Enter a description.');}
  if(!cents){$('short-amount').focus();return notifyUser('Enter a positive amount with up to two decimal places.');}
  const row={id:crypto.randomUUID(),category,cents,type:$('short-type').value,trade:shortTrade(),date:localDate(),ref:'',note:''};
  const submit=event.currentTarget.querySelector('button');savingEntry=true;submit.disabled=true;
  try{
    if(await commitLedgerEntry(row,null)){
      $('short-description').value='';$('short-amount').value='';suggestCategories();
      notifyUser('Transaction added.');$('short-description').focus();
    }
  }finally{savingEntry=false;submit.disabled=false;}
};
