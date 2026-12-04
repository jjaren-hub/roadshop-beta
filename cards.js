// Disclosures are presentational. Leave controls mounted so drafts, selection,
// native validation and each module's existing listeners survive a toggle.
(() => {
  const candidates = '.card, details';
  const excluded = '#first-time-guide, dialog, .customer-document, #wizard:not([data-edit-settings]), #guest, #local-disclosure, #tax-disclaimer-gate, #tax-disclaimer-notice, .ledger-tap-card';
  const paths = new WeakMap();
  const refreshLayout = new WeakMap();
  document.addEventListener('earnkeep-layout-change',()=>{
    for(const card of document.querySelectorAll('.disclosure'))refreshLayout.get(card)?.();
  });
  const secondary = new Set(['Fixed expenses', 'Break-even revenue', 'Revenue targets',
    'Optional daily external backups', 'Older Road & Shop / EarnKeep records',
    'Delete all local financial data', 'IRS guidance']);
  const route = location.pathname.split('/').pop().replace(/\.html$/, '');

  function workspace() {
    try { return [BookStore.ownerId, BookStore.id]; } catch {}
    try {
      const owner = JSON.parse(localStorage.getItem('roadshop-auth-v1'))?.user?.id;
      if (!owner) return;
      const selected = JSON.parse(sessionStorage.getItem('roadshop-active-workspace') ||
        localStorage.getItem('roadshop-last-' + owner));
      return [owner, selected?.user === owner ? selected.id || null : null];
    } catch {}
  }

  function preference(card, path) {
    const scope = card.dataset.vaultWorkspace ? [card.dataset.vaultOwner, card.dataset.vaultWorkspace] : workspace();
    return scope && 'earnkeep-card:' + JSON.stringify([...scope, route, ...path]);
  }

  function enhance(card) {
    if (paths.has(card) || card.closest('#member[hidden]') || card.closest(excluded) || card.id === 'member') return;
    const native = card.tagName === 'DETAILS';
    const header = card.querySelector(native ? ':scope > summary' : ':scope > :is(h2,h3)');
    if (native && card.querySelector('.customer-document')) return;
    if (!header || header.querySelector('button,a,input')) return;
    const title = header.textContent.trim();
    if (!title || card.querySelector(':scope > label input[type=password]') && route === 'offline') return;
    const parent = card.parentElement?.closest(candidates);
    const path = [...(paths.get(parent) || []), card.dataset.cardId || header.id || title];
    paths.set(card, path);
    const key = preference(card, path);
    const fullDefault=native?card.open:!secondary.has(title);
    const firstSection=card.parentElement.querySelector(':scope > .card, :scope > details')===card;
    const primary=firstSection||card.id==='app-settings'||card.id==='entry-panel';
    const simple=()=>document.documentElement.dataset.layoutMode==='simple';
    const prefKey=()=>key&&(simple()?key+':simple':key);
    function initial(){
      const pref=prefKey();
      try{const saved=pref&&localStorage.getItem(pref);if(saved==='1'||saved==='0')return saved==='1'}catch{}
      if(!simple()||native)return fullDefault;
      return primary||Boolean(card.querySelector('[role=alert],.tax-warning'));
    }
    function remember(value) {
      const pref=prefKey();try { if (pref) localStorage.setItem(pref, value ? '1' : '0'); } catch {}
    }
    card.classList.add('disclosure');
    header.classList.add('disclosure-heading');
    if (native) {
      const sync=()=>{card.open=initial()};sync();refreshLayout.set(card,sync);
      // The native toggle event is queued as a later task. Persist the attribute
      // change before immediate navigation or a module redraw can discard it.
      new MutationObserver(() => remember(card.open)).observe(card, {attributes:true, attributeFilter:['open']});
      return;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'disclosure-toggle';
    button.setAttribute('aria-label', 'Toggle ' + title);
    header.setAttribute('aria-label', title);
    button.append(...header.childNodes);
    header.append(button);
    function display(value) {
      card.classList.toggle('disclosure-closed', !value);
      button.setAttribute('aria-expanded', String(value));
    }
    const sync=()=>display(initial());sync();refreshLayout.set(card,sync);
    button.addEventListener('click', () => {
      const value = card.classList.contains('disclosure-closed');
      display(value);
      remember(value);
    });
  }

  function scan(node) {
    if (!(node instanceof Element) || !node.isConnected) return;
    if (node.matches(candidates)) enhance(node);
    node.querySelectorAll(candidates).forEach(enhance);
  }
  // Authenticated pages bootstrap asynchronously. Wait for selection before
  // binding static markup, then enhance only newly rendered subtrees.
  function start() {
    if (document.body.hasAttribute('data-auth-pending')) return;
    ready.disconnect();
    scan(document.body);
    const member = document.getElementById('member');
    if (member) new MutationObserver(() => scan(member)).observe(member, {attributes:true, attributeFilter:['hidden']});
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) scan(node);
    }).observe(document.body, {childList:true, subtree:true});
  }
  const ready = new MutationObserver(start);
  ready.observe(document.body, {attributes:true, attributeFilter:['data-auth-pending']});
  start();
  document.addEventListener('invalid', event => {
    for (let p = event.target.parentElement; p; p = p.parentElement) {
      if (p.matches('.disclosure-closed')) p.querySelector(':scope > .disclosure-heading > button').click();
      if (p.matches('details.disclosure')) p.open = true;
    }
  }, true);
})();

/* Shared beta navigation: presentation only, never changes authorization. */
(() => {
  const route = location.pathname.split('/').pop().replace(/\.html$/, '');
  const modules = new Set(['workspace','finance','trucking','mechanic','quotes','ledger','reports','insights','business-planning']);
  const service = new Set(['billing','support','backup','offline']);
  if (!modules.has(route) && !service.has(route) && route !== 'account') return;
  let side;
  const make = (tag, cls, label) => { const e=document.createElement(tag); if(cls)e.className=cls; if(label)e.textContent=label; return e; };
  function addGroup(parent, name, items) {
    if(!items.length)return;
    const group=make('div','ek-side-group');
    const permanent=name==='Legal';
    const heading=make(permanent?'p':'button',permanent?'ek-side-label':'ek-side-label ek-side-group-toggle',name);
    const links=make('div','ek-side-group-links');
    links.id='ek-side-group-'+name.toLowerCase();
    let active=false;
    for(const [label,href] of items){
      const a=make('a','ek-side-link',label);a.href=href;
      const target=new URL(a.href);
      if(target.pathname.split('/').pop().replace(/\.html$/,'')===route && (!['ledger','workspace'].includes(route) || target.searchParams.get('settings')===new URLSearchParams(location.search).get('settings'))){
        a.setAttribute('aria-current','page');active=true;
      }
      links.append(a);
    }
    if(!permanent){
      heading.type='button';
      heading.setAttribute('aria-controls',links.id);
      const chevron=make('span','ek-side-chevron','›');
      chevron.setAttribute('aria-hidden','true');
      heading.append(chevron);
      function setOpen(open){
        heading.setAttribute('aria-expanded',String(open));
        links.hidden=!open;
        chevron.textContent=open?'⌄':'›';
      }
      setOpen(active || name==='Business');
      heading.addEventListener('click',()=>setOpen(links.hidden));
    }
    group.append(heading,links);
    parent.append(group);
  }
  function installBackupShortcuts(group,sidebar){
    const B=EarnKeepBackup,D=EarnKeepDrive;
    function iconButton(label,title,paths){
      const button=make('button','ek-quick-backup');button.type='button';button.hidden=true;button.setAttribute('aria-label',label);button.title=title;
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','22');svg.setAttribute('height','22');svg.setAttribute('aria-hidden','true');
      for(const [d,fill] of paths){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);path.setAttribute('fill',fill);svg.append(path)}
      button.append(svg);return button;
    }
    const drive=iconButton('Quick Google Drive backup','Back up to Google Drive',[
      ['M8.2 2h7.6L24 16h-7.6z','#fbbc04'],['M8.2 2 0 16l3.8 6.5 12-20.5z','#34a853'],['M0 16h24l-3.8 6.5H3.8z','#4285f4']]);
    const folder=iconButton('Quick local folder backup','Back up to local folder',[
      ['M2 4h7l2 3h11v13H2z','currentColor'],['M11 9h2v5h3l-4 4-4-4h3z','var(--ek-surface)']]);
    const live=make('p','ek-quick-status');live.hidden=true;live.setAttribute('role','status');live.setAttribute('aria-live','polite');sidebar.insertBefore(live,sidebar.querySelector('.ek-side-panel'));
    group.append(drive,folder);
    let owner='',cfg=null,ready=false,run=false,generation=0;
    const say=message=>{live.hidden=!message;live.textContent=message};
    function render(){drive.hidden=!owner||!B.drivePrefs(owner).enabled;folder.hidden=!owner||!cfg?.enabled||!cfg.directory||!navigator.locks;group.hidden=drive.hidden&&folder.hidden;drive.disabled=folder.disabled=run;}
    async function refresh(){
      if(!sidebar.isConnected)return;
      const rev=++generation;
      try{
        const user=await DeviceSession.user();if(rev!==generation||!sidebar.isConnected)return;
        if(owner!==user?.id){if(owner)D.clear();owner=user?.id||'';cfg=null;}
        if(!owner){render();return}
        const current=owner;let settings=null;try{settings=await B.config(current)}catch{}
        if(rev!==generation||owner!==current)return;
        cfg=settings;render();
        if(B.drivePrefs(owner).enabled&&!ready){try{await D.load();if(owner===current)ready=true}catch{if(owner===current)say('Google sign-in unavailable. Tap backup to retry.')}}
      }catch{if(rev===generation){owner='';cfg=null;D.clear();render()}}
    }
    function passwordFor(pref){
      if(pref.encrypted===false)return Promise.resolve('');
      return new Promise(resolve=>{
        const dialog=make('dialog','ek-quick-dialog');
        const form=make('form');const title=make('h2','','Google Drive backup');
        const note=make('p','',pref.encrypted?'Enter your backup password. It is not saved.':'Choose whether to password-protect this backup. The password is not saved.');
        const label=make('label','','Backup password (12+ characters)');const pass=make('input');pass.type='password';pass.autocomplete='new-password';pass.minLength=12;pass.maxLength=256;pass.required=true;label.append(pass);
        const confirmLabel=make('label','','Repeat password');const repeat=make('input');repeat.type='password';repeat.autocomplete='new-password';repeat.required=true;confirmLabel.append(repeat);
        const error=make('p');error.setAttribute('role','alert');const submit=make('button','','Back up encrypted');submit.type='submit';
        const cancel=make('button','','Cancel');cancel.type='button';
        let settled=false;const finish=value=>{if(settled)return;settled=true;pass.value=repeat.value='';dialog.close();dialog.remove();resolve(value)};
        form.append(title,note,label,confirmLabel,error,submit);
        if(pref.encrypted!==true){const plain=make('button','','Back up without password');plain.type='button';plain.onclick=()=>finish('');form.append(plain)}
        form.append(cancel);form.onsubmit=e=>{e.preventDefault();if(pass.value!==repeat.value){error.textContent='Passwords do not match.';return}finish(pass.value)};
        cancel.onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null)});
        dialog.append(form);document.body.append(dialog);dialog.showModal();
      });
    }
    async function quick(kind){
      if(run||!owner)return;const id=owner,settings=cfg,pref=B.drivePrefs(id);
      if((kind==='drive'&&!pref.enabled)||(kind==='folder'&&!settings?.enabled))return;
      run=true;render();
      try{
        if(kind==='drive'){
          if(navigator.onLine===false)throw Error('Connect to the internet to back up to Google Drive.');
          if(!ready&&!window.google?.accounts?.oauth2){await D.load();ready=true;say('Google sign-in loaded. Tap backup again to reconnect.');return}
          if(!D.connected(id)){say('Reconnect Google Drive to continue…');await D.connect(id)}
          if((await DeviceSession.user())?.id!==id||!B.drivePrefs(id).enabled)throw Error('Account or backup settings changed.');
          const pass=await passwordFor(B.drivePrefs(id));if(pass===null){say('Backup canceled.');return}
          await D.backup(id,pass,say,true);say('Google Drive backup uploaded and verified.');
        }else{
          const dir=settings.directory;
          if(await dir.queryPermission({mode:'readwrite'})!=='granted'&&await dir.requestPermission({mode:'readwrite'})!=='granted')throw Error('Folder permission denied. Reconnect the folder in Backup & Recovery.');
          await B.folderNow(id,dir,say);say('Local folder backup written and verified.');
        }
        window.dispatchEvent(new Event('earnkeep-quick-backup-complete'));
      }catch(e){say(e.message||'Backup failed. No success recorded.')}
      finally{run=false;render();refresh()}
    }
    drive.onclick=()=>quick('drive');folder.onclick=()=>quick('folder');
    window.addEventListener('earnkeep-backup-settings',e=>{if(!sidebar.isConnected)return;if(e.detail?.owner===owner&&e.detail.kind==='folder')cfg=e.detail.config;render();refresh()});
    window.addEventListener('storage',e=>{if(!sidebar.isConnected)return;if(!e.key||e.key===DeviceSession.authKey||e.key.startsWith('earnkeep-backup:')){if(!e.key||e.key===DeviceSession.authKey){owner='';cfg=null;D.clear()}render();refresh()}});
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
    window.cloudClient?.auth.onAuthStateChange((event,session)=>{if(!sidebar.isConnected)return;if(event==='SIGNED_OUT'||session&&owner&&session.user.id!==owner){owner='';cfg=null;D.clear();render()}setTimeout(refresh,0)});
    queueMicrotask(refresh);
  }
  function build(){
    if(document.body.hasAttribute('data-auth-pending'))return;
    if(route==='account' && document.getElementById('member')?.hidden){
      if(side){document.querySelector('nav.business-tabs')?.remove();side.remove();side=null;document.body.classList.remove('ek-sidebar-layout');}
      return;
    }
    if(side)return;
    const profile = (()=>{try{return JSON.parse(BookStore.getItem('roadshop-profile-v2')||'null')}catch{return null}})();
    const ready=profile?.complete===true;
    const flags=window.RoadCommercial?.status?.flags;
    side=make('aside','ek-sidebar');
    const top=make('div','ek-side-top');
    const brand=make('a','ek-side-brand');brand.href='workspace.html?home=1';
    const img=make('img');img.src='icon-192.png';img.alt='';img.width=32;img.height=32;
    const word=make('span','','Earn');word.append(make('strong','','Keep'));brand.append(img,word);
    const toggle=make('button','ek-side-toggle','☰ Menu');toggle.type='button';
    toggle.setAttribute('aria-controls','ek-side-panel');toggle.setAttribute('aria-expanded','false');
    const panel=make('div','ek-side-panel');panel.id='ek-side-panel';panel.setAttribute('role','navigation');panel.setAttribute('aria-label','Main navigation');
    const shortcuts=make('div','ek-side-backups');shortcuts.hidden=true;
    top.append(brand,shortcuts,toggle);side.append(top,panel);
    if(typeof EarnKeepBackup!=='undefined'&&typeof DeviceSession!=='undefined'&&typeof EarnKeepDrive!=='undefined')installBackupShortcuts(shortcuts,side);
    const guide=make('a','ek-side-link ek-side-guide','User Guide');
    guide.href='user-guide.html';guide.target='_blank';guide.rel='noopener noreferrer';
    guide.setAttribute('aria-label','User Guide (opens in a new tab)');
    const external=make('span','ek-side-guide-external','↗');external.setAttribute('aria-hidden','true');guide.append(external);
    panel.append(guide);
    const business=[['Dashboard','workspace.html?home=1']];
    if(ready){
      business.push(['Finances','finance.html'],['Classic ledger','ledger.html?ledger']);
      if(profile.job==='truck')business.push(['Trucking','trucking.html']);
      if(profile.job==='mechanic')business.push(['Mechanic workspace','mechanic.html'],['Quotes & invoices','quotes.html']);
      if(flags?.reports!==false)business.push(['Reports','reports.html']);
      business.push(['Insights','insights.html'],['Business planning','business-planning.html']);
      if(flags?.offline!==false)business.push(['Offline entry','offline.html']);
    }
    const canEditBusiness=ready&&!BookStore.readOnly;
    const settings=[['App settings','ledger.html?ledger&settings=1']];
    if(canEditBusiness)settings.push(['Dashboard settings','workspace.html?settings=dashboard'],['Current business settings','workspace.html?settings=1']);
    addGroup(panel,'Business',business);
    addGroup(panel,'Account',[['Switch business / account','account.html?switch=1'],['Subscription & billing','billing.html'],['Backups & recovery','backup.html'],['Customer support','support.html']]);
    addGroup(panel,'Settings',settings);
    document.body.classList.toggle('ek-business-settings-in-sidebar',canEditBusiness);
    addGroup(panel,'Legal',[['Privacy Policy','privacy.html'],['Terms of Service','terms.html']]);
    // Retain the real logout handler, including workspace draft flushing.
    const originalLogout=document.getElementById('signout');
    if(modules.has(route)&&originalLogout&&!originalLogout.hidden){
      const logout=make('button','ek-side-link ek-side-logout','Log out');logout.type='button';logout.onclick=()=>originalLogout.click();panel.append(logout);
    }
    if(modules.has(route)&&ready){
      const topNav=document.querySelector('.workspace-heading .workspace-nav')||document.querySelector('main > .workspace-nav');
      if(topNav){
        const safe=[...topNav.children].every(n=>n.matches('a[href],button#signout,button#account'));
        if(safe&&(!originalLogout||!originalLogout.hidden))topNav.classList.add('ek-redundant-nav');
      }
    }
    const shade=make('div','ek-side-shade');shade.hidden=true;side.append(shade);
    const close=()=>{side.classList.remove('ek-side-open');shade.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.textContent='☰ Menu';};
    shade.addEventListener('click',close);
    toggle.addEventListener('click',()=>{const open=side.classList.toggle('ek-side-open');toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'✕ Close':'☰ Menu';shade.hidden=!open;});
    side.addEventListener('keydown',e=>{if(e.key==='Escape'&&side.classList.contains('ek-side-open')){close();toggle.focus();}});
    panel.addEventListener('click',e=>{if(e.target.closest('a'))close();});
    document.body.insertBefore(side,document.body.firstChild);
    document.body.classList.add('ek-sidebar-layout');installAccountTabs(side);
  }
  new MutationObserver(build).observe(document.body,{attributes:true,attributeFilter:['data-auth-pending']});
  const member=document.getElementById('member');
  if(member)new MutationObserver(build).observe(member,{attributes:true,attributeFilter:['hidden']});
  build();
})();

// V2.2 compact module navigation. Keep original controls and event handlers intact.
(() => {
  const selectors = new WeakMap();
  const active = b => b.matches('[aria-current="page"],[aria-current="true"],[aria-pressed="true"]');
  function sync(nav) {
    if(!nav.isConnected || !document.body.classList.contains('ek-sidebar-layout'))return;
    const buttons = [...nav.children].filter(b=>b.matches('button')&&!b.hidden);
    let select=selectors.get(nav);
    if(!buttons.length||[...nav.children].some(b=>!b.matches('button'))){if(select)select.remove();selectors.delete(nav);nav.classList.remove('ek-compact-source');return;}
    const label=nav.getAttribute('aria-label')||'Module';
    if(!select){
      select=document.createElement('select');select.className='ek-section-select';
      select.setAttribute('aria-label',label+' section');
      nav.before(select);selectors.set(nav,select);
      select.addEventListener('change',()=>{
        const items=[...nav.children].filter(b=>b.matches('button')&&!b.hidden);
        const chosen=select.value!==''?items[Number(select.value)]:null;
        if(chosen&&!chosen.disabled)chosen.click();
        select.value='';
        requestAnimationFrame(()=>{const next=nav.isConnected?selectors.get(nav):document.querySelector('.ek-section-select');next?.focus({preventScroll:true});});
      });
    }
    const selected=buttons.findIndex(active);
    const signature=JSON.stringify(buttons.map(b=>[b.textContent.trim(),b.disabled,active(b)]));
    if(select.dataset.signature!==signature){
      const current=document.createElement('option');current.value='';current.disabled=true;current.textContent='Section: '+buttons[selected>=0?selected:0].textContent.trim();
      select.replaceChildren(current,...buttons.map((b,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=b.textContent.trim();o.disabled=b.disabled;return o;}));
      select.dataset.signature=signature;
    }
    select.value='';nav.classList.add('ek-compact-source');
  }
  function refresh(){
    if(document.body.hasAttribute('data-auth-pending'))return;
    document.querySelectorAll('.ek-section-select').forEach(select=>{if(!select.nextElementSibling?.matches('.module-nav'))select.remove();});
    document.querySelectorAll('.module-nav').forEach(sync);
  }
  let queued=false;
  const schedule=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;refresh()})};
  new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes'?r.target.matches('body,.module-nav > button'):r.target.matches?.('.module-nav')||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('.module-nav')||n.querySelector('.module-nav')))))schedule();
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-auth-pending','class','aria-current','aria-pressed','disabled','hidden']});
  refresh();
})();
