'use strict';
// The public web client ID identifies this app at Google's consent screen.
const EarnKeepDrive = (() => {
  const clientId = '346585890029-trjtvnipqn7rjfd7heshi3ch3lnplvck.apps.googleusercontent.com';
  const scope = 'https://www.googleapis.com/auth/drive.file';
  const api = 'https://www.googleapis.com/drive/v3/files';
  let token = '', deadline = 0, account = '', sdk;
  function clear(){token=''; deadline=0; account=''}
  function connected(owner){return account===owner && token && Date.now()<deadline}
  function load(){
    if (!sdk) sdk=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';
      script.onload=resolve;script.onerror=()=>{sdk=null;script.remove();reject(Error('Google could not load. Check your connection.'))};
      document.head.append(script);
    });
    return sdk;
  }
  function connect(owner){
    return new Promise((resolve,reject)=>{
      const oauth=google.accounts.oauth2;
      oauth.initTokenClient({client_id:clientId,scope,include_granted_scopes:false,
        callback:r=>{
          if(r.error || !r.access_token || !oauth.hasGrantedAllScopes(r,scope))return reject(Error('Google Drive access was not granted.'));
          account=owner;token=r.access_token;deadline=Date.now()+Number(r.expires_in)*1000-15000;resolve();
        },error_callback:()=>reject(Error('Google sign-in closed or was blocked. Try Connect again.'))
      }).requestAccessToken({prompt:'select_account'});
    });
  }
  async function request(owner,url,options={}){
    if(!connected(owner))throw Error('Connect Google Drive again to continue.');
    const response=await fetch(url,{...options,signal:AbortSignal.timeout(180000),cache:'no-store',referrerPolicy:'no-referrer',headers:{...options.headers,Authorization:'Bearer '+token}});
    if(response.status===401){clear();throw Error('Google authorization expired or was revoked. Connect again.')}
    if(!response.ok)throw Error('Google Drive request failed ('+response.status+'). Retry after checking access and available storage.');
    return response;
  }
  async function disconnect(){const active=token;clear();if(active)await new Promise((ok,fail)=>google.accounts.oauth2.revoke(active,r=>r.successful?ok():fail(Error('Disconnected here. Review EarnKeep access in your Google Account.'))))}
  async function list(owner){
    const result=[];let next='';
    do {
      const params=new URLSearchParams({q:"trashed = false and appProperties has { key='earnkeepOwner' and value='"+owner+"' }",fields:'nextPageToken,files(id,name,size,createdTime)',orderBy:'createdTime desc',pageSize:'100'});
      if(next)params.set('pageToken',next);
      const page=await (await request(owner,api+'?'+params)).json();result.push(...(page.files||[]));next=page.nextPageToken;
    }while(next);
    return result;
  }
  async function upload(owner,name,text){
    const session=await request(owner,'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size',{
      method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':'application/json'},
      body:JSON.stringify({name,mimeType:'application/json',appProperties:{earnkeepOwner:owner}})});
    const url=new URL(session.headers.get('location'));
    if(url.origin!=='https://www.googleapis.com')throw Error('Unexpected upload destination.');
    return (await (await request(owner,url,{method:'PUT',headers:{'Content-Type':'application/json'},body:text})).json());
  }
  async function read(owner,id){
    const response=await request(owner,api+'/'+encodeURIComponent(id)+'?alt=media');
    const reader=response.body.getReader(),chunks=[];let bytes=0;
    for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;
      if(bytes>EarnKeepBackup.maxBytes){await reader.cancel();throw Error('Backup exceeds the supported size.')}chunks.push(value)}
    return new Blob(chunks).text();
  }
  let backingUp=false;
  async function backup(owner,password='',progress=()=>{},requireEnabled=false){
    if(backingUp)throw Error('A Google Drive backup is already running.');
    backingUp=true;
    const check=async()=>{
      if((await DeviceSession.user())?.id!==owner)throw Error('Account changed. Sign in again.');
      if(requireEnabled&&!EarnKeepBackup.drivePrefs(owner).enabled)throw Error('Google Drive backups are disabled.');
      if(!connected(owner))throw Error('Connect Google Drive again to continue.');
    };
    const perform=async()=>{
      await check();const B=EarnKeepBackup;
      progress('Preparing Google Drive backup…');
      const payload=await B.snapshot(owner),text=await B.encode(payload,password);
      await check();progress('Uploading to Google Drive…');
      const file=await upload(owner,B.filename(payload),text);
      await check();progress('Verifying Google Drive backup…');
      const saved=await read(owner,file.id);
      if(saved!==text)throw Error('Google Drive readback differed. Retry backup.');
      await check();await B.verify(saved,owner,password);
      B.write(owner,'driveLast',{at:Date.now(),size:new Blob([saved]).size});
      if(B.drivePrefs(owner).enabled)B.setDrivePrefs(owner,{encrypted:Boolean(password)});
      return file;
    };
    try{
      if(typeof navigator!=='undefined'&&navigator.locks)return await navigator.locks.request('earnkeep-drive-backup:'+owner,{ifAvailable:true},lock=>{if(!lock)throw Error('A Google Drive backup is already running.');return perform()});
      return await perform();
    }finally{backingUp=false}
  }
  return {load,connect,connected,disconnect,clear,list,upload,read,backup};
})();
