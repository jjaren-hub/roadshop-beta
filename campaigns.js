'use strict';
const CampaignManager=(()=>{
 async function request(action,data={}){
   const result=await cloudClient.rpc('v2_campaign_admin',{p_action:action,p_data:data});
   if(result.error)throw Error(action==='list'?'Campaigns unavailable. Administrator access is required.':'Campaign could not be saved. Check the unique code, date range and limits.');
   return result.data;
 }
 function qr(link){
   const code=new CampaignQR(0,1);code.addData(link);code.make();
   const size=code.getModuleCount(),scale=6,canvas=document.createElement('canvas');
   canvas.width=canvas.height=(size+8)*scale;
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.fillStyle='black';for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(code.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
   canvas.setAttribute('aria-label','Campaign registration QR code');return canvas;
 }
 async function open(root,ui){
   const {el,btn,field,metric,say}=ui,rows=await request('list');
   root.replaceChildren();el(root,'h2','Campaign manager');
   const form=el(root,'div'),name=field(form,'Campaign name'),desc=field(form,'Description','','textarea'),
   code=field(form,'Unique code'),start=field(form,'Starts (local time)','','datetime-local'),
   end=field(form,'Expires (local time)','','datetime-local'),cap=field(form,'Maximum redemptions','100','number'),
   days=field(form,'Trial days for eligible new subscribers (7–30)','7','number'),coupon=field(form,'Stripe Sandbox coupon ID (optional with standard trial)');
   let editing=null;
   const submit=btn(form,'Create inactive campaign',async()=>{
     await request(editing?'edit':'create',{id:editing,name:name.value,description:desc.value,code:code.value,starts:new Date(start.value).toISOString(),ends:new Date(end.value).toISOString(),capacity:Number(cap.value),trial_days:Number(days.value),stripe_coupon:coupon.value.trim()});
     await open(root,ui);say('Campaign saved.');
   });
   btn(form,'Reset form',()=>open(root,ui));
   for(const c of rows){
     const row=el(root,'section');row.className='card';el(row,'h3',c.name);el(row,'p',c.description);
     const url=new URL('account.html',location.href);url.search=new URLSearchParams({signup:'1',campaign:c.code});
     const state=Date.now()>=Date.parse(c.ends)?'Expired':!c.active?'Inactive':Date.now()<Date.parse(c.starts)?'Scheduled':c.used>=c.capacity?'Fully redeemed':'Active';
     metric(row,'Status',state);metric(row,'Availability',new Date(c.starts).toLocaleString()+' – '+new Date(c.ends).toLocaleString());
     metric(row,'Visits (session-counted, rate limited)',c.visits);metric(row,'Verified registrations / redemptions',c.used);
     metric(row,'Remaining',c.capacity-c.used);metric(row,'Trial activations',c.trials);metric(row,'Paid conversions',c.paid);
     metric(row,'Paid / verified registrations',c.used?(100*c.paid/c.used).toFixed(1)+'%':'—');
     const revenue=el(row,'p','Subscription revenue has not been reconciled.');
     btn(row,'Reconcile subscription revenue',async()=>{
       const result=await RoadCommercial.call('campaignRevenue',{campaign:c.id});
       revenue.textContent=Number.isSafeInteger(result.cents)?'Verified subscription revenue (excluding tax, before fees): '+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(result.cents/100):'Revenue unavailable: incomplete settlement or adjustment evidence.';
     });metric(row,'Promotional trial',c.trial_days+' days');
     if(c.stripe_coupon)metric(row,'Stripe coupon',c.stripe_coupon);metric(row,'Code',c.code);el(row,'p',url.href);btn(row,'Copy link',()=>navigator.clipboard.writeText(url.href));btn(row,'Copy code',()=>navigator.clipboard.writeText(c.code));
     const canvas=qr(url.href);row.append(canvas);btn(row,'Download QR code',()=>{const a=document.createElement('a');a.href=canvas.toDataURL();a.download=c.code+'.png';a.click()});
     btn(row,'Edit campaign',()=>{
       const local=s=>{const d=new Date(s);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
       editing=c.id;code.value=c.code;code.disabled=true;name.value=c.name;desc.value=c.description;start.value=local(c.starts);end.value=local(c.ends);
       cap.value=c.capacity;days.value=c.trial_days;coupon.value=c.stripe_coupon||'';submit.textContent='Save campaign changes';name.focus();
     });
     btn(row,c.active?'Deactivate':'Activate',async()=>{await request('toggle',{id:c.id,active:!c.active});await open(root,ui)});
   }
 }
 return {open};
})();
