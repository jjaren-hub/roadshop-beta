'use strict';
const {registry,goals,periods,key,forecast}=Planning;
const content=document.getElementById('content'), feedback=document.getElementById('feedback');
const original=BookStore.getItem(key);
const state=original?JSON.parse(original):{version:2,step:1,complete:false,guide:'active',job:'',profile:{business:BookStore.name},bills:[],operating:{},goals:{},hidden:[]};
// A completed workspace opens its dashboard on every normal page entry.
// Editing business settings is an in-page action, not a persisted navigation route.
if(state.complete && registry[state.job]) state.step=new URLSearchParams(location.search).get('settings')==='1'&&!BookStore.readOnly?1:5;
if(new URLSearchParams(location.search).has('home')) history.replaceState(null,'',location.pathname);
const pages=['Business profile','Recurring bills','Operating costs','Financial goals','Dashboard'];
const features={fixed:'Fixed expenses',breakEven:'Break-even revenue',upcoming:'Upcoming bills',target:'Revenue targets',quotes:'Quotes and work orders'};
let writes=Promise.resolve(),timer;
function save(){
  clearTimeout(timer);timer=null;
  const raw=JSON.stringify(state);
  writes=writes.catch(()=>{}).then(()=>BookStore.setItem(key,raw));
  writes.then(()=>feedback.textContent='Progress saved.',e=>feedback.textContent='Could not save. '+e.message);
  return writes;
}
window.flushWorkspaceDraft=()=> (timer?save():writes).catch(error=>{
  if(error.name!=='SubscriptionReadOnlyError')throw error;
});
document.addEventListener('click',async event=>{
  const a=event.target.closest('a[href]');
  if(!a || a.target==='_blank' || event.ctrlKey || event.metaKey || event.shiftKey || event.button!==0)return;
  event.preventDefault();
  try{await window.flushWorkspaceDraft();location.assign(a.href);}catch(error){feedback.textContent=error.message;}
});
function changed(){clearTimeout(timer);timer=setTimeout(save,300);}
function el(parent,tag,text){
  const n=document.createElement(tag);if(text!==undefined)n.textContent=text;parent.append(n);return n;
}
function btn(parent,text,fn){
  const b=el(parent,'button',text);b.type='button';b.onclick=async()=>{try{await fn();}catch(e){feedback.textContent=e.message;}};return b;
}
function field(parent,obj,id,title,options={}){
  const wrap=el(parent,'label',title), input=el(wrap,options.choices?'select':'input');
  if(options.choices)for(const v of ['',...options.choices])input.add(new Option(v||'Choose…',v));
  else{input.type=options.type||'text';if(input.type==='number'){input.min='0';input.step='any';if(options.max!=null)input.max=options.max;}else input.maxLength=180;}
  input.setAttribute('aria-label',title);input.name=id;input.value=obj[id]??'';input.required=!!options.required;
  input.oninput=()=>{obj[id]=input.value;changed();};
  return input;
}
function fields(parent,obj,specs){for(const [id,title,limit] of specs)field(parent,obj,id,title,Array.isArray(limit)?{choices:limit}:{type:'number',max:limit});}
function localDay(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function cash(n){return Number.isFinite(n)?n.toLocaleString('en-US',{style:'currency',currency:'USD'}):'No finite target';}
function totals(parent){
  const q=forecast(state,localDay());
  el(parent,'p','Weekly '+cash(q.weekly)+' · Monthly '+cash(q.monthly)+' · Annual '+cash(q.annual));if(q.cashWeekly)el(parent,'small','Additional nonexpense cash commitments: '+cash(q.cashWeekly)+' / week.');if(q.excluded?.length)el(parent,'small','Already included in operating assumptions: '+q.excluded.join(', ')+'.');
}
async function go(step){
  if(step===5 && new URLSearchParams(location.search).get('settings')==='1')history.replaceState(null,'',location.pathname);
  state.step=step;await save();render();window.scrollTo(0,0);
}
function profile(form){
  const allowed=window.RoadCommercial?.status?.occupations;const pick=field(form,{},'occupation','Occupation',{choices:Object.entries(registry).filter(([k])=>!allowed||allowed.includes(k)||k===state.job).map(([,m])=>m.label),required:true});
  pick.value=registry[state.job]?.label||'';
  pick.onchange=()=>{state.job=Object.keys(registry).find(k=>registry[k].label===pick.value)||'';state.profile.subtype='';changed();render();};
  const mod=registry[state.job];if(mod?.types.length)field(form,state.profile,'subtype','Type of business',{choices:mod.types});
  field(form,state.profile,'business','Business name',{required:true});
  for(const [id,label,type] of [['owner','Owner name'],['email','Business email','email'],['phone','Business phone','tel'],['address','Business address']])field(form,state.profile,id,label,{type});
  field(form,state.profile,'structure','Business structure',{choices:['Sole proprietorship','LLC','Partnership','Corporation','Other']});
  const upload=el(el(form,'label','Business logo (optional, PNG or JPEG up to 200 KB)'),'input');upload.type='file';upload.accept='image/png,image/jpeg';
  upload.onchange=async()=>{const file=upload.files[0];if(!file)return;upload.disabled=true;try{const src=await Q.readLogo(file);if(!upload.isConnected)return;const previous=state.profile.logo;state.profile.logo=src;try{await save();render()}catch(e){if(previous===undefined)delete state.profile.logo;else state.profile.logo=previous;throw e}}catch(e){feedback.textContent=e.message;upload.value=''}finally{upload.disabled=false}};
  if(state.profile.logo){logo(form);btn(form,'Remove logo',async()=>{delete state.profile.logo;await save();render();});}
}
function logo(parent){const src=Q.logoData(state.profile.logo);if(src){const img=el(parent,'img');img.alt='Business logo';img.className='business-profile-logo';img.addEventListener('error',()=>img.remove(),{once:true});img.src=src;}}
function bills(form){
  if(state.complete){const manager=el(form,'a','Manage payment history, variable bills and schedules');manager.href='finance.html?tab=bills';}
  const suggestions=registry[state.job]?.suggestions||[];
  const select=el(el(form,'label','Suggested expense'),'select');
  for(const title of ['Custom expense',...suggestions])select.add(new Option(title));
  btn(form,'Add recurring expense',()=>{const label=select.value==='Custom expense'?'':select.value;
    state.bills.push({id:crypto.randomUUID(),name:label,category:label,frequency:'Monthly',amount:'',due:localDay(),end:''});changed();render();});
  state.bills.forEach((b,i)=>{
    const box=el(form,'fieldset');el(box,'legend','Bill '+(i+1));
    field(box,b,'name','Expense name',{required:true});field(box,b,'category','Expense category',{required:true});
    const amount=field(box,b,'amount','Amount ($)',{type:'number',required:true});amount.min='.01';amount.step='.01';
    field(box,b,'frequency','Payment frequency',{choices:Object.keys(periods).filter(x=>x!=='Custom days'||b.frequency==='Custom days'),required:true});
    const due=field(box,b,'due','Next due date',{type:'date',required:true}), end=field(box,b,'end','End date (optional)',{type:'date'});
    end.min=due.value;due.addEventListener('input',()=>end.min=due.value);
    btn(box,'Remove bill',()=>{if(JSON.parse(BookStore.getItem('roadshop-ledger-v1')||'[]').some(r=>r.billKey?.startsWith((b.id||Finance.billId(b,i))+'@'))){feedback.textContent='This bill has history. Cancel it in Finance instead.';return;}if(!confirm('Delete this unused recurring bill?'))return;state.bills=state.bills.map((x,n)=>({...x,id:Finance.billId(x,n)})).filter((_,n)=>n!==i);changed();render();});
  });
  const estimate=el(form,'div');el(estimate,'h2','Estimated fixed costs');const summary=el(estimate,'div');totals(summary);
  form.addEventListener('input',()=>{summary.replaceChildren();totals(summary);});
}
function operating(form){
  const module=registry[state.job];const data=state.operating[state.job]??=(state.job==='mechanic'?JSON.parse(BookStore.getItem('roadshop-shop-rates-v1')||'{}'):{});
  if(!module.fields.length)el(form,'p','Recurring bills cover your fixed costs. Continue to set your financial goals.');
  fields(form,data,module.fields);
}
function dashboardLinks(commercial){
  return [['finance','Finances','finance.html'],...(state.job==='truck'?[['truck','Trucking tools','trucking.html'],['quotes','Quotes (optional)','quotes.html']]:[]),...(state.job==='mechanic'?[['mechanic','Mechanic tools','mechanic.html'],['quotes','Legacy quotes','quotes.html']]:[]),['reports','Reports & reminders','reports.html'],['insights','Business insights','insights.html'],['tax','Business planning','business-planning.html'],['offline','Offline entry','offline.html'],['classic','Classic ledger','ledger.html?ledger'],['backup','Backup & Recovery','backup.html'],['billing','Billing','billing.html'],['support','Help & support','support.html'],...(commercial?.isAdmin?[['admin','Administration','admin.html']]:[])].filter(([k])=>!['reports','offline'].includes(k)||commercial?.flags?.[k]!==false);
}
let dashboardMonth=localDay().slice(0,7), chartView='Overview';
function simpleDashboard(notices){
  const month=el(el(content,'label','Month'),'input');
  month.type='month';month.value=dashboardMonth;
  month.onchange=()=>{if(/^\d{4}-\d{2}$/.test(month.value)){dashboardMonth=month.value;render();}};
  const entries=WorkPayments.merge(validate(JSON.parse(BookStore.getItem('roadshop-ledger-v1')||'[]')),JSON.parse(BookStore.getItem('roadshop-quotes-v1')||'[]')).filter(row=>row.date.startsWith(dashboardMonth+'-'));
  const totals=Finance.total(entries),usd=cents=>cash(cents/100);
  const metrics=el(content,'div');metrics.className='retention-metrics driver-summary';
  for(const [label,amount] of [['Total revenue',totals.income],['Total expenses',totals.expense],['Net profit',totals.net]]){
    const item=el(metrics,'p');el(item,'small',label);el(item,'strong',usd(amount));
  }
  if(!BookStore.readOnly){
    const actions=el(content,'div');actions.className='driver-actions';
    for(const kind of ['income','expense'])el(actions,'a','Add '+kind).href='finance.html?tab=ledger&add='+kind;
  }
  const chart=el(content,'section');chart.className='driver-chart';
  const controls=el(chart,'div');controls.className='actions';
  for(const name of ['Overview','Revenue','Expenses']){
    const control=btn(controls,name,()=>{chartView=name;render();});
    control.setAttribute('aria-pressed',String(chartView===name));
  }
  const groups=new Map();
  if(chartView==='Overview'){
    if(totals.income>=0&&totals.expense>=0){
      groups.set('Expenses covered by revenue',Math.min(totals.income,totals.expense));
      groups.set(totals.net<0?'Loss':'Net profit',totals.net);
      if(entries.length)el(chart,'p',totals.net<0?'Expense coverage and shortfall as shares of total expenses.':'Expenses and profit as shares of total revenue.');
    }else{
      el(chart,'p','Net reversals make a revenue allocation unavailable this month. Select Revenue or Expenses to review the adjustments.');
    }
  }else{
    const sign=chartView==='Revenue'?1:-1;
    for(const row of entries)for(const line of Finance.lines(row)){
      if(Finance.classes[line.classification][0]===sign){
        groups.set(line.category,(groups.get(line.category)||0)+line.cents*(row.sign||1));
      }
    }
    if([...groups.values()].some(v=>v<0))el(chart,'p','Percentages use absolute category amounts so reversals remain visible.');
  }
  const slices=[...groups].filter(([,amount])=>amount!==0);
  const size=slices.reduce((sum,[,amount])=>sum+Math.abs(amount),0);
  if(size){
    const colors=['#39b978','#e5af52','#61a5ca','#a38bcb','#c98269','#7fb496'];
    const plot=el(chart,'canvas');plot.width=440;plot.height=440;plot.setAttribute('aria-hidden','true');
    const ctx=plot.getContext('2d'),legend=el(chart,'div'),detail=el(chart,'p');
    detail.setAttribute('role','status');
    let angle=-Math.PI/2;
    const arcs=slices.map(([label,amount],i)=>{
      const start=angle,share=Math.abs(amount)/size;
      angle+=share*2*Math.PI;
      ctx.beginPath();ctx.moveTo(220,220);ctx.arc(220,220,206,start,angle);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();
      const description=label+' · '+usd(amount)+' · '+(share*100).toFixed(1)+'%';
      const button=btn(legend,description,()=>{detail.textContent=description});
      button.className='chart-category';return {start,end:angle,description};
    });
    plot.onclick=event=>{
      const box=plot.getBoundingClientRect(),x=(event.clientX-box.left)/box.width-.5,y=(event.clientY-box.top)/box.height-.5;
      if(Math.hypot(x,y)>206/440)return;
      let theta=Math.atan2(y,x);if(theta< -Math.PI/2)theta+=2*Math.PI;
      const hit=arcs.find(a=>theta>=a.start&&theta<=a.end);if(hit)detail.textContent=hit.description;
    };
  }else if(!entries.length)el(chart,'p','No records this month. Add income or an expense to get started.');
  else if(chartView!=='Overview'||totals.income>=0&&totals.expense>=0)el(chart,'p','No net activity in this view for the selected month.');
  if(notices.length){
    const reminders=el(content,'section');el(reminders,'h2','Reminders');
    for(const notice of notices.slice(0,3))el(el(reminders,'p'),'a',notice.date+' · '+notice.label).href=notice.route;
    if(notices.length>3)el(reminders,'a','View all reminders').href='reports.html?tab=reminders';
  }
}

function escrowSummary(rows){
 if(state.job!=='truck')return;
 const data=state.trucking||{},accounts=Trucking.escrowAccounts(data,rows.filter(r=>r.date<=localDay()),'');
 if(!accounts.length)return;
 const panel=el(content,'details');
 el(panel,'summary','Escrow accounts · '+cash(accounts.reduce((n,a)=>n+a.balance,0)/100));
 for(const a of accounts){
  const link=el(el(panel,'p'),'a',(a.truck||'Unassigned')+' · '+a.name+' · '+cash(a.balance/100)+(a.archived?' · Archived':''));
  link.href='trucking.html?'+new URLSearchParams({tab:'maintenance',truck:a.truck,account:a.id})+'#escrows';
 }
}
function dashboard(){
  const mod=registry[state.job],p=state.profile,pref=Retention.prefs(state),today=localDay();
  const raw=validate(JSON.parse(BookStore.getItem('roadshop-ledger-v1')||'[]')),legacy=WorkPayments.rows(JSON.parse(BookStore.getItem('roadshop-quotes-v1')||'[]')),rows=[...new Map([...raw,...legacy].map(r=>[r.id,r])).values()];
  const money=n=>cash(n/100),report=Retention.report(state,rows,today,pref.period),notices=Retention.reminders(state,rows,today);
  const q=forecast(state,today),assumptions=state.operating[state.job]||{};
  const commercial=window.RoadCommercial?.status;logo(content);const titleRow=el(content,'div');titleRow.className='dashboard-title-row';el(titleRow,'h1',p.business);const subscription=el(titleRow,'a','Subscription');subscription.className='dashboard-subscription-link';subscription.href='subscribe.html';if(commercial?.announcement)el(content,'p',commercial.announcement);if(commercial&&!RoadCommercial.access(commercial))el(content,'p','Subscription inactive. Your records are available for viewing and export; new writes require an eligible plan.');el(content,'p',[mod.label,p.subtype].filter(Boolean).join(' · '));
  if(document.documentElement.dataset.layoutMode==='simple'){simpleDashboard(notices);escrowSummary(raw);return;}
  const quick=el(content,'details');el(quick,'summary','Quick shortcuts');const nav=el(quick,'div');nav.className='actions workspace-nav dashboard-nav';
  const links=dashboardLinks(commercial);
  const link=(parent,s,url,tool)=>{const a=el(parent,'a',s);a.href=url;if(tool)a.dataset.tool=tool;};
  for(const [k,label,url] of links)if(!['billing','support','admin'].includes(k)&&!pref.quickHidden.includes(k)&&!(k==='quotes'&&state.hidden.includes('quotes'))&&!(state.job==='truck'&&k==='quotes'))link(nav,label,url,k);
  if(!BookStore.readOnly)btn(nav,'Business settings',()=>go(1)).classList.add('ek-business-settings-fallback');
  escrowSummary(raw);
  const name={actual:'Actual performance',health:'Business health',reminders:'Reminders and upcoming bills',...features};
  const metric=(parent,k,v)=>{const a=el(parent,'p');el(a,'small',k);el(a,'strong',v)};
  function widget(k){const n=el(content,'section');n.className='card retention-widget';n.classList.toggle('wide-widget',state.wideWidgets?.includes(k)===true);el(n,'h2',name[k]);switch(k){
  case 'actual':{el(n,'small',report.current.from+' – '+report.current.to+' · recorded transactions');const grid=el(n,'div');grid.className='retention-metrics';for(const [label,v] of [['Revenue',report.a.income],['Expenses',report.a.expense],['Profit',report.a.net],['Cash movement',report.a.cash]])metric(grid,label,money(v));if(report.goal?.target)el(n,'p','Profit goal: '+money(report.goal.actual)+' of '+money(report.goal.target));link(n,'Full business report','reports.html');break;}
  case 'health':{for(const x of Retention.health(state,rows,today)){const line=el(n,'p');el(line,'strong',x.name+' · ');const status=el(line,'span',x.status==='unknown'?'Not enough data':x.status==='good'?'Good':x.status==='watch'?'Watch':'Needs attention');status.className='health-'+x.status;}link(n,'How indicators are calculated','reports.html?tab=health');break;}
  case 'reminders':{const shown=new Set(notices.map(x=>x.id));for(const b of Retention.obligations(state,rows,today,30).filter(b=>!shown.has(b.id)).slice(0,5))link(el(n,'p'),b.date+' · '+b.label+' · '+money(b.amount),b.route);el(n,'p',notices.length?notices.length+' reminder(s) need review':'No active reminders.');for(const x of notices.slice(0,3))link(el(n,'p'),x.date+' · '+x.label,x.route);link(n,'Manage reminders','reports.html?tab=reminders');break;}
  case 'fixed':totals(n);break;
  case 'breakEven':el(n,'p',cash(q.breakEven)+' per week to cover configured operating costs.');if(state.job==='mechanic'&&+assumptions.hourly>0)el(n,'small',(q.breakEven/assumptions.hourly).toFixed(1)+' billed labor hours per week at configured rate.');break;
  case 'target':el(n,'p',cash(q.target)+' per week · '+cash(q.target*52/12)+' per month');el(n,'small','Planning estimate from configured costs and goals.');break;
  case 'upcoming':if(!q.upcoming.length)el(n,'p','No upcoming bills.');for(const b of q.upcoming.slice(0,5))el(n,'p',b.date+' · '+b.name+' · '+cash(+b.amount));link(n,'Recurring bills','finance.html?tab=bills');break;
  }}
  const grid=el(content,'div');grid.className='widget-grid';
  const planning=el(grid,'details');el(planning,'summary','Operating costs and targets');
  for(const k of pref.order){
    if(k==='upcoming'||pref.hidden.includes(k))continue;
    widget(k);
    const item=content.lastElementChild;
    if(['fixed','breakEven','target'].includes(k))planning.append(item);
    else grid.insertBefore(item,planning);
  }
  if(planning.children.length===1)planning.remove();
  const insights=el(grid,'details');el(insights,'summary','Detailed business insights');
  for(const item of report.changes.filter(change=>change.change).slice(0,3)){
    el(insights,'p',item.category+' · '+money(item.current)+' this period · change '+money(item.change));
  }
  el(insights,'a','Open business insights').href='insights.html';
  if(state.job==='truck'){
    const n=el(content,'section');n.className='card retention-widget';n.dataset.cardId='eia-diesel';el(n,'h2','U.S. weekly diesel price');
    const grid=el(n,'div');grid.className='retention-metrics';const price=el(el(grid,'p'),'strong'),change=el(grid,'p'),date=el(n,'small');
    const cacheKey='earnkeep-public-eia-diesel-v1',seed={series:'EMD_EPD2D_PTE_NUS_DPG',week:'2026-11-23',price:5.695,previousWeek:'2026-11-16',previousPrice:5.937};
    let latest=seed;
    function valid(v){return v?.series===seed.series&&Finance.day(v.week)&&Finance.day(v.previousWeek)&&v.week<=today&&v.previousWeek<v.week&&[v.price,v.previousPrice].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<30)&&(Date.parse(v.week)-Date.parse(v.previousWeek))/86400000>=6&&(Date.parse(v.week)-Date.parse(v.previousWeek))/86400000<=8;}
    function show(v){price.textContent='USD '+v.price.toFixed(3)+' / gal';const delta=v.price-v.previousPrice;change.textContent=(delta>0?'Up ':delta<0?'Down ':'Unchanged · ')+Math.abs(delta*100).toFixed(1)+'¢ vs previous week';date.textContent='Week of '+v.week+((Date.parse(today)-Date.parse(v.week))/86400000>=7?' · Latest available; check for newer release':'')+' · National retail average, not your actual purchase price.';}
    try{const saved=JSON.parse(localStorage.getItem(cacheKey)||'null');if(valid(saved)&&saved.week>=latest.week)latest=saved;}catch{}
    show(latest);link(n,'Source: U.S. Energy Information Administration','https://www.eia.gov/petroleum/gasdiesel/');
    fetch('data/eia-diesel.json',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error('Feed unavailable');return r.json()}).then(v=>{if(!valid(v)||v.week<latest.week)throw Error('Invalid or older observation');latest=v;try{localStorage.setItem(cacheKey,JSON.stringify(v))}catch{}show(v);}).catch(()=>{date.textContent+=' · Refresh unavailable; showing saved price.';});
  }
  if(state.job==='truck'){
    const n=el(content,'section');n.className='card retention-widget';n.dataset.cardId='fleet-fuel-economy';el(n,'h2','Fleet fuel economy');
    const from=report.current.from,to=report.current.to,fmt=Trucking.fuelEconomyLabel,company=Trucking.fuelEconomy(rows,null,from,to);
    el(n,'small',from+' – '+to+' · recorded fuel purchases');
    const grid=el(n,'div');grid.className='retention-metrics';metric(grid,'Company estimated diesel MPG',fmt(company.diesel));metric(grid,'Company estimated DEF MPG',fmt(company.def));
    const matched=Trucking.fullTankEconomy(rows,null,from,to);
    metric(grid,'Full-tank diesel MPG',fmt(matched.diesel));metric(grid,'Full-tank DEF MPG',fmt(matched.def));
    const list=el(n,'details');el(list,'summary','MPG by truck');for(const t of state.trucking?.trucks||[]){const e=Trucking.fuelEconomy(rows,t,from,to),line=el(list,'p');el(line,'strong',t.name+' · ');line.append('Diesel '+fmt(e.diesel)+' · DEF '+fmt(e.def));}
    el(n,'small','Running estimate through the selected end date. Fleet MPG combines miles and gallons from valid truck estimates.');
    link(n,'Trucking overview','trucking.html');
  }

}
function navigationSettings(){
  const panel=el(content,'section');panel.className='shortcut-editor';
  el(panel,'h1','Customize your navigation');
  el(panel,'p','Select up to four shortcuts. Edit always stays on the bar.');
  const choices=navigationChoices(state.job);
  const selected=[...new Set(state.shortcuts||defaultShortcuts)].filter(k=>Object.hasOwn(choices,k)).slice(0,4);
  const preview=el(panel,'div');preview.className='shortcut-preview';preview.setAttribute('aria-label','Bottom bar preview');
  const toolsLink=el(panel,'a','All tools and settings');toolsLink.href='workspace.html?tools=1';
  const list=el(panel,'div');list.className='shortcut-checklist';
  const order=[...new Set([...defaultShortcuts,'Trucks','Fuel','Loads','Settlements','Maintenance','Calculators','Escrows',...Object.keys(choices)])];
  const inputs=new Map();
  function refresh(){
    preview.replaceChildren();
    for(const label of [...selected,'Edit']){
      const item=el(preview,'span');item.append(shortcutIcon(label));el(item,'span',label);
    }
    for(const [label,input] of inputs){
      input.checked=selected.includes(label);
      input.disabled=BookStore.readOnly||(!input.checked&&selected.length===4);
    }
  }
  for(const label of order.filter(k=>Object.hasOwn(choices,k))){
    const row=el(list,'label'),input=el(row,'input');input.type='checkbox';el(row,'span',label);inputs.set(label,input);
    input.onchange=()=>{if(input.checked)selected.push(label);else selected.splice(selected.indexOf(label),1);refresh();};
  }
  refresh();
  if(BookStore.readOnly){el(panel,'p','Navigation settings are read-only for this business.');return;}
  el(panel,'small','Shortcuts appear in the order you select them. Uncheck one to make room.');
  const actions=el(panel,'div');actions.className='shortcut-editor-actions';
  btn(actions,'Save shortcuts',async()=>{state.shortcuts=[...selected];await save();location.reload();}).classList.add('primary');
  btn(actions,'Reset to default',async()=>{delete state.shortcuts;await save();location.reload();});

}
function dashboardSettings(){
  const pref=Retention.prefs(state),links=dashboardLinks(window.RoadCommercial?.status);
  escrowSummary(raw);
  const name={actual:'Actual performance',health:'Business health',reminders:'Reminders and upcoming bills',...features};
  el(content,'h1','Dashboard settings');
  el(content,'p','Customize the dashboard for this business. Changes are saved automatically.');
  const back=el(content,'a','Return to dashboard');back.href='workspace.html?home=1';
  const editNav=el(content,'a','Edit bottom navigation');editNav.href='workspace.html?settings=navigation';
  const prefs=el(content,'section');prefs.className='card ek-dashboard-settings';
  el(prefs,'h2','Customize dashboard and navigation');
  const persist=async(next)=>{state.retention={...pref,...next};await save();render();};
  const period=el(el(prefs,'label','Reporting period'),'select');for(const [k,l] of [['week','Week to date'],['month','Month to date']])period.add(new Option(l,k));period.value=pref.period;period.onchange=()=>persist({period:period.value}).catch(e=>feedback.textContent=e.message);
  el(prefs,'h3','Widgets');for(const [i,k] of pref.order.entries()){const line=el(prefs,'div');line.className='retention-preference';const label=el(line,'label'),check=el(label,'input');check.type='checkbox';check.checked=!pref.hidden.includes(k);label.append(' '+name[k]);check.onchange=()=>persist({hidden:check.checked?pref.hidden.filter(x=>x!==k):[...pref.hidden,k]}).catch(e=>feedback.textContent=e.message);const wide=el(line,'label','Wide '),size=el(wide,'input');size.type='checkbox';size.checked=state.wideWidgets?.includes(k)===true;size.onchange=async()=>{state.wideWidgets=(state.wideWidgets||[]).filter(x=>x!==k);if(size.checked)state.wideWidgets.push(k);await save();};for(const [delta,labelText] of [[-1,'↑'],[1,'↓']]){const b=btn(line,labelText,()=>{const order=pref.order.slice();[order[i],order[i+delta]]=[order[i+delta],order[i]];return persist({order})});b.disabled=i+delta<0||i+delta>=pref.order.length;b.setAttribute('aria-label','Move '+name[k]+(delta<0?' up':' down'));}}
  el(prefs,'h3','Quick actions');for(const [k,l] of links.filter(([k])=>!['billing','support','admin'].includes(k)&&!(state.job==='truck'&&k==='quotes'))){const label=el(prefs,'label'),check=el(label,'input');check.type='checkbox';check.checked=!pref.quickHidden.includes(k);label.append(' '+l);check.onchange=()=>persist({quickHidden:check.checked?pref.quickHidden.filter(x=>x!==k):[...pref.quickHidden,k]}).catch(e=>feedback.textContent=e.message);}
  el(prefs,'small','Hidden shortcuts remain in All tools & shortcuts. Sidebar navigation is unaffected.');
  btn(prefs,'Reset dashboard layout',()=>{state.wideWidgets=[];return persist({order:Retention.widgets.slice(),hidden:[],quickHidden:Retention.prefs({}).quickHidden.slice(),period:'week'});});
}
function render(){
  content.replaceChildren();const step=state.step;
  if(step===5 && registry[state.job]){
    if(new URLSearchParams(location.search).get('settings')==='navigation')return navigationSettings();
    if(new URLSearchParams(location.search).get('settings')==='dashboard'&&!BookStore.readOnly)return dashboardSettings();
    if(new URLSearchParams(location.search).has('tools')){
      el(content,'h1','All tools and settings');const tools=el(content,'div');tools.className='actions workspace-nav';
      if(!BookStore.readOnly){const edit=el(tools,'a','Edit bottom navigation');edit.href='workspace.html?settings=navigation';}
      for(const [,label,url] of dashboardLinks(window.RoadCommercial?.status)){const a=el(tools,'a',label);a.href=url;}
      for(const {label,href} of businessShortcuts(state.job)){const a=el(tools,'a',label);a.href=href;}
      const settings=el(tools,'a','Dashboard settings');settings.href='workspace.html?settings=dashboard';const appSettings=el(tools,'a','App settings');appSettings.href='ledger.html?ledger&settings=1';return;
    }
    dashboard();
    if(state.guide && state.guide!=='dismissed' && document.documentElement.dataset.layoutMode!=='simple'){
      const guide=el(content,'details');guide.id='first-time-guide';guide.className='card';guide.open=state.guide==='active';content.prepend(guide);
      el(guide,'summary','First-time setup');el(guide,'p','Your business profile is ready. Continue with these steps at your own pace.');
      const steps=[['Business information','workspace.html?settings=1'],...(state.job==='truck'?[['Add your truck','trucking.html']]:state.job==='mechanic'?[['Open shop tools','mechanic.html']]:[]),['Record your first transaction','finance.html?tab=ledger&add=expense'],['Configure backups','backup.html']];
      for(const [label,url] of steps){const a=el(el(guide,'p'),'a',label);a.href=url;}
      btn(guide,'Resume later',async()=>{state.guide='paused';await save();render();});
      btn(guide,'Explore dashboard and finish',async()=>{state.guide='dismissed';await save();render();});
      btn(guide,'Dismiss guide',async()=>{state.guide='dismissed';await save();render();});
    }
    return;
  }
  el(content,'p','Step '+step+' of 5');el(content,'h1',pages[step-1]);
  const form=el(content,'form');form.id='wizard';form.className='qform card';
  if(state.complete){form.dataset.editSettings='';el(form,'h2',pages[step-1]+' settings');}
  if(step===1)profile(form);if(step===2)bills(form);if(step===3)operating(form);if(step===4)fields(form,state.goals,goals);
  const actions=el(form,'div');actions.className='actions';actions.dataset.cardAction='';
  if(!state.complete&&state.guide&&state.job)btn(actions,'Skip remaining setup',async()=>{state.complete=true;state.guide='paused';await go(5);});
  if(step>1)btn(actions,'Back',()=>go(step-1));btn(actions,'Save progress',save);
  if(state.complete)btn(actions,'Return to dashboard',()=>{if(form.reportValidity() && registry[state.job])return go(5);});
  const next=el(actions,'button',step===4?(state.job==='mechanic'&&!state.complete?'Open ledger':'Open dashboard'):'Continue');next.type='submit';next.className='primary';
  form.onsubmit=async e=>{e.preventDefault();if(next.disabled)return;next.disabled=true;const wasComplete=state.complete;if(step===4)state.complete=true;try{await go(step+1);if(step===4&&!wasComplete&&state.job==='mechanic')location.replace('ledger.html?ledger');}catch{state.step=step;state.complete=wasComplete;next.disabled=false;}};
  if(state.complete){const legacy=el(content,'a','Open ledger');legacy.href='ledger.html?ledger';}
}
render();

document.addEventListener('earnkeep-layout-change',()=>{if(state.step===5)render();});
window.addEventListener('pageshow',event=>{if(event.persisted&&state.step===5)render();});
window.addEventListener('storage',()=>{if(state.step===5)render();});

document.addEventListener('earnkeep-books-changed',()=>{
  if(state.step===5&&!location.search&&!timer)location.reload();
});
