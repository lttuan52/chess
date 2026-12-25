(function(){
  const authModal=document.getElementById('authModal');
  const onlinePanel=document.getElementById('onlinePanel');
  const authMessage=document.getElementById('authMessage');
  const signedInUser=document.getElementById('signedInUser');
  const signInButton=document.getElementById('googleSignIn');
  const localForm=document.getElementById('localAuthForm');
  const localName=document.getElementById('localAuthName');
  const localPin=document.getElementById('localAuthPin');
  const localSubmit=document.getElementById('localAuthSubmit');
  const localMode=document.getElementById('localAuthMode');
  const onlineButton=document.getElementById('onlineBtn');
  let localModeCreate=true;

  document.getElementById('authClose').onclick=()=>authModal.classList.remove('show');
  document.getElementById('onlineClose').onclick=()=>onlinePanel.classList.remove('show');
  onlineButton.onclick=()=>{
    if(localStorage.getItem('chess-google-user')||localStorage.getItem('chess-local-user'))onlinePanel.classList.add('show');
    else authModal.classList.add('show');
  };

  function escapeHtml(value){
    const div=document.createElement('div');div.textContent=value;return div.innerHTML;
  }

  function decodeJwt(token){
    const payload=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    return JSON.parse(atob(payload.padEnd(payload.length+(4-payload.length%4)%4,'=')));
  }

  function renderUser(user){
    authMessage.textContent=`Signed in as ${user.name||user.email}`;
    signedInUser.innerHTML=`<div class="player-row"><strong>${escapeHtml(user.name||user.email)}</strong><button id="googleSignOut">Sign out</button></div>`;
    document.getElementById('googleSignOut').onclick=signOut;
  }

  function signOut(){
    localStorage.removeItem('chess-google-user');
    localStorage.removeItem('chess-local-user');
    if(window.google?.accounts?.id)window.google.accounts.id.disableAutoSelect();
    signedInUser.innerHTML='';
    authMessage.textContent='Signed out.';
  }

  function accounts(){
    try{return JSON.parse(localStorage.getItem('chess-local-accounts')||'[]');}
    catch{return [];}
  }

  function saveAccounts(value){
    localStorage.setItem('chess-local-accounts',JSON.stringify(value));
  }

  function bytesToHex(bytes){
    return Array.from(bytes).map(byte=>byte.toString(16).padStart(2,'0')).join('');
  }

  async function hashPin(salt,pin){
    if(!window.crypto?.subtle)throw new Error('Secure account storage requires HTTPS or localhost.');
    const data=new TextEncoder().encode(`${salt}:${pin}`);
    const digest=await crypto.subtle.digest('SHA-256',data);
    return bytesToHex(new Uint8Array(digest));
  }

  localMode.onclick=()=>{
    localModeCreate=!localModeCreate;
    localSubmit.textContent=localModeCreate?'Create account':'Sign in';
    localMode.textContent=localModeCreate?'Already have an account? Sign in':'Need an account? Create one';
    localPin.autocomplete=localModeCreate?'new-password':'current-password';
  };

  localForm.onsubmit=async event=>{
    event.preventDefault();
    const name=localName.value.trim();
    const pin=localPin.value;
    if(name.length<3){authMessage.textContent='Username must be at least 3 characters.';return;}
    if(!/^\d{4,12}$/.test(pin)){authMessage.textContent='PIN must contain 4-12 numbers.';return;}
    const existing=accounts();
    const account=existing.find(item=>item.name.toLowerCase()===name.toLowerCase());
    try{
      if(localModeCreate){
        if(account){authMessage.textContent='That username already exists. Sign in instead.';return;}
        const salt=bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
        existing.push({name,pinHash:await hashPin(salt,pin),salt});
        saveAccounts(existing);
      }else{
        if(!account){authMessage.textContent='Account not found. Create it first.';return;}
        if(await hashPin(account.salt,pin)!==account.pinHash){authMessage.textContent='Incorrect username or PIN.';return;}
      }
      const user={name:account?.name||name};
      localStorage.setItem('chess-local-user',JSON.stringify(user));
      renderUser(user);
      authModal.classList.remove('show');
    }catch(error){
      authMessage.textContent=error.message||'Could not use local accounts.';
    }
  };

  function handleCredential(response){
    const user=decodeJwt(response.credential);
    const saved={name:user.name,email:user.email,picture:user.picture,sub:user.sub};
    localStorage.setItem('chess-google-user',JSON.stringify(saved));
    renderUser(saved);
  }

  function initializeGoogle(){
    const clientId=window.GOOGLE_CONFIG?.clientId;
    if(!clientId||clientId.includes('YOUR_')){
      signInButton.innerHTML='<span class="google-disabled">Google sign-in is optional</span>';
      return;
    }
    if(!window.google?.accounts?.id)return false;
    google.accounts.id.initialize({client_id:clientId,callback:handleCredential});
    google.accounts.id.renderButton(signInButton,{theme:'filled_blue',size:'large',shape:'pill',text:'continue_with'});
    return true;
  }

  const googleCheck=setInterval(()=>{
    if(initializeGoogle())clearInterval(googleCheck);
  },250);
  setTimeout(()=>clearInterval(googleCheck),10000);

  const localSaved=JSON.parse(localStorage.getItem('chess-local-user')||'null');
  const googleSaved=JSON.parse(localStorage.getItem('chess-google-user')||'null');
  if(localSaved||googleSaved)renderUser(localSaved||googleSaved);
})();
