const Trucking=(()=>{
const F=Finance;
const defaults=[
['Linehaul','revenue'],['Empty mile pay','revenue'],['Fuel surcharge','revenue'],['Detention','revenue'],['Layover','revenue'],['Bonus','revenue'],['Fuel reimbursement','revenue'],['Diesel','expense'],['DEF','expense'],['Insurance','expense'],['Lease payment','expense'],['Dispatch fees','expense'],['Maintenance escrow contribution','escrow_out'],['Tire escrow contribution','escrow_out'],['Maintenance escrow release','escrow_in'],['Tire escrow release','escrow_in'],['Advance repayment','principal'],['Advance received','owner_contribution'],['Truck principal','principal'],['Truck interest','interest'],['Repairs & maintenance','expense'],['Other income','revenue'],['Other expense','expense']];
const presets=Object.fromEntries(defaults);
const normalize=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
const standard=[
[/reimburse|fuel rebate|fuel credit|fuel discount/,'Fuel reimbursement'],[/fuel surcharge|\bfsc\b/,'Fuel surcharge'],[/\bdef\b|diesel exhaust fluid/,'DEF'],[/comdata miscellaneous/,'DEF'],[/empty mile|deadhead pay|deadhead mile/,'Empty mile pay'],[/linehaul|line haul/,'Linehaul'],[/detention/,'Detention'],[/layover/,'Layover'],[/bonus/,'Bonus'],[/tire.*escrow.*(release|withdraw)/,'Tire escrow release'],[/maintenance.*escrow.*(release|withdraw)/,'Maintenance escrow release'],[/tire.*escrow/,'Tire escrow contribution'],[/maintenance.*escrow/,'Maintenance escrow contribution'],[/dispatch/,'Dispatch fees'],[/insurance/,'Insurance'],[/lease|truck payment/,'Lease payment'],[/diesel|fuel purchase/,'Diesel'],[/advance repayment/,'Advance repayment']];
const blank=()=>({version:1,trucks:[],settlements:[],rules:[],leases:[],loads:[],mileage:[],maintenance:[],perdiem:[],ifta:[]});
function state(p){const v=p.trucking||blank();if(v.version!==1||Object.keys(blank()).some(k=>k!=='version'&&!Array.isArray(v[k])))throw Error('Invalid trucking records.');return structuredClone(v);}
const money=n=>F.cents(n||'0');
const num=(n,label='Value')=>{const v=Number(n||0);if(!Number.isFinite(v)||v<0||v>1e9)throw Error('Invalid '+label);return v;};
const round=n=>{if(!Number.isFinite(n)||!Number.isSafeInteger(Math.round(n)))throw Error('Amount out of range.');return Math.round(n);};
const requireDate=d=>{if(!F.day(d))throw Error('Enter a valid date.');return d;};
const clean=(v,max=100)=>String(v||'').trim().slice(0,max);
function suggest(label,rules=[]){const l=normalize(label);for(const r of rules){if(r.match&&l.includes(normalize(r.match)))return {category:r.category,classification:r.classification};}const cat=standard.find(([re])=>re.test(l))?.[1];return cat?{category:cat,classification:presets[cat]}:{category:'',classification:''};}
function settlement(s){
requireDate(s.date);if(!s.number?.trim()||!s.carrier?.trim()||!s.truck)throw Error('Settlement number, carrier and truck required.');
if(!Array.isArray(s.lines)||!s.lines.length||s.lines.length>300)throw Error('Review 1–300 settlement lines.');
let gross=0,deductions=0,credits=0;
const lines=s.lines.map(l=>{const cents=money(l.amount);if(!F.safe(cents)||!l.category?.trim()||!Object.hasOwn(F.classes,l.classification)||F.classes[l.classification][1]===0)throw Error('Every line requires a positive amount, category and cash direction.');if(l.classification==='revenue')gross+=cents;else if(F.classes[l.classification][1]<0)deductions+=cents;else credits+=cents;return {...l,cents};});
const net=gross+credits-deductions;const expected=String(s.net||'').trim();if(!/^-?\d{1,8}(\.\d{1,2})?$/.test(expected))throw Error('Enter statement net payment, including negative balances.');
const stated=money(expected.replace(/^-/,'') )*(expected.startsWith('-')?-1:1);
return {gross,deductions,credits,net,stated,difference:net-stated,lines};}
function duplicate(s,existing){return existing.find(x=>x.id!==s.id&&((normalize(x.carrier)===normalize(s.carrier)&&normalize(x.number)===normalize(s.number))||(s.document?.hash&&x.document?.hash===s.document.hash)));}
function row({id,date,truck,category,classification,cents,ref='',note='',source='',externalId='',settlement='',equipment='',escrowId}){const type=classification==='revenue'?'Income':['expense','interest'].includes(classification)?'Expense':'Transfer';return F.check({...(escrowId?{escrowId}:{}),id,date,trade:'Trucking',type,category:clean(category),classification,cents,ref:clean(ref),note:clean(note,250),vehicle:clean(truck,180),equipment:clean(equipment,180),settlement:clean(settlement,180),source,externalId,audit:F.audit({},'created',source||'Trucking module')});}
// A receipt can have one row per product. Prefer its stable truck ID.
function fuelTruckMatches(row,truck){
 if(typeof truck==='string')return row.vehicle===truck||row.fuel.truckId===truck;
 return row.fuel.truckId?row.fuel.truckId===truck.id:row.vehicle===truck.name||row.vehicle===truck.id;
}
function activeFuelRows(rows,truck=null){
 const reversed=new Set(rows.filter(r=>r.sign===-1).map(r=>r.reversalOf));
 return rows.filter(r=>r.trade==='Trucking'&&r.source==='trucking-fuel'&&r.fuel&&r.sign!==-1&&!reversed.has(r.id)&&(!truck||fuelTruckMatches(r,truck)));
}
const fuelOdometer=n=>Number.isSafeInteger(n)&&n>=0;
const fuelGallons=n=>Number.isFinite(n)&&n>0;
const fuelType=r=>r.category==='Diesel'?'diesel':r.category==='DEF'?'def':null;
const fuelSummary=()=>({miles:0,gallons:0,mpg:null,stops:0,status:'Awaiting additional purchase'});
const fuelEconomyLabel=r=>r?.mpg!=null?r.mpg.toFixed(2)+' MPG':r?.status||'Awaiting additional purchase';

const fullTankSummary=()=>({...fuelSummary(),status:'Awaiting baseline'});
function fullTankReadings(rows,truck=null,to='9999-12-31'){
 const groups=new Map(),readings=new Map();
 const active=activeFuelRows(rows,truck);
 const truckIdsByName=new Map();
 for(const r of active){
  if(!r.vehicle||!r.fuel.truckId)continue;
  const knownId=truckIdsByName.get(r.vehicle);
  truckIdsByName.set(r.vehicle,knownId===undefined||knownId===r.fuel.truckId?r.fuel.truckId:null);
 }
 for(const r of active){
  const type=fuelType(r),identity=r.fuel.truckId||truckIdsByName.get(r.vehicle)||r.vehicle;
  if(!type||!identity||!F.day(r.date)||r.date>to)continue;
  const key=JSON.stringify([identity,type]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 for(const group of groups.values()){
  const dates=new Map(),receipts=new Map(),conflicts=new Set();
  for(const r of group){
   const key=r.fuel.purchaseId||r.id,prior=receipts.get(key);
   if(prior){
    if(prior.date===r.date&&['odometer','gallons','filledToFull'].every(k=>prior.fuel[k]===r.fuel[k]))continue;
    conflicts.add(prior.id);conflicts.add(r.id);
   }else receipts.set(key,r);
   if(!dates.has(r.date))dates.set(r.date,[]);
   dates.get(r.date).push(r);
  }
  let opening=null,highWater=null,seenBaseline=false,gallons=0;
  for(const date of [...dates.keys()].sort()){
   const day=dates.get(date);
   const isFull=r=>r.fuel.filledToFull===true&&fuelOdometer(r.fuel.odometer)&&fuelGallons(r.fuel.gallons);
   // Without a reading, a fill on the same day as a baseline could belong
   // on either side of it. Wait for the next unambiguous full fill.
   const fullByOdometer=new Map();
   for(const r of day.filter(isFull))fullByOdometer.set(r.fuel.odometer,(fullByOdometer.get(r.fuel.odometer)||0)+1);
   const ambiguous=fullByOdometer.size>0&&day.some(r=>!fuelOdometer(r.fuel.odometer));
   day.sort((a,b)=>(fuelOdometer(a.fuel.odometer)?a.fuel.odometer:Infinity)-(fuelOdometer(b.fuel.odometer)?b.fuel.odometer:Infinity)||Number(isFull(a))-Number(isFull(b)));
   for(const r of day){
    const f=r.fuel,result={...fullTankSummary(),date,type:fuelType(r),baseline:false};
    readings.set(r.id,result);
    const known=fuelOdometer(f.odometer);
    const decreasing=known&&highWater!==null&&f.odometer<highWater;
    if(known&&!decreasing)highWater=f.odometer;
    if(ambiguous||decreasing||fullByOdometer.get(f.odometer)>1||conflicts.has(r.id)||!fuelGallons(f.gallons)){
     opening=null;gallons=0;result.status='Insufficient data';continue;
    }
    if(isFull(r)){
     result.baseline=true;
     if(opening!==null&&f.odometer>opening){
      result.miles=f.odometer-opening;result.gallons=gallons+f.gallons;
      result.mpg=result.miles/result.gallons;
     }else result.status='Insufficient data';
     opening=f.odometer;seenBaseline=true;gallons=0;
    }else{
     if(opening!==null)gallons+=f.gallons;
     if(seenBaseline)result.status='Insufficient data';
    }
   }
  }
 }
 return readings;
}

function fullTankEconomy(rows,truck=null,from='',to='9999-12-31'){
 const result={diesel:fullTankSummary(),def:fullTankSummary()};
 for(const r of fullTankReadings(rows,truck,to).values()){
  const summary=result[r.type];
  if(r.baseline||r.status==='Insufficient data')summary.status='Insufficient data';
  // Attribute the whole interval to the closing fill, including prior-period gallons.
  if(r.date<from||r.mpg===null)continue;
  summary.miles+=r.miles;summary.gallons+=r.gallons;summary.stops++;
 }
 for(const a of Object.values(result))if(a.gallons>0)a.mpg=a.miles/a.gallons;
 return result;
}

function fuelReadings(rows,truck=null,to='9999-12-31'){
 const groups=new Map(),readings=new Map();
 const active=activeFuelRows(rows,truck);
 const truckIdsByName=new Map();
 for(const r of active){
  if(!r.vehicle||!r.fuel.truckId)continue;
  const knownId=truckIdsByName.get(r.vehicle);
  truckIdsByName.set(r.vehicle,knownId===undefined||knownId===r.fuel.truckId?r.fuel.truckId:null);
 }
 for(const r of active){
  const type=fuelType(r),identity=r.fuel.truckId||truckIdsByName.get(r.vehicle)||r.vehicle;
  if(!type||!identity||!F.day(r.date)||r.date>to)continue;
  const key=JSON.stringify([identity,type]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 for(const [series,group] of groups){
  const receipts=new Map(),conflicts=new Set();
  for(const row of group){
   const key=row.fuel.purchaseId||row.id,prior=receipts.get(key);
   if(!prior){receipts.set(key,row);continue;}
   if(prior.date!==row.date||prior.fuel.odometer!==row.fuel.odometer||prior.fuel.gallons!==row.fuel.gallons)conflicts.add(key);
  }
  const ordered=[...receipts.values()].sort((a,b)=>a.date.localeCompare(b.date)||
   (fuelOdometer(a.fuel.odometer)?a.fuel.odometer:Infinity)-(fuelOdometer(b.fuel.odometer)?b.fuel.odometer:Infinity)||a.id.localeCompare(b.id));
  const first=ordered[0],baseline=first.fuel.odometer;
  // If the first day's purchase order is ambiguous, its excluded gallons cannot be determined.
  let usable=fuelOdometer(baseline)&&!ordered.slice(1).some(r=>r.date===first.date&&
   (!fuelOdometer(r.fuel.odometer)||(r.fuel.odometer===baseline&&r.fuel.gallons!==first.fuel.gallons)));
  let gallons=0,highWater=baseline;
  for(const [index,row] of ordered.entries()){
   const f=row.fuel,reading={...fuelSummary(),type:fuelType(row),series,date:row.date,baseline:index===0};
   readings.set(row.id,reading);
   if(conflicts.has(f.purchaseId||row.id)||!fuelGallons(f.gallons))usable=false;
   if(index===0)continue;
   gallons+=f.gallons;
   if(!usable||!fuelOdometer(f.odometer)||f.odometer<highWater)continue;
   highWater=f.odometer;
   if(highWater===baseline)continue;
   reading.miles=highWater-baseline;reading.gallons=gallons;reading.stops=index;
   reading.mpg=reading.miles/gallons;reading.status='Estimated MPG';
  }
 }
 return readings;
}

// Running estimates are as of the period end, including all earlier purchases.
function fuelEconomy(rows,truck=null,from='',to='9999-12-31'){
 const result={diesel:fuelSummary(),def:fuelSummary()},latest=new Map();
 for(const reading of fuelReadings(rows,truck,to).values())latest.set(reading.series,reading);
 for(const reading of latest.values()){
  if(reading.mpg===null)continue;
  const summary=result[reading.type];
  summary.miles+=reading.miles;summary.gallons+=reading.gallons;summary.stops+=reading.stops;
 }
 for(const summary of Object.values(result))if(summary.gallons>0){summary.mpg=summary.miles/summary.gallons;summary.status='Estimated MPG';}
 return result;
}
function loadFuelEstimate(v,data,rows,profile,today){
 requireDate(today);
 const t=data.trucks.find(x=>x.name===v.truck||x.id===v.truck);if(!t)throw Error('Choose a truck to estimate fuel.');
 const from='';
 const miles=v.routeMiles!==undefined&&String(v.routeMiles).trim()!==''?num(v.routeMiles,'estimated driven miles'):num(v.loaded,'loaded miles')+num(v.empty,'empty miles');
 const own=fuelEconomy(rows,t,from,today),fleet=fuelEconomy(rows,null,from,today);
 const result={from,to:today,miles};
 for(const k of ['diesel','def']){
  const configured=k==='diesel'?Number(profile?.operating?.truck?.mpg):0;
  const fallback=Number.isFinite(configured)&&configured>0?configured:null;
  const mpg=own[k].mpg??fleet[k].mpg??fallback;
  const source=own[k].mpg!==null?'Truck running estimate':fleet[k].mpg!==null?'Company running estimate':fallback!==null?'Configured diesel MPG':'No recorded average';
  result[k]={mpg,source,gallons:mpg===null?null:miles/mpg};
 }
 return result;
}
function currentMileage(t,data,rows){
 const readings=[t.startingMiles,...data.mileage.filter(x=>x.truck===t.name||x.truck===t.id).map(x=>Number(x.odometer)).filter(n=>n>0),...activeFuelRows(rows,t).map(x=>x.fuel.odometer)].filter(n=>Number.isSafeInteger(n)&&n>=0);
 return readings.length?Math.max(...readings):null;
}
function fuelPurchase(v,data,rows,today,id,original=null){
 const t=data.trucks.find(x=>x.id===v.truckId);if(!t)throw Error('Choose a truck first.');
 requireDate(v.date);if(v.date>today)throw Error('Fuel date cannot be in the future.');
 const location=clean(v.location,180);if(!location)throw Error('Enter fuel location.');
 const load=v.loadId?data.loads.find(x=>x.kind==='record'&&x.id===v.loadId&&x.truck===t.name):null;
 const keepHistorical=Boolean(v.loadId&&v.loadId===original?.fuel?.loadId&&
  (original.fuel.truckId?original.fuel.truckId===t.id:original.vehicle===t.name||original.vehicle===t.id));
 if(v.loadId&&!load&&!keepHistorical)throw Error('Choose a load assigned to this truck.');
 const raw=String(v.odometer??'').trim();
 const odometer=raw===''?null:Number(raw);
 if(raw!==''&&(!/^\d+$/.test(raw)||!fuelOdometer(odometer)||odometer>1e9))throw Error('Enter a valid whole truck odometer reading or leave it blank.');
 const previousReadings=[
  t.startingMiles,
  ...data.mileage.filter(x=>(x.truck===t.name||x.truck===t.id)&&x.date<=v.date).map(x=>Number(x.odometer)).filter(n=>n>0),
  ...activeFuelRows(rows,t).filter(r=>r.id!==original?.id&&(!original?.fuel.purchaseId||r.fuel.purchaseId!==original.fuel.purchaseId)&&r.date<=v.date).map(r=>r.fuel.odometer)
 ];
 const eligible=odometer===null?[]:previousReadings.filter(n=>fuelOdometer(n)&&n<=odometer);
 const previous=eligible.length?eligible.reduce((highest,n)=>Math.max(highest,n),0):null;
 const miles=previous===null?null:odometer-previous;
 const parts=[];
 for(const [category,key] of [['Diesel','diesel'],['DEF','def']]){
  if(original&&original.category!==category)continue;
  const gallons=num(v[key+'Gallons'],category+' gallons'),price=num(v[key+'Price'],category+' price');
  if(gallons>0&&price<=0||price>0&&gallons<=0)throw Error('Enter both gallons and price for '+category+'.');
  if(!gallons)continue;
  const cents=round(gallons*price*100);
  if(!F.safe(cents))throw Error('Invalid '+category+' total.');
  parts.push({category,gallons,price,cents,filledToFull:v[key+'Full']??original?.fuel?.filledToFull??false});
 }
 if(!parts.length)throw Error('Enter diesel or DEF purchased.');
 const purchaseId=original?.fuel.purchaseId||id();
 const added=parts.map(x=>{
  const fields=row({id:original?.id||id(),date:v.date,truck:t.name,category:x.category,classification:'expense',cents:x.cents,ref:load?.number||(keepHistorical?original.ref:''),note:'Fuel purchase at '+location,source:'trucking-fuel',externalId:original?.externalId||purchaseId+'-'+x.category.toLowerCase()});
  return F.check({...original,...fields,party:location,
   ...(original?{audit:F.audit(original,'edited fuel purchase',JSON.stringify({date:original.date,cents:original.cents,fuel:original.fuel}))}:{}),
   fuel:{...original?.fuel,purchaseId,truckId:t.id,loadId:load?.id||(keepHistorical?v.loadId:''),odometer:odometer??'',previous,miles,gallons:x.gallons,price:x.price,filledToFull:x.filledToFull===true,mpg:null}});
 });
 return {added,previous,odometer,miles,total:parts.reduce((n,x)=>n+x.cents,0),parts};
}
const loadStages=['Planned','Picked up','Delivered','Paid'];
const dollarString=cents=>(cents/100).toFixed(2);
function loadRevenue(v){
 if(v.payMethod&& !['mileage','flat'].includes(v.payMethod))throw Error('Choose a valid payment method.');
 if(v.payMethod==='flat'){const loaded=num(v.loaded,'reference loaded miles'),empty=num(v.empty,'reference empty miles'),flatRate=money(v.flatRate);if(!F.safe(flatRate))throw Error('Enter a positive flat load rate.');return {loaded,empty,linehaul:0,fsc:0,linehaulCents:flatRate,fscCents:0,total:flatRate,payMethod:'flat',flatRate:dollarString(flatRate)};}
 const loaded=num(v.loaded,'loaded miles'),empty=num(v.empty,'empty miles'),linehaul=num(v.linehaul,'linehaul rate'),fsc=num(v.fsc,'fuel surcharge rate'),emptyRate=num(v.emptyRate,'empty mile rate');
 if(!loaded)throw Error('Enter loaded miles greater than zero.');
 const linehaulCents=round(loaded*linehaul*100),fscCents=round(loaded*fsc*100),emptyCents=round(empty*emptyRate*100),total=round(linehaulCents+fscCents+emptyCents);
 if(total&&!F.safe(total))throw Error('Load revenue is outside the supported range.');
 return {loaded,empty,linehaul,fsc,linehaulCents,fscCents,total,...(emptyRate?{emptyRate,emptyCents}:{})};
}
function loadRecord(v,existing,today,id){
 requireDate(today);const old=existing.find(x=>x.kind==='record'&&x.id===id);
 if(old?.stage==='Paid')throw Error('Paid loads are locked to preserve ledger history.');
 const number=clean(v.number,100),truck=clean(v.truck,100),pickupCity=clean(v.pickupCity,150),deliveryCity=clean(v.deliveryCity,150);
 if(!number||!truck||!pickupCity||!deliveryCity)throw Error('Enter load number, truck, pickup city and delivery city.');
 if(existing.some(x=>x.kind==='record'&&x.id!==id&&normalize(x.number)===normalize(number)))throw Error('This load number is already recorded.');
 requireDate(v.pickupDate);requireDate(v.deliveryDate);if(v.deliveryDate<v.pickupDate)throw Error('Delivery cannot precede pickup.');
 if(!loadStages.slice(0,3).includes(v.stage))throw Error('Choose Planned, Picked up or Delivered.');
 if(v.stage!=='Planned'&&v.pickupDate>today||v.stage==='Delivered'&&v.deliveryDate>today)throw Error('Actual pickup or delivery cannot be in the future.');
 if(v.payMethod!=='flat'&&(v.linehaul===''||v.linehaul==null||v.fsc===''||v.fsc==null))throw Error('Enter both rates; use zero if not applicable.');
 const routeMiles=v.routeMiles==null||String(v.routeMiles).trim()===''?null:num(v.routeMiles,'estimated driven miles');const revenue=loadRevenue(v),comments=String(v.comments??old?.comments??'').trim();if(comments.length>2000)throw Error('Load comments must be 2,000 characters or fewer.');
 return {kind:'record',id,number,truck,pickupDate:v.pickupDate,pickupCity,pickupAddress:clean(v.pickupAddress,250),deliveryDate:v.deliveryDate,deliveryCity,deliveryAddress:clean(v.deliveryAddress,250),stage:v.stage,...revenue,...(routeMiles!==null?{routeMiles}:{}),...(comments?{comments}:{})};
}
function loadPaymentParts(load){const q=loadRevenue(load);return [['Linehaul',q.linehaulCents],['Empty mile pay',q.emptyCents||0],['Fuel surcharge',q.fscCents]].filter(([,cents])=>cents>0);}
function loadPaymentMatches(load,ledger,date,category,cents){
 return ledger.filter(r=>r.trade==='Trucking'&&(!r.vehicle||r.vehicle===load.truck)&&r.sign!==-1&&!r.reversalOf&&!r.splits?.length&&!ledger.some(x=>x.reversalOf===r.id&&x.sign===-1)&&F.kind(r)==='revenue'&&normalize(r.category)===normalize(category)&&r.cents===cents&&(r.date===date||normalize(r.ref)===normalize(load.number)));
}
function payLoad(load,loads,ledger,date,today,links={},newId){
 if(load.kind!=='record'||load.stage!=='Delivered'||!loads.some(x=>x.id===load.id&&x.stage==='Delivered'))throw Error('Only an unpaid delivered load can be marked paid.');
 requireDate(date);requireDate(today);if(date<load.deliveryDate||date>today)throw Error('Payment date must be on or after delivery and not in the future.');
 if(!loadRevenue(load).total)throw Error('Enter positive revenue before recording payment.');
 if(ledger.some(r=>r.source==='trucking-load'&&r.externalId?.startsWith(load.id+'-')))throw Error('Load payment already exists.');
 const used=new Set(loads.flatMap(x=>x.ledgerIds||[])),assigned=new Map(),added=[],ids=[];
 for(const [category,cents] of loadPaymentParts(load)){
  const matches=loadPaymentMatches(load,ledger,date,category,cents);
  if(links[category]&&links[category]!=='new'){
   const r=matches.find(x=>x.id===links[category]);if(!r||r.date!==date||used.has(r.id))throw Error('Existing entry must match payment date, truck, category and amount and cannot belong to another load.');
   if(!r.vehicle)assigned.set(r.id,{...r,vehicle:load.truck,audit:F.audit(r,'linked load payment',load.number)});
   ids.push(r.id);used.add(r.id);continue;
  }
  if(matches.length&&links[category]!=='new')throw Error('Possible duplicate '+category+'. Link the existing ledger entry or explicitly confirm a separate payment.');
  const r=row({id:newId(),date,truck:load.truck,category,classification:'revenue',cents,ref:load.number,note:'Load '+load.number,source:'trucking-load',externalId:load.id+'-'+(category==='Linehaul'?'linehaul':category==='Empty mile pay'?'empty':'fsc')});added.push(r);ids.push(r.id);
 }
 return {record:{...load,stage:'Paid',paidDate:date,ledgerIds:ids},rows:[...ledger.map(r=>assigned.get(r.id)||r),...added]};
}
function candidates(s,l,ledger){return ledger.filter(r=>r.trade==='Trucking'&&r.date===s.date&&(!r.vehicle||r.vehicle===s.truck)&&!r.settlement&&r.sign!==-1&&!r.splits?.length&&!ledger.some(x=>x.reversalOf===r.id&&x.sign===-1)&&r.cents===l.cents&&F.kind(r)===l.classification&&(!l.escrowId||(r.escrowId||escrowAccount(r.category))===l.escrowId)&&normalize(r.category)===normalize(l.category));}
function post(s,existing,ledger,id){
const result=settlement(s);if(result.difference!==0)throw Error('Settlement must reconcile to the cent before posting.');if(duplicate(s,existing)||existing.some(x=>x.id===s.id&&x.posted)||ledger.some(x=>x.settlement===s.id))throw Error('Duplicate or already posted settlement.');
const linked=new Map(),added=[],ids=[];
for(const [i,l] of result.lines.entries()){
const possible=candidates(s,l,ledger);
if(l.link&&l.link!=='new'){
const r=possible.find(x=>x.id===l.link);if(!r||linked.has(r.id))throw Error('Existing entry for line '+(i+1)+' no longer matches, or is already linked.');
linked.set(r.id,{...r,vehicle:s.truck,settlement:s.id,audit:F.audit(r,'linked settlement',s.number)});ids.push(r.id);continue;
}
if(possible.length&&l.link!=='new')throw Error('Possible duplicate on line '+(i+1)+'. Link an existing entry or explicitly confirm this is a separate charge.');
const r=row({id:id(),date:s.date,truck:s.truck,category:l.category,escrowId:l.escrowId,classification:l.classification,cents:l.cents,ref:s.number,note:l.description,source:'trucking-settlement',externalId:s.id+'-'+i,settlement:s.id});added.push(r);ids.push(r.id);
}
const postedRows=[...ledger.map(r=>linked.get(r.id)||r),...added];
const newMovements=[...added,...ledger.filter(r=>!r.vehicle&&linked.has(r.id)).map(r=>linked.get(r.id))];
const releaseAccounts=new Set(escrowHistory(newMovements,s.truck).filter(x=>x.delta<0).map(x=>x.account));
if(releaseAccounts.size){
 const dates=[s.date,...new Set(escrowHistory(postedRows,s.truck).filter(x=>releaseAccounts.has(x.account)&&x.date>s.date).map(x=>x.date))];
 for(const date of dates){
  const balance=escrow(postedRows,s.truck,date);
  if([...releaseAccounts].some(account=>balance[account]<0))throw Error('Insufficient recorded escrow balance on the movement date or a later recorded date. Reconcile contributions first.');
 }
}
return {record:{...s,posted:true,postedAt:new Date().toISOString(),ledgerIds:ids,gross:result.gross,deductions:result.deductions,credits:result.credits,netCents:result.net,scanStatus:'manual-review'},rows:postedRows};
}
function reconciliation(s,ledger){const found=ledger.filter(r=>r.settlement===s.id);const cash=F.total(found).cash;return {cash,expected:s.netCents,difference:cash-s.netCents,missing:(s.ledgerIds||[]).filter(id=>!found.some(r=>r.id===id)).length};}
function defaultsFor(p,date){const o=p.operating?.truck||{},g=p.goals||{};const loaded=num(o.loaded||Math.max(0,num(o.miles)-num(o.deadhead))),deadhead=num(o.deadhead||Math.max(0,num(o.miles)-loaded));let fixed=0,extra=0,fixedReserve=0;const excluded=[];
for(const raw of p.bills||[]){
if(!Planning.nextDate(raw,date))continue;
const b={...raw,...(raw.changes||[]).filter(c=>c.date<=date).sort((a,z)=>z.date.localeCompare(a.date))[0]},cat=normalize(b.category+' '+b.name),cls=b.classification||'expense',variable=b.variable&&b.variable!=='fixed';
if((/dispatch/.test(cat)&&num(o.dispatch)>0)||(/diesel|fuel purchase/.test(cat)&&num(o.fuel)>0)||(/escrow|maintenance reserve/.test(cat)&&num(o.escrow)>0)){excluded.push(b.name);continue;}
const amount=F.annual(b,Number(b.units)||0)/5200;
if(F.classes[cls]?.[0]===-1){if(variable)extra+=amount;else fixed+=amount;}
else if(F.classes[cls]?.[1]===-1)fixedReserve+=amount;
}

return {payMethod:'mileage',flatRate:'',routeMiles:'',loaded,deadhead,mpg:o.mpg||'',fuel:o.fuel||0,discount:o.discount||0,linehaul:o.linehaul||0,emptyRate:o.emptyRate||0,fsc:o.fsc||0,dispatch:o.dispatch||0,reserve:o.escrow||0,fixed:fixed.toFixed(2),extra:extra.toFixed(2),fixedReserve:fixedReserve.toFixed(2),excluded,otherRevenue:0,goal:Math.max(num(g.weekly),num(g.monthly)*12/52).toFixed(2),days:o.days||5,baselineMiles:num(o.miles)||loaded+deadhead,alternativeDiscount:0,downtimeDays:0};}
function calculate(v){if(v.payMethod&&!['mileage','flat'].includes(v.payMethod))throw Error('Choose a valid payment method.');const flat=v.payMethod==='flat',loaded=num(v.loaded),dead=num(v.deadhead),miles=v.routeMiles==null||String(v.routeMiles).trim()===''?loaded+dead:num(v.routeMiles,'estimated driven miles'),mpg=num(v.mpg),fuel=num(v.fuel),discount=num(v.discount),linehaul=flat?0:num(v.linehaul),emptyRate=flat?0:num(v.emptyRate),fsc=flat?0:num(v.fsc),dispatch=num(v.dispatch)/100,reserve=num(v.reserve),fixed=money(v.fixed),extra=money(v.extra),fixedReserve=money(v.fixedReserve),other=money(v.otherRevenue),goal=money(v.goal),days=num(v.days),alt=num(v.alternativeDiscount),down=num(v.downtimeDays);
const flatCents=flat?money(v.flatRate):0;if(flat&&!F.safe(flatCents))throw Error('Enter a positive flat revenue amount for the selected period.');if(!mpg||dispatch>=1||discount>fuel||alt>fuel||!days||days>7)throw Error('MPG and working days must be positive, dispatch below 100%, discount no more than diesel price.');
const gallons=miles/mpg, fuelCost=round(gallons*(fuel-discount)*100),emptyRevenue=round(dead*emptyRate*100),fscRevenue=round(loaded*fsc*100),gross=(flat?flatCents:round(loaded*linehaul*100)+fscRevenue+emptyRevenue)+other,dispatchCost=round(gross*dispatch),cost=fixed+extra+fuelCost+dispatchCost,net=gross-cost,held=round(miles*reserve*100)+fixedReserve,available=net-held;
const per=(n,d)=>d?n/d/100:null,ratio=miles?loaded/miles:0,emptyRatio=miles?dead/miles:0,unit=((linehaul+fsc)*ratio+emptyRate*emptyRatio)*(1-dispatch)-(fuel-discount)/mpg-reserve;
const requiredGross=Math.max(0,(fixed+extra+fuelCost+held+goal)/(1-dispatch)-other);
return {miles,gallons,gross,emptyRevenue,cost,net,held,available,fuelCost,dispatchCost,loadedRate:per(gross,loaded),rpm:per(gross,miles),cpm:per(cost,miles),ppm:per(net,miles),fuelPerMile:per(fuelCost,miles),deadheadCost:round(dead*(fuel-discount)/mpg*100),fscRevenue,breakEvenFlat:flat?round(Math.max(0,(fixed+extra+fuelCost)/(1-dispatch)-other)):null,requiredFlat:flat?round(requiredGross):null,breakEvenLoaded:!flat&&loaded?Math.max(0,((fixed+extra+fuelCost)/(1-dispatch)-other-emptyRevenue)/100/loaded):null,requiredLoaded:!flat&&loaded?Math.max(0,requiredGross-emptyRevenue)/100/loaded:null,requiredMiles:!flat&&unit>0?Math.ceil(Math.max(0,(fixed+extra+fixedReserve+goal-other*(1-dispatch))/100)/unit):null,monthly:round(net*52/12),annual:round(net*52),downtimeCost:round(Math.max(0,gross-dispatchCost-fuelCost-held+fixedReserve)/days*down),alternativeFuelCost:round(gallons*(fuel-alt)*100),discountSavings:round(gallons*(alt-discount)*100)};}
function financing(v){const principal=money(v.principal),down=money(v.down),buyout=money(v.buyout),months=num(v.months),apr=num(v.apr)/1200;if(!Number.isInteger(months)||months<1||months>600||down>principal||apr>1||buyout>principal-down)throw Error('Check loan amount, down payment, term and balloon.');const balance=principal-down;const p=apr?(balance-buyout/Math.pow(1+apr,months))*apr/(1-Math.pow(1+apr,-months)):(balance-buyout)/months;return {payment:round(p),total:round(p*months)+buyout+down,interest:round(p*months)+buyout-balance};}
function leasePurchase(v){const amount=money(v.amount),count=num(v.count),buyout=money(v.buyout),upfront=money(v.upfront);if(!F.safe(amount)||!Number.isInteger(count)||count<1||count>1500)throw Error('Enter a positive payment and valid payment count.');return {payments:round(amount*count),buyout,upfront,total:round(amount*count+buyout+upfront)};}
function schedule(v){requireDate(v.due);const count=num(v.count),amount=money(v.amount);if(!Number.isInteger(count)||count<1||count>1500||!F.safe(amount)||!Object.hasOwn(F.schedules,v.frequency)||v.frequency==='Custom days'&&(!Number.isInteger(+v.interval)||+v.interval<1||+v.interval>3650))throw Error('Invalid payment schedule.');return {...v,count,cents:amount};}
function lease(l){requireDate(l.start);if(!l.truck||!l.name?.trim()||!Array.isArray(l.schedules)||!l.schedules.length||l.schedules[0].due<l.start)throw Error('Contract, truck, dates and schedule required.');const schedules=l.schedules.map(schedule).sort((a,b)=>a.due.localeCompare(b.due));if(schedules.some((s,i)=>i&&s.due===schedules[i-1].due))throw Error('Schedule changes need a distinct effective date.');const due=[];for(let i=0;i<schedules.length;i++){const s=schedules[i],next=schedules[i+1]?.due;for(let n=0;n<s.count;n++){const d=F.occurrence(s,n);if(next&&d>=next)break;due.push({date:d,cents:s.cents});}}const payments=l.payments||[],used=new Set();for(const p of payments){requireDate(p.date);if(!F.safe(p.cents)||!p.id||used.has(p.id)||p.principal<0||p.interest<0||(p.principal||0)+(p.interest||0)>p.cents)throw Error('Invalid contract payment.');used.add(p.id);}const paidDates=new Set(payments.map(p=>p.due).filter(Boolean));const remaining=due.filter(d=>!paidDates.has(d.date));return {due,remaining,paid:payments.reduce((s,p)=>s+p.cents,0),principal:payments.reduce((s,p)=>s+(p.principal||0),0),interest:payments.reduce((s,p)=>s+(p.interest||0),0),remainingCents:remaining.reduce((s,p)=>s+p.cents,0),buyout:money(l.buyout),completion:remaining.at(-1)?.date||due.at(-1)?.date||null};}
function changeSchedule(l,v){const s=schedule(v);if(s.due<=l.schedules.at(-1).due||l.payments.some(p=>p.due&&p.due>=s.due))throw Error('Change must start after the existing schedule and all recorded scheduled payments.');const next={...l,schedules:[...l.schedules,s]};lease(next);return next;}
function recordPayment(l,p){const q=lease(l);requireDate(p.date);const scheduled=q.remaining.find(d=>d.date===p.due);if(!scheduled||l.payments.some(x=>x.id===p.id||x.ledgerIds?.some(i=>p.ledgerIds?.includes(i))))throw Error('Payment already recorded or invalid due date.');if(p.cents!==scheduled.cents)throw Error('This tracker supports full scheduled payments only. Review the schedule before recording a different amount.');const next={...l,payments:[...l.payments,p]};lease(next);return next;}
function escrowAccount(category){
 const cat=normalize(category);
 if(cat.includes('tire'))return 'tire';
 if(cat.includes('maintenance'))return 'maintenance';
 const name=cat.replace(/\b(contribution|release|deposit|withdrawal)\b/g,'').trim();
 return 'legacy:'+ (name||'escrow');
}
function escrowHistory(rows,truck,through='9999-12-31'){
 const out=[];
 for(const r of rows){
  if(r.trade!=='Trucking'||(truck&&r.vehicle!==truck)||r.date>through)continue;
  const append=(account,delta,classification,description)=>out.push({id:r.id,date:r.date,truck:r.vehicle||'',account,classification,cents:Math.abs(delta),delta:delta*(r.sign||1),ref:r.ref||'',source:r.source||'',description,reversal:r.sign===-1});
  for(const line of F.lines(r)){
   if(['escrow_out','escrow_in'].includes(line.classification)){
    append(line.escrowId||r.escrowId||escrowAccount(line.category),line.cents*(line.classification==='escrow_out'?1:-1),line.classification,line.category);
   }else if(line.classification==='other_transfer'&&r.escrowId&&[1,-1].includes(r.escrowDirection)){
    append(r.escrowId,line.cents*r.escrowDirection,line.classification,r.category);
    if(r.escrowDestination)append(r.escrowDestination,line.cents,line.classification,r.category);
   }
  }
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}
function escrow(rows,truck,through='9999-12-31'){
 const result=Object.assign(Object.create(null),{maintenance:0,tire:0});
 for(const x of escrowHistory(rows,truck,through))result[x.account]=(result[x.account]||0)+x.delta;
 return result;
}
function escrowAccounts(data,rows,truck){
 const accounts=new Map(),key=(truck,id)=>JSON.stringify([truck,id]);
 function add(t,id,name){accounts.set(key(t,id),{truck:t,id,name,archived:false,balance:0});}
 for(const t of data.trucks||[])for(const id of ['maintenance','tire'])add(t.name,id,id==='maintenance'?'Maintenance escrow':'Tire escrow');
 for(const a of data.escrowAccounts||[])accounts.set(key(a.truck,a.id),{...a,balance:0});
 for(const x of escrowHistory(rows,truck)){
  const k=key(x.truck,x.account);
  if(!accounts.has(k))add(x.truck,x.account,x.account.startsWith('legacy:')?x.account.slice(7):x.account);
  accounts.get(k).balance+=x.delta;
 }
 return [...accounts.values()].filter(a=>!truck||a.truck===truck);
}
function checkEscrowMovement(rows,v,cents){requireDate(v.date);if(!v.truck||!v.account||!['contribution','release'].includes(v.direction)||!F.safe(cents))throw Error('Choose a truck, escrow account, movement and positive amount.');
 const cls=v.direction==='release'?'escrow_in':'escrow_out',reversed=new Set(rows.filter(r=>r.sign===-1).map(r=>r.reversalOf));
 if(escrowHistory(rows,null,v.date).some(x=>x.date===v.date&&(!x.truck||x.truck===v.truck)&&x.account===v.account&&x.classification===cls&&x.cents===cents&&!x.reversal&&!reversed.has(x.id)))throw Error('Possible matching escrow movement already recorded. Review the ledger or settlement first.');
 if(v.direction==='release'){const dates=[v.date,...new Set(escrowHistory(rows,v.truck).filter(x=>x.account===v.account&&x.date>v.date).map(x=>x.date))];if(dates.some(date=>(escrow(rows,v.truck,date)[v.account]||0)<cents))throw Error('Insufficient recorded escrow balance on the movement date or a later recorded date. Reconcile contributions first.');}
}
function escrowEntry(v,rows){
 const {id,truck,date,account,movement,cents,destination,ref}=v;
 const directions={'Opening balance':1,Deposit:1,Withdrawal:-1,Transfer:-1,'Increase adjustment':1,'Decrease adjustment':-1};
 if(!Object.hasOwn(directions,movement)||!account||!truck||!F.safe(cents))throw Error('Choose an account and positive amount.');
 const direction=directions[movement],transfer=movement==='Transfer';
 if(transfer&&(!destination||destination===account))throw Error('Choose a different destination account.');
 if(movement==='Deposit'||movement==='Withdrawal')checkEscrowMovement(rows,{truck,date,account,direction:direction===1?'contribution':'release'},cents);
 else if(direction<0){
  const dates=new Set([date,...escrowHistory(rows,truck).filter(x=>x.date>date&&x.account===account).map(x=>x.date)]);
  for(const d of dates)if((escrow(rows,truck,d)[account]||0)<cents)throw Error('Insufficient recorded escrow balance.');
 }
 const classification=movement==='Deposit'?'escrow_out':movement==='Withdrawal'?'escrow_in':'other_transfer';
 const entry=row({id,date,truck,escrowId:account,category:'Escrow '+movement.toLowerCase(),classification,cents,ref,source:'trucking-escrow'});
 if(classification==='other_transfer')entry.escrowDirection=direction;
 if(transfer)entry.escrowDestination=destination;
 return entry;
}
function serviceReminder(m,data,rows,today){requireDate(today);const t=data.trucks.find(x=>x.name===m.truck||x.id===m.truck);const readings=[t?currentMileage(t,data,rows):null,...data.maintenance.filter(x=>x.truck===m.truck).map(x=>Number(x.odometer)).filter(n=>n>0),Number(m.odometer)||null].filter(n=>Number.isSafeInteger(n)&&n>=0);const odometer=readings.length?Math.max(...readings):null;const byDate=Boolean(m.next&&m.next<=today),byMiles=Boolean(m.nextOdometer&&odometer!==null&&odometer>=m.nextOdometer);return {odometer,byDate,byMiles,due:byDate||byMiles,remainingMiles:m.nextOdometer&&odometer!==null?Math.max(0,m.nextOdometer-odometer):null};}
function maintenanceRecord(v,today){requireDate(v.date);requireDate(today);if(v.date>today)throw Error('Actual service cannot be dated in the future.');if(!v.truck||!['Repair','Oil change','Tires','Inspection','Other service','Downtime'].includes(v.kind)||!v.funding)throw Error('Choose truck, service type and posting method.');if(v.next){requireDate(v.next);if(v.next<v.date)throw Error('Next service date cannot precede this service.');}const m={...v};for(const k of ['odometer','nextOdometer','downtime'])m[k]=num(v[k],k);if(!Number.isSafeInteger(m.odometer)||!Number.isSafeInteger(m.nextOdometer))throw Error('Use whole odometer readings.');if(m.nextOdometer&&m.odometer&&m.nextOdometer<=m.odometer)throw Error('Next service odometer must exceed service odometer.');money(v.amount);return m;}
function repairRows(m,ledger,id){const cents=money(m.amount);if(!F.safe(cents))throw Error('Enter a positive repair amount.');if(ledger.some(r=>r.source==='trucking-repair'&&r.externalId?.startsWith(m.id+'-')))throw Error('Repair already posted.');if(ledger.some(r=>r.trade==='Trucking'&&r.date===m.date&&(!r.vehicle||r.vehicle===m.truck)&&r.sign!==-1&&!ledger.some(x=>x.reversalOf===r.id&&x.sign===-1)&&F.lines(r).some(x=>x.cents===cents&&x.classification==='expense'&&/repair|maintenance|oil change|tire|inspection/i.test(x.category))))throw Error('Possible existing repair expense. Use history only and reconcile any escrow release separately.');const common={date:m.date,truck:m.truck,ref:m.id,source:'trucking-repair',note:m.note||m.kind};const out=[row({...common,id:id(),category:'Repairs & maintenance',classification:'expense',cents,externalId:m.id+'-expense'})];if(!['history','cash'].includes(m.funding)){checkEscrowMovement(ledger,{truck:m.truck,date:m.date,account:m.funding,direction:'release'},cents);out.push(row({...common,escrowId:m.funding,id:id(),category:(m.accountName||(m.funding==='maintenance'?'Maintenance':'Tire'))+' escrow release',classification:'escrow_in',cents,externalId:m.id+'-release'}));}return out;}
// Paid mileage is a load/contract metric, not odometer distance. Actual mileage
// is measured by observed intervals; attribute an interval to its ending date.
// Never add a manual interval and a fuel interval covering the same odometer range.
function mileageReport(data,rows,truck,from,to){
 requireDate(from);requireDate(to);if(to<from)throw Error('End must follow start.');
 const selected=data.trucks.filter(t=>!truck||t.name===truck||t.id===truck),matches=(x,t)=>x===t.name||x===t.id,within=d=>d>=from&&d<=to;
 const result={miles:0,loaded:0,deadhead:0,gallons:0,paidLoaded:0,paidEmpty:0,completedLoads:0,odometerMiles:0,manualMiles:0,missingBaselines:0,excludedManual:0,unknownTrucks:0,spanningIntervals:0,overlapMiles:0,sourceTrucks:0};
 for(const t of selected){
  const manual=data.mileage.filter(x=>matches(x.truck,t)),fuel=activeFuelRows(rows,t),intervals=[],unlocated=[];
  const points=manual.filter(x=>Number.isSafeInteger(Number(x.odometer))&&Number(x.odometer)>0).map(x=>({date:x.date,odo:Number(x.odometer)}));
  for(const x of fuel){const f=x.fuel;if(Number.isSafeInteger(f.odometer)&&f.odometer>=0)points.push({date:x.date,odo:f.odometer});}
  const seen=new Set();
  for(const x of fuel){
   const f=x.fuel,k=x.date+'|'+f.odometer+'|'+f.previous;
   if(seen.has(k))continue;seen.add(k);
   if(!Number.isSafeInteger(f.odometer)||!Number.isSafeInteger(f.previous)||f.previous<0||f.odometer<f.previous){if(within(x.date))result.missingBaselines++;continue;}
   const prior=points.filter(p=>p.odo===f.previous&&p.date<=x.date).map(p=>p.date).sort().at(-1);
   intervals.push({date:x.date,start:f.previous,end:f.odometer,source:'odometer',prior});
  }
  for(const x of manual){const loaded=Number(x.loaded)||0,deadhead=Number(x.deadhead)||0,miles=loaded+deadhead,odo=Number(x.odometer);if(within(x.date)){result.loaded+=loaded;result.deadhead+=deadhead;}
   if(miles<=0)continue;if(Number.isSafeInteger(odo)&&odo>=miles&&odo>0)intervals.push({date:x.date,start:odo-miles,end:odo,source:'manual',prior:points.filter(p=>p.odo===odo-miles&&p.date<=x.date).map(p=>p.date).sort().at(-1)});else if(within(x.date))unlocated.push(x);
  }
  intervals.sort((a,b)=>a.date.localeCompare(b.date)|| (a.source===b.source?0:a.source==='odometer'?-1:1)||a.start-b.start);
  let covered=[],hasPeriod=false,truckMiles=0;
  for(const x of intervals){if(x.date>to)continue;let fresh=x.end-x.start;for(const c of covered)fresh-=Math.max(0,Math.min(c[1],x.end)-Math.max(c[0],x.start));fresh=Math.max(0,fresh);
   if(x.end>x.start){covered.push([x.start,x.end]);covered.sort((a,b)=>a[0]-b[0]);const merged=[];for(const c of covered){const last=merged.at(-1);if(last&&c[0]<=last[1])last[1]=Math.max(last[1],c[1]);else merged.push(c.slice());}covered=merged;}
   if(within(x.date)){hasPeriod=true;truckMiles+=fresh;result.overlapMiles+=x.end-x.start-fresh;if(x.source==='odometer'){result.odometerMiles+=fresh;if(fresh&&(!x.prior||x.prior<from))result.spanningIntervals++;}else result.manualMiles+=fresh;}
  }
  if(hasPeriod){result.excludedManual+=unlocated.length;}else if(unlocated.length){for(const x of unlocated){const n=(Number(x.loaded)||0)+(Number(x.deadhead)||0);truckMiles+=n;result.manualMiles+=n;}hasPeriod=true;}
  if(hasPeriod){result.sourceTrucks++;result.miles+=truckMiles;}else result.unknownTrucks++;
  const diesel=fuel.filter(x=>x.category==='Diesel'&&within(x.date));if(diesel.length)result.gallons+=diesel.reduce((n,x)=>n+(Number(x.fuel.gallons)||0),0);else result.gallons+=manual.filter(x=>within(x.date)).reduce((n,x)=>n+(Number(x.gallons)||0),0);
 }
 // Older mileage records may lack a fleet record. Preserve their totals in
 // all-truck or explicitly matching reports, never assign them to another truck.
 for(const x of data.mileage.filter(x=>within(x.date)&&(!truck||x.truck===truck)&&!data.trucks.some(t=>matches(x.truck,t)))){const l=Number(x.loaded)||0,d=Number(x.deadhead)||0;result.loaded+=l;result.deadhead+=d;result.miles+=l+d;result.manualMiles+=l+d;result.gallons+=Number(x.gallons)||0;}
 for(const x of data.loads.filter(x=>x.kind==='record'&&['Delivered','Paid'].includes(x.stage)&&within(x.deliveryDate)&&(!truck||x.truck===truck||selected.some(t=>matches(x.truck,t))))){result.completedLoads++;if(x.payMethod==='flat'){result.flatLoads=(result.flatLoads||0)+1;continue;}result.paidLoaded+=Number(x.loaded)||0;if(Number(x.emptyRate)>0)result.paidEmpty+=Number(x.empty)||0;}
 result.flatLoads=result.flatLoads||0;result.paidMiles=result.paidLoaded+result.paidEmpty;return result;
}
// Earlier versions linked payments by ID without assigning their ledger rows to a truck.
function reportLedger(data,rows){
 const trucksByPayment=new Map();
 for(const load of data.loads){
  if(load.kind!=='record'||load.stage!=='Paid'||!load.truck)continue;
  for(const id of load.ledgerIds||[])trucksByPayment.set(id,load.truck);
 }
 return rows.filter(r=>r.trade==='Trucking').map(r=>!r.vehicle&&trucksByPayment.has(r.id)?{...r,vehicle:trucksByPayment.get(r.id)}:r);
}
function dashboard(data,rows,truck,from,to){const m=mileageReport(data,rows,truck,from,to),l=reportLedger(data,rows).filter(r=>(!truck||r.vehicle===truck)&&r.date>=from&&r.date<=to),t=F.total(l),miles=m.miles;const dieselEconomy=fuelEconomy(rows,data.trucks.find(t=>t.name===truck||t.id===truck)||truck,from,to).diesel;let fuel=0;for(const r of l)for(const x of F.lines(r))if(normalize(x.category)==='diesel'&&x.classification==='expense')fuel+=x.cents*(r.sign||1);return {...t,...m,mpg:dieselEconomy.mpg,mpgStatus:dieselEconomy.status,rpm:miles?t.income/miles/100:null,cpm:miles?t.expense/miles/100:null,ppm:miles?t.net/miles/100:null,fuelPerMile:miles?fuel/miles/100:null,escrow:escrow(rows,truck)};}
// Report dates refer to actual ledger dates, not settlement work-week dates.
function reportRange(preset,today){
 requireDate(today);const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
 const monday=shift(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));
 if(preset==='week')return {from:monday,to:shift(monday,6)};
 if(preset==='last-week')return {from:shift(monday,-7),to:shift(monday,-1)};
 if(preset==='month')return {from:today.slice(0,7)+'-01',to:today};
 if(preset==='year')return {from:today.slice(0,4)+'-01-01',to:today};
 throw Error('Choose a reporting period.');
}
function periodReport(data,rows,truck,from,to){
 requireDate(from);requireDate(to);if(to<from)throw Error('End must follow start.');
 const ledger=reportLedger(data,rows),scoped=ledger.filter(r=>!truck||r.vehicle===truck),selected=scoped.filter(r=>r.date>=from&&r.date<=to),d=dashboard(data,scoped,truck,from,to);
 const incomeCategories=Object.create(null),transfers=Object.create(null);let diesel=0,reimbursement=0,escrowIn=0,escrowOut=0;
 for(const r of selected)for(const l of F.lines(r)){
  const n=l.cents*(r.sign||1),[profit,cash]=F.classes[l.classification];
  if(profit===1)incomeCategories[l.category]=(incomeCategories[l.category]||0)+n;
  if(!profit&&cash)transfers[l.classification]=(transfers[l.classification]||0)+cash*n;
  if(l.classification==='expense'&&normalize(l.category)==='diesel')diesel+=n;
  if(l.classification==='revenue'&&normalize(l.category)==='fuel reimbursement')reimbursement+=n;
  if(l.classification==='escrow_in')escrowIn+=n;if(l.classification==='escrow_out')escrowOut+=n;
 }
 const settlements=data.settlements.filter(s=>(!truck||s.truck===truck)&&s.date>=from&&s.date<=to),posted=settlements.filter(s=>s.posted);
 const settlementTotals=posted.reduce((a,s)=>{const q=reconciliation(s,scoped);a.statement+=q.expected;a.linked+=q.cash;if(q.missing||q.difference)a.issues++;return a},{statement:0,linked:0,issues:0});
 const mileageRecords=data.mileage.filter(x=>(!truck||x.truck===truck)&&x.date>=from&&x.date<=to);
 const unassigned=ledger.filter(r=>!r.vehicle&&r.date>=from&&r.date<=to);
 return {...d,incomeCategories,transfers,diesel,reimbursement,netFuel:diesel-reimbursement,escrowIn,escrowOut,escrowAsOf:escrow(scoped.filter(r=>r.date<=to),truck),postedCount:posted.length,draftCount:settlements.length-posted.length,settlementTotals,mileageCount:mileageRecords.length,unassignedCount:unassigned.length};
}
// Trucks are associated by name in older records; also protect references by ID.
function truckDependencies(data,rows,profile,id){
 const t=data.trucks.find(x=>x.id===id);if(!t)throw Error('Truck not found. Refresh and try again.');
 const matches=v=>typeof v==='string'&&v.trim()!==''&&(v.trim().toLowerCase()===t.name.trim().toLowerCase()||v===t.id);
 const links=[];
 for(const [k,label] of [['mileage','Mileage records'],['settlements','Settlements'],['leases','Lease / financing contracts'],['loads','Saved loads'],['maintenance','Maintenance records'],['perdiem','Archived travel records'],['ifta','Archived jurisdiction records']]){
  const count=data[k].filter(x=>matches(x.truck)).length;if(count)links.push({label,count});
 }
 if(data.escrowAccounts?.some(a=>matches(a.truck)))links.push({label:"Escrow accounts",count:data.escrowAccounts.filter(a=>matches(a.truck)).length});
 const ledger=rows.filter(r=>matches(r.vehicle)||matches(r.equipment)).length;if(ledger)links.push({label:'Ledger transactions (including escrow)',count:ledger});
 const tax=profile?.taxPlanning||{};
 const miles=(tax.mileage||[]).filter(x=>matches(x.vehicle)).length;if(miles)links.push({label:'Archived mileage records',count:miles});
 const assets=(tax.assets||[]).filter(x=>matches(x.name)||matches(x.ledgerRef)).length;if(assets)links.push({label:'Archived asset records',count:assets});
 return links;
}
function deleteTruck(data,rows,profile,id){
 const links=truckDependencies(data,rows,profile,id);
 if(links.length)throw Error('Truck has linked records: '+links.map(x=>x.label+' ('+x.count+')').join(', ')+'. Keep its history or correct those records first.');
 return {...data,trucks:data.trucks.filter(x=>x.id!==id)};
}
return {escrowEntry,escrowAccounts,escrowAccount,activeFuelRows,fuelReadings,fullTankReadings,fullTankEconomy,fuelEconomy,fuelEconomyLabel,loadFuelEstimate,currentMileage,fuelPurchase,loadStages,loadRevenue,loadRecord,loadPaymentParts,loadPaymentMatches,payLoad,defaults,presets,blank,state,suggest,settlement,duplicate,row,candidates,post,reconciliation,defaultsFor,calculate,financing,leasePurchase,schedule,lease,changeSchedule,recordPayment,escrow,escrowHistory,checkEscrowMovement,serviceReminder,maintenanceRecord,repairRows,mileageReport,dashboard,reportRange,periodReport,num,money,requireDate,truckDependencies,deleteTruck};
})();
