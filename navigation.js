function businessShortcuts(job,readOnly=BookStore.readOnly){
  if(job!=='truck')return [{label:'Quotes',href:'quotes.html'}];
  if(readOnly)return [{label:'Trucking',href:'trucking.html'},{label:'Reports',href:'reports.html'}];
  return [{label:'Add load',href:'trucking.html?tab=loads&add=load'},{label:'Add Fuel',href:'finance.html?tab=ledger&add=fuel'},{label:'Add expense',href:'finance.html?tab=ledger&add=expense'}];
}
function installBusinessTabs(entry,profile,readOnly){
  const job=profile.job;
  // Use the existing Ledger button on the ledger page so its settings view still works.
  const nav=document.querySelector('body > nav')||document.createElement('nav');
  const ledger=entry==='app.js'?document.getElementById('home'):document.createElement('a');
  if(entry!=='app.js'){ledger.href='ledger.html?ledger';ledger.textContent='Ledger';}
  ledger.classList.add('navlink');
  const choices=navigationChoices(job,readOnly);
  const selected=Array.isArray(profile.shortcuts)?profile.shortcuts:['Home','Ledger','Quick Add','Reports'];
  const actions=[...new Set(selected)].filter(k=>Object.hasOwn(choices,k)).slice(0,4).map(k=>{
    const action=k==='Ledger'?ledger:document.createElement('a');
    if(action!==ledger){action.href=choices[k];action.textContent=k;}
    action.classList.add('navlink');
    const target=new URL(choices[k],location.href);
    if(location.pathname===target.pathname && (!target.searchParams.has('add') || location.search===target.search))action.setAttribute('aria-current','page');
    return action;
  });
  const more=document.createElement('a');more.href='workspace.html?tools=1';more.textContent='More';more.className='navlink';
  if(location.search==='?tools=1'){more.setAttribute('aria-current','page');for(const a of actions)a.removeAttribute('aria-current');}
  // The ledger binds its legacy home control during initialization, even when unpinned.
  if(entry==='app.js'&&!actions.includes(ledger)){ledger.hidden=true;document.querySelector('main').append(ledger);}
  nav.classList.toggle('trucking-tabs',job==='truck');
  const settings=document.getElementById('account');
  if(entry==='app.js' && settings){document.querySelector('.workspace-heading .workspace-nav').append(settings);}
  nav.classList.add('mechanic-tabs','business-tabs');nav.setAttribute('aria-label','Business navigation');
  nav.replaceChildren(...actions,more);if(!nav.isConnected)document.body.append(nav);
  document.body.classList.add('has-mechanic-tabs');
}
function navigationChoices(job,readOnly=BookStore.readOnly){
  const choices={Home:'workspace.html?home=1',Ledger:'ledger.html?ledger',Reports:'reports.html',Backup:'backup.html'};
  if(!readOnly)choices['Quick Add']='finance.html?tab=ledger&add=expense';
  for(const {label,href} of businessShortcuts(job,readOnly))choices[label]=href;
  if(job==='mechanic')choices.Mechanic='mechanic.html';
  if(job==='truck')choices.Trucking='trucking.html';
  return choices;
}

// Account-level pages can show shortcuts once an authenticated business is selected.
async function installAccountTabs(sidebar){
  if(document.getElementById('entry-script')||typeof DeviceSession==='undefined')return;
  try{
    const user=await DeviceSession.user();if(!user)return;
    const selected=JSON.parse(sessionStorage.getItem('roadshop-active-workspace')||localStorage.getItem('roadshop-last-'+user.id)||'null');
    if(selected?.user!==user.id)return;
    const workspace=await LocalBooks.read(user.id,selected.id);
    const profile=workspace?.books?.['roadshop-profile-v2'];
    if(!profile?.complete||workspace.books['roadshop-workspace-archive-v1'])return;
    const readOnly=!(await LocalBooks.canWrite(user.id));
    if(!sidebar.isConnected||DeviceSession.current?.id!==user.id)return;
    installBusinessTabs('',profile,readOnly);
  }catch{/* No verified business has been selected on this page. */}
}
