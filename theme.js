(()=>{
  const media=matchMedia('(prefers-color-scheme: dark)'),key='roadshop-theme',allowed=['system','light','dark'];
  function get(){try{const v=localStorage.getItem(key);return allowed.includes(v)?v:'dark'}catch{return 'dark'}}
  function apply(v){
    const dark=document.documentElement.hasAttribute('data-brand-entry')||v==='dark'||v==='system'&&media.matches;
    document.documentElement.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#101617':'#f4f6f2');
    const selector=document.getElementById('app-theme');if(selector)selector.value=v;
  }
  window.RoadTheme={get,set(v){if(!allowed.includes(v))return;try{localStorage.setItem(key,v)}catch{}apply(v)}};
  function bind(){const selector=document.getElementById('app-theme');if(selector){selector.value=get();selector.addEventListener('change',()=>window.RoadTheme.set(selector.value));}}
  apply(get());
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
  media.addEventListener?.('change',()=>apply(get()));
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(get())});
})();

// Layout is a device preference shared by the browser and installed app.
(()=>{
  const key='earnkeep-layout-mode';
  function read(){try{return localStorage.getItem(key)==='simple'?'simple':'full'}catch{return 'full'}}
  function apply(mode){
    const root=document.documentElement,changed=root.dataset.layoutMode!==mode;
    root.dataset.layoutMode=mode;
    const field=document.getElementById('app-layout-mode');
    if(field)field.value=mode;
    if(changed)document.dispatchEvent(new Event('earnkeep-layout-change'));
  }
  function bind(){
    const field=document.getElementById('app-layout-mode');if(!field)return;
    field.value=document.documentElement.dataset.layoutMode;
    field.addEventListener('change',()=>{
      try{localStorage.setItem(key,field.value)}catch{
        document.getElementById('layout-status').textContent='This browser could not save the choice for your next visit.';
      }
      apply(field.value);
    });
  }
  apply(read());
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(read())});
  window.addEventListener('pageshow',e=>{if(e.persisted)apply(read())});
})();
