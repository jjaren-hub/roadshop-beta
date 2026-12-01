import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=['finance','trucking','tax-planning'].map(name=>readFileSync('core/'+name+'.js','utf8')).join('\n');
const {T,F,Tax}=vm.runInNewContext(source+';({T:Trucking,F:Finance,Tax:TaxPlan})',{structuredClone});
const d=T.blank();
d.trucks=[
 {id:'quarter',name:'Quarter',startingMiles:500000},
 {id:'empty',name:'Empty',startingMiles:99990},
 {id:'full',name:'Full',startingMiles:70000}
];
const [quarter,empty,full]=d.trucks;
const today='2026-11-30',openingDate='2026-10-31',closingDate='2026-11-03';
let sequence=0;
const id=()=>String(++sequence);
function purchase(truck,fields,rows=[],original=null){
 return T.fuelPurchase({truckId:truck.id,date:today,location:'Fictional fuel stop',dieselPrice:4,...fields},d,rows,today,id,original).added;
}
const mpg=(rows,truck=quarter,from,to)=>T.fuelEconomy(rows,truck,from,to).diesel;
const first=(truck,date,odometer,dieselGallons,more={})=>purchase(truck,{date,odometer,dieselGallons,dieselFull:true,...more});
const values=reading=>[reading.miles,reading.gallons,reading.mpg];
const expectedA=[1200,160,7.5],expectedB=[900,150,6];

for(const truck of d.trucks){
 const partial=purchase(truck,{date:openingDate,odometer:truck.startingMiles+10,dieselGallons:10});
 assert.equal(mpg(partial,truck).status,'Awaiting baseline');
 assert.equal(F.total(partial).expense,4000);
 const opening=first(truck,openingDate,truck.startingMiles+20,150);
 assert.equal(mpg([...partial,...opening],truck).mpg,null);
 assert.equal(mpg([...partial,...opening],truck).status,'Insufficient data');
}
console.log('PASS new trucks with quarter, empty and full tanks; first confirmed purchase only sets the baseline');

const aOpen=first(quarter,openingDate,500050,150);
const aClose=first(quarter,closingDate,501250,160);
const a=[...aOpen,...aClose];
assert.deepEqual(values(mpg(a)),expectedA);
assert.deepEqual(values(mpg(a,quarter,closingDate,closingDate)),expectedA);
assert.equal(mpg(a,quarter,'2026-11-01','2026-11-02').status,'Insufficient data');
assert.equal(mpg(a,quarter,'2026-11-04',today).mpg,null);
assert.equal(mpg(a,quarter,'2026-10-01','2026-10-30').status,'Awaiting baseline');
assert.deepEqual(values(mpg([...a].reverse())),expectedA);
assert.equal(T.fuelEconomyLabel(T.fuelReadings(a).get(aClose[0].id)),'7.50 MPG');
console.log('PASS Test A (1,200 / 160 = 7.50), opening fill exclusion, out-of-order entry and closing-date boundaries');

const bOpen=first(empty,openingDate,100000,110);
const bPart1=purchase(empty,{date:'2026-11-01',odometer:100300,dieselGallons:50});
const bPart2=purchase(empty,{date:'2026-11-01',odometer:100500,dieselGallons:40});
const bClose=first(empty,closingDate,100900,60);
const b=[...bClose,...bPart2,...bOpen,...bPart1];
assert.deepEqual(values(mpg(b,empty,'2026-11-02',closingDate)),expectedB);
assert.equal(T.fuelEconomyLabel(T.fuelReadings(b).get(bClose[0].id)),'6.00 MPG');
const sameDayPart=bPart2.map(r=>({...r,date:closingDate}));
assert.deepEqual(values(mpg([...bClose,...sameDayPart,...bOpen,...bPart1],empty)),expectedB);
const sameOdoPart=bPart2.map(r=>({...r,fuel:{...r.fuel,odometer:100300}}));
assert.deepEqual(values(mpg([...bClose,...sameOdoPart,...bOpen,...bPart1],empty)),expectedB);
const [partial]=bPart1;
const exactCopy={...partial,id:id()};
assert.deepEqual(values(mpg([...b,exactCopy],empty)),expectedB);
const conflict={...exactCopy,fuel:{...partial.fuel,gallons:7}};
assert.equal(mpg([...b,conflict],empty).mpg,null);
const duplicateClosing=first(empty,closingDate,100900,15);
assert.equal(mpg([...b,...duplicateClosing],empty).mpg,null);
console.log('PASS Test B (900 / 150 = 6.00), multiple partial fills, same-day order, duplicate readings and duplicate receipts');

const dualOpen=first(quarter,openingDate,500050,150,{defGallons:5,defPrice:3,defFull:false});
const defOpen=purchase(quarter,{date:'2026-11-01',odometer:500350,dieselPrice:'',defGallons:7,defPrice:3,defFull:true});
const defClose=purchase(quarter,{date:closingDate,odometer:500950,dieselPrice:'',defGallons:6,defPrice:3,defFull:true});
const dual=[...dualOpen,...defOpen,...aClose,...defClose];
assert.deepEqual(values(T.fuelEconomy(dual,quarter).def),[600,6,100]);
assert.deepEqual(values(mpg(dual)),expectedA);
assert.deepEqual(values(mpg([...dual,...b],null)),[2100,310,2100/310]);
assert.equal(T.fuelEconomy([...dual,...b],null).def.mpg,100);
console.log('PASS independent diesel and DEF intervals and gallon-weighted fleet economy across multiple trucks');

const missing=purchase(empty,{date:'2026-11-01',dieselGallons:50,dieselFull:true});
assert.equal(missing[0].fuel.odometer,'');
assert.doesNotThrow(()=>missing[0].fuel.odometer.toLocaleString('en-US'));
assert.equal(missing[0].fuel.mpg,null);
assert.deepEqual(values(mpg([...bOpen,...missing,...bPart2,...bClose],empty)),expectedB);
assert.equal(mpg([...bOpen,...missing],empty).mpg,null);
for(const odometer of [-1,1.5,'not a reading',Infinity]){
 assert.throws(()=>purchase(empty,{odometer,dieselGallons:50}),/valid whole truck odometer/);
 const imported={...missing[0],fuel:{...missing[0].fuel,odometer}};
 assert.deepEqual(values(mpg([...bOpen,imported,...bPart2,...bClose],empty)),expectedB);
}
const sameDayMissing={...missing[0],date:closingDate};
assert.equal(mpg([...b,sameDayMissing],empty).mpg,null);
const decreasing=purchase(empty,{date:'2026-11-02',odometer:99999,dieselGallons:25});
assert.equal(mpg([...b,...decreasing],empty).mpg,null);
const legacyOpen=aOpen.map(r=>({...r,fuel:{...r.fuel,filledToFull:undefined,mpg:1}}));
assert.equal(mpg([...legacyOpen,...aClose]).mpg,null);
const legacyPartial=bPart1.map(r=>({...r,fuel:{...r.fuel,truckId:undefined,filledToFull:undefined,mpg:0.01}}));
assert.deepEqual(values(mpg([...bOpen,...legacyPartial,...bPart2,...bClose],empty)),expectedB);
console.log('PASS missing, invalid and conflicting odometers; legacy expense/gallons retained without assuming a full tank');

const edited=purchase(empty,{date:bPart1[0].date,odometer:100250,dieselGallons:60},b,bPart1[0]);
assert.equal(edited[0].id,partial.id);
assert.equal(edited[0].fuel.purchaseId,partial.fuel.purchaseId);
assert.equal(edited[0].audit.at(-1).action,'edited fuel purchase');
assert.deepEqual(values(mpg([...b.filter(r=>r.id!==partial.id),...edited],empty)),[900,160,900/160]);
assert.deepEqual(values(mpg(F.deleteMistake(partial,{trucking:d},b),empty)),[900,100,9]);
assert.equal(mpg(F.deleteMistake(bOpen[0],{trucking:d},b),empty).mpg,null);
assert.equal(mpg(F.deleteMistake(bClose[0],{trucking:d},b),empty).mpg,null);
const reversed={...bClose[0],id:id(),sign:-1,reversalOf:bClose[0].id};
assert.equal(mpg([...b,reversed],empty).mpg,null);
assert.equal(F.total(b).expense,104000);
assert.equal(F.total([...bOpen,...missing,...bPart2,...bClose]).expense,104000);
assert.equal(T.periodReport(d,b,'',openingDate,closingDate).expense,104000);
assert.deepEqual(F.total(dual),F.total(dual.map(({fuel,...row})=>row)));
const tax=Tax.taxReport([...dual,...b],2026);
assert.equal(tax.expense,F.total([...dual,...b]).expense);
assert.equal(tax.selected.length,dual.length+b.length);
console.log('PASS fuel edits, deletions, reversals, period expense totals and accounting independence');
