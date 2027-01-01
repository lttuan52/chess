const express=require('express');
const http=require('http');
const crypto=require('crypto');
const fs=require('fs');
const path=require('path');
const {Server}=require('socket.io');

const app=express();
const server=http.createServer(app);
const io=new Server(server);
const root=__dirname;
const dataDir=path.join(root,'data');
const dbFile=path.join(dataDir,'database.json');
fs.mkdirSync(dataDir,{recursive:true});

const emptyDb={users:{},friends:{},friendRequests:{},challenges:{},games:{},notifications:{},sessions:{},globalChat:[]};
function loadDb(){try{return {...emptyDb,...JSON.parse(fs.readFileSync(dbFile,'utf8'))};}catch{return structuredClone(emptyDb);}}
let db=loadDb();
let writeChain=Promise.resolve();
function saveDb(){writeChain=writeChain.then(()=>fs.promises.writeFile(dbFile,JSON.stringify(db,null,2)));return writeChain;}
function hashPassword(password,salt){return crypto.pbkdf2Sync(password,salt,120000,32,'sha256').toString('hex');}
function token(){return crypto.randomBytes(32).toString('hex');}
function sessionHash(session){return crypto.createHash('sha256').update(session).digest('hex');}
const sessions=new Map();
const matchQueue=new Map();

app.use(express.json({limit:'100kb'}));
function publicUser(name){return {name,elo:db.users[name]?.elo||1200};}
function updateElo(game,winner){
  const white=db.users[game.white],black=db.users[game.black];
  if(!white||!black)return;
  const difference=white.elo-black.elo;
  let changeW;
  if(winner===null)changeW=0;
  else if(difference>=400)changeW=winner==='w'?2:-22;
  else if(difference<=-400)changeW=winner==='w'?22:-2;
  else if(difference>=200)changeW=winner==='w'?6:-18;
  else if(difference<=-200)changeW=winner==='w'?18:-6;
  else changeW=winner==='w'?8:-8;
  const changeB=-changeW;
  white.elo=Math.max(100,white.elo+changeW);
  black.elo=Math.max(100,black.elo+changeB);
  saveDb();
  io.to(game.white).emit('elo-update',{elo:white.elo});
  io.to(game.black).emit('elo-update',{elo:black.elo});
}
function createGame(white,black,timeControl){
  const gameId=token(),ms={bullet:60000,blitz:180000,rapid:600000}[timeControl];
  db.games[gameId]={id:gameId,white,black,moves:[],chat:[],timeControl,remaining:{w:ms,b:ms},turn:'w',lastTick:Date.now(),status:'active'};
  saveDb();return gameId;
}
function auth(req,res,next){
  const session=(req.headers.authorization||'').replace(/^Bearer\s+/,'');
  const name=sessions.get(session)||db.sessions?.[sessionHash(session)]?.name;
  if(!name)return res.status(401).json({error:'Sign in required.'});
  req.user=name;next();
}

app.post('/api/auth/register',(req,res)=>{
  const name=String(req.body.name||'').trim();
  const password=String(req.body.password||'');
  if(name.length<1||name.length>20||!password)return res.status(400).json({error:'Enter a username and password.'});
  if(Object.values(db.users).some(user=>user.name.toLowerCase()===name.toLowerCase()))return res.status(409).json({error:'Username already exists.'});
  const salt=crypto.randomBytes(16).toString('hex');
  db.users[name]={name,salt,passwordHash:hashPassword(password,salt),elo:1200};
  db.friends[name]=[];db.friendRequests[name]=[];db.challenges[name]=[];db.notifications[name]=[];
  const session=token();sessions.set(session,name);
  db.sessions[sessionHash(session)]={name};saveDb();
  res.json({token:session,user:publicUser(name)});
});

app.post('/api/auth/login',(req,res)=>{
  const name=String(req.body.name||'').trim();
  const password=String(req.body.password||'');
  const user=Object.values(db.users).find(item=>item.name.toLowerCase()===name.toLowerCase());
  if(!user||hashPassword(password,user.salt)!==user.passwordHash)return res.status(401).json({error:'Account not found or incorrect password.'});
  const session=token();sessions.set(session,user.name);
  db.sessions[sessionHash(session)]={name:user.name};saveDb();
  res.json({token:session,user:publicUser(user.name)});
});

app.post('/api/auth/logout',auth,(req,res)=>{
  const session=(req.headers.authorization||'').replace(/^Bearer\s+/,'');
  sessions.delete(session);delete db.sessions[sessionHash(session)];saveDb();res.json({ok:true});
});
app.get('/api/me',auth,(req,res)=>res.json({user:publicUser(req.user)}));
app.get('/api/users',auth,(req,res)=>{
  const query=String(req.query.q||'').toLowerCase();
  const users=Object.values(db.users).map(user=>({name:user.name,elo:user.elo||1200})).filter(user=>user.name!==req.user&&user.name.toLowerCase().includes(query));
  res.json({users});
});

app.get('/api/social',auth,(req,res)=>{
  res.json({
    friends:db.friends[req.user]||[],
    friendRequests:(db.friendRequests[req.user]||[]).filter(request=>request.status==='pending'),
    challenges:(db.challenges[req.user]||[]).filter(challenge=>challenge.status==='pending'),
    notifications:db.notifications[req.user]||[]
  });
});

app.post('/api/friends/request',auth,(req,res)=>{
  const to=String(req.body.name||'');
  if(!db.users[to]||to===req.user)return res.status(400).json({error:'Player not found.'});
  db.friendRequests[to]=(db.friendRequests[to]||[]).filter(request=>request.from!==req.user);
  db.friendRequests[to].push({from:req.user,status:'pending',createdAt:Date.now()});
  db.notifications[to]=(db.notifications[to]||[]);db.notifications[to].push({id:token(),type:'friend_request',from:req.user,read:false,createdAt:Date.now()});
  saveDb();io.to(to).emit('notification',{type:'friend_request',from:req.user});res.json({ok:true});
});

app.post('/api/friends/respond',auth,(req,res)=>{
  const from=String(req.body.name||'');
  const accepted=req.body.accepted===true;
  db.friendRequests[req.user]=(db.friendRequests[req.user]||[]).filter(request=>request.from!==from);
  if(accepted){
    db.friends[req.user]=(db.friends[req.user]||[]);db.friends[from]=(db.friends[from]||[]);
    if(!db.friends[req.user].includes(from))db.friends[req.user].push(from);
    if(!db.friends[from].includes(req.user))db.friends[from].push(req.user);
  }
  db.notifications[req.user]=(db.notifications[req.user]||[]).map(item=>item.from===from&&item.type==='friend_request'?{...item,read:true}:item);
  saveDb();res.json({ok:true,friends:db.friends[req.user]||[]});
});

app.post('/api/friends/remove',auth,(req,res)=>{
  const friend=String(req.body.name||'');
  if(!db.users[friend]||friend===req.user)return res.status(400).json({error:'Player not found.'});
  db.friends[req.user]=(db.friends[req.user]||[]).filter(name=>name!==friend);
  db.friends[friend]=(db.friends[friend]||[]).filter(name=>name!==req.user);
  saveDb();res.json({ok:true,friends:db.friends[req.user]||[]});
});

app.post('/api/challenges',auth,(req,res)=>{
  const to=String(req.body.name||'');
  const timeControl=['bullet','blitz','rapid'].includes(req.body.timeControl)?req.body.timeControl:'rapid';
  if(!db.users[to]||to===req.user)return res.status(400).json({error:'Player not found.'});
  const challenge={id:token(),from:req.user,to,timeControl,status:'pending',createdAt:Date.now()};
  db.challenges[to]=(db.challenges[to]||[]).filter(item=>item.status==='pending'||item.from!==req.user);
  db.challenges[to].push(challenge);db.notifications[to]=(db.notifications[to]||[]);
  db.notifications[to].push({id:token(),type:'challenge',from:req.user,challengeId:challenge.id,read:false,createdAt:Date.now()});
  saveDb();io.to(to).emit('notification',{type:'challenge',from:req.user,challengeId:challenge.id});res.json({challenge});
});

app.post('/api/challenges/respond',auth,(req,res)=>{
  const id=String(req.body.id||'');
  const accepted=req.body.accepted===true;
  const acceptorControl=['bullet','blitz','rapid'].includes(req.body.timeControl)?req.body.timeControl:'rapid';
  let challenge;
  for(const name of Object.keys(db.challenges)){challenge=(db.challenges[name]||[]).find(item=>item.id===id);if(challenge)break;}
  if(!challenge||challenge.to!==req.user)return res.status(404).json({error:'Challenge not found.'});
  challenge.status=accepted?'accepted':'declined';
  const gameId=accepted?token():null;
  let timeControl=challenge.timeControl||'rapid';
  if(accepted&&acceptorControl!==challenge.timeControl)timeControl=Math.random()<.5?challenge.timeControl:acceptorControl;
  let color;
  if(accepted){
    const acceptorWhite=Math.random()<.5;
    const white=acceptorWhite?challenge.to:challenge.from;
    const black=acceptorWhite?challenge.from:challenge.to;
    color=challenge.to===white?'w':'b';
    const ms={bullet:60000,blitz:180000,rapid:600000}[timeControl];
    db.games[gameId]={id:gameId,white,black,moves:[],timeControl,remaining:{w:ms,b:ms},turn:'w',lastTick:Date.now(),status:'active'};
  }
  saveDb();
  const fromColor=challenge.from===db.games[gameId]?.white?'w':'b';
  const toColor=challenge.to===db.games[gameId]?.white?'w':'b';
  io.to(challenge.from).emit('challenge-response',{id,accepted,gameId,color:fromColor,timeControl,opponent:challenge.to});
  io.to(challenge.to).emit('challenge-response',{id,accepted,gameId,color:toColor,timeControl,opponent:challenge.from});
  res.json({accepted,gameId,color:color||'w',timeControl,opponent:challenge.from});
});

app.post('/api/matchmaking/find',auth,(req,res)=>{
  const control=['bullet','blitz','rapid'].includes(req.body.timeControl)?req.body.timeControl:'rapid';
  if(matchQueue.has(req.user))return res.json({waiting:true});
  const candidates=[...matchQueue.keys()].filter(name=>name!==req.user);
  if(!candidates.length){matchQueue.set(req.user,{timeControl:control});return res.json({waiting:true});}
  const opponent=candidates[Math.floor(Math.random()*candidates.length)];
  const queued=matchQueue.get(opponent);matchQueue.delete(opponent);
  const timeControl=control===queued.timeControl?control:(Math.random()<.5?control:queued.timeControl);
  const white=Math.random()<.5?req.user:opponent,black=white===req.user?opponent:req.user;
  const gameId=createGame(white,black,timeControl);
  const reqColor=req.user===white?'w':'b',opponentColor=opponent===white?'w':'b';
  io.to(req.user).emit('match-found',{gameId,color:reqColor,timeControl,opponent});
  io.to(opponent).emit('match-found',{gameId,color:opponentColor,timeControl,opponent:req.user});
  res.json({matched:true,gameId,color:reqColor,timeControl,opponent});
});

app.post('/api/matchmaking/cancel',auth,(req,res)=>{matchQueue.delete(req.user);res.json({ok:true});});

app.post('/api/games/resign',auth,(req,res)=>{
  const game=db.games[String(req.body.gameId||'')];
  if(!game||game.status!=='active'||(req.user!==game.white&&req.user!==game.black))return res.status(404).json({error:'Game not found.'});
  game.status='resigned';game.winner=req.user===game.white?'b':'w';
  updateElo(game,game.winner);
  saveDb();io.to(game.white).emit('game-over',{type:'resign',winner:game.winner});io.to(game.black).emit('game-over',{type:'resign',winner:game.winner});res.json({ok:true,winner:game.winner});
});

app.post('/api/games/draw/request',auth,(req,res)=>{
  const game=db.games[String(req.body.gameId||'')];
  if(!game||game.status!=='active'||(req.user!==game.white&&req.user!==game.black))return res.status(404).json({error:'Game not found.'});
  const opponent=req.user===game.white?game.black:game.white;
  io.to(opponent).emit('draw-request',{from:req.user,gameId:game.id});res.json({ok:true});
});

app.post('/api/games/draw/respond',auth,(req,res)=>{
  const game=db.games[String(req.body.gameId||'')];
  if(!game||game.status!=='active'||(req.user!==game.white&&req.user!==game.black))return res.status(404).json({error:'Game not found.'});
  const opponent=req.user===game.white?game.black:game.white;
  if(req.body.accepted===true){game.status='draw';updateElo(game,null);saveDb();io.to(opponent).emit('draw-accepted');io.to(req.user).emit('draw-accepted');res.json({ok:true});}
  else{io.to(opponent).emit('draw-declined');res.json({ok:true});}
});

app.post('/api/notifications/read',auth,(req,res)=>{db.notifications[req.user]=(db.notifications[req.user]||[]).map(item=>({...item,read:true}));saveDb();res.json({ok:true});});

io.use((socket,next)=>{
  const token=socket.handshake.auth.token||'';
  const name=sessions.get(token)||db.sessions?.[sessionHash(token)]?.name;
  if(!name)return next(new Error('Authentication required'));
  socket.user=name;next();
});
io.on('connection',socket=>{
  socket.join(socket.user);
  socket.join('global-chat');
  socket.emit('global:chat-history',db.globalChat||[]);
  socket.on('global:chat',text=>{
    const message=String(text||'').trim().slice(0,180);
    if(!message)return;
    const chat={from:socket.user,text:message,createdAt:Date.now()};
    db.globalChat=db.globalChat||[];db.globalChat.push(chat);if(db.globalChat.length>200)db.globalChat.shift();
    saveDb();io.to('global-chat').emit('global:chat',chat);
  });
  socket.on('game:join',gameId=>{
    const game=db.games[gameId];if(!game)return;
    socket.join(gameId);
    socket.emit('game:timer',{remaining:game.remaining,timeControl:game.timeControl,turn:game.turn});
    socket.emit('game:chat-history',game.chat||[]);
  });
  socket.on('game:chat',(gameId,text)=>{
    const game=db.games[gameId];
    const message=String(text||'').trim().slice(0,180);
    if(!game||!message||(socket.user!==game.white&&socket.user!==game.black))return;
    game.chat=game.chat||[];
    const chat={from:socket.user,text:message,createdAt:Date.now()};
    game.chat.push(chat);if(game.chat.length>100)game.chat.shift();
    saveDb();socket.to(gameId).emit('game:chat',chat);
  });
  socket.on('game:move',(gameId,move)=>{
    const game=db.games[gameId];if(!game||game.status!=='active')return;
    const now=Date.now();
    const moving=game.turn;
    game.remaining[moving]=Math.max(0,game.remaining[moving]-(now-game.lastTick));
    if(game.remaining[moving]<=0){game.status='timeout';game.winner=moving==='w'?'b':'w';updateElo(game,game.winner);io.to(game.white).emit('game-over',{type:'timeout',winner:game.winner});io.to(game.black).emit('game-over',{type:'timeout',winner:game.winner});return;}
    game.moves.push(move);game.turn=moving==='w'?'b':'w';game.lastTick=now;
    socket.to(gameId).emit('game:move',move);
    io.to(gameId).emit('game:timer',{remaining:game.remaining,timeControl:game.timeControl,turn:game.turn});
  });
  socket.on('game:checkmate',(gameId,winner)=>{
    const game=db.games[gameId];
    if(!game||game.status!=='active'||(socket.user!==game.white&&socket.user!==game.black))return;
    if(winner!== 'w'&&winner!== 'b')return;
    game.status='checkmate';game.winner=winner;
    updateElo(game,winner);
    saveDb();
    socket.to(gameId).emit('game-over',{type:'checkmate',winner});
  });
});

setInterval(()=>{
  const now=Date.now();
  for(const game of Object.values(db.games)){
    if(game.status!=='active')continue;
    const remaining={...game.remaining};
    remaining[game.turn]=Math.max(0,remaining[game.turn]-(now-game.lastTick));
    io.to(game.id).emit('game:timer',{remaining,timeControl:game.timeControl,turn:game.turn});
  }
},250);

app.use(express.static(root,{index:'index.html'}));
app.get(/.*/,(_req,res)=>res.sendFile(path.join(root,'index.html')));

const port=process.env.PORT||8765;
server.listen(port,()=>console.log(`Checkmate Arcade listening on http://localhost:${port}`));
