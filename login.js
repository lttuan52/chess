(function(){
  const form=document.getElementById('accountForm');
  const nameInput=document.getElementById('accountName');
  const passwordInput=document.getElementById('accountPassword');
  const message=document.getElementById('accountMessage');
  const loginButton=document.getElementById('loginAccount');
  const isGitHubPages=location.hostname.endsWith('github.io');
  if(location.hostname.endsWith('github.io')){
    message.textContent='This GitHub Pages page cannot create server accounts. Open the deployed Node server URL.';
  }

  async function request(path,body){
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Request failed.');
    return data;
  }

  async function credentials(){
    const name=nameInput.value.trim();
    const password=passwordInput.value;
    if(!name||!password){message.textContent='Enter a username and password.';return null;}
    return{name,password};
  }

  async function complete(data){
    localStorage.setItem('chess-server-token',data.token);
    localStorage.setItem('chess-local-user',JSON.stringify(data.user));
    window.location.href='/';
  }

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(isGitHubPages){
      message.textContent='This GitHub Pages page cannot create server accounts. Open the deployed Node server URL.';
      return;
    }
    const values=await credentials();
    if(!values)return;
    try{await complete(await request('/api/auth/register',values));}
    catch(error){message.textContent=error.message;}
  });

  loginButton.onclick=async()=>{
    if(isGitHubPages){
      message.textContent='This GitHub Pages page cannot create server accounts. Open the deployed Node server URL.';
      return;
    }
    const values=await credentials();
    if(!values)return;
    try{await complete(await request('/api/auth/login',values));}
    catch(error){message.textContent=error.message;}
  };
})();
