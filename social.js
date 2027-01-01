(function(){
  const panel=document.getElementById('onlinePanel');
  const search=document.getElementById('playerSearch');
  const playersList=document.getElementById('playersList');
  const friendsList=document.getElementById('friendsList');
  const notificationsList=document.getElementById('notificationsList');
  const notificationCount=document.getElementById('notificationCount');
  const onlineBadge=document.getElementById('onlineNotificationBadge');
  const status=document.getElementById('onlineStatus');
  const profileName=document.getElementById('onlineProfileName');
  const profileElo=document.getElementById('onlineProfileElo');
  const profileAvatar=document.querySelector('.online-profile-avatar');
  let socket=null;
  let startedGameId=null;
  let currentGameId=null;
  let currentColor='w';
  let chatUnread=0;
  let globalChatUnread=0;

  function escapeHtml(value){const div=document.createElement('div');div.textContent=value;return div.innerHTML;}
  function currentUser(){return window.chessCurrentUser?.()||null;}
  function renderProfile(){
    const user=currentUser();
    const name=user?.name||'Guest';
    profileName.textContent=name;
    profileElo.textContent=`Elo ${user?.elo||1200}`;
    profileAvatar.textContent=name=== 'Guest'?'?':name.slice(0,1).toUpperCase();
  }
  function updateBadge(count){
    [notificationCount,onlineBadge].forEach(badge=>{badge.textContent=count;badge.hidden=count===0;});
  }

  async function social(){
    try{return await chessApi('/api/social');}catch(error){
      if(error.message==='Sign in required.'){
        localStorage.removeItem('chess-server-token');
        localStorage.removeItem('chess-local-user');
        window.location.href='/login.html';
      }
      status.textContent=error.message;
      return {friends:[],friendRequests:[],challenges:[],notifications:[]};
    }
  }

  async function players(){
    try{const data=await chessApi(`/api/users?q=${encodeURIComponent(search.value.trim())}`);return data.users;}
    catch{return[];}
  }

  function playerRow(name,state){
    const friend=state.friends.includes(name);
    return `<div class="social-player"><div><strong>${escapeHtml(name)}</strong><small>Elo ${state.elo||1200}</small></div><div class="social-actions">
      <button type="button" data-challenge="${escapeHtml(name)}">Challenge</button>
      <button type="button" data-friend="${escapeHtml(name)}">${friend?'Unfriend':'Friend'}</button>
    </div></div>`;
  }

  async function render(){
    renderProfile();
    if(!chessToken()){status.textContent='Sign in to use online play.';return;}
    const state=await social();
    const names=await players();
    const unread=(state.notifications||[]).filter(item=>!item.read).length;
    updateBadge(unread);
    notificationsList.innerHTML='';
    const pendingFriendRequests=new Set((state.friendRequests||[]).map(request=>request.from));
    const pendingChallenges=new Map((state.challenges||[]).map(challenge=>[challenge.id,challenge]));
    for(const item of (state.notifications||[]).slice().reverse()){
      const from=escapeHtml(item.from||'Player');
      if(item.type==='friend_request'){
        const pending=pendingFriendRequests.has(item.from);
        notificationsList.innerHTML+=`<div class="notification-row ${item.read?'read':''}"><span><strong>${from}</strong> wants to be your friend</span>${pending?`<div class="notification-actions"><button type="button" data-accept="${from}">Accept</button><button type="button" data-decline="${from}">Decline</button></div>`:''}</div>`;
      }else if(item.type==='challenge'){
        const pending=pendingChallenges.get(item.challengeId);
        notificationsList.innerHTML+=`<div class="notification-row ${item.read?'read':''}"><span><strong>${from}</strong> challenged you</span>${pending?`<div class="notification-actions"><button type="button" data-accept-challenge="${escapeHtml(pending.id)}">Accept</button><button type="button" data-decline-challenge="${escapeHtml(pending.id)}">Decline</button></div>`:''}</div>`;
      }else{
        notificationsList.innerHTML+=`<div class="notification-row ${item.read?'read':''}"><span>${escapeHtml(item.message||'New activity')}</span></div>`;
      }
    }
    for(const request of state.friendRequests||[]){
      if((state.notifications||[]).some(item=>item.type==='friend_request'&&item.from===request.from))continue;
      notificationsList.innerHTML+=`<div class="notification-row"><span><strong>${escapeHtml(request.from)}</strong> wants to be your friend</span><div class="notification-actions"><button type="button" data-accept="${escapeHtml(request.from)}">Accept</button><button type="button" data-decline="${escapeHtml(request.from)}">Decline</button></div></div>`;
    }
    for(const challenge of state.challenges||[]){
      if((state.notifications||[]).some(item=>item.type==='challenge'&&item.challengeId===challenge.id))continue;
      notificationsList.innerHTML+=`<div class="notification-row"><span><strong>${escapeHtml(challenge.from)}</strong> challenged you</span><div class="notification-actions"><button type="button" data-accept-challenge="${escapeHtml(challenge.id)}">Accept</button><button type="button" data-decline-challenge="${escapeHtml(challenge.id)}">Decline</button></div></div>`;
    }
    if(!notificationsList.innerHTML)notificationsList.innerHTML='<div class="empty-social">No notifications.</div>';
    playersList.innerHTML=names.length?names.map(user=>playerRow(user.name,{...state,elo:user.elo})).join(''):'<div class="empty-social">No players found.</div>';
    friendsList.innerHTML=(state.friends||[]).length?(state.friends||[]).map(name=>`<div class="social-player"><strong>${escapeHtml(name)}</strong><div class="social-actions"><button type="button" data-challenge="${escapeHtml(name)}">Challenge</button><button type="button" data-friend="${escapeHtml(name)}">Unfriend</button></div></div>`).join(''):'<div class="empty-social">No friends yet.</div>';
  }

  function connectSocket(){
    if(!window.io||!chessToken())return;
    socket=io({auth:{token:chessToken()}});
    socket.on('notification',()=>{updateBadge((notificationCount.textContent?Number(notificationCount.textContent):0)+1);render();});
    socket.on('match-found',data=>startGame(data.gameId,data.color,data.timeControl,data.opponent));
    socket.on('elo-update',data=>{const user=currentUser();if(user){user.elo=data.elo;localStorage.setItem('chess-local-user',JSON.stringify(user));renderProfile();}});
    socket.on('challenge-response',data=>{
      if(data.accepted&&data.gameId){
        startGame(data.gameId,data.color||'w',data.timeControl||'rapid');
      }else render();
    });
    socket.on('game:move',move=>window.dispatchEvent(new CustomEvent('chess-remote-move',{detail:move.detail||move})));
    socket.on('game:chat',data=>addChatMessage(data,false));
    socket.on('global:chat',data=>addGlobalChatMessage(data,false));
    socket.on('global:chat-history',data=>{document.getElementById('globalChatMessages').innerHTML='';data.forEach(item=>addGlobalChatMessage(item,true));});
    socket.on('game:chat-history',data=>{document.getElementById('chatMessages').innerHTML='';data.forEach(item=>addChatMessage(item,true));});
    socket.on('game:timer',data=>{
      showOnlineControls(data.timeControl||'rapid');
      window.dispatchEvent(new CustomEvent('chess-game-timer',{detail:data}));
    });
    socket.on('game-over',data=>window.dispatchEvent(new CustomEvent('chess-game-over',{detail:data})));
    socket.on('draw-request',data=>{
      if(confirm(`${data.from} offered a draw. Accept?`))chessApi('/api/games/draw/respond',{method:'POST',body:JSON.stringify({gameId:data.gameId,accepted:true})});
      else chessApi('/api/games/draw/respond',{method:'POST',body:JSON.stringify({gameId:data.gameId,accepted:false})});
    });
    socket.on('draw-accepted',()=>window.dispatchEvent(new CustomEvent('chess-game-over',{detail:{type:'draw'}})));
    socket.on('draw-declined',()=>status.textContent='Draw declined.');
  }

  function startGame(gameId,color,timeControl,opponent){
    if(startedGameId===gameId)return;
    startedGameId=gameId;
    currentGameId=gameId;currentColor=color;
    socket?.emit('game:join',gameId);
    status.textContent='Challenge accepted. Starting game...';
    document.getElementById('onlinePanel').classList.remove('show');
    showOnlineControls(timeControl||'rapid');
    document.getElementById('chatBtn').hidden=false;
    document.body.classList.add('online-game');
    showVersus(opponent||'Opponent',()=>window.dispatchEvent(new CustomEvent('chess-set-online',{detail:{gameId,color,timeControl}})));
  }

  function showVersus(opponent,callback){
    const overlay=document.createElement('div');
    overlay.className='versus-overlay';
    const me=currentUser()?.name||'You';
    overlay.innerHTML=`<div class="versus-card"><div class="versus-player"><strong>${escapeHtml(me)}</strong><span>YOU</span></div><div class="versus-vs">VS</div><div class="versus-player"><strong>${escapeHtml(opponent)}</strong><span>OPPONENT</span></div></div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(()=>overlay.classList.add('show'));
    setTimeout(()=>{overlay.classList.remove('show');setTimeout(()=>{overlay.remove();callback();},250);},2200);
  }

  function addChatMessage(data,history){
    const messages=document.getElementById('chatMessages');
    const mine=data.from===currentUser()?.name;
    const row=document.createElement('div');
    row.className=`chat-message${mine?' mine':''}`;
    row.innerHTML=`<strong>${escapeHtml(data.from)}</strong>${escapeHtml(data.text)}`;
    messages.appendChild(row);messages.scrollTop=messages.scrollHeight;
    if(!mine&&!history&&!document.getElementById('matchChat').classList.contains('show')){
      chatUnread++;document.getElementById('chatBadge').textContent=chatUnread;document.getElementById('chatBadge').hidden=false;
    }

    function addGlobalChatMessage(data,history){
      const messages=document.getElementById('globalChatMessages');
      const mine=data.from===currentUser()?.name;
      const row=document.createElement('div');
      row.className=`chat-message${mine?' mine':''}`;
      row.innerHTML=`<strong>${escapeHtml(data.from)}</strong>${escapeHtml(data.text)}`;
      messages.appendChild(row);messages.scrollTop=messages.scrollHeight;
      if(!mine&&!history&&!document.getElementById('globalChat').classList.contains('show')){
        globalChatUnread++;document.getElementById('globalChatBadge').textContent=globalChatUnread;document.getElementById('globalChatBadge').hidden=false;
      }
    }
  }

  function showOnlineControls(timeControl){
    const draw=document.getElementById('drawBtn');
    const resign=document.getElementById('resignBtn');
    const bar=document.getElementById('onlineGameBar');
    const control=document.getElementById('onlineTimeControl');
    draw.hidden=false;resign.hidden=false;bar.hidden=false;
    control.textContent=(timeControl||'rapid').replace(/^./,char=>char.toUpperCase());
    document.body.classList.add('online-game');
  }

  search.addEventListener('input',render);
  panel.addEventListener('click',async event=>{
    const accept=event.target.closest('[data-accept]');
    if(accept){await chessApi('/api/friends/respond',{method:'POST',body:JSON.stringify({name:accept.dataset.accept,accepted:true})});render();return;}
    const decline=event.target.closest('[data-decline]');
    if(decline){await chessApi('/api/friends/respond',{method:'POST',body:JSON.stringify({name:decline.dataset.decline,accepted:false})});render();return;}
    const acceptChallenge=event.target.closest('[data-accept-challenge]');
    if(acceptChallenge){
      const control=prompt('Choose time control: bullet, blitz, or rapid','rapid')?.toLowerCase();
      const result=await chessApi('/api/challenges/respond',{method:'POST',body:JSON.stringify({id:acceptChallenge.dataset.acceptChallenge,accepted:true,timeControl:['bullet','blitz','rapid'].includes(control)?control:'rapid'})});
      if(result.gameId)startGame(result.gameId,result.color||'w',result.timeControl||'rapid');
      render();return;
    }
    const declineChallenge=event.target.closest('[data-decline-challenge]');
    if(declineChallenge){await chessApi('/api/challenges/respond',{method:'POST',body:JSON.stringify({id:declineChallenge.dataset.declineChallenge,accepted:false})});render();return;}
    const challenge=event.target.closest('[data-challenge]');
    if(challenge){
      const control=prompt('Choose time control: bullet, blitz, or rapid','rapid')?.toLowerCase();
      await chessApi('/api/challenges',{method:'POST',body:JSON.stringify({name:challenge.dataset.challenge,timeControl:['bullet','blitz','rapid'].includes(control)?control:'rapid'})});
      status.textContent=`Challenge sent to ${challenge.dataset.challenge}.`;render();return;
    }
    const friend=event.target.closest('[data-friend]');
    if(friend){
      const name=friend.dataset.friend;
      const isFriend=(await social()).friends.includes(name);
      if(isFriend){
        await chessApi('/api/friends/remove',{method:'POST',body:JSON.stringify({name})});
        status.textContent=`Unfriended ${name}.`;
      }else{
        await chessApi('/api/friends/request',{method:'POST',body:JSON.stringify({name})});
        status.textContent=`Friend request sent to ${name}.`;
      }
      render();
    }
  });
  window.addEventListener('chess-authenticated',()=>{connectSocket();render();});
  window.addEventListener('chess-session-restored',()=>{connectSocket();render();});
  window.addEventListener('chess-local-move',event=>{
    if(!window.onlineGameId||!socket)return;
    socket.emit('game:move',window.onlineGameId,{detail:event.detail});
  });
  window.addEventListener('chess-local-game-over',event=>{
    if(!window.onlineGameId||!socket)return;
    socket.emit('game:checkmate',window.onlineGameId,event.detail.winner);
  });
  document.getElementById('drawBtn').onclick=()=>{
    if(currentGameId&&confirm('Offer a draw?'))chessApi('/api/games/draw/request',{method:'POST',body:JSON.stringify({gameId:currentGameId})});
  };
  document.getElementById('resignBtn').onclick=()=>{
    if(currentGameId&&confirm('Resign this game?'))chessApi('/api/games/resign',{method:'POST',body:JSON.stringify({gameId:currentGameId})});
  };
  document.getElementById('chatBtn').onclick=()=>{
    const chat=document.getElementById('matchChat');
    chat.classList.add('show');chat.setAttribute('aria-hidden','false');
    chatUnread=0;document.getElementById('chatBadge').hidden=true;
  };
  document.getElementById('chatClose').onclick=()=>{const chat=document.getElementById('matchChat');chat.classList.remove('show');chat.setAttribute('aria-hidden','true');};
  document.getElementById('globalChatBtn').onclick=()=>{
    const chat=document.getElementById('globalChat');
    chat.classList.add('show');chat.setAttribute('aria-hidden','false');
    globalChatUnread=0;document.getElementById('globalChatBadge').hidden=true;
  };
  document.getElementById('globalChatClose').onclick=()=>{const chat=document.getElementById('globalChat');chat.classList.remove('show');chat.setAttribute('aria-hidden','true');};
  document.getElementById('globalChatForm').onsubmit=event=>{
    event.preventDefault();
    const input=document.getElementById('globalChatInput');
    const text=input.value.trim();if(!text)return;
    socket?.emit('global:chat',text);
    addGlobalChatMessage({from:currentUser()?.name||'You',text},true);input.value='';
  };
  document.getElementById('chatForm').onsubmit=event=>{
    event.preventDefault();
    const input=document.getElementById('chatInput');
    const text=input.value.trim();if(!text||!currentGameId)return;
    const message={from:currentUser()?.name||'You',text};
    socket?.emit('game:chat',currentGameId,text);
    addChatMessage(message,true);input.value='';
  };
  document.getElementById('findMatchBtn').onclick=async()=>{
    const button=document.getElementById('findMatchBtn');
    const statusEl=document.getElementById('matchStatus');
    if(button.dataset.waiting==='true'){
      await chessApi('/api/matchmaking/cancel',{method:'POST'});button.dataset.waiting='false';button.textContent='Find Match';statusEl.textContent='Search cancelled.';return;
    }
    const control=prompt('Choose time control: bullet, blitz, or rapid','rapid')?.toLowerCase();
    const result=await chessApi('/api/matchmaking/find',{method:'POST',body:JSON.stringify({timeControl:['bullet','blitz','rapid'].includes(control)?control:'rapid'})});
    if(result.waiting){button.dataset.waiting='true';button.textContent='Cancel Match Search';statusEl.textContent='Searching for a player...';}
    else if(result.matched)startGame(result.gameId,result.color,result.timeControl,result.opponent);
  };
  new MutationObserver(()=>{
    if(panel.classList.contains('show')){
      render();
      chessApi('/api/notifications/read',{method:'POST'}).then(()=>updateBadge(0)).catch(()=>{});
    }
  }).observe(panel,{attributes:true,attributeFilter:['class']});
  renderProfile();
  if(window.chessToken?.()){connectSocket();render();}
})();
