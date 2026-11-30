// Disclosures are presentational. Leave controls mounted so drafts, selection,
// native validation and each module's existing listeners survive a toggle.
(() => {
  const candidates = '.card, details';
  const excluded = 'dialog, .customer-document, #wizard:not([data-edit-settings]), #guest, #local-disclosure, #tax-disclaimer-gate, #tax-disclaimer-notice, .ledger-tap-card';
  const paths = new WeakMap();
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
    let open = native ? card.open : !secondary.has(title);
    try {
      const saved = key && localStorage.getItem(key);
      if (saved === '1' || saved === '0') open = saved === '1';
    } catch {}
    function remember(value) {
      try { if (key) localStorage.setItem(key, value ? '1' : '0'); } catch {}
    }
    card.classList.add('disclosure');
    header.classList.add('disclosure-heading');
    if (native) {
      card.open = open;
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
    display(open);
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
  const modules = new Set(['workspace','finance','trucking','mechanic','quotes','ledger','reports','insights','tax-planning']);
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
      setOpen(active || (name==='Business' && route==='ledger' && !new URLSearchParams(location.search).has('settings')));
      heading.addEventListener('click',()=>setOpen(links.hidden));
    }
    group.append(heading,links);
    parent.append(group);
  }
  function build(){
    if(document.body.hasAttribute('data-auth-pending'))return;
    if(route==='account' && document.getElementById('member')?.hidden){
      if(side){side.remove();side=null;document.body.classList.remove('ek-sidebar-layout');}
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
    top.append(brand,toggle);side.append(top,panel);
    const guide=make('a','ek-side-link ek-side-guide','User Guide');
    guide.href='user-guide.html';guide.target='_blank';guide.rel='noopener noreferrer';
    guide.setAttribute('aria-label','User Guide (opens in a new tab)');
    const external=make('span','ek-side-guide-external','↗');external.setAttribute('aria-hidden','true');guide.append(external);
    panel.append(guide);
    const business=[['Overview','workspace.html?home=1']];
    if(ready){
      business.push(['Money & transactions','finance.html']);
      if(profile.job==='truck')business.push(['Trucking','trucking.html']);
      if(profile.job==='mechanic')business.push(['Mechanic workspace','mechanic.html'],['Quotes & invoices','quotes.html']);
      if(flags?.reports!==false)business.push(['Reports','reports.html']);
      business.push(['Insights','insights.html'],['Tax planning','tax-planning.html']);
      if(flags?.offline!==false)business.push(['Offline entry','offline.html']);
    }
    const canEditBusiness=ready&&!BookStore.readOnly;
    if(canEditBusiness)business.push(['Dashboard settings','workspace.html?settings=dashboard'],['Current business settings','workspace.html?settings=1']);
    addGroup(panel,'Business',business);
    addGroup(panel,'Account',[['My account / businesses','account.html?switch=1'],['Subscription & billing','billing.html'],['Backups & recovery','backup.html'],['Customer support','support.html']]);
    addGroup(panel,'Settings',[['App settings','ledger.html?ledger&settings=1']]);
    document.body.classList.toggle('ek-business-settings-in-sidebar',canEditBusiness);
    addGroup(panel,'Legal',[['Privacy Policy','privacy.html'],['Terms of Service','terms.html']]);
    const close=()=>{side.classList.remove('ek-side-open');toggle.setAttribute('aria-expanded','false');toggle.textContent='☰ Menu';};
    toggle.addEventListener('click',()=>{const open=side.classList.toggle('ek-side-open');toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'✕ Close':'☰ Menu';});
    side.addEventListener('keydown',e=>{if(e.key==='Escape'&&side.classList.contains('ek-side-open')){close();toggle.focus();}});
    panel.addEventListener('click',e=>{if(e.target.closest('a'))close();});
    document.body.insertBefore(side,document.body.firstChild);
    document.body.classList.add('ek-sidebar-layout');
  }
  new MutationObserver(build).observe(document.body,{attributes:true,attributeFilter:['data-auth-pending']});
  const member=document.getElementById('member');
  if(member)new MutationObserver(build).observe(member,{attributes:true,attributeFilter:['hidden']});
  build();
})();
