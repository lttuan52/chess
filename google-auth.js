(function(){
  const authModal=document.getElementById('authModal');
  const onlinePanel=document.getElementById('onlinePanel');
  const authMessage=document.getElementById('authMessage');
  const signedInUser=document.getElementById('signedInUser');
  const signInButton=document.getElementById('googleSignIn');
  const onlineButton=document.getElementById('onlineBtn');

  document.getElementById('authClose').onclick=()=>authModal.classList.remove('show');
  document.getElementById('onlineClose').onclick=()=>onlinePanel.classList.remove('show');
  onlineButton.onclick=()=>{
    if(localStorage.getItem('chess-google-user'))onlinePanel.classList.add('show');
    else authModal.classList.add('show');
  };

  function decodeJwt(token){
    const payload=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    return JSON.parse(atob(payload.padEnd(payload.length+(4-payload.length%4)%4,'=')));
  }

  function handleCredential(response){
    const user=decodeJwt(response.credential);
    localStorage.setItem('chess-google-user',JSON.stringify({
      name:user.name,email:user.email,picture:user.picture,sub:user.sub
    }));
    renderUser(user);
  }

  function renderUser(user){
    authMessage.textContent=`Signed in as ${user.name||user.email}`;
    signedInUser.innerHTML=`<div class="player-row"><strong>${escapeHtml(user.name||user.email)}</strong><button id="googleSignOut">Sign out</button></div>`;
    document.getElementById('googleSignOut').onclick=()=>signOut();
  }

  function escapeHtml(value){
    const div=document.createElement('div');div.textContent=value;return div.innerHTML;
  }

  function signOut(){
    localStorage.removeItem('chess-google-user');
    if(window.google?.accounts?.id)window.google.accounts.id.disableAutoSelect();
    signedInUser.innerHTML='';
    authMessage.textContent='Signed out.';
  }

  function initialize(){
    const clientId=window.GOOGLE_CONFIG?.clientId;
    if(!clientId||clientId.includes('YOUR_')){
      authMessage.textContent='Add your Google OAuth web client ID to google-config.js.';
      signInButton.innerHTML='<button class="primary-button" disabled>Google sign-in not configured</button>';
      return;
    }
    if(!window.google?.accounts?.id){
      authMessage.textContent='Google Identity Services could not load.';
      return;
    }
    google.accounts.id.initialize({client_id:clientId,callback:handleCredential});
    google.accounts.id.renderButton(signInButton,{theme:'filled_blue',size:'large',shape:'pill',text:'continue_with'});
    authMessage.textContent='Continue with your Google account.';
  }

  window.addEventListener('load',initialize);
  setTimeout(()=>{if(document.readyState==='complete')initialize();},500);

  const saved=JSON.parse(localStorage.getItem('chess-google-user')||'null');
  if(saved)renderUser(saved);
})();
