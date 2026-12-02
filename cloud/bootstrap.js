BookStore.start().then(async ready=>{
  if(!ready)return;
  // Shared navigation pages already load the backup module. Do not redeclare it.
  const attachBackup=()=>{
    const attach=()=>{const main=document.querySelector('main');if(main)EarnKeepBackup.attach(BookStore.ownerId,main)};
    if(typeof EarnKeepBackup!=='undefined'){attach();return}
    const backupScript=document.createElement('script');backupScript.src='core/backup.js';backupScript.onload=attach;document.head.append(backupScript);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attachBackup,{once:true});else attachBackup();
  const entry=document.getElementById('entry-script').dataset.src;
  if(BookStore.readOnly){
    const notice=document.createElement('p');
    notice.className='tax-warning';notice.setAttribute('role','status');
    notice.textContent=RoadCommercial.readOnly+' ';
    const billing=document.createElement('a');billing.href='subscribe.html';billing.textContent='Subscription options';
    notice.append(billing);document.querySelector('main').prepend(notice);
  }else if(entry==='workspace.js'&&!RoadCommercial.enrolled(DeviceSession.current)){
    try{const s=await RoadCommercial.load();if(!RoadCommercial.access(s)){const a=document.createElement('a');a.href='billing.html';a.textContent=' Subscription inactive · manage billing or export';document.getElementById('workspace-status')?.append(a);}}catch{}
  }

  const profile=JSON.parse(BookStore.getItem(Planning.key)||'null');
  const businessReady=profile?.complete===true && !!Planning.registry[profile.job];
  const mechanicHome=businessReady && profile.job==='mechanic';
  if((entry!=='workspace.js' && !profile?.complete) || (entry==='app.js' && !mechanicHome && !new URLSearchParams(location.search).has('ledger')) || (entry==='trucking.js' && profile?.job!=='truck') || (entry==='mechanic.js' && profile?.job!=='mechanic')){
    location.replace(profile?.complete?'workspace.html?home=1':'workspace.html');return;
  }
  if(businessReady) installBusinessTabs(entry,profile,BookStore.readOnly);
  const logout=document.getElementById('signout');
  if(window.cloudClient && logout){
    logout.hidden=false;
    logout.onclick=async()=>{
      try{await window.flushWorkspaceDraft?.();}catch(e){document.getElementById('workspace-status').textContent=e.message;return;}
      try{await DeviceSession.signOut()}catch(error){document.getElementById('workspace-status').textContent=error.message;return;}
      sessionStorage.removeItem('roadshop-active-workspace');location.replace('account.html');
    };
  }

  const script=document.createElement('script');
  script.src=document.getElementById('entry-script').dataset.src;
  let failed=false;
  const initializationError=event=>{if(event.filename===script.src){failed=true;showAuthError(Error('Workspace initialization failed. Reload or return to sign in.'));}};
  window.addEventListener('error',initializationError);
  script.onload=()=>{window.removeEventListener('error',initializationError);if(!failed){document.body.removeAttribute('data-auth-pending');document.getElementById('auth-status')?.remove();}};
  script.onerror=()=>{window.removeEventListener('error',initializationError);showAuthError(Error('Could not load the workspace. Reload and try again.'));};
  document.body.append(script);
}).catch(showAuthError);
function showAuthError(error){if(typeof RoadCommercial!=='undefined')RoadCommercial.activity('error');
  const notice=document.getElementById('auth-status');
  if(!notice){document.querySelector('main').hidden=true;return;}
  notice.textContent='Could not open workspace. '+error.message+' ';
  const a=document.createElement('a');a.href='account.html';a.textContent='Return to sign in';notice.append(a);const b=document.createElement('a');b.href='offline.html';b.textContent='Open encrypted offline entry';notice.append(document.createElement('br'),b);
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
