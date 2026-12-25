(function(){
  const panel=document.getElementById('onlinePanel');
  const search=document.getElementById('playerSearch');
  const playersList=document.getElementById('playersList');
  const friendsList=document.getElementById('friendsList');
  const notificationsList=document.getElementById('notificationsList');
  const notificationCount=document.getElementById('notificationCount');
  const onlineBadge=document.getElementById('onlineNotificationBadge');
  const status=document.getElementById('onlineStatus');
  const demoPlayers=['KnightFan','ChessWizard','QueenBee','RookStar'];

  function escapeHtml(value){
    const div=document.createElement('div');div.textContent=value;return div.innerHTML;
  }

  function currentUser(){
    try{return JSON.parse(localStorage.getItem('chess-local-user')||'null');}
    catch{return null;}
  }

  function accounts(){
    try{return JSON.parse(localStorage.getItem('chess-local-accounts')||'[]');}
    catch{return [];}
  }

  function read(key,fallback){
    try{return JSON.parse(localStorage.getItem(key)||JSON.stringify(fallback));}
    catch{return fallback;}
  }

  function write(key,value){localStorage.setItem(key,JSON.stringify(value));}

  function allPlayers(){
    const user=currentUser();
    return [...new Set([...accounts().map(account=>account.name),...demoPlayers])].filter(name=>name!==user?.name);
  }

  function friends(){return read('chess-friends',[]);}
  function outgoingRequests(){return read('chess-outgoing-requests',[]);}
  function notifications(){
    const key='chess-demo-notifications';
    const value=read(key,null);
    if(value!==null)return value;
    const seeded=[{id:'seed-1',from:'KnightFan',type:'friend',read:false}];
    write(key,seeded);
    return seeded;
  }

  function saveNotifications(value){write('chess-demo-notifications',value);}

  function updateBadge(){
    const count=notifications().filter(item=>!item.read).length;
    [notificationCount,onlineBadge].forEach(badge=>{
      badge.textContent=count;
      badge.hidden=count===0;
    });
  }

  function playerRow(player){
    const isFriend=friends().some(name=>name.toLowerCase()===player.toLowerCase());
    const outgoing=outgoingRequests().some(name=>name.toLowerCase()===player.toLowerCase());
    return `<div class="social-player">
      <strong>${escapeHtml(player)}</strong>
      <div class="social-actions">
        <button type="button" data-challenge="${escapeHtml(player)}">Challenge</button>
        <button type="button" data-friend="${escapeHtml(player)}">${isFriend?'Unfriend':outgoing?'Request sent':'Friend'}</button>
      </div>
    </div>`;
  }

  function renderNotifications(){
    const items=notifications();
    notificationsList.innerHTML=items.length?items.map(item=>`
      <div class="notification-row ${item.read?'read':''}">
        <span><strong>${escapeHtml(item.from)}</strong> wants to be your friend</span>
        ${item.read?'':`<div class="notification-actions">
          <button type="button" data-accept="${escapeHtml(item.id)}">Accept</button>
          <button type="button" data-decline="${escapeHtml(item.id)}">Decline</button>
        </div>`}
      </div>`).join(''):'<div class="empty-social">No notifications.</div>';
    updateBadge();
  }

  function render(){
    const query=search.value.trim().toLowerCase();
    const players=allPlayers().filter(name=>name.toLowerCase().includes(query));
    playersList.innerHTML=players.length?players.map(playerRow).join(''):'<div class="empty-social">No players found.</div>';

    const friendNames=friends();
    friendsList.innerHTML=friendNames.length?friendNames.map(player=>`
      <div class="social-player">
        <strong>${escapeHtml(player)}</strong>
        <div class="social-actions">
          <button type="button" data-challenge="${escapeHtml(player)}">Challenge</button>
          <button type="button" data-friend="${escapeHtml(player)}">Unfriend</button>
        </div>
      </div>`).join(''):'<div class="empty-social">No friends yet.</div>';
    renderNotifications();
  }

  search.addEventListener('input',render);
  panel.addEventListener('click',event=>{
    const accept=event.target.closest('[data-accept]');
    if(accept){
      const items=notifications();
      const item=items.find(entry=>entry.id===accept.dataset.accept);
      if(item){
        item.read=true;
        const list=friends();
        if(!list.some(name=>name.toLowerCase()===item.from.toLowerCase()))list.push(item.from);
        write('chess-friends',list);
        saveNotifications(items);
        status.textContent=`Accepted ${item.from}.`;
        render();
      }
      return;
    }
    const decline=event.target.closest('[data-decline]');
    if(decline){
      const items=notifications();
      const item=items.find(entry=>entry.id===decline.dataset.decline);
      saveNotifications(items.filter(entry=>entry.id!==decline.dataset.decline));
      if(item)status.textContent=`Declined ${item.from}.`;
      render();
      return;
    }
    const challengeButton=event.target.closest('[data-challenge]');
    if(challengeButton){
      if(!currentUser()){status.textContent='Sign in to challenge players.';return;}
      const challenges=read('chess-challenges',[]);
      challenges.push({from:currentUser().name,to:challengeButton.dataset.challenge,createdAt:Date.now()});
      write('chess-challenges',challenges.slice(-50));
      status.textContent=`Local demo challenge recorded for ${challengeButton.dataset.challenge}.`;
      return;
    }
    const friendButton=event.target.closest('[data-friend]');
    if(friendButton){
      if(!currentUser()){status.textContent='Sign in to manage friends.';return;}
      const player=friendButton.dataset.friend;
      const list=friends();
      const friendIndex=list.findIndex(name=>name.toLowerCase()===player.toLowerCase());
      if(friendIndex>=0){
        list.splice(friendIndex,1);
        write('chess-friends',list);
        status.textContent=`Removed ${player} from friends.`;
      }else{
        const outgoing=outgoingRequests();
        if(!outgoing.some(name=>name.toLowerCase()===player.toLowerCase())){
          outgoing.push(player);
          write('chess-outgoing-requests',outgoing);
          status.textContent=`Friend request sent to ${player} (same-browser demo).`;
        }
      }
      render();
    }
  });

  new MutationObserver(()=>{
    if(panel.classList.contains('show')){
      if(!currentUser())status.textContent='Sign in to interact with players.';
      render();
    }
  }).observe(panel,{attributes:true,attributeFilter:['class']});

  render();
})();
