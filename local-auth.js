(function(){
  const authModal=document.getElementById('authModal');
  const onlinePanel=document.getElementById('onlinePanel');
  const authMessage=document.getElementById('authMessage');
  const signedInUser=document.getElementById('signedInUser');
  const localForm=document.getElementById('localAuthForm');
  const localName=document.getElementById('localAuthName');
  const localPassword=document.getElementById('localAuthPassword');
  const signInButton=document.getElementById('localAuthSignIn');
  const onlineButton=document.getElementById('onlineBtn');

  document.getElementById('authClose').onclick=()=>authModal.classList.remove('show');
  document.getElementById('onlineClose').onclick=()=>onlinePanel.classList.remove('show');
  onlineButton.onclick=()=>{
    if(localStorage.getItem('chess-local-user'))onlinePanel.classList.add('show');
    else authModal.classList.add('show');
  };

  function escapeHtml(value){
    const div=document.createElement('div');div.textContent=value;return div.innerHTML;
  }

  function renderUser(user){
    signedInUser.innerHTML=`<div class="player-row"><strong>${escapeHtml(user.name)}</strong><button id="localSignOut" type="button">Sign out</button></div>`;
    document.getElementById('localSignOut').onclick=signOut;
  }

  function signOut(){
    localStorage.removeItem('chess-local-user');
    signedInUser.innerHTML='';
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

  async function hashPassword(salt,password){
    if(!window.crypto?.subtle)throw new Error('Accounts require HTTPS or localhost.');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${salt}:${password}`));
    return bytesToHex(new Uint8Array(digest));
  }

  async function credentials(){
    const name=localName.value.trim();
    const password=localPassword.value;
    if(!name||!password){authMessage.textContent='Enter a username and password.';return null;}
    return {name,password};
  }

  async function completeAccount(account){
    const user={name:account.name};
    localStorage.setItem('chess-local-user',JSON.stringify(user));
    renderUser(user);
    authModal.classList.remove('show');
  }

  localForm.onsubmit=async event=>{
    event.preventDefault();
    const values=await credentials();
    if(!values)return;
    const existing=accounts();
    if(existing.some(account=>account.name.toLowerCase()===values.name.toLowerCase())){
      authMessage.textContent='Username already exists.';
      return;
    }
    try{
      const salt=bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
      const passwordHash=await hashPassword(salt,values.password);
      const account={name:values.name,salt,passwordHash};
      existing.push(account);
      saveAccounts(existing);
      await completeAccount(account);
    }catch(error){authMessage.textContent=error.message;}
  };

  signInButton.onclick=async()=>{
    const values=await credentials();
    if(!values)return;
    const account=accounts().find(item=>item.name.toLowerCase()===values.name.toLowerCase());
    if(!account){authMessage.textContent='Account not found.';return;}
    try{
      if(await hashPassword(account.salt,values.password)!==account.passwordHash){authMessage.textContent='Incorrect password.';return;}
      await completeAccount(account);
    }catch(error){authMessage.textContent=error.message;}
  };

  const saved=JSON.parse(localStorage.getItem('chess-local-user')||'null');
  if(saved)renderUser(saved);
})();
