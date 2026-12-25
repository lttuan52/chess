(function(){
  const panel=document.getElementById('onlinePanel');
  const search=document.getElementById('playerSearch');
  const playersList=document.getElementById('playersList');
  const friendsList=document.getElementById('friendsList');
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

  function friends(){
    try{return JSON.parse(localStorage.getItem('chess-friends')||'[]');}
    catch{return [];}
  }

  function saveFriends(value){
    localStorage.setItem('chess-friends',JSON.stringify(value));
  }

  function allPlayers(){
    const names=[...accounts().map(account=>account.name),...demoPlayers];
    const user=currentUser();
    if(user)names.push(user.name);
    return [...new Set(names)].filter(name=>name!==user?.name);
  }

  function challenges(){
    try{return JSON.parse(localStorage.getItem('chess-challenges')||'[]');}
    catch{return [];}
  }

  function challenge(player){
    const from=currentUser()?.name;
    if(!from){status.textContent='Sign in to challenge players.';return;}
    if(player===from)return;
    const items=challenges();
    items.push({from,to:player,createdAt:Date.now()});
    localStorage.setItem('chess-challenges',JSON.stringify(items.slice(-50)));
    status.textContent=`Challenge recorded for ${player}.`;
  }

  function toggleFriend(player){
    const list=friends();
    const index=list.findIndex(name=>name.toLowerCase()===player.toLowerCase());
    if(index>=0){
      list.splice(index,1);
      status.textContent=`Removed ${player} from friends.`;
    }else{
      list.push(player);
      status.textContent=`Added ${player} to friends.`;
    }
    saveFriends(list);
    render();
  }

  function playerRow(player){
    const isFriend=friends().some(name=>name.toLowerCase()===player.toLowerCase());
    return `<div class="social-player">
      <strong>${escapeHtml(player)}</strong>
      <div class="social-actions">
        <button type="button" data-challenge="${escapeHtml(player)}">Challenge</button>
        <button type="button" data-friend="${escapeHtml(player)}">${isFriend?'Unfriend':'Friend'}</button>
      </div>
    </div>`;
  }

  function render(){
    const query=search.value.trim().toLowerCase();
    const players=allPlayers().filter(name=>name.toLowerCase().includes(query));
    playersList.innerHTML=players.length?players.map(playerRow).join(''):'<div class="empty-social">No players found.</div>';

    const friendNames=friends().filter(name=>allPlayers().some(player=>player.toLowerCase()===name.toLowerCase()));
    friendsList.innerHTML=friendNames.length?friendNames.map(player=>`
      <div class="social-player">
        <strong>${escapeHtml(player)}</strong>
        <div class="social-actions">
          <button type="button" data-challenge="${escapeHtml(player)}">Challenge</button>
          <button type="button" data-friend="${escapeHtml(player)}">Unfriend</button>
        </div>
      </div>`).join(''):'<div class="empty-social">No friends yet.</div>';
  }

  search.addEventListener('input',render);
  panel.addEventListener('click',event=>{
    const challengeButton=event.target.closest('[data-challenge]');
    if(challengeButton){
      challenge(challengeButton.dataset.challenge);
      return;
    }
    const friendButton=event.target.closest('[data-friend]');
    if(friendButton)toggleFriend(friendButton.dataset.friend);
  });

  new MutationObserver(()=>{
    if(panel.classList.contains('show')){
      if(!currentUser())status.textContent='Sign in to interact with players.';
      render();
    }
  }).observe(panel,{attributes:true,attributeFilter:['class']});

  render();
})();
