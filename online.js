import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cfg=window.SUPABASE_CONFIG||{};
const configured=cfg.url&&cfg.url.startsWith('http')&&cfg.anonKey;
let supabase=null;
let session=null;
let profile=null;
let gameChannel=null;
let pollTimer=null;

const authModal=document.getElementById('authModal');
const onlinePanel=document.getElementById('onlinePanel');
const authForm=document.getElementById('authForm');
const authTitle=document.getElementById('authTitle');
const authSubmit=document.getElementById('authSubmit');
const authSwitch=document.getElementById('authSwitch');
const authMessage=document.getElementById('authMessage');
const usernameInput=document.getElementById('authUsername');
let signingUp=false;

function show(el){el.classList.add('show')}
function hide(el){el.classList.remove('show')}
document.getElementById('authClose').onclick=()=>hide(authModal);
document.getElementById('onlineClose').onclick=()=>hide(onlinePanel);
document.getElementById('onlineBtn').onclick=openOnline;

authSwitch.onclick=()=>{
  signingUp=!signingUp;
  authTitle.textContent=signingUp?'Create account':'Sign in';
  authSubmit.textContent=signingUp?'Create account':'Sign in';
  authSwitch.textContent=signingUp?'Already have an account? Sign in':'Create an account';
  usernameInput.style.display=signingUp?'block':'none';
};
usernameInput.style.display='none';

authForm.onsubmit=async e=>{
  e.preventDefault();
  if(!configured){authMessage.textContent='Add your Supabase URL and public anon key to supabase-config.js.';return;}
  const email=document.getElementById('authEmail').value.trim();
  const password=document.getElementById('authPassword').value;
  authMessage.textContent='Please wait...';
  try{
    if(signingUp){
      const username=document.getElementById('authUsername').value.trim();
      if(username.length<3){authMessage.textContent='Username must be at least 3 characters.';return;}
      const {error}=await supabase.auth.signUp({email,password,options:{data:{username}}});
      if(error)throw error;
      authMessage.textContent='Account created. Check your email if confirmation is enabled.';
    }else{
      const {error}=await supabase.auth.signInWithPassword({email,password});
      if(error)throw error;
      hide(authModal);
    }
  }catch(err){authMessage.textContent=err.message||'Authentication failed.';}
};

function openOnline(){
  show(onlinePanel);
  if(!configured){
    document.getElementById('onlineStatus').textContent='Supabase is not configured. Add your public URL and anon key to supabase-config.js.';
    return;
  }
  supabase=supabase||createClient(cfg.url,cfg.anonKey);
  if(!session)show(authModal);
}

if(configured){
  supabase=createClient(cfg.url,cfg.anonKey);
  supabase.auth.getSession().then(({data})=>{session=data.session;if(session)initSession();});
  supabase.auth.onAuthStateChange((_event,nextSession)=>{
    session=nextSession;
    if(session)initSession();
  });
}

async function initSession(){
  if(!session)return;
  const {data}=await supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
  profile=data;
  if(profile)await supabase.from('profiles').update({online:true,updated_at:new Date().toISOString()}).eq('id',session.user.id);
  document.getElementById('onlineStatus').textContent=`Signed in as ${profile?.username||session.user.email}`;
  loadPlayers();
  subscribeIncomingGames();
}

let incomingChannel=null;
function subscribeIncomingGames(){
  if(!supabase||!session)return;
  if(incomingChannel)supabase.removeChannel(incomingChannel);
  incomingChannel=supabase.channel(`incoming-${session.user.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'games'},payload=>{
    const game=payload.new;
    if((game.white_id===session.user.id||game.black_id===session.user.id)&&game.status==='playing')startOnlineGame(game);
  }).subscribe();
}

async function loadPlayers(){
  if(!supabase||!session)return;
  const {data,error}=await supabase.from('profiles').select('id,username,online').eq('online',true).neq('id',session.user.id);
  const list=document.getElementById('playersList');
  list.innerHTML='';
  if(error){list.textContent=error.message;return;}
  (data||[]).forEach(p=>{
    const row=document.createElement('div');row.className='player-row';
    row.innerHTML=`<strong>${escapeHtml(p.username)}</strong>`;
    const btn=document.createElement('button');btn.textContent='Challenge';
    btn.onclick=()=>createChallenge(p.id);
    row.appendChild(btn);list.appendChild(row);
  });
  if(!data?.length)list.innerHTML='<div class="player-row">No other online players yet.</div>';
}

function escapeHtml(v){const d=document.createElement('div');d.textContent=v;return d.innerHTML;}

async function createChallenge(opponentId){
  if(!supabase||!session)return;
  const {data,error}=await supabase.from('games').insert({white_id:session.user.id,black_id:opponentId,status:'playing'}).select().single();
  if(error){document.getElementById('onlineStatus').textContent=error.message;return;}
  startOnlineGame(data);
}

document.getElementById('randomMatchBtn').onclick=async()=>{
  if(!supabase||!session){show(authModal);return;}
  await supabase.from('matchmaking').upsert({user_id:session.user.id,created_at:new Date().toISOString()},{onConflict:'user_id'});
  document.getElementById('onlineStatus').textContent='Searching for an opponent...';
  tryMatch();
  clearInterval(pollTimer);pollTimer=setInterval(tryMatch,2500);
};

async function tryMatch(){
  if(!session)return;
  const {data:queue}=await supabase.from('matchmaking').select('user_id,created_at').neq('user_id',session.user.id).order('created_at',{ascending:true}).limit(1);
  if(queue?.length){
    const opponent=queue[0].user_id;
    const {data,error}=await supabase.from('games').insert({white_id:session.user.id,black_id:opponent,status:'playing'}).select().single();
    if(!error){
      await supabase.from('matchmaking').delete().in('user_id',[session.user.id,opponent]);
      clearInterval(pollTimer);startOnlineGame(data);
    }
  }
  const {data:ownGame}=await supabase.from('games').select('*').or(`white_id.eq.${session.user.id},black_id.eq.${session.user.id}`).eq('status','playing').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(ownGame)startOnlineGame(ownGame);
}

async function startOnlineGame(game){
  if(!game||game.id===window.activeGameId)return;
  window.activeGameId=game.id;
  appliedMoveCount=0;
  clearInterval(pollTimer);
  await supabase.from('matchmaking').delete().eq('user_id',session.user.id);
  hide(onlinePanel);
  window.onlineColor=game.white_id===session.user.id?'w':'b';
  window.dispatchEvent(new Event('chess-set-online'));
  if(window.reset)window.reset();
  document.getElementById('onlineStatus').textContent=`Playing ${window.onlineColor==='w'?'White':'Black'}`;
  subscribeGame(game.id);
}

function subscribeGame(gameId){
  if(gameChannel)supabase.removeChannel(gameChannel);
  gameChannel=supabase.channel(`game-${gameId}`).on('postgres_changes',{event:'UPDATE',schema:'public',table:'games',filter:`id=eq.${gameId}`},payload=>{
    applyRemoteGame(payload.new);
  }).subscribe();
}

let appliedMoveCount=0;
async function applyRemoteGame(game){
  const moves=game.moves||[];
  if(moves.length<=appliedMoveCount)return;
  for(let i=appliedMoveCount;i<moves.length;i++){
    const m=moves[i];
    window.dispatchEvent(new CustomEvent('chess-remote-move',{detail:{fr:m.fr,fc:m.fc,tr:m.tr,tc:m.tc,move:m.move||{}}}));
  }
  appliedMoveCount=moves.length;
}

window.addEventListener('chess-local-move',async e=>{
  if(!session||!window.activeGameId)return;
  const {data:game,error}=await supabase.from('games').select('moves,turn').eq('id',window.activeGameId).single();
  if(error)return;
  const moves=[...(game.moves||[]),{...e.detail,tr:e.detail.tr,tc:e.detail.tc}];
  await supabase.from('games').update({moves,turn:game.turn==='w'?'b':'w',updated_at:new Date().toISOString()}).eq('id',window.activeGameId);
  appliedMoveCount=moves.length;
});

window.addEventListener('beforeunload',()=>{
  if(session&&supabase)supabase.from('profiles').update({online:false}).eq('id',session.user.id);
});
