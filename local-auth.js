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

  function escapeHtml(value){const div=document.createElement('div');div.textContent=value;return div.innerHTML;}
  function token(){return localStorage.getItem('chess-server-token');}
  async function api(path,options={}){const response=await fetch(path,{...options,headers:{'Content-Type':'application/json','Authorization':'Bearer '+(token()||''),...(options.headers||{})}});const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed.');return data;}
  window.chessApi=api;
  window.chessToken=token;
  window.chessCurrentUser=()=>{try{return JSON.parse(localStorage.getItem('chess-local-user')||'null');}catch{return null;}};

  document.getElementById('authClose').onclick=()=>authModal.classList.remove('show');
  document.getElementById('onlineClose').onclick=()=>onlinePanel.classList.remove('show');
  onlineButton.onclick=()=>{
    if(token())onlinePanel.classList.add('show');
    else{
      const loginUrl=location.hostname.endsWith('github.io')?`${location.origin}/chess/login.html`:'/login.html';
      window.location.href=loginUrl;
    }
  };
  function renderUser(user){
    signedInUser.innerHTML=`<div class="player-row"><strong>${escapeHtml(user.name)}</strong><button id="localSignOut" type="button">Sign out</button></div>`;
    document.getElementById('localSignOut').onclick=async()=>{
      try{await api('/api/auth/logout',{method:'POST'});}catch{}
      localStorage.removeItem('chess-server-token');localStorage.removeItem('chess-local-user');signedInUser.innerHTML='';
      window.location.reload();
    };
  }
  async function credentials(){const name=localName.value.trim();const password=localPassword.value;if(!name||!password){authMessage.textContent='Enter a username and password.';return null;}return{name,password};}
  async function complete(data){
    localStorage.setItem('chess-server-token',data.token);localStorage.setItem('chess-local-user',JSON.stringify(data.user));
    renderUser(data.user);authModal.classList.remove('show');window.dispatchEvent(new Event('chess-authenticated'));
  }
  localForm.addEventListener('submit',async event=>{
    event.preventDefault();const values=await credentials();if(!values)return;
    try{await complete(await api('/api/auth/register',{method:'POST',body:JSON.stringify(values)}));}catch(error){authMessage.textContent=error.message;}
  });
  signInButton.onclick=async()=>{
    const values=await credentials();if(!values)return;
    try{await complete(await api('/api/auth/login',{method:'POST',body:JSON.stringify(values)}));}catch(error){authMessage.textContent=error.message;}
  };
  const saved=JSON.parse(localStorage.getItem('chess-local-user')||'null');
  if(saved&&token())renderUser(saved);
  if(token()){
    api('/api/me').then(data=>{
      localStorage.setItem('chess-local-user',JSON.stringify(data.user));
      renderUser(data.user);
      window.dispatchEvent(new Event('chess-session-restored'));
    }).catch(error=>{
      if(error.message==='Sign in required.'){
        localStorage.removeItem('chess-server-token');
        localStorage.removeItem('chess-local-user');
        signedInUser.innerHTML='';
      }
    });
  }
})();
