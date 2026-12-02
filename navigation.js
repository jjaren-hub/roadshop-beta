function businessShortcuts(job,readOnly=BookStore.readOnly){
  if(job!=='truck')return [{label:'Quotes',href:'quotes.html'}];
  if(readOnly)return [{label:'Trucking',href:'trucking.html'},{label:'Reports',href:'reports.html'}];
  return [{label:'Add load',href:'trucking.html?tab=loads&add=load'},{label:'Add Fuel',href:'finance.html?tab=ledger&add=fuel'},{label:'Add expense',href:'finance.html?tab=ledger&add=expense'}];
}
const defaultShortcuts=['Home','Ledger','Quick Add','Reports'];
function shortcutIcon(label){
  const truck='M2 6h12v10H2z M14 10h4l4 4v2h-8 M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M21 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0';
  const fuel='M4 20V4h9v16 M3 20h11 M5 10h7 M16 6l4 4v7a2 2 0 0 1-4 0v-3a2 2 0 0 0-3-2';
  const paths={
    Home:'M3 10l9-7 9 7v11h-6v-8H9v8H3z',
    Ledger:'M12 6Q8 3 2 4v14q6-1 10 2 4-3 10-2V4q-6-1-10 2v14',
    'Quick Add':'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M8 12h8 M12 8v8',
    Reports:'M3 12h5v9H3z M9 4h5v17H9z M15 8h5v13h-5z',
    Edit:'M4 16l-1 5 5-1L21 7l-4-4z M14 6l4 4',Trucks:truck,Trucking:truck,Fuel:fuel,'Add Fuel':fuel,
    Loads:'M3 7l9-4 9 4-9 5z M3 7v10l9 5 9-5V7 M12 12v10',
    Settlements:'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h6',
    Maintenance:'M14 4a6 6 0 0 0-7 8l-5 5 4 4 6-6a6 6 0 0 0 8-8l-4 4-3-3z',
    Calculators:'M5 2h14v20H5z M8 6h8 M8 11h1 M14 11h1 M8 16h1 M14 16h1',
    Escrows:'M3 8l9-5 9 5z M5 11v7 M12 11v7 M19 11v7 M3 21h18',
    Backup:'M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 6 6 0 0 1 0 11 M12 20V10 M8 14l4-4 4 4'
  };
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('shortcut-icon');
  path.setAttribute('d',paths[label]||'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5');svg.append(path);return svg;
}
function installBusinessTabs(entry,profile,readOnly){
  const job=profile.job;
  // Use the existing Ledger button on the ledger page so its settings view still works.
  const nav=document.querySelector('body > nav')||document.createElement('nav');
  const ledger=entry==='app.js'?document.getElementById('home'):document.createElement('a');
  if(entry!=='app.js'){ledger.href='ledger.html?ledger';ledger.textContent='Ledger';}
  ledger.classList.add('navlink');
  const choices=navigationChoices(job,readOnly);
  const selected=Array.isArray(profile.shortcuts)?profile.shortcuts:defaultShortcuts;
  const actions=[...new Set(selected)].filter(k=>Object.hasOwn(choices,k)).slice(0,4).map(k=>{
    const action=k==='Ledger'?ledger:document.createElement('a');
    if(action!==ledger){action.href=choices[k];action.textContent=k;}
    action.classList.add('navlink');
    action.prepend(shortcutIcon(k));
    const target=new URL(choices[k],location.href);
    if(location.pathname===target.pathname && (!target.search || location.search===target.search || (k==='Ledger'&&entry==='app.js') || (k==='Home'&&!location.search)) && (!target.hash||target.hash===location.hash))action.setAttribute('aria-current','page');
    return action;
  });
  const edit=document.createElement('a');edit.href='workspace.html?settings=navigation';edit.textContent='Edit';edit.className='navlink';
  edit.prepend(shortcutIcon('Edit'));
  const matches=actions.filter(a=>a.getAttribute('aria-current')==='page');
  const active=matches.find(a=>a.href===location.href)||matches.find(a=>a.search)||matches[0];
  for(const a of matches)if(a!==active)a.removeAttribute('aria-current');
  if(location.search==='?tools=1'||location.search==='?settings=navigation'){edit.setAttribute('aria-current','page');for(const a of actions)a.removeAttribute('aria-current');}
  // The ledger binds its legacy home control during initialization, even when unpinned.
  if(entry==='app.js'&&!actions.includes(ledger)){ledger.hidden=true;document.querySelector('main').append(ledger);}
  nav.classList.toggle('trucking-tabs',job==='truck');
  const settings=document.getElementById('account');
  if(entry==='app.js' && settings){document.querySelector('.workspace-heading .workspace-nav').append(settings);}
  nav.classList.add('mechanic-tabs','business-tabs');nav.setAttribute('aria-label','Business navigation');
  nav.replaceChildren(...actions,edit);if(!nav.isConnected)document.body.append(nav);
  document.body.classList.add('has-mechanic-tabs');
}
function navigationChoices(job,readOnly=BookStore.readOnly){
  const choices={Home:'workspace.html?home=1',Ledger:'ledger.html?ledger',Reports:'reports.html',Backup:'backup.html'};
  if(!readOnly)choices['Quick Add']='finance.html?tab=ledger&add=expense';
  for(const {label,href} of businessShortcuts(job,readOnly))choices[label]=href;
  if(job==='mechanic')choices.Mechanic='mechanic.html';
  if(job==='truck'){
    Object.assign(choices,{Trucks:'trucking.html?tab=fleet',Loads:'trucking.html?tab=loads',Settlements:'trucking.html?tab=settlements',Maintenance:'trucking.html?tab=maintenance',Calculators:'trucking.html?tab=calc',Escrows:'trucking.html?tab=maintenance#escrows',Trucking:'trucking.html'});
    if(!readOnly)choices.Fuel='finance.html?tab=ledger&add=fuel';
  }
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
