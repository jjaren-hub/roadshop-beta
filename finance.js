'use strict';
const F=Finance,$=id=>document.getElementById(id),view=$('finance-view'),feedback=$('feedback');
const key='roadshop-ledger-v1';let rows=validate(JSON.parse(BookStore.getItem(key)||'[]'));let profile=JSON.parse(BookStore.getItem(Planning.key)||'null');const requestedTab=new URLSearchParams(location.search).get('tab');let tab=['ledger','bills','reconcile'].includes(requestedTab)?requestedTab:'dash',busy=false;
const quotes=()=>JSON.parse(BookStore.getItem('roadshop-quotes-v1')||'[]');
const payments=()=>WorkPayments.rows(quotes());
const all=()=>[...new Map([...rows,...payments()].map(r=>[r.id,r])).values()];
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const dollars=n=>(n/100).toFixed(2);
const id=()=>crypto.randomUUID();
const trade=()=>Planning.registry[profile?.job]?.trade||'Other business';
function el(p,t,s){const n=document.createElement(t);if(s!==undefined)n.textContent=s;p.append(n);return n}
function button(p,s,fn){const n=el(p,'button',s);n.type='button';n.onclick=async()=>{if(busy)return;try{await fn()}catch(e){(n.closest('dialog')?.querySelector('.entry-feedback')||feedback).textContent=e.message||'Could not complete action.'}};return n}
function input(p,label,value='',type='text',choices){const w=el(p,'label',label),n=el(w,choices?'select':'input');if(choices)for(const c of choices)n.add(new Option(Array.isArray(c)?c[1]:c,Array.isArray(c)?c[0]:c));else n.type=type;n.value=value??'';n.setAttribute('aria-label',label);return n}
function section(p,title){const n=el(p,'section');n.className='card';el(n,'h2',title);return n}
function panel(title){view.replaceChildren();el(view,'h2',title);return view}
async function save(next){if(busy)throw Error('Save in progress');busy=true;try{const checked=validate(next);await BookStore.setItem(key,JSON.stringify(checked));rows=checked;feedback.textContent='Saved.'}finally{busy=false}}
async function saveProfile(next){if(busy)throw Error('Save in progress');busy=true;try{await BookStore.setItem(Planning.key,JSON.stringify(next));profile=next;feedback.textContent='Bill settings saved.'}finally{busy=false}}
const labels={revenue:'Revenue',expense:'Operating expense',interest:'Interest expense',principal:'Loan principal',capital:'Capital purchase',escrow_out:'Escrow contribution',escrow_in:'Escrow release',owner_draw:'Owner withdrawal',owner_contribution:'Owner contribution',sales_tax:'Sales tax collected',sales_tax_paid:'Sales tax remitted',savings_out:'Savings transfer out',savings_in:'Savings transfer in',other_transfer:'Other transfer (direction unknown)'};
const historicalClassification=k=>k==='sales_tax'||k==='sales_tax_paid';
const entryClasses=selected=>Object.entries(labels).filter(([k])=>!historicalClassification(k)||k===selected);
const type=k=>F.classes[k][0]===1?'Income':F.classes[k][0]===-1?'Expense':'Transfer';
function entryDialog(title){const old=$('finance-entry-dialog');if(old){old.close();old.remove()}const d=el(document.body,'dialog');d.id='finance-entry-dialog';d.className='ledger-editor-dialog';const heading=el(d,'h2',title);heading.id='finance-entry-title';d.setAttribute('aria-labelledby',heading.id);const message=el(d,'p');message.className='entry-feedback';message.setAttribute('role','status');d.addEventListener('close',()=>d.remove(),{once:true});return d}
let fuelReadingRows,fuelReadingCache;
function savedFuelReading(r){
 if(rows!==fuelReadingRows){fuelReadingRows=rows;fuelReadingCache=Trucking.fuelReadings(rows);}
 return fuelReadingCache.get(r.id);
}
function entryInfo(p,r){if(r.fuel){
 const f=r.fuel,odometer=Number.isSafeInteger(f.odometer)&&f.odometer>=0?f.odometer.toLocaleString('en-US')+' mi':'unavailable';
 el(p,'p','Truck '+r.vehicle+' · Odometer '+odometer+' · '+f.gallons+' gal @ USD '+f.price+'/gal · '+Trucking.fuelEconomyLabel(savedFuelReading(r)));
 }el(p,'p',[r.date,r.trade,labels[F.kind(r)],r.party,r.method,r.ref,r.billKey].filter(Boolean).join(' · '));if(r.note)el(p,'p',r.note);if(r.splits)for(const s of r.splits)el(p,'p',s.category+' · '+labels[s.classification]+' · '+money(s.cents));for(const a of r.receipts||[])button(p,'Download '+a.name,()=>downloadData(a));if(r.audit?.length){const details=el(p,'details');el(details,'summary','Audit history');for(const a of r.audit)el(details,'p',a.at+' · '+a.action+' · '+a.detail)}}
function entryActions(p,r,close){
 if(r.id.startsWith('payment-')){
  el(p,'small','Generated from a paid quote. Correct the whole receipt, not individual categories.');
  const del=button(p,'Delete mistaken payment',async()=>{if(!confirm(WorkPayments.correctionMessage))return;busy=true;try{
    const next=WorkPayments.correct(quotes(),r.ref,rows,profile);next.forEach(q=>Q.validate(q,true));await BookStore.setItem('roadshop-quotes-v1',JSON.stringify(next));
    close?.();render();feedback.textContent='Mistaken payment removed. Quote is unpaid.';
  }finally{busy=false}});del.className='danger-action';return;
 }
 if(F.linkedForDeletion(r,profile,rows)){if(F.canDeleteMistake(r,profile,rows)){const del=button(p,'Delete correction pair',()=>removeMistakenEntry(r,close));del.className='danger-action';return;}el(p,'small',r.id.startsWith('payment-')?'Generated from a paid quote. Manage in Quotes.':r.sign===-1?'Reversal of '+r.reversalOf:rows.some(x=>x.reversalOf===r.id)?'This transaction has been reversed.':'Linked transaction. Correct it in the original module to preserve reconciliation.');return;}
if(r.fuel&&r.source==='trucking-fuel')button(p,'Edit fuel purchase',()=>{close?.();fuelEditor(r)});
const del=button(p,'Delete entry',()=>removeMistakenEntry(r,close));del.className='danger-action';
button(p,'Reverse',async()=>{const d=prompt('Reversal date (YYYY-MM-DD)',today());if(!d)return;if(!F.day(d)||d<r.date||d>today())throw Error('Reversal date must be between original date and today.');if(!confirm('Record a reversing entry? Original will remain in history.'))return;if(F.linkedForDeletion(r,profile,rows))throw Error('Linked or already reversed transaction.');await save([...rows,F.reverse(r,d,id())]);close?.();render()});}
async function removeMistakenEntry(r,close){const ids=F.deletionIds(r,profile,rows);const detail=ids.length===2?'Permanently delete the mistaken original entry and its correction? Both records will disappear and totals will stay the same.':('Permanently delete this '+r.category+' entry for '+money(r.cents)+'? This cannot be undone. '+(r.fuel?'Other fuel items at this stop are unchanged.':'No money will be refunded.'));if(!confirm(detail))return;await save(F.deleteMistake(r,profile,rows));close?.();render();feedback.textContent='Mistaken entry permanently deleted.';}
function openEntry(r){if(!r.fuel&&!F.linkedForDeletion(r,profile,rows))return editor(r);const d=entryDialog('Entry details');el(d,'h3',r.category+' · '+money(r.cents*(r.sign||1)));entryInfo(d,r);entryActions(d,r,()=>d.close());if(r.id.startsWith('payment-')){const a=el(d,'a','Open Quotes');a.href='quotes.html?quote='+encodeURIComponent(r.ref)}button(d,'Close',()=>d.close());d.showModal()}
function record(p,r){const b=section(p,'');b.classList.add('ledger-tap-card');const h=b.querySelector('h2');const open=button(h,r.category+' · '+money(r.cents*(r.sign||1)),()=>openEntry(r));open.className='ledger-row-open';
  const label=el(open,'span',r.category),amount=el(open,'b',money(r.cents*(r.sign||1)));
  el(label,'small',r.date);
  open.replaceChildren(label,amount);
  open.setAttribute('aria-label',r.category+' · '+amount.textContent);
  const details=el(b,'details');details.className='transaction-detail';
  const summary=el(details,'summary','Details');summary.setAttribute('aria-label','Details for '+r.category+' on '+r.date);
  entryInfo(details,r);
  const corrected=rows.some(x=>x.reversalOf===r.id&&x.sign===-1);if(r.sign===-1||corrected){el(b,'small',F.canDeleteMistake(r,profile,rows)?'Mistaken entry correction pair.':'Reversal — retained for audit history.');if(F.canDeleteMistake(r,profile,rows)){const del=button(details,'Delete correction pair',()=>removeMistakenEntry(r));del.className='danger-action';}}else if(F.canDeleteMistake(r,profile,rows)){const actions=el(details,'div');actions.className='actions';if(r.fuel&&r.source==='trucking-fuel')button(actions,'Edit fuel purchase',()=>fuelEditor(r));else if(!r.fuel)button(actions,'Edit',()=>openEntry(r));const del=button(actions,'Delete entry',()=>removeMistakenEntry(r));del.className='danger-action';}else if(r.id.startsWith('payment-'))button(details,'Manage payment',()=>openEntry(r));b.addEventListener('click',e=>{if(!e.target.closest('button,a,input,select,textarea,summary,details'))openEntry(r)});}
function downloadData(a){const link=document.createElement('a');link.href=a.data;link.download=a.name;link.click()}

function splitEditor(parent,amount,classification,category,existing){
  const group=el(parent,'details');
  group.open=existing.length>0;
  el(group,'summary','Split transaction across categories');
  const list=el(group,'div'), controls=[];
  const status=el(group,'p');status.setAttribute('role','status');
  function update(){
    if(!controls.length){status.textContent='Use a split when one payment covers multiple categories.';return;}
    try{
      const allocated=controls.reduce((sum,row)=>sum+F.cents(row.amount.value||'0'),0);
      const difference=F.cents(amount.value||'0')-allocated;
      status.textContent=difference<0?money(-difference)+' over the transaction amount':money(difference)+' left to allocate';
    }catch{status.textContent='Enter dollars with up to two decimal places.';}
  }
  function add(value={}){
    const line=el(list,'fieldset');el(line,'legend','Split line');
    const row={category:input(line,'Split category',value.category||''),classification:input(line,'Split classification',value.classification||classification.value,'text',entryClasses(value.classification||classification.value)),amount:input(line,'Split amount ($)',value.cents?dollars(value.cents):'')};
    row.amount.inputMode='decimal';
    row.amount.oninput=update;controls.push(row);
    button(line,'Remove line',()=>{controls.splice(controls.indexOf(row),1);line.remove();update()});update();
  }
  for(const item of existing)add(item);
  button(group,'Add split line',()=>{
    if(controls.length>=50)throw Error('Use at most 50 split lines.');
    if(!controls.length){add({category:category.value});}add();
  });
  amount.addEventListener('input',update);update();
  return ()=>{
    if(controls.length===1)throw Error('Add a second split line or remove the remaining line to save without a split.');
    const lines=controls.map(row=>{
      if(!row.category.value.trim()||!F.safe(F.cents(row.amount.value||'0')))throw Error('Give every split a category and a positive amount.');
      return {category:row.category.value.trim(),classification:row.classification.value,cents:F.cents(row.amount.value)};
    });
    if(lines.length&&lines.reduce((sum,line)=>sum+line.cents,0)!==F.cents(amount.value))throw Error('Allocate the full transaction amount before saving.');
    return lines;
  };
}
function fuelEditor(original=null){
 const d=entryDialog(original?'Edit fuel purchase':'Add Fuel'),p=el(d,'div');p.id='finance-editor';p.className='fuel-entry';
 const data=Trucking.state(profile),fuel=original?.fuel;
 if(!data.trucks.length){el(p,'p','Add a truck before recording fuel.');const link=el(p,'a','Manage trucks');link.href='trucking.html?tab=fleet';button(p,'Cancel',()=>d.close());d.showModal();return;}
 const preference='earnkeep:last-fuel-truck:'+BookStore.ownerId+':'+BookStore.id;
 let rememberedTruck='';
 try{rememberedTruck=localStorage.getItem(preference)||'';}catch{}
 const originalTruck=data.trucks.find(t=>fuel?.truckId?t.id===fuel.truckId:t.name===original?.vehicle||t.id===original?.vehicle);
 const truckId=original?originalTruck?.id||'':data.trucks.find(t=>t.id===rememberedTruck)?.id||(data.trucks.length===1?data.trucks[0].id:'');
 const f={truckId:input(p,'Truck',truckId,'text',[['','Choose truck'],...data.trucks.map(t=>[t.id,t.name])]),date:input(p,'Date',original?.date||today(),'date'),location:input(p,'Location',original?.party||'')};
 f.odometer=input(p,'Truck odometer',fuel?.odometer??'','number');
 f.odometer.step='1';f.odometer.min='0';f.odometer.inputMode='numeric';f.date.max=today();
 const products=[];
 const addProduct=(parent,label,key)=>{
  const gallons=f[key+'Gallons']=input(parent,label+' gallons',fuel?.gallons??'','number');
  const price=f[key+'Price']=input(parent,label+' price ($/gal)',fuel?.price??'','number');
  for(const control of [gallons,price]){control.step='any';control.min='0';control.inputMode='decimal';}
  const fullLabel=el(parent,'label');const full=f[key+'Full']=el(fullLabel,'input');
  full.type='checkbox';full.checked=fuel?.filledToFull===true;
  fullLabel.append(' '+label+' filled to full?');
  products.push({gallons,price});
 };
 if(!original||original.category==='Diesel')addProduct(p,'Diesel','diesel');
 if(original?.category==='DEF')addProduct(p,'DEF','def');
 if(!original){
  const supplemental=el(p,'details');el(supplemental,'summary','Add DEF');
  const fields=el(supplemental,'div');fields.className='fuel-def-fields';
  addProduct(fields,'DEF','def');
 }
 f.loadId=input(p,'Load number','','text',[['','No load / unassigned']]);
 f.loadId.parentElement.className='fuel-load-field';
 const finder=el(p,'details');el(finder,'summary','Search older loads');
 const search=input(finder,'Search by load number or city','','search');
 const searchStatus=el(finder,'p');searchStatus.setAttribute('role','status');
 const status=el(p,'p');status.className='fuel-total';status.setAttribute('aria-live','polite');
 const values=()=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.type==='checkbox'?v.checked:v.value.trim()]));
 const active=load=>!['Delivered','Paid'].includes(load.stage);
 function choices(selected=f.loadId.value){
  const truck=data.trucks.find(x=>x.id===f.truckId.value);
  const history=data.loads.filter(x=>x.kind==='record'&&x.truck===truck?.name).sort((a,b)=>{
   if(active(a)!==active(b))return active(a)?-1:1;
   const date=active(a)?'pickupDate':'deliveryDate';
   return (b[date]||'').localeCompare(a[date]||'')||b.number.localeCompare(a.number);
  });
  const query=finder.open?search.value.trim().toLowerCase():'';
  const results=history.filter(load=>[load.number,load.pickupCity,load.deliveryCity].some(value=>value?.toLowerCase().includes(query)));
  const pinned=history.find(load=>load.id===selected)||(selected&&selected===fuel?.loadId&&truck?.id===originalTruck?.id?{id:selected,number:original.ref||'Previously assigned load'}:null);
  const visible=results.slice(0,5);
  if(pinned&&!visible.some(load=>load.id===selected)){if(visible.length===5)visible.pop();visible.push(pinned);}
  f.loadId.replaceChildren(new Option('No load / unassigned',''),...visible.map(load=>new Option(load.number,load.id)));
  if(pinned)f.loadId.value=selected;
  searchStatus.textContent=query?(results.length?results.length+' matching load'+(results.length===1?'':'s')+'. Select a load above.':'No matching loads.'):'';
 }
 function recalc(){
  const total=products.reduce((n,x)=>n+Math.round(Number(x.gallons.value)*Number(x.price.value)*100),0);
  status.textContent='Purchase total: '+money(total);
 }
 f.truckId.onchange=()=>{
  if(!original)try{localStorage.setItem(preference,f.truckId.value);}catch{}
  search.value='';choices('');
 };
 search.oninput=()=>choices();
 finder.addEventListener('toggle',()=>choices());
 for(const {gallons,price} of products){gallons.oninput=recalc;price.oninput=recalc;}
 choices(fuel?.loadId);recalc();
 button(p,original?'Save fuel changes':'Save Fuel Purchase',async()=>{
  if(original&&(!rows.some(r=>r.id===original.id)||F.linkedForDeletion(original,profile,rows)))throw Error('This transaction is unavailable, linked or reversed.');
  const q=Trucking.fuelPurchase(values(),data,rows,today(),id,original),others=all().filter(r=>r.id!==original?.id);
  const reversals=new Set(others.filter(r=>r.sign===-1).map(r=>r.reversalOf));
  const duplicate=q.added.some(r=>(!original||r.cents!==original.cents||r.date!==original.date||r.vehicle!==original.vehicle)&&(F.duplicate(r,others)||others.some(x=>x.sign!==-1&&!reversals.has(x.id)&&x.vehicle===r.vehicle&&x.date===r.date&&F.kind(x)==='expense'&&x.category===r.category&&x.cents===r.cents)));
  if(duplicate&&!confirm('Possible matching fuel expense already exists. Confirm this is a separate purchase.'))return;
  await save(original?rows.map(r=>r.id===original.id?q.added[0]:r):[...rows,...q.added]);
  d.close();tab='ledger';render();feedback.textContent=original?'Fuel purchase updated.':'Fuel purchase saved.';
 }).classList.add('fuel-save');button(p,'Cancel',()=>d.close()).classList.add('fuel-cancel');d.showModal();
}
function editor(r={},bill=null,quick=''){if(quick==='fuel'&&profile?.job==='truck')return fuelEditor();if(r.id&&(r.fuel||F.linkedForDeletion(r,profile,rows)))return openEntry(r);const d=entryDialog(r.id?'Edit entry':quick==='fuel'?'Add Fuel':quick==='expense'?'Add expense':quick==='income'?'Add income':'New entry');const p=el(d,'div');p.id='finance-editor';const classification=input(p,'Accounting classification',F.kind(r.type?r:{type:'Expense'}),'text',entryClasses(r.type?F.kind(r):null));const category=input(p,'Category (custom allowed)',r.category||bill?.name||'');const amount=input(p,'Amount ($)',r.cents?dollars(r.cents):bill?.amount??'');const date=input(p,'Transaction date',r.date||today(),'date');
amount.inputMode='decimal';
const extra=el(p,'details');el(extra,'summary','References and import details');
const fields={};for(const [k,s] of [['party','Vendor / customer'],['method','Payment method'],['ref','Reference'],['note','Notes'],['vehicle','Vehicle'],['equipment','Equipment'],['settlement','Settlement'],['job','Job'],['source','Import source'],['externalId','External transaction ID']])fields[k]=quick&&k==='vehicle'?input(p,'Truck',r[k]||'','text',[['','Unassigned'],...(profile.trucking?.trucks||[]).map(t=>[t.name,t.name])]):input(['party','method','note'].includes(k)?p:extra,s,r[k]||'');
const ts=input(extra,'Trade',r.trade||trade(),'text',Object.keys(categories));if(profile?.job)ts.disabled=true;
if(quick)el(p,'small','Record actual paid charges only. If a charge is already in a settlement or the ledger, do not enter it again.');
const splitRows=splitEditor(p,amount,classification,category,r.splits||[]);
p.append(extra);let receipts=[...(r.receipts||[])];const names=el(p,'div');function show(){names.replaceChildren();for(const a of receipts){el(names,'p',a.name);button(names,'Remove '+a.name,()=>{receipts=receipts.filter(x=>x!==a);show()})}}show();
button(p,'Save confirmed transaction',async()=>{const k=classification.value;if(!category.value.trim()){category.focus();throw Error('Enter a category, such as supplies or service income.')}if(!F.safe(F.cents(amount.value))){amount.focus();throw Error('Enter an amount greater than zero.')}const x={...r,id:r.id||id(),trade:ts.value,type:type(k),classification:k,category:category.value.trim(),cents:F.cents(amount.value),date:date.value,receipts,sign:1};for(const [k,v] of Object.entries(fields))x[k]=v.value.trim();if(bill)x.billKey=bill.key;const allocations=splitRows();if(allocations.length)x.splits=allocations;else delete x.splits;if(!F.day(x.date)||x.date>today())throw Error('Enter actual transaction date.');F.check(x);if(!F.safe(x.cents))throw Error('Amount must be positive.');const others=all().filter(y=>y.id!==x.id);const dup=F.duplicate(x,others);if(dup&&(x.billKey&&dup.billKey===x.billKey||x.externalId&&x.externalId===dup.externalId))throw Error('This payment or external transaction is already recorded.');if(dup&&!confirm('Possible duplicate: '+dup.category+' on '+dup.date+'. Confirm this is a separate transaction.'))return;
x.audit=F.audit(r,r.id?'edited':'created',r.id?JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k])=>!['audit','receipts'].includes(k)))):'Confirmed actual transaction');if(r.id&&(!rows.some(y=>y.id===r.id)||F.linkedForDeletion(r,profile,rows)))throw Error('This entry is unavailable, linked or reversed.');await save(r.id?rows.map(y=>y.id===r.id?x:y):[...rows,x]);d.close();tab='ledger';render()});button(p,'Cancel',()=>d.close());if(r.id)entryActions(p,r,()=>d.close());d.showModal()}
let start=today().slice(0,7)+'-01',end=today(),search='',sort='date-desc',filter='';
function filters(p,fn){const a=input(p,'From',start,'date'),b=input(p,'Through',end,'date');a.onchange=()=>{start=a.value;fn()};b.onchange=()=>{end=b.value;fn()}}
const filtered=()=>all().filter(r=>(!start||r.date>=start)&&(!end||r.date<=end));
let category='', minAmount='', maxAmount='', period='custom', ledgerPage=0;
function boundAmount(value){if(!value.trim())return null;const n=F.cents(value.replace(/^-/,''));
return value.startsWith('-')?-n:n}
function visibleTransactions(source=all()){return LedgerFilter.select(source,{start,end,classification:filter,category,min:boundAmount(minAmount),max:boundAmount(maxAmount),search,sort})}
function csvExport(list=visibleTransactions()){const columns=['id','date','trade','classification','category','amount','party','method','ref','note','vehicle','equipment','settlement','job','source','externalId','sign','billKey','reversalOf','splits'];const data=list.map(r=>columns.map(k=>(k==='sign'&&r.sign===-1?'-1':F.csvCell(k==='classification'?F.kind(r):k==='amount'?dollars(r.cents):k==='splits'?JSON.stringify(r.splits||[]):r[k]??''))).join(','));const a=document.createElement('a'),url=URL.createObjectURL(new Blob([columns.join(',')+'\n'+data.join('\n')],{type:'text/csv'}));a.href=url;a.download='earnkeep-transactions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

function ledger(){
 panel('Income and expense ledger');button(view,'Add transaction',()=>editor());
 const source=all(),box=el(view,'details');box.open=true;el(box,'summary','Filter transactions');
 const controls=el(box,'div');controls.className='ledger-filters';
 function update(){ledgerPage=0;ledger()}
 function control(label,value,change,choices,type='text'){
   const n=input(controls,label,value,type,choices);n.onchange=()=>{change(n.value);update()};return n;
 }
 const periods=['custom','all','today','yesterday','week','previous-week','month','previous-month','quarter','previous-quarter','year','previous-year'];
 control('Date range',period,v=>{period=v;if(v!=='custom')[start,end]=LedgerFilter.bounds(v,today())},periods.map(v=>[v,v.replace('-',' ')]));
 control('From',start,v=>{start=v;period='custom'},null,'date');control('Through',end,v=>{end=v;period='custom'},null,'date');
 control('Search',search,v=>search=v);
 control('Classification',filter,v=>filter=v,[['','All classifications'],['all-expenses','All expenses'],...Object.entries(labels).filter(([k])=>!historicalClassification(k)||all().some(row=>F.lines(row).some(line=>line.classification===k)))]);
 const categoryOptions=ledgerCategoryOptions(trade(),source.flatMap(r=>F.lines(r).map(l=>l.category)));
 control('Category',category,v=>category=v,[['','All categories'],...categoryOptions]);
 control('Minimum signed amount',minAmount,v=>minAmount=v);
 control('Maximum signed amount',maxAmount,v=>maxAmount=v);
 control('Sort',sort,v=>sort=v,['date','amount','description','category'].flatMap(k=>['asc','desc'].map(d=>[k+'-'+d,k+' '+(d==='asc'?'ascending':'descending')])));
 button(box,'Clear all filters',()=>{start=end=category=filter=minAmount=maxAmount=search='';period='all';sort='date-desc';update()});
 button(view,'Export complete ledger CSV',()=>csvExport(source));
 let list;
 try{if(start&&end&&end<start)throw Error('Through date must be on or after From.');
 if(minAmount&&maxAmount&&boundAmount(minAmount)>boundAmount(maxAmount))throw Error('Maximum must be at least the minimum.');
 list=visibleTransactions(source)}catch(e){el(view,'p',e.message);return}
 button(view,'Export filtered CSV',()=>csvExport(list));
 const t=F.total(list);
 el(view,'p','Filtered totals · '+list.length+' transactions · Income '+money(t.income)+' · Expenses '+money(t.expense)+' · Net profit '+money(t.net));
 if(!list.length){el(view,'p',source.length?'No matches. Change or clear the filters.':'Your ledger is empty.');return}
 const pages=Math.ceil(list.length/50);ledgerPage=Math.min(ledgerPage,pages-1);
 el(view,'p','Page '+(ledgerPage+1)+' of '+pages);
 for(const r of list.slice(ledgerPage*50,(ledgerPage+1)*50))record(view,r);
 if(ledgerPage>0)button(view,'Previous page',()=>{ledgerPage--;ledger()});
 if(ledgerPage+1<pages)button(view,'Next page',()=>{ledgerPage++;ledger()});
}
function render(){for(const name of ['dash','ledger','bills','reconcile'])$(name).setAttribute('aria-pressed',String(name===tab));if(tab==='ledger')ledger();else if(tab==='bills')bills();else if(tab==='reconcile')reconciliation();else dashboard()}
$('reconcile').onclick=()=>{tab='reconcile';render()};$('dash').onclick=()=>{tab='dash';render()};$('ledger').onclick=()=>{tab='ledger';render()};$('bills').onclick=()=>{tab='bills';render()};

function shift(d,n){const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function billList(){return profile?.bills||[]}
function billAmount(b,d){const changes=(b.changes||[]).filter(x=>x.date<=d).sort((a,z)=>z.date.localeCompare(a.date));const current={...b,...changes[0]};const override=b.adjustments?.[d];return override!==undefined?F.cents(override):F.estimate(current,Number(current.units)||0)}
function schedule(from,to){return billList().flatMap((b,i)=>F.occurrences(b,from,to).map(d=>({b,i,d,key:F.billKey(b,i,d),amount:billAmount(b,d)}))).sort((a,b)=>a.d.localeCompare(b.d))}
function saveBill(i,b){const p=JSON.parse(JSON.stringify(profile));p.bills=ensureIds();if(i<0)p.bills.push(b);else p.bills[i]=b;return saveProfile(p)}
function ensureIds(){return billList().map((b,i)=>({...b,id:F.billId(b,i)}))}
function billEditor(i=-1){if(!profile)throw Error('Complete a business profile first.');const b=i<0?{id:id(),name:'',category:'',frequency:'Monthly',due:today(),amount:'',variable:'fixed',status:'active'}:{...billList()[i],id:F.billId(billList()[i],i)};panel(i<0?'New recurring bill':'Edit recurring bill');const p=section(view,'Schedule and payment settings');p.id='finance-editor';const fields={};for(const [k,label,kind,choices] of [['name','Bill name','text'],['category','Expense category','text'],['frequency','Frequency','text',Object.keys(F.schedules)],['interval','Custom interval (days)','number'],['due','First scheduled date','date'],['end','End date (optional)','date'],['amount','Fixed amount ($)','text'],['classification','Accounting classification','text',entryClasses(b.classification).filter(([k])=>F.classes[k][1]<=0)],['variable','Variable basis','text',[['fixed','Fixed amount'],['mileage','Per mile'],['revenue','Percent of revenue'],['hours','Per billable hour'],['jobs','Per completed job']]],['rate','Rate ($ per unit or percent)','number'],['units','Expected activity per payment (revenue in cents)','number'],['remind','Reminder days before due','number'],['status','Status','text',['active','paused','cancelled']]])fields[k]=input(p,label,b[k]??({classification:'expense',status:'active',variable:'fixed',remind:3}[k]||''),kind,choices);const automatic=input(p,'Automatic payment (still requires reconciliation)',false,'checkbox');automatic.checked=!!b.automatic;
button(p,'Save schedule',async()=>{const x={...b};for(const [k,v] of Object.entries(fields))x[k]=v.value.trim();x.automatic=automatic.checked;if(!x.name||!x.category||!F.day(x.due)||x.end&&(!F.day(x.end)||x.end<x.due)||!Object.hasOwn(F.schedules,x.frequency)||x.frequency==='Custom days'&&(!Number.isInteger(+x.interval)||+x.interval<1||+x.interval>3650))throw Error('Check name, category and schedule dates.');if(x.variable==='fixed'&&!F.safe(F.cents(x.amount)))throw Error('Enter a positive fixed amount.');if(x.variable!=='fixed'&&(!x.rate||!Number.isFinite(+x.rate)||+x.rate<0||!Number.isFinite(+x.units)||+x.units<0))throw Error('Enter valid rate and expected units.');if(!Number.isInteger(+x.remind)||+x.remind<0||+x.remind>365)throw Error('Reminder must be 0–365 days.');if(i>=0&&rows.some(r=>r.billKey?.startsWith(b.id+'@'))&&(x.due!==b.due||x.frequency!==b.frequency||x.interval!==String(b.interval||'')))throw Error('This bill has payment history. Cancel it and create a new schedule to change its recurrence.');if(i>=0&&(x.amount!==String(b.amount||'')||x.rate!==String(b.rate||'')||x.variable!==(b.variable||'fixed'))&&rows.some(r=>r.billKey?.startsWith(b.id+'@')))throw Error('Use Future amount adjustment to preserve history.');await saveBill(i,x);render()});button(p,'Cancel',render)}
function payment(x){const {b,i,d,key}=x;if(F.paid(key,rows))throw Error('Already paid.');const p=panel('Confirm actual payment');const date=input(p,'Payment date',today(),'date'),amt=input(p,'Actual amount ($)',dollars(x.amount)),method=input(p,'Payment method'),ref=input(p,'Settlement / receipt / invoice reference');el(p,'p','Scheduled '+d+' · '+b.name+' · '+money(x.amount)+' estimated. Scheduled payments are not expenses until confirmed.');const candidates=rows.filter(r=>r.sign!==-1&&!r.billKey&&!rows.some(y=>y.reversalOf===r.id)&&F.lines(r).some(l=>F.classes[l.classification][1]===-1)).filter(r=>r.date>=shift(d,-14)&&r.date<=shift(d,14));const match=input(p,'Reconcile an existing transaction instead of creating a duplicate','','text',[['','Create new actual payment'],...candidates.map(r=>[r.id,r.date+' '+r.category+' '+money(r.cents)])]);button(p,'Confirm paid',async()=>{if(F.paid(key,rows))throw Error('Already paid.');if(match.value){const r=rows.find(y=>y.id===match.value);if(!r||r.billKey||r.sign===-1||rows.some(y=>y.reversalOf===r.id)||!F.lines(r).every(l=>F.classes[l.classification][1]===-1))throw Error('Choose an unreversed outgoing payment.');if(!F.day(date.value)||date.value>today()||r.date!==date.value||r.cents!==F.cents(amt.value))throw Error('Actual payment date and amount must match the existing transaction.');await save(rows.map(y=>y.id===r.id?{...r,billKey:key,audit:F.audit(r,'reconciled',b.name+' '+d)}:y));render();return}if(!F.day(date.value)||date.value>today())throw Error('Enter actual payment date.');const k=b.classification||'expense',r={id:id(),trade:trade(),type:type(k),classification:k,category:b.category,cents:F.cents(amt.value),date:date.value,party:b.name,method:method.value,ref:ref.value,note:'Scheduled bill '+d,billKey:key,source:'recurring',externalId:key,audit:F.audit({},'confirmed payment',b.name+' '+d)};F.check(r);const candidates=all().filter(y=>y.sign!==-1&&!rows.some(z=>z.reversalOf===y.id));const dup=F.duplicate(r,candidates)||candidates.find(y=>y.date===r.date&&y.cents===r.cents&&F.classes[F.kind(y)][1]===-1&&(y.ref&&r.ref&&y.ref===r.ref||y.category.toLowerCase()===r.category.toLowerCase()));if(dup)throw Error('Possible duplicate: '+dup.category+'. Reconcile the existing payment instead.');await save([...rows,r]);render()});button(p,'Cancel',render)}
let calMonth=today().slice(0,7);
function bills(){panel('Recurring bill management');if(!profile){el(view,'p','Set up your business profile before adding bills.');const a=el(view,'a','Business setup');a.href='workspace.html';return}button(view,'Add recurring bill',()=>billEditor());const list=section(view,'Schedules');if(!billList().length)el(list,'p','Add a recurring bill to see when it is due and record payments.');for(const [i,b] of billList().entries()){const line=el(list,'div');line.className='card';el(line,'strong',b.name+' · '+b.frequency+' · '+(b.status||'active'));el(line,'p',(b.automatic?'Automatic payment · ':'')+(b.variable&&b.variable!=='fixed'?'Variable '+b.variable:money(F.estimate(b,Number(b.units)||0)))+' · Starts '+b.due);button(line,'Edit',()=>billEditor(i));if(!rows.some(r=>r.billKey?.startsWith(F.billId(b,i)+'@'))){const del=button(line,'Delete schedule',async()=>{const current=ensureIds();if(rows.some(r=>r.billKey?.startsWith(current[i].id+'@')))throw Error('Schedule has payment history. Cancel instead.');if(!confirm('Permanently delete this unused bill schedule?'))return;await saveProfile({...profile,bills:current.filter((_,n)=>n!==i)});render()});del.className='danger-action';}button(line,b.status==='paused'?'Resume':'Pause',async()=>{if(b.status==='cancelled')throw Error('Cancelled schedules cannot be resumed; create a new schedule.');await saveBill(i,{...b,id:F.billId(b,i),status:b.status==='paused'?'active':'paused'});render()});button(line,'Cancel schedule',async()=>{if(confirm('Cancel future scheduled payments? Payment history stays.')){await saveBill(i,{...b,id:F.billId(b,i),status:'cancelled'});render()}});button(line,'Future amount adjustment',async()=>{const d=prompt('Effective scheduled date',today());if(!d)return;if(!F.day(d)||d<today())throw Error('Use today or a future date.');const v=prompt(b.variable&&b.variable!=='fixed'?'New variable rate':'New fixed amount ($)',b.variable&&b.variable!=='fixed'?b.rate:b.amount);if(v===null)return;const ch={date:d};if(b.variable&&b.variable!=='fixed'){if(!Number.isFinite(+v)||+v<0)throw Error('Invalid rate.');ch.rate=v}else{if(!F.safe(F.cents(v)))throw Error('Invalid amount.');ch.amount=v;}await saveBill(i,{...b,id:F.billId(b,i),changes:[...(b.changes||[]).filter(x=>x.date!==d),ch]});render()})}
const calendar=section(view,'Upcoming bills calendar');const month=input(calendar,'Calendar month',calMonth,'month');month.onchange=()=>{calMonth=month.value;bills()};const first=calMonth+'-01',last=new Date(Date.UTC(+calMonth.slice(0,4),+calMonth.slice(5),0)).toISOString().slice(0,10);const startDates=billList().map(b=>b.due).filter(F.day).sort();const overdue=startDates.length?schedule(startDates[0],shift(today(),-1)).filter(x=>!F.paid(x.key,rows)):[];const monthItems=schedule(first,last);const items=[...overdue,...monthItems.filter(x=>!overdue.some(y=>y.key===x.key))].sort((a,b)=>a.d.localeCompare(b.d));el(calendar,'p',overdue.length+' overdue · '+monthItems.length+' scheduled this month');for(const x of items.slice(0,500)){const paid=F.paid(x.key,rows),l=el(calendar,'div');l.className='card';const reminder=shift(x.d,-Number(x.b.remind??3))<=today()&&x.d>=today();el(l,'strong',x.d+' · '+x.b.name+' · '+money(x.amount));el(l,'p',paid?'Paid '+paid.date:x.d<today()?'Overdue':reminder?'Payment reminder: due soon':'Upcoming');if(!paid){button(l,'Mark as paid / reconcile',()=>payment(x));button(l,'Adjust this payment',async()=>{const v=prompt('New scheduled amount ($)',dollars(x.amount));if(v===null)return;if(!F.safe(F.cents(v)))throw Error('Invalid amount.');await saveBill(x.i,{...x.b,id:F.billId(x.b,x.i),adjustments:{...x.b.adjustments,[x.d]:v}});render()})}}if(items.length>500)el(calendar,'p','Showing first 500 occurrences. Choose a smaller calendar period or reconcile oldest overdue payments.');
const history=section(view,'Payment history');for(const r of rows.filter(r=>r.billKey).sort((a,b)=>b.date.localeCompare(a.date)))record(history,r)}
function chart(p,title,items){const s=section(p,title);const max=Math.max(1,...items.map(x=>Math.abs(x[1])));for(const [label,n] of items){el(s,'p',label+' · '+money(n));const bar=el(s,'meter');bar.min=0;bar.max=max;bar.value=Math.abs(n);bar.setAttribute('aria-label',label+' '+money(n));}}
function dashboard(){panel('Financial overview');const insights=el(view,'a','Business insights');insights.href='insights.html';filters(view,dashboard);const list=filtered(),t=F.total(list);for(const [k,v] of [['Revenue',t.income],['Expenses',t.expense],['Net profit',t.net],['Recorded cash movement',t.cash]])el(section(view,k),'strong',money(v));el(view,'p','Profit margin: '+t.margin.toFixed(1)+'% · Unknown-direction transfers excluded from cash movement.');const goals=profile?.goals||{},days=start&&end?Math.max(1,Math.round((Date.parse(end)-Date.parse(start))/86400000)+1):30,target=Math.round(Math.max(Number(goals.weekly||0)*days/7,Number(goals.monthly||0)*days/30.4375)*100);const g=section(view,'Financial goal progress');el(g,'p',target?money(t.net)+' of '+money(target)+' ('+(100*t.net/target).toFixed(1)+'%)':'No profit target set.');const next=schedule(today(),shift(today(),30)).filter(x=>!F.paid(x.key,rows));const u=section(view,'Upcoming bills · next 30 days');el(u,'strong',money(next.reduce((s,x)=>s+x.amount,0)));for(const x of next.slice(0,10))el(u,'p',x.d+' · '+x.b.name+' · '+money(x.amount));const invoice=quotes().filter(q=>q.approval&&!q.paid);const q=section(view,'Outstanding invoices & work orders');const manual=(profile?.invoices||[]).filter(x=>!x.paid);const issued=(profile?.mechanic?.jobs||[]).filter(j=>j.invoice).map(j=>({j,balance:j.invoice.pricing.total-j.payments.reduce((s,p)=>s+p.sign*p.cents,0)})).filter(x=>x.balance>0);el(q,'strong',money(manual.reduce((s,x)=>s+x.cents,0)+issued.reduce((s,x)=>s+x.balance,0)));el(q,'small','Manually tracked and issued mechanic invoices. Do not manually track an invoice already issued in the mechanic module. Legacy approved work orders are shown separately.');for(const {j,balance} of issued){const a=el(q,'a',j.invoice.number+' · '+j.customerSnapshot.name+' · '+money(balance)+(j.invoice.due<today()?' · OVERDUE':''));a.href='mechanic.html';el(q,'p','Due '+j.invoice.due);}for(const x of manual){el(q,'p',x.due+' · '+x.customer+' · '+money(x.cents));button(q,'Mark invoice settled: '+x.ref,async()=>{if(!confirm('Mark this invoice settled? This does not create a ledger entry. Record or reconcile the actual receipt in Transactions.'))return;await saveProfile({...profile,invoices:profile.invoices.map(y=>y.id===x.id?{...y,paid:today()}:y)});render()})}if(profile)button(q,'Track outstanding invoice',async()=>{const ref=prompt('Invoice number');if(!ref)return;if((profile.invoices||[]).some(x=>x.ref===ref))throw Error('Invoice already exists.');const customer=prompt('Customer');if(!customer)return;const due=prompt('Due date (YYYY-MM-DD)',today());if(!F.day(due))throw Error('Invalid due date.');const amount=prompt('Outstanding amount ($)');if(amount===null)return;const cents=F.cents(amount);if(!F.safe(cents))throw Error('Invalid amount.');await saveProfile({...profile,invoices:[...(profile.invoices||[]),{id:id(),ref,customer,due,cents}]});render()});el(q,'p','Approved unpaid work orders: '+money(invoice.reduce((s,x)=>s+Q.total(x),0)));
const months=[...new Set(list.map(r=>r.date.slice(0,7)))].sort();for(const metric of ['income','expense','net'])chart(view,({income:'Revenue',expense:'Expenses',net:'Profit'})[metric]+' by month',months.map(m=>[m,F.total(list.filter(r=>r.date.startsWith(m)))[metric]]));chart(view,'Spending categories',Object.entries(t.categories).sort((a,b)=>b[1]-a[1]));button(view,'Open transactions',()=>{tab='ledger';render()})}
render();const entryId=new URLSearchParams(location.search).get('entry');if(tab==='ledger'&&entryId){const url=new URL(location.href);url.searchParams.delete('entry');history.replaceState(null,'',url);const r=all().find(x=>x.id===entryId);if(r)openEntry(r);else feedback.textContent='This entry is unavailable in this business.';}else if(tab==='ledger'){const url=new URL(location.href),quick=url.searchParams.get('add');if(!BookStore.readOnly&&(['expense','income'].includes(quick)||quick==='fuel'&&profile?.job==='truck')){url.searchParams.delete('add');history.replaceState(null,'',url);editor({type:quick==='income'?'Income':'Expense',classification:quick==='income'?'revenue':'expense',category:quick==='fuel'?'Diesel':'',vehicle:profile?.trucking?.trucks?.length===1?profile.trucking.trucks[0].name:''},null,quick);}}