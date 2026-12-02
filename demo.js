'use strict';
// This public entry point keeps every transaction in memory. It loads only Finance.
if (window.top===window.self) location.replace('demo.html');
const examples={
  truck:['Juniper Freight',['Regional settlement',642000],['Diesel purchase',-158400],['Truck lease',-119900]],
  mechanic:['Summit Motor Works',['Brake service',145000],['Replacement rotors',-32800],['Diagnostic labor',31500]],
  general:['Willow Design Studio',['Brand design',240000],['Print samples',-12500],['Studio rent',-60000]]
};
const sessions=new Map();
const byId=id=>document.getElementById(id);
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
function createRows(key){return examples[key].slice(1).map(([category,value])=>({category,cents:Math.abs(value),type:value>0?'Income':'Expense'}));}
function row(container,label,value,tag='div'){
  const line=document.createElement(tag),name=document.createElement('span'),amount=document.createElement('b');
  name.textContent=label;amount.textContent=currency.format(value/100);line.append(name,amount);container.append(line);return line;
}
function draw(){
  const key=byId('industry').value;
  if(!sessions.has(key))sessions.set(key,createRows(key));
  const rows=sessions.get(key),summary=Finance.total(rows);
  byId('company').textContent=examples[key][0];
  for(const id of ['ledger','metrics','report'])byId(id).replaceChildren();
  for(const [label,value] of [['Income',summary.income],['Expenses',summary.expense],['Net profit',summary.net]]){
    row(byId('metrics'),label,value);row(byId('report'),label,value).className='demo-row';
  }
  for(const record of rows)row(byId('ledger'),record.category,record.type==='Income'?record.cents:-record.cents).className='demo-row';
}
byId('industry').onchange=draw;
byId('reset').onclick=()=>{sessions.delete(byId('industry').value);byId('transaction').reset();draw();};
byId('transaction').onsubmit=event=>{
  event.preventDefault();const form=event.currentTarget,data=new FormData(form);
  sessions.get(byId('industry').value).push({category:data.get('note'),type:data.get('type'),cents:Finance.cents(data.get('amount'))});
  form.reset();draw();
};
draw();
