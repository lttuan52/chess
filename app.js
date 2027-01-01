const GLYPHS={
  w:{k:'♔\uFE0E',q:'♕\uFE0E',r:'♖\uFE0E',b:'♗\uFE0E',n:'♘\uFE0E',p:'♙\uFE0E'},
  b:{k:'♚\uFE0E',q:'♛\uFE0E',r:'♜\uFE0E',b:'♝\uFE0E',n:'♞\uFE0E',p:'♟\uFE0E'}
};

const boardEl=document.getElementById('board');
const turnText=document.getElementById('turnText');
const turnDot=document.getElementById('turnDot');
const messageEl=document.getElementById('gameMessage');

let board,turn,selected,legalMoves,history,enPassant,gameOver,mode='local',botSide='b';
let preMove=null;
let soundEnabled=true,audioContext=null,audioUnlocked=false;
let suppressMoveEvent=false;
const reviewMoves=[];
let reviewIndex=-1,reviewPositions=[],reviewFlipped=false,liveBoardSnapshot=null;

const EFFECTS=[
  {id:'classic',name:'Classic Impact',price:0,icon:'✦',preview:'',description:'Clean rings and sparks.'},
  {id:'rainbow',name:'Rainbow Burst',price:40,icon:'🌈',preview:'rainbow',description:'Prismatic capture bursts and rainbow victory glow.'},
  {id:'lightning',name:'Lightning Storm',price:65,icon:'ϟ',preview:'lightning',description:'Electric arcs and a thunderous win flash.'},
  {id:'fire',name:'Inferno',price:55,icon:'🔥',preview:'fire',description:'Blazing embers and molten victory effects.'},
  {id:'cosmic',name:'Cosmic Nova',price:80,icon:'✦',preview:'cosmic',description:'Starlight explosions and an astral checkmate.'},
  {id:'ice',name:'Frost Pulse',price:50,icon:'❄',preview:'ice',description:'Crystalline shards and an icy crown.'},
  {id:'nature',name:'Wild Growth',price:45,icon:'🌿',preview:'nature',description:'Leaves, vines, and emerald victory aura.'}
];
const workshopState=JSON.parse(localStorage.getItem('effects-workshop')||'{"balance":120,"owned":["classic"],"equipped":"classic"}');
const SKIN_PACKS=[
  {id:'classic',name:'Classic Table',price:0,piece:'♞',pieceColor:'#263746',light:'#eddfc3',dark:'#7891a8',description:'Original arcade board and pieces.'},
  {id:'fire',name:'Inferno Crown',price:90,piece:'♜',pieceColor:'#ffb23f',light:'#ffe7bb',dark:'#bd3b24',description:'Ember-red board and molten-gold pieces.'},
  {id:'rainbow',name:'Prism Parade',price:120,piece:'♛',pieceColor:'#b5ffeb',light:'#ffe9a8',dark:'#55c6f2',description:'Candy-bright board and prismatic pieces.'},
  {id:'nova',name:'Nova Legion',price:150,piece:'♚',pieceColor:'#c7b9ff',light:'#dcd7ff',dark:'#3e3172',description:'Deep-space board and luminous violet pieces.'},
  {id:'ice',name:'Frostbourne',price:110,piece:'♝',pieceColor:'#dff8ff',light:'#dff8ff',dark:'#548daa',description:'Crystal-blue board and frozen-glass pieces.'},
  {id:'nature',name:'Verdant Wilds',price:100,piece:'♟',pieceColor:'#b6e88a',light:'#d8efca',dark:'#39734f',description:'Forest board and enchanted leaf pieces.'},
  {id:'gold',name:'Golden Dynasty',price:175,piece:'♕',pieceColor:'#ffe69a',light:'#f7e5ad',dark:'#8b672d',description:'Royal gold board and dynasty pieces.'}
];
const skinState=JSON.parse(localStorage.getItem('skins-workshop')||'{"owned":["classic"],"equipped":"classic"}');
function saveWorkshop(){localStorage.setItem('effects-workshop',JSON.stringify(workshopState));}
function saveSkins(){localStorage.setItem('skins-workshop',JSON.stringify(skinState));}
function updateChessPoints(){
  const hud=document.getElementById('chessPointsHud');
  const shop=document.getElementById('chessPointsShop');
  if(hud)hud.textContent=workshopState.balance;
  if(shop)shop.textContent=workshopState.balance;
  const skinsPoints=document.getElementById('skinsChessPoints');
  if(skinsPoints)skinsPoints.textContent=workshopState.balance;
}

function workshopEffectEffect(){ 
  const square=document.querySelector('.square.capture-flash');
  if(!square)return;
  square.classList.add(`effect-${workshopState.equipped}`);
  setTimeout(()=>square.classList.remove(`effect-${workshopState.equipped}`),900);
}

function ensureFxCanvas(){
  let canvas=document.querySelector('.board-wrap .fx-canvas');
  if(!canvas){
    canvas=document.createElement('canvas');
    canvas.className='fx-canvas';
    document.querySelector('.board-wrap')?.appendChild(canvas);
  }
  const wrap=document.querySelector('.board-wrap');
  const dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(wrap.clientWidth*dpr);
  canvas.height=Math.round(wrap.clientHeight*dpr);
  canvas.style.width=`${wrap.clientWidth}px`;
  canvas.style.height=`${wrap.clientHeight}px`;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return canvas;
}

function launchPremiumEffect(originX,originY,theme,mode='capture'){
  const canvas=ensureFxCanvas(),ctx=canvas.getContext('2d');
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const width=canvas.width/dpr,height=canvas.height/dpr;
  const palettes={
    rainbow:['#ff3b30','#ffcc00','#34c759','#32ade6','#af52de','#ff2d55'],
    lightning:['#ffffff','#78d7ff','#fff56a','#5577ff'],
    fire:['#fff1a8','#ffb000','#ff4d00','#b81717'],
    cosmic:['#ffffff','#b9a7ff','#6d50ff','#31d8ff'],
    ice:['#ffffff','#bff3ff','#72d6ff','#aaa4ff'],
    nature:['#efffd1','#91dc6a','#31a96b','#16705b'],
    classic:['#ffffff','#ffd166','#ff6b35']
  };
  const colors=palettes[theme]||palettes.classic;
  const count=mode==='win'?320:theme==='classic'?72:150;
  const particles=[];
  for(let i=0;i<count;i++){
    const angle=Math.random()*Math.PI*2;
    const speed=(mode==='win'?3+Math.random()*11:2+Math.random()*8)*(theme==='lightning'?1.45:1);
    particles.push({
      x:mode==='win'?Math.random()*width:originX,
      y:mode==='win'?height*.82:originY,
      vx:Math.cos(angle)*speed,
      vy:Math.sin(angle)*speed-(mode==='win'?5.5:1.2),
      life:1,size:3+Math.random()*7,color:colors[i%colors.length],spin:Math.random()*Math.PI,
      drift:(Math.random()-.5)*.08
    });
  }
  let frame=0;
  function animate(){
    ctx.clearRect(0,0,width,height);
    ctx.save();ctx.globalCompositeOperation='lighter';
    const ringProgress=Math.min(frame/55,1);
    const ringRadius=(mode==='win'?70:34)+ringProgress*(mode==='win'?150:55);
    ctx.globalAlpha=(1-ringProgress)*.55;
    ctx.strokeStyle=colors[frame%colors.length];ctx.lineWidth=theme==='classic'?3:5;ctx.shadowBlur=22;ctx.shadowColor=colors[frame%colors.length];
    ctx.beginPath();ctx.arc(originX,originY,ringRadius,0,Math.PI*2);ctx.stroke();
    ctx.restore();
    if(theme==='lightning'&&frame%7===0){
      ctx.save();ctx.globalCompositeOperation='lighter';ctx.strokeStyle='#a8e8ff';ctx.shadowBlur=24;ctx.shadowColor='#fff';ctx.lineWidth=3;
      for(let b=0;b<6;b++){
        ctx.beginPath();
        let x=originX+(Math.random()-.5)*70,y=originY;
        ctx.moveTo(x,y);
        for(let sy=0;sy<8;sy++){x+=(Math.random()-.5)*85;y+=height/9;ctx.lineTo(x,Math.min(y,height));}
        ctx.stroke();
      }
      ctx.restore();
    }
    particles.forEach(p=>{
      p.x+=p.vx;p.y+=p.vy;p.vy+=theme==='fire'?-0.035:.065;p.vx+=p.drift;p.vx*=.988;p.life-=theme==='fire'?0.008:.006;p.spin+=.16;
      ctx.save();ctx.globalAlpha=Math.max(p.life,0);ctx.translate(p.x,p.y);ctx.rotate(p.spin);
      ctx.fillStyle=p.color;ctx.shadowBlur=theme==='classic'?12:24;ctx.shadowColor=p.color;
      if(theme==='rainbow'){ctx.beginPath();ctx.arc(0,0,p.size*1.15,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.globalAlpha*=.45;ctx.stroke();}
      else if(theme==='cosmic'){ctx.beginPath();ctx.moveTo(0,-p.size*2);ctx.lineTo(p.size*.55,-p.size*.2);ctx.lineTo(p.size*2,0);ctx.lineTo(p.size*.55,p.size*.2);ctx.lineTo(0,p.size*2);ctx.lineTo(-p.size*.55,p.size*.2);ctx.lineTo(-p.size*2,0);ctx.lineTo(-p.size*.55,-p.size*.2);ctx.closePath();ctx.fill();}
      else if(theme==='nature'){ctx.rotate(Math.PI/4);ctx.fillRect(-p.size*.45,-p.size*1.4,p.size*.9,p.size*2.8);ctx.restore();ctx.save();}
      else if(theme==='ice'){ctx.beginPath();ctx.moveTo(0,-p.size*2.2);ctx.lineTo(p.size*.8,p.size*.8);ctx.lineTo(0,p.size*1.8);ctx.lineTo(-p.size*.8,p.size*.8);ctx.closePath();ctx.fill();}
      else{ctx.beginPath();ctx.moveTo(0,-p.size*2.6);ctx.lineTo(p.size*1.25,p.size*1.1);ctx.lineTo(-p.size*1.25,p.size*1.1);ctx.closePath();ctx.fill();}
      ctx.restore();
    });
    frame++;
    if(frame<190&&particles.some(p=>p.life>0))requestAnimationFrame(animate);else ctx.clearRect(0,0,width,height);
  }
  requestAnimationFrame(animate);
}

function ensureAudio(){
  if(!audioContext){
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return null;
    audioContext=new AudioContextClass();
  }
  if(audioContext.state==='suspended')audioContext.resume();
  return audioContext;
}
function unlockAudio(){
  const ctx=ensureAudio();
  if(ctx&&ctx.state==='running')audioUnlocked=true;
}
function tone(frequency,duration,type='sine',volume=.08,delay=0){
  if(!soundEnabled)return;
  const ctx=ensureAudio();
  if(!ctx)return;
  const start=ctx.currentTime+delay;
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(frequency,start);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(volume,start+.008);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain).connect(ctx.destination);osc.start(start);osc.stop(start+duration+.03);
}
function playMoveSound(capture=false,castle=false){
  if(capture){tone(110,.16,'triangle',.16);tone(55,.22,'sine',.12,.05);}
  else if(castle){tone(190,.12,'triangle',.11);tone(285,.16,'triangle',.09,.08);}
  else{tone(170,.11,'triangle',.08);tone(230,.08,'sine',.055,.035);}
}
function playCheckSound(){tone(330,.16,'square',.055);tone(440,.22,'square',.045,.1);}
let checkFlashShown=false;
function showCheckFlash(){
  if(checkFlashShown)return;
  checkFlashShown=true;
  const overlay=document.createElement('div');
  overlay.className='check-flash';
  overlay.innerHTML='<div class="check-slash"></div><div class="check-word" data-text="CHECK!">CHECK!</div><div class="check-sub">KING UNDER ATTACK</div>';
  document.body.appendChild(overlay);
  playCheckSound();
  setTimeout(()=>overlay.classList.add('show'),10);
  setTimeout(()=>overlay.classList.add('out'),1050);
  setTimeout(()=>{overlay.remove();checkFlashShown=false;},1450);
}
function showCheckmateFlash(winner){
  const overlay=document.createElement('div');
  overlay.className='checkmate-flash';
  overlay.innerHTML=`
    <div class="checkmate-speed speed-a"></div><div class="checkmate-speed speed-b"></div>
    <div class="checkmate-rays"></div>
    <div class="checkmate-crown">♛</div>
    <div class="checkmate-word" data-text="CHECKMATE">CHECKMATE</div>
    <div class="checkmate-sub">${winner==='w'?'WHITE':'BLACK'} DOMINATES</div>`;
  document.body.appendChild(overlay);
  playWinSound();
  requestAnimationFrame(()=>overlay.classList.add('show'));
  setTimeout(()=>overlay.classList.add('finale'),900);
  setTimeout(()=>overlay.classList.add('out'),2500);
  setTimeout(()=>overlay.remove(),2900);
}
function showBrilliantCinematic(move){
  const overlay=document.createElement('div');
  overlay.className='brilliant-cinematic';
  overlay.innerHTML='<div class="board-shatter"></div><div class="brilliant-face">😲</div><div class="brilliant-word">BRILLIANT!!</div>';
  const positions=[['12%','24%','♟'],['78%','18%','♞'],['15%','68%','♜'],['82%','70%','♛']];
  positions.forEach(([left,top,piece])=>{
    const el=document.createElement('div');el.className='scared-piece';el.textContent=piece;el.style.left=left;el.style.top=top;overlay.appendChild(el);
  });
  document.body.appendChild(overlay);
  requestAnimationFrame(()=>{overlay.classList.add('show');playWinSound();});
  setTimeout(()=>{
    overlay.classList.add('shatter');
    shatterBoardFromBrilliant(move);
  },900);
  setTimeout(()=>{
    overlay.classList.remove('shatter');
    document.querySelector('.board-wrap')?.classList.remove('brilliant-board-scared');
  },1900);
  setTimeout(()=>overlay.classList.add('out'),2100);
  setTimeout(()=>overlay.remove(),2500);
}
function shatterBoardFromBrilliant(move){
  const wrap=document.querySelector('.board-wrap');
  if(!wrap)return;
  wrap.classList.add('brilliant-board-scared');
  createBoardCracks(move);
  const pieces=[...wrap.querySelectorAll('.piece')];
  const brilliantSquare=move?.tr!==undefined
    ?wrap.querySelector(`[data-r="${move.tr}"][data-c="${move.tc}"]`)
    :document.querySelector('.square.selected')||pieces[0]?.closest('.square');
  const center=brilliantSquare?.getBoundingClientRect();
  pieces.forEach(piece=>{
    if(!center)return;
    const rect=piece.getBoundingRect?.()||piece.getBoundingClientRect();
    const dx=rect.left+rect.width/2-(center.left+center.width/2);
    const dy=rect.top+rect.height/2-(center.top+center.height/2);
    const distance=Math.hypot(dx,dy)||1;
    piece.style.setProperty('--fear-x',`${dx/distance*70}px`);
    piece.style.setProperty('--fear-y',`${dy/distance*70}px`);
  });
}
function createBoardCracks(move){
  const wrap=document.querySelector('.board-wrap');
  if(!wrap)return;
  wrap.querySelector('.board-cracks')?.remove();
  const rect=wrap.getBoundingClientRect();
  const target=move?.tr!==undefined
    ?wrap.querySelector(`[data-r="${move.tr}"][data-c="${move.tc}"]`)
    :wrap.querySelector('.square.selected');
  const targetRect=target?.getBoundingClientRect();
  const cx=targetRect?(targetRect.left-rect.left+targetRect.width/2):rect.width/2;
  const cy=targetRect?(targetRect.top-rect.top+targetRect.height/2):rect.height/2;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.classList.add('board-cracks');
  svg.setAttribute('viewBox',`0 0 ${rect.width} ${rect.height}`);
  svg.innerHTML=`<defs><filter id="crackGlow"><feGaussianBlur stdDeviation="2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  for(let i=0;i<18;i++){
    const angle=(Math.PI*2*i/18)+(Math.random()-.5)*.22;
    const length=Math.max(rect.width,rect.height)*(.42+Math.random()*0.18);
    let x=cx,y=cy,points=`${cx.toFixed(1)},${cy.toFixed(1)} `;
    for(let j=1;j<=5;j++){
      const d=length*j/5;
      x=cx+Math.cos(angle)*d+(Math.random()-.5)*18;
      y=cy+Math.sin(angle)*d+(Math.random()-.5)*18;
      points+=`${x.toFixed(1)},${y.toFixed(1)} `;
      if(j===2||j===4&&Math.random()<.7){
        const branchAngle=angle+(Math.random()<.5?-1:1)*(0.35+Math.random()*0.35);
        const bx=cx+Math.cos(angle)*d,by=cy+Math.sin(angle)*d;
        const bLen=length*(.12+Math.random()*0.12);
        const branch=document.createElementNS('http://www.w3.org/2000/svg','polyline');
        branch.setAttribute('points',`${bx},${by} ${bx+Math.cos(branchAngle)*bLen*.55},${by+Math.sin(branchAngle)*bLen*.55} ${bx+Math.cos(branchAngle)*bLen},${by+Math.sin(branchAngle)*bLen}`);
        branch.setAttribute('class','crack-branch');
        svg.appendChild(branch);
      }
    }
    const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    line.setAttribute('points',points.trim());
    line.setAttribute('class','crack-main');
    line.style.animationDelay=`${i*12}ms`;
    svg.appendChild(line);
  }
  const core=document.createElementNS('http://www.w3.org/2000/svg','circle');
  core.setAttribute('cx',cx);core.setAttribute('cy',cy);core.setAttribute('r','8');
  core.setAttribute('class','crack-core');
  svg.appendChild(core);
  wrap.appendChild(svg);
  setTimeout(()=>svg.classList.add('fade'),1750);
  setTimeout(()=>svg.remove(),2350);
}
function showBlunderCinematic(){
  const overlay=document.createElement('div');
  overlay.className='blunder-cinematic';
  overlay.innerHTML='<div class="blunder-word">BLUNDER</div>';
  [['12%','26%','♟','😂'],['78%','22%','♞','🤣'],['18%','72%','♜','😆'],['80%','68%','♛','😂'],['48%','84%','♝','🤭']].forEach(([left,top,piece,face])=>{
    const el=document.createElement('div');el.className='mocking-piece';el.innerHTML=`${piece}<small>${face}</small>`;el.style.left=left;el.style.top=top;overlay.appendChild(el);
  });
  document.body.appendChild(overlay);
  requestAnimationFrame(()=>overlay.classList.add('show'));
  setTimeout(()=>overlay.classList.add('out'),1800);
  setTimeout(()=>overlay.remove(),2200);
}
function playWinSound(){
  [392,494,587,784].forEach((f,i)=>tone(f,.38,i<2?'triangle':'sine',.12,i*.12));
}

function makeBoard(){
  const b=Array.from({length:8},()=>Array(8).fill(null));
  const back=['r','n','b','q','k','b','n','r'];
  let id=1;
  for(let c=0;c<8;c++){
    b[0][c]={type:'b',piece:back[c],id:id++,moved:false};
    b[1][c]={type:'b',piece:'p',id:id++,moved:false};
    b[6][c]={type:'w',piece:'p',id:id++,moved:false};
    b[7][c]={type:'w',piece:back[c],id:id++,moved:false};
  }
  return b;
}
const clone=b=>b.map(row=>row.map(p=>p?{...p}:null));
const inBounds=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const enemy=t=>t==='w'?'b':'w';

function reset(){
  board=makeBoard(); turn='w'; selected=null; legalMoves=[]; preMove=null; history=[]; enPassant=null; gameOver=false;
  reviewMoves.length=0;
  reviewPositions=[];
  reviewIndex=-1;
  botWinRewarded=false;
  document.getElementById('moves').innerHTML='';
  document.getElementById('winOverlay').classList.remove('show');
  render(true);
  updateStatus();
  updateChessPoints();
  applySkin();
  reviewPositions=[clone(board)];
  liveBoardSnapshot=clone(board);
}

function applySkin(){
  const wrap=document.querySelector('.board-wrap');
  if(!wrap)return;
  wrap.classList.remove(...SKIN_PACKS.map(p=>`skin-${p.id}`));
  wrap.classList.add(`skin-${skinState.equipped}`);
}

function render(initial=false){
  boardEl.innerHTML='';
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const square=document.createElement('div');
    square.className=`square ${(r+c)%2?'dark':'light'}`;
    square.dataset.r=r; square.dataset.c=c;
    square.onclick=onSquare;
    const p=board[r][c];
    if(p){
      const piece=document.createElement('div');
      piece.className=`piece ${p.type==='w'?'white':'black'}`;
      piece.textContent=GLYPHS[p.type][p.piece];
      piece.dataset.id=p.id;
      square.appendChild(piece);
    }
    boardEl.appendChild(square);
  }
  highlight();
}

function onSquare(e){
  if(gameOver)return;
  const square=e.currentTarget,r=+square.dataset.r,c=+square.dataset.c,p=board[r][c];
  const premovePhase=(mode==='bot'&&turn===botSide)||(mode==='online'&&turn!==window.onlineColor);
  if(mode==='bot'&&!premovePhase&&turn===botSide)return;
  if(mode==='bot'&&premovePhase){
    if(p&&p.type!==(botSide==='b'?'w':'b'))return;
  }
  if(mode==='online'&&premovePhase&&p&&p.type!==window.onlineColor)return;
  if(selected){
    const move=legalMoves.find(m=>m.r===r&&m.c===c);
    if(move){
      if(premovePhase){
        preMove={fr:selected.r,fc:selected.c,tr:r,tc:c,move,side:(mode==='bot'?(botSide==='b'?'w':'b'):window.onlineColor)};
        selected=null;legalMoves=[];highlight();messageEl.textContent='Premove set';
      }else makeMove(selected.r,selected.c,r,c,move);
      return;
    }
  }
  const selectableType=premovePhase?(mode==='bot'?(botSide==='b'?'w':'b'):window.onlineColor):turn;
  if(p&&p.type===selectableType){
    selected={r,c};legalMoves=pseudoMoves(r,c).filter(m=>isLegal(r,c,m));
    highlight();messageEl.textContent='Choose a destination';
  }else{selected=null;legalMoves=[];highlight();}
}

function highlight(){
  document.querySelectorAll('.square').forEach(s=>s.className=`square ${( +s.dataset.r + +s.dataset.c)%2?'dark':'light'}`);
  if(selected) boardEl.querySelector(`[data-r="${selected.r}"][data-c="${selected.c}"]`)?.classList.add('selected');
  legalMoves.forEach(m=>{
    const s=boardEl.querySelector(`[data-r="${m.r}"][data-c="${m.c}"]`);
    s?.classList.add('legal');
    if(board[m.r][m.c]||m.enPassant)s?.classList.add('capture');
  });
}

function openPromotion(type,callback){
  const modal=document.getElementById('promotionModal');
  const choices=document.getElementById('promotionChoices');
  choices.innerHTML='';
  ['q','r','b','n'].forEach(piece=>{
    const button=document.createElement('button');
    button.type='button';button.className='promotion-choice';
    button.textContent=GLYPHS[type][piece];
    button.onclick=()=>{
      modal.classList.remove('show');modal.setAttribute('aria-hidden','true');
      callback(piece);
    };
    choices.appendChild(button);
  });
  modal.classList.add('show');modal.setAttribute('aria-hidden','false');
}

function makeMove(fr,fc,tr,tc,move,promotion=null){
  const moving=board[fr][fc];
  if(moving?.piece==='p'&&(tr===0||tr===7)&&!promotion){
    openPromotion(moving.type,piece=>makeMove(fr,fc,tr,tc,move,piece));
    return;
  }
  const captured=move.enPassant?board[fr][tc]:board[tr][tc];
  const sourceSquare=boardEl.querySelector(`[data-r="${fr}"][data-c="${fc}"]`);
  const sourceRect=sourceSquare?.getBoundingClientRect();
  const targetSquare=boardEl.querySelector(`[data-r="${tr}"][data-c="${tc}"]`);
  const targetRect=targetSquare?.getBoundingClientRect();
  history.push({board:clone(board),turn,enPassant,moveNumber:history.length});

  board[tr][tc]=moving;board[fr][fc]=null;moving.moved=true;
  if(move.enPassant)board[fr][tc]=null;
  if(move.castle){
    board[move.castle.tr][move.castle.tc]=board[move.castle.fr][move.castle.fc];
    board[move.castle.fr][move.castle.fc]=null;
    board[move.castle.tr][move.castle.tc].moved=true;
  }
  enPassant=null;
  if(moving.piece==='p'&&Math.abs(tr-fr)==2)enPassant={r:(tr+fr)/2,c:fc,pawnRow:tr};
  if(promotion)moving.piece=promotion;
  reviewPositions.push(clone(board));
  liveBoardSnapshot=clone(board);

  if(captured){
    const capturedEl=(move.enPassant
      ?boardEl.querySelector(`[data-r="${fr}"][data-c="${tc}"] .piece`)
      :targetSquare?.querySelector('.piece'));
    capturedEl?.classList.add('captured');
    captureEffect(move.enPassant?fr:tr,move.enPassant?tc:tc);
  }
  playMoveSound(Boolean(captured),Boolean(move.castle));
  if(!suppressMoveEvent&&mode==='online'){
    window.dispatchEvent(new CustomEvent('chess-local-move',{detail:{fr,fc,tr,tc,move,promotion}}));
  }
  selected=null;legalMoves=[];
  setTimeout(()=>{
    render();
    const destination=boardEl.querySelector(`[data-r="${tr}"][data-c="${tc}"] .piece`);
    if(destination&&sourceRect&&targetRect){
      const dx=sourceRect.left-targetRect.left,dy=sourceRect.top-targetRect.top;
      destination.animate([{transform:`translate(${dx}px,${dy}px)`,zIndex:'20'},{transform:'translate(0,0)',zIndex:'20'}],{duration:330,easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    turn=enemy(turn);
    addHistory(fr,fc,tr,tc,moving,captured);
    updateStatus();
    if(mode==='online')applyOnlineFlip();
    if(mode==='bot'&&turn===botSide)setTimeout(botMove,550);
    else if(preMove&&turn===preMove.side){
      const pending=preMove;preMove=null;
      setTimeout(()=>makeMove(pending.fr,pending.fc,pending.tr,pending.tc,pending.move),80);
    }
  },captured?180:0);
}

function pseudoMoves(r,c){
  const p=board[r][c];if(!p)return[];
  const moves=[];
  const add=(rr,cc,extra={})=>{
    if(!inBounds(rr,cc))return false;
    const q=board[rr][cc];
    if(!q){moves.push({r:rr,c:cc,...extra});return true;}
    if(q.type!==p.type)moves.push({r:rr,c:cc,...extra});
    return false;
  };
  if(p.piece==='p'){
    const d=p.type==='w'?-1:1,start=p.type==='w'?6:1;
    if(inBounds(r+d,c)&&!board[r+d][c]){
      add(r+d,c);
      if(r===start&&!board[r+2*d][c])add(r+2*d,c);
    }
    for(const dc of [-1,1]){
      const rr=r+d,cc=c+dc;
      if(inBounds(rr,cc)&&board[rr][cc]&&board[rr][cc].type!==p.type)add(rr,cc);
      if(enPassant&&enPassant.r===rr&&enPassant.c===cc&&
        board[enPassant.pawnRow]?.[cc]?.piece==='p'&&board[enPassant.pawnRow]?.[cc]?.type!==p.type)
        add(rr,cc,{enPassant:true});
    }
  }else if(p.piece==='n'){
    [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]].forEach(([dr,dc])=>add(r+dr,c+dc));
  }else if(p.piece==='k'){
    for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)add(r+dr,c+dc);
    if(!p.moved&&!inCheck(board,p.type)){
      for(const side of [-1,1]){
        const rookCol=side===-1?0:7;
        const rook=board[r]?.[rookCol];
        if(rook?.type!==p.type||rook.piece!=='r'||rook.moved)continue;
        const step=side;
        let empty=true;
        for(let c2=c+step;c2!==rookCol;c2+=step){if(board[r][c2]){empty=false;break;}}
        if(!empty)continue;
        const opposing=enemy(p.type);
        if(attacked(board,r,c+step,opposing)||attacked(board,r,c+2*step,opposing))continue;
        moves.push({r,c:c+2*step,castle:{fr:r,fc:rookCol,tr:r,tc:c+step}});
      }
    }
  }else if('brq'.includes(p.piece)){
    const dirs=[];
    if(p.piece==='r'||p.piece==='q')dirs.push([1,0],[-1,0],[0,1],[0,-1]);
    if(p.piece==='b'||p.piece==='q')dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);
    dirs.forEach(([dr,dc])=>{for(let k=1;k<8;k++){const rr=r+dr*k,cc=c+dc*k;if(!inBounds(rr,cc)||!add(rr,cc))break;if(board[rr]?.[cc])break;}});
  }
  return moves;
}

function findKing(b,t){for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(b[r][c]?.type===t&&b[r][c].piece==='k')return[r,c];}

function attacked(b,r,c,t){
  for(let rr=0;rr<8;rr++)for(let cc=0;cc<8;cc++){
    const p=b[rr][cc];if(!p||p.type!==t)continue;
    if(p.piece==='p'){const d=t==='w'?-1:1;if(rr+d===r&&Math.abs(cc-c)===1)return true;}
    if(p.piece==='n'&&[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]].some(([dr,dc])=>rr+dr===r&&cc+dc===c))return true;
    if(p.piece==='k'&&Math.max(Math.abs(rr-r),Math.abs(cc-c))===1)return true;
    if('brq'.includes(p.piece)){
      const dr=r-rr,dc=c-cc,diag=Math.abs(dr)===Math.abs(dc),straight=dr===0||dc===0;
      if(!((p.piece==='b'&&diag)||(p.piece==='r'&&straight)||(p.piece==='q'&&(diag||straight))))continue;
      let sr=Math.sign(dr),sc=Math.sign(dc),clear=true;
      for(let x=rr+sr,y=cc+sc;x!==r||y!==c;x+=sr,y+=sc){if(!inBounds(x,y)||b[x][y]){clear=false;break;}}
      if(clear)return true;
    }
  }
  return false;
}

function inCheck(b,t){const k=findKing(b,t);return k?attacked(b,k[0],k[1],enemy(t)):false;}

function isLegal(fr,fc,m){
  const p=board[fr][fc],b=clone(board);
  b[m.r][m.c]=b[fr][fc];b[fr][fc]=null;
  if(m.enPassant)b[fr][m.c]=null;
  if(m.castle){
    b[m.castle.tr][m.castle.tc]=b[m.castle.fr][m.castle.fc];
    b[m.castle.fr][m.castle.fc]=null;
  }
  return !inCheck(b,p.type);
}

function captureEffect(r,c){
  const square=boardEl.querySelector(`[data-r="${r}"][data-c="${c}"]`);
  square?.classList.add('capture-flash');
  square?.classList.add(`effect-${workshopState.equipped}`);
  workshopEffectEffect();
  setTimeout(()=>square?.classList.remove(`effect-${workshopState.equipped}`),900);
  setTimeout(()=>square?.classList.remove('capture-flash'),650);
  document.querySelector('.board-wrap')?.classList.add('board-impact');
  setTimeout(()=>document.querySelector('.board-wrap')?.classList.remove('board-impact'),420);
  const rect=square?.getBoundingClientRect(),wrap=document.querySelector('.board-wrap')?.getBoundingClientRect();
  if(rect&&wrap)launchPremiumEffect(rect.left-wrap.left+rect.width/2,rect.top-wrap.top+rect.height/2,workshopState.equipped,'capture');
  for(let i=0;i<22;i++){
    const spark=document.createElement('i');
    spark.className='capture-spark';
    const rect=square?.getBoundingClientRect();
    const wrap=document.querySelector('.board-wrap')?.getBoundingClientRect();
    if(rect&&wrap){
      spark.style.left=`${rect.left-wrap.left+rect.width/2}px`;
      spark.style.top=`${rect.top-wrap.top+rect.height/2}px`;
      spark.style.setProperty('--x',`${(Math.random()-.5)*170}px`);
      spark.style.setProperty('--y',`${(Math.random()-.5)*170}px`);
      spark.style.setProperty('--spark-scale',`${.5+Math.random()*1.4}`);
      document.querySelector('.board-wrap')?.appendChild(spark);
      setTimeout(()=>spark.remove(),800);
    }
  }
}

function allMoves(t){
  const out=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]?.type===t)
    pseudoMoves(r,c).filter(m=>isLegal(r,c,m)).forEach(m=>out.push({fr:r,fc:c,...m}));
  return out;
}

function positionKey(position,sideToMove,enPassantPosition=null){
  const rows=[];
  for(let r=0;r<8;r++){
    let empty=0,row='';
    for(let c=0;c<8;c++){
      const piece=position[r][c];
      if(!piece){empty++;continue;}
      if(empty){row+=empty;empty=0;}
      row+=(piece.type==='w'?piece.piece.toUpperCase():piece.piece);
    }
    if(empty)row+=empty;
    rows.push(row);
  }
  let rights='';
  const whiteKing=position[7][4],blackKing=position[0][4];
  if(whiteKing?.type==='w'&&whiteKing.piece==='k'&&!whiteKing.moved){
    const rook=position[7][7];
    if(rook?.type==='w'&&rook.piece==='r'&&!rook.moved)rights+='K';
    const queenRook=position[7][0];
    if(queenRook?.type==='w'&&queenRook.piece==='r'&&!queenRook.moved)rights+='Q';
  }
  if(blackKing?.type==='b'&&blackKing.piece==='k'&&!blackKing.moved){
    const rook=position[0][7];
    if(rook?.type==='b'&&rook.piece==='r'&&!rook.moved)rights+='k';
    const queenRook=position[0][0];
    if(queenRook?.type==='b'&&queenRook.piece==='r'&&!queenRook.moved)rights+='q';
  }
  const ep=enPassantPosition?`${String.fromCharCode(97+enPassantPosition.c)}${enPassantPosition.pawnRow===3?6:3}`:'-';
  return `${rows.join('/')} ${sideToMove} ${rights||'-'} ${ep}`;
}

function isThreefoldRepetition(){
  const counts=new Map();
  counts.set(positionKey(makeBoard(),'w'),1);
  for(let i=1;i<history.length;i++){
    const snapshot=history[i];
    const key=positionKey(snapshot.board,snapshot.turn,snapshot.enPassant);
    counts.set(key,(counts.get(key)||0)+1);
  }
  const finalKey=positionKey(board,turn,enPassant);
  counts.set(finalKey,(counts.get(finalKey)||0)+1);
  return (counts.get(finalKey)||0)>=3;
}

function updateStatus(){
  const moves=allMoves(turn),check=inCheck(board,turn);
  if(!moves.length){
    gameOver=true;
    const winner=check?enemy(turn):null;
    messageEl.textContent=winner?'Checkmate':'Stalemate';
    if(winner){
      if(mode==='bot'&&winner&&winner!==botSide){
        awardBotWin();
      }
      document.getElementById('winnerText').textContent=`${winner==='w'?'White':'Black'} wins`;
      document.getElementById('winOverlay').classList.add('show');
      document.querySelector('.board-wrap')?.classList.add('winner-flash');
      document.querySelector('.board-wrap')?.classList.add(`winner-effect-${workshopState.equipped}`);
      const wrap=document.querySelector('.board-wrap')?.getBoundingClientRect();
      if(wrap)launchPremiumEffect(wrap.width/2,wrap.height*.72,workshopState.equipped,'win');
      showCheckmateFlash(winner);
      if(mode==='online')window.dispatchEvent(new CustomEvent('chess-local-game-over',{detail:{winner}}));
      setTimeout(()=>document.querySelector('.board-wrap')?.classList.remove(`winner-effect-${workshopState.equipped}`),2200);
      setTimeout(()=>document.querySelector('.board-wrap')?.classList.remove('winner-flash'),1800);
    }
  }else if(isThreefoldRepetition()){
    gameOver=true;
    messageEl.textContent='Draw by repetition';
    document.getElementById('winnerText').textContent='Draw by repetition';
    document.getElementById('winOverlay').classList.add('show');
  }else{
    messageEl.textContent=check?'Check':'Choose a piece';
    if(check){showCheckFlash();}
    else checkFlashShown=false;
  }
  turnText.textContent=`${turn==='w'?'White':'Black'} to move${check?' — check':''}`;
  turnDot.className=turn==='b'?'black':'';
  document.getElementById('whiteState').textContent=mode==='bot'&&turn==='w'?'Human':(turn==='w'?(check?'In check':'Your move'):'Waiting');
  document.getElementById('blackState').textContent=mode==='bot'&&botSide==='b'?(turn==='b'?'Bot thinking':'Bot'):(turn==='b'?(check?'In check':'Your move'):'Waiting');
}

const BOT_WIN_POINTS={beginner:10,easy:20,medium:35,hard:50,expert:75,master:100};
let botWinRewarded=false;
function awardBotWin(){
  if(botWinRewarded)return;
  botWinRewarded=true;
  const difficulty=document.getElementById('difficulty')?.value||'medium';
  const points=BOT_WIN_POINTS[difficulty]||35;
  workshopState.balance+=points;
  saveWorkshop();updateChessPoints();
  messageEl.textContent=`Bot defeated! +${points} Chess Points`;
  const notice=document.createElement('div');
  notice.className='points-award';
  notice.textContent=`+${points} Chess Points`;
  document.querySelector('.game-panel')?.appendChild(notice);
  setTimeout(()=>notice.remove(),1800);
}

function addHistory(fr,fc,tr,tc,p,captured){
  const files='abcdefgh',notation=`${p.piece==='p'?'':p.piece.toUpperCase()}${captured?'x':''}${files[tc]}${8-tr}`;
  reviewMoves.push({notation,fr,fc,tr,tc,captured:!!captured,piece:p.piece,rating:rateMove(fr,fc,tr,tc,p,captured)});
  const movesEl=document.getElementById('moves'),move=document.createElement('div');
  move.className='move';move.textContent=notation;
  if(history.length%2===1){
    const num=document.createElement('div');num.className='num';num.textContent=`${Math.floor(history.length/2)+1}.`;
    movesEl.append(num,move);
  }else movesEl.append(move);
  movesEl.scrollTop=movesEl.scrollHeight;
}

function snapshotPosition(){
  reviewPositions.push(clone(board));
}

const REVIEW_VALUES={p:100,n:320,b:330,r:500,q:900,k:20000};
function materialScore(b,type){
  let score=0;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const piece=b[r]?.[c];if(!piece)continue;
    const sign=piece.type===type?1:-1;
    score+=sign*(REVIEW_VALUES[piece.piece]||0);
  }
  return score;
}
function rateMove(fr,fc,tr,tc,moving,captured){
  const before=history[history.length-1]?.board;
  if(!before||!moving)return 'Good';
  const side=moving.type;
  const beforeEnPassant=history[history.length-1]?.enPassant||null;
  const beforeScore=materialScore(before,side);
  const afterScore=materialScore(board,side);
  const materialDelta=afterScore-beforeScore;
  const opposing=enemy(side);
  const givesCheck=inCheck(board,opposing);
  const isMate=givesCheck&&allMoves(opposing).length===0;
  const destinationAttacked=attacked(board,tr,tc,opposing);
  const centerDistance=Math.abs(tr-3.5)+Math.abs(tc-3.5);

  const savedBoard=clone(board),savedEnPassant=enPassant;
  const actualScore=search(turn,2,side);
  board=clone(before);enPassant=beforeEnPassant;
  const legal=allMoves(side);
  let bestScore=-Infinity;
  for(const move of legal){
    const candidateBoard=clone(board),candidateEnPassant=enPassant;
    applySearchMove(move);
    const score=search(enemy(side),2,side);
    board=candidateBoard;enPassant=candidateEnPassant;
    if(score>bestScore)bestScore=score;
  }
  board=savedBoard;enPassant=savedEnPassant;
  const evaluationLoss=bestScore-actualScore;
  const isDevelopment=(moving.piece==='n'||moving.piece==='b'||moving.piece==='p')
    &&(fr===0||fr===1||fr===6||fr===7)
    &&centerDistance<=3;
  let inaccuracyThreshold=150,mistakeThreshold=350,blunderThreshold=700;
  if(givesCheck){
    inaccuracyThreshold=300;
    mistakeThreshold=550;
    blunderThreshold=900;
  }
  if(isDevelopment){
    inaccuracyThreshold=300;
    mistakeThreshold=600;
    blunderThreshold=950;
  }

  const sacrificeLost=PIECE_VALUE[moving.piece]||0;
  const isSacrifice=sacrificeLost>=300&&destinationAttacked;
  let futureScore=0;
  if(isSacrifice){
    const saved=clone(board),savedEnPassant=enPassant;
    futureScore=search(turn,2,side);
    board=saved;enPassant=savedEnPassant;
  }
  const sacrificeWorks=isSacrifice&&futureScore>0&&futureScore>beforeScore+100;
  if(sacrificeWorks&&(isMate||givesCheck||futureScore>beforeScore+250))return 'Brilliant!!';
  if(isMate)return 'Best';
  if(evaluationLoss>=blunderThreshold)return 'Blunder';
  if(evaluationLoss>=mistakeThreshold)return 'Mistake';
  if(evaluationLoss>=inaccuracyThreshold)return 'Inaccuracy';
  if(materialDelta>=650&&captured)return 'Great';
  if(materialDelta>=300)return 'Great';
  if(destinationAttacked&&materialDelta<=-300)return 'Blunder';
  if(destinationAttacked&&materialDelta<=-150)return 'Mistake';
  if(givesCheck)return materialDelta>=0?'Best':'Inaccuracy';
  if(materialDelta<=-300)return 'Blunder';
  if(materialDelta<=-150)return 'Mistake';
  if(materialDelta<=-50)return 'Inaccuracy';
  if(centerDistance<=2.5&&(fr===1||fr===6||moving.piece==='n'||moving.piece==='b'))return 'Best';
  if(captured&&materialDelta>0)return 'Great';
  if(materialDelta>=100)return 'Good';
  return 'Book';
}

function openReview(){
  if(!reviewMoves.length){reviewMoves.push({notation:'Game has no moves',rating:'Good'});}
  if(!reviewPositions.length)buildReviewPositions();
  reviewIndex=reviewPositions.length-1;
  const panel=document.getElementById('reviewPanel');
  panel.classList.add('show');panel.setAttribute('aria-hidden','false');
  document.body.classList.add('review-mode');
  renderReview();showReviewPosition(reviewIndex);
}
function playReviewRatingCinematic(rating,move){
  if(rating==='Brilliant!!')showBrilliantCinematic(move);
  if(rating==='Blunder')showBlunderCinematic();
}
function closeReview(){
  const panel=document.getElementById('reviewPanel');
  panel.classList.remove('show');panel.setAttribute('aria-hidden','true');
  document.body.classList.remove('review-mode');
  if(liveBoardSnapshot){board=clone(liveBoardSnapshot);render(true);}
  reviewFlipped=false;
  const boardEl=document.getElementById('board');if(boardEl)boardEl.style.transform='';
}
function buildReviewPositions(){
  const start=makeBoard();
  reviewPositions=[clone(start)];
  let replay=clone(start);
  reviewMoves.forEach(move=>{
    if(move.fr===undefined)return;
    const p=replay[move.fr]?.[move.fc];
    if(!p)return;
    replay[move.tr][move.tc]=p;replay[move.fr][move.fc]=null;
    reviewPositions.push(clone(replay));
  });
}
function showReviewPosition(index){
  if(!reviewPositions.length)return;
  reviewIndex=Math.max(0,Math.min(index,reviewPositions.length-1));
  board=clone(reviewPositions[reviewIndex]);
  render(true);
  document.querySelectorAll('.review-move-rating').forEach(badge=>badge.remove());
  if(reviewIndex>0){
    const move=reviewMoves[reviewIndex-1];
    const square=move?.tr!==undefined?boardEl.querySelector(`[data-r="${move.tr}"][data-c="${move.tc}"]`):null;
    if(square&&move){
      const badge=document.createElement('div');
      badge.className=`review-move-rating ${ratingClass(move.rating)}`;
      badge.textContent=ratingIcon(move.rating);
      badge.title=move.rating;
      badge.setAttribute('aria-label',move.rating);
      badge.style.display='grid';
      badge.style.zIndex='30';
      square.appendChild(badge);
    }
  }
  const pos=document.getElementById('reviewPosition');
  pos.textContent=reviewIndex===0?'Starting position':`Position after move ${reviewIndex}: ${reviewMoves[reviewIndex-1]?.notation||''}`;
  document.querySelectorAll('.review-row').forEach((row,i)=>row.classList.toggle('active',i===reviewIndex-1));
  if(reviewIndex>0)document.querySelectorAll('.review-row')[reviewIndex-1]?.scrollIntoView({block:'nearest'});
  applyReviewFlip();
  updateReviewEvaluation();
}
function updateReviewEvaluation(){
  const score=evaluateForBot('w');
  const whitePercent=Math.round(50+Math.tanh(score/700)*50);
  const label=score===0?'0.0':`${score>0?'+':''}${(score/100).toFixed(1)}`;
  const white=document.getElementById('reviewEvalWhite');
  const text=document.getElementById('reviewEvalText');
  if(white)white.style.width=`${whitePercent}%`;
  if(text)text.textContent=label;
  const mobileWhite=document.getElementById('mobileReviewEvalWhite');
  const mobileText=document.getElementById('mobileReviewEvalText');
  if(mobileWhite)mobileWhite.style.width=`${whitePercent}%`;
  if(mobileText)mobileText.textContent=label;
  const mobilePos=document.getElementById('mobileReviewPosition');
  if(mobilePos)mobilePos.textContent=reviewIndex===0?'Starting position':`Move ${reviewIndex}: ${reviewMoves[reviewIndex-1]?.notation||''}`;
}
function applyReviewFlip(){
  const boardEl=document.getElementById('board');
  boardEl.classList.toggle('review-flipped',reviewFlipped);
}
function ratingClass(rating){
  const key=rating.toLowerCase().replace(/[!]/g,'');
  if(key==='brilliant')return'rating-brilliant';
  if(key==='great')return'rating-great';
  if(key==='best')return'rating-best';
  if(key==='good'||key==='book')return'rating-good';
  if(key==='inaccuracy')return'rating-inaccuracy';
  if(key==='mistake')return'rating-mistake';
  return'rating-blunder';
}
function ratingIcon(rating){
  const key=rating.toLowerCase().replace(/[!]/g,'');
  if(key==='brilliant')return'!!';
  if(key==='great')return'!';
  if(key==='best')return'★';
  if(key==='good'||key==='book')return'✓';
  if(key==='inaccuracy')return'?!';
  if(key==='mistake')return'?';
  return'××';
}
function renderReview(){
  const list=document.getElementById('reviewMoves');list.innerHTML='';
  let brilliant=0,blunder=0,score=0;
  reviewMoves.forEach((move,i)=>{
    const rating=move.rating==='Brilliant!!'?'Brilliant!!':move.rating;
    if(rating==='Brilliant!!')brilliant++;
    if(rating==='Blunder')blunder++;
    const values={ 'Brilliant!!':100,Great:96,Best:95,Good:88,Book:85,Inaccuracy:70,Mistake:52,Blunder:25 };
    score+=values[rating]||75;
    const row=document.createElement('div');
    row.className=`review-row ${ratingClass(rating)}`;
    row.innerHTML=`<span class="ply-num">${i+1}</span><span class="move-name">${move.notation}</span><span class="review-rating" title="${rating}" aria-label="${rating}">${ratingIcon(rating)}</span>`;
    row.onclick=()=>{showReviewPosition(i+1);playReviewRatingCinematic(rating,move);};
    list.appendChild(row);
  });
  document.getElementById('reviewAccuracy').textContent=reviewMoves.length?`${Math.round(score/reviewMoves.length)}%`:'0%';
  document.getElementById('reviewBrilliants').textContent=brilliant;
  document.getElementById('reviewBlunders').textContent=blunder;
}
document.getElementById('reviewBtn').onclick=openReview;
document.getElementById('reviewClose').onclick=closeReview;
document.getElementById('victoryReviewBtn').onclick=()=>{
  document.getElementById('winOverlay').classList.remove('show');
  openReview();
};
document.getElementById('reviewStart').onclick=()=>showReviewPosition(0);
document.getElementById('reviewPrev').onclick=()=>showReviewPosition(reviewIndex-1);
document.getElementById('reviewNext').onclick=()=>showReviewPosition(reviewIndex+1);
document.getElementById('reviewEnd').onclick=()=>showReviewPosition(reviewPositions.length-1);
document.getElementById('mobileReviewPrev').onclick=()=>showReviewPosition(reviewIndex-1);
document.getElementById('mobileReviewNext').onclick=()=>showReviewPosition(reviewIndex+1);
document.getElementById('reviewFlip').onclick=()=>{reviewFlipped=!reviewFlipped;applyReviewFlip();};
document.getElementById('reviewPrev').addEventListener('click',()=>{
  const rating=reviewMoves[Math.max(0,reviewIndex-1)]?.rating;
  const move=reviewMoves[Math.max(0,reviewIndex-1)];
  if(rating)playReviewRatingCinematic(rating,move);
});
document.getElementById('reviewNext').addEventListener('click',()=>{
  const rating=reviewMoves[Math.max(0,reviewIndex-1)]?.rating;
  const move=reviewMoves[Math.max(0,reviewIndex-1)];
  if(rating)playReviewRatingCinematic(rating,move);
});
document.addEventListener('keydown',e=>{
  if(!document.getElementById('reviewPanel')?.classList.contains('show'))return;
  if(e.key==='ArrowLeft')showReviewPosition(reviewIndex-1);
  if(e.key==='ArrowRight')showReviewPosition(reviewIndex+1);
  if(e.key==='Home')showReviewPosition(0);
  if(e.key==='End')showReviewPosition(reviewPositions.length-1);
});

const PIECE_VALUE={p:100,n:320,b:330,r:500,q:900,k:20000};
const CENTER_BONUS=[[0,0,0,0,0,0,0,0],[0,5,10,10,10,10,5,0],[0,10,20,20,20,20,10,0],[0,10,20,25,25,20,10,0],[0,10,20,25,25,20,10,0],[0,10,20,20,20,20,10,0],[0,5,10,10,10,10,5,0],[0,0,0,0,0,0,0,0]];

function evaluateForBot(bot){
  let score=0;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const p=board[r][c];if(!p)continue;
    const sign=p.type===bot?1:-1;
    const advancement=p.type==='w'?7-r:r;
    const pawnBonus=p.piece==='p'?advancement*4:0;
    score+=sign*(PIECE_VALUE[p.piece]+pawnBonus+(p.piece==='p'||p.piece==='n'||p.piece==='b'?CENTER_BONUS[r][c]:0));
  }
  return score;
}

function applySearchMove(m){
  const p=board[m.fr][m.fc];
  const oldEnPassant=enPassant;
  board[m.r][m.c]=p;board[m.fr][m.fc]=null;p.moved=true;
  if(m.enPassant){board[m.fr][m.c]=null;}
  if(m.castle){
    board[m.castle.tr][m.castle.tc]=board[m.castle.fr][m.castle.fc];
    board[m.castle.fr][m.castle.fc]=null;
  }
  enPassant=null;
  if(p.piece==='p'&&Math.abs(m.r-m.fr)==2)enPassant={r:(m.r+m.fr)/2,c:m.fc,pawnRow:m.r};
  if(p.piece==='p'&&(m.r===0||m.r===7))p.piece='q';
  return oldEnPassant;
}

function search(side,depth,bot){
  if(depth===0)return evaluateForBot(bot);
  const moves=allMoves(side);
  if(!moves.length){
    if(inCheck(board,side))return side===bot?-100000:100000;
    return 0;
  }
  let best=side===bot?-Infinity:Infinity;
  for(const m of moves){
    const saved=clone(board),savedEnPassant=enPassant;
    applySearchMove(m);
    const score=search(enemy(side),depth-1,bot);
    board=saved;enPassant=savedEnPassant;
    if(side===bot&&score>best)best=score;
    if(side!==bot&&score<best)best=score;
  }
  return best;
}

function botMove(){
  if(gameOver)return;
  const moves=allMoves(turn);if(!moves.length)return;
  const difficulty=document.getElementById('difficulty')?.value||'medium';
  const bot=turn;
  let m;

  if(difficulty==='beginner'||difficulty==='easy'){
    m=moves[Math.floor(Math.random()*moves.length)];
  }else if(difficulty==='medium'){
    const captures=moves.filter(x=>board[x.r]?.[x.c]||x.enPassant);
    const pool=captures.length&&Math.random()<.65?captures:moves;
    m=pool[Math.floor(Math.random()*pool.length)];
  }else{
    const depth=difficulty==='hard'?2:difficulty==='expert'?3:4;
    let best=-Infinity,candidates=[];
    for(const move of moves){
      const saved=clone(board),savedEnPassant=enPassant;
      applySearchMove(move);
      let score=search(enemy(bot),depth-1,bot);
      board=saved;enPassant=savedEnPassant;
      if(score>best){best=score;candidates=[move];}
      else if(score===best)candidates.push(move);
    }
    m=candidates[Math.floor(Math.random()*candidates.length)];
  }
  const promotion=(board[m.fr]?.[m.fc]?.piece==='p'&&(m.r===0||m.r===7))?botPromotionChoice():null;
  makeMove(m.fr,m.fc,m.r,m.c,m,promotion);
}

function botPromotionChoice(){
  const roll=Math.random()*100;
  if(roll<70)return'q';
  if(roll<82)return'r';
  if(roll<91)return'b';
  return'n';
}

document.getElementById('resetBtn').onclick=reset;
document.getElementById('playAgainBtn').onclick=reset;
const workshopPanel=document.getElementById('workshopPanel');
document.getElementById('workshopBtn').onclick=()=>{workshopPanel.classList.add('show');renderWorkshop();};
document.getElementById('workshopClose').onclick=()=>workshopPanel.classList.remove('show');
function renderWorkshop(){
  updateChessPoints();
  const shop=document.getElementById('effectsShop');shop.innerHTML='';
  EFFECTS.forEach(effect=>{
    const owned=workshopState.owned.includes(effect.id);
    const card=document.createElement('div');
    card.className=`effect-card${workshopState.equipped===effect.id?' selected':''}`;
    card.innerHTML=`<div class="effect-preview ${effect.preview}">${effect.icon}</div><h3>${effect.name}</h3><p>${effect.description}</p>`;
    const button=document.createElement('button');
    if(workshopState.equipped===effect.id){button.textContent='Equipped';button.className='equip';}
    else if(owned){button.textContent='Equip';button.onclick=()=>{workshopState.equipped=effect.id;saveWorkshop();renderWorkshop();};}
    else{button.textContent=`Buy · ${effect.price} Chess Points`;button.onclick=()=>buyEffect(effect);}
    card.appendChild(button);shop.appendChild(card);
  });
}
function buyEffect(effect){
  if(workshopState.balance<effect.price){
    updateChessPoints();
    const shop=document.getElementById('chessPointsShop');
    if(shop)shop.textContent=`${workshopState.balance} — not enough Chess Points`;
    return;
  }
  workshopState.balance-=effect.price;workshopState.owned.push(effect.id);workshopState.equipped=effect.id;saveWorkshop();renderWorkshop();
}
const skinsPanel=document.getElementById('skinsWorkshopPanel');
document.getElementById('skinsWorkshopBtn').onclick=()=>{skinsPanel.classList.add('show');renderSkins();};
document.getElementById('skinsWorkshopClose').onclick=()=>skinsPanel.classList.remove('show');
function renderSkins(){
  updateChessPoints();
  const shop=document.getElementById('skinsShop');shop.innerHTML='';
  SKIN_PACKS.forEach(pack=>{
    const owned=skinState.owned.includes(pack.id);
    const card=document.createElement('div');
    card.className=`skin-card${skinState.equipped===pack.id?' selected':''}`;
    card.innerHTML=`<div class="skin-preview" style="--skin-light:${pack.light};--skin-dark:${pack.dark};--skin-piece:${pack.pieceColor}">${Array.from({length:8},(_,i)=>`<i><span>${pack.piece}</span></i>`).join('')}</div><h3>${pack.name}</h3><p>${pack.description}</p>`;
    const button=document.createElement('button');
    if(skinState.equipped===pack.id){button.textContent='Equipped';button.className='equip';}
    else if(owned){button.textContent='Equip pack';button.onclick=()=>{skinState.equipped=pack.id;saveSkins();applySkin();renderSkins();};}
    else{button.textContent=`Buy pack · ${pack.price} CP`;button.onclick=()=>buySkinPack(pack);}
    card.appendChild(button);shop.appendChild(card);
  });
}
function buySkinPack(pack){
  if(workshopState.balance<pack.price){
    updateChessPoints();
    const points=document.getElementById('skinsChessPoints');
    if(points)points.textContent=`${workshopState.balance} — not enough CP`;
    return;
  }
  workshopState.balance-=pack.price;
  skinState.owned.push(pack.id);skinState.equipped=pack.id;
  saveWorkshop();saveSkins();applySkin();renderSkins();updateChessPoints();
}
document.getElementById('soundBtn').onclick=e=>{
  unlockAudio();
  soundEnabled=!soundEnabled;
  e.currentTarget.textContent=soundEnabled?'🔊 Sound':'🔇 Muted';
  e.currentTarget.setAttribute('aria-pressed',String(soundEnabled));
  if(soundEnabled){ensureAudio();tone(523,.18,'triangle',.14);tone(784,.28,'sine',.12,.12);}
};
document.addEventListener('pointerdown',unlockAudio,{once:true});
window.addEventListener('keydown',unlockAudio,{once:true});
document.getElementById('undoBtn').onclick=()=>{
  if(!history.length)return;
  let count=mode==='bot'?2:1;
  while(count--&&history.length){const s=history.pop();board=s.board;turn=s.turn;enPassant=s.enPassant;}
  gameOver=false;selected=null;legalMoves=[];document.getElementById('winOverlay').classList.remove('show');
  render();updateStatus();
  const movesEl=document.getElementById('moves');while(movesEl.children.length>history.length)movesEl.lastElementChild?.remove();
};

const modeSelect=document.getElementById('modeSelect');
modeSelect?.addEventListener('change',()=>{mode=modeSelect.value;reset();applyOnlineFlip();});

window.addEventListener('chess-set-online',event=>{
  reset();
  mode='online';window.onlineGameId=event.detail?.gameId||null;window.onlineColor=event.detail?.color||'w';selected=null;legalMoves=[];render();updateStatus();
  applyOnlineFlip();
  document.getElementById('drawBtn').hidden=false;
  document.getElementById('resignBtn').hidden=false;
  document.getElementById('onlineGameBar').hidden=false;
  document.getElementById('onlineTimeControl').textContent=event.detail?.timeControl||'Rapid';
  document.body.classList.add('online-game');
});
function applyOnlineFlip(){
  const boardEl=document.getElementById('board');
  const flip=mode==='online'&&window.onlineColor==='b';
  boardEl.classList.toggle('board-flipped',flip);
}
window.addEventListener('chess-game-timer',event=>{
  const data=event.detail;
  const format=ms=>`${Math.floor(ms/60000)}:${String(Math.floor(ms%60000/1000)).padStart(2,'0')}`;
  document.getElementById('onlineTimerWhite').textContent=format(data.remaining.w);
  document.getElementById('onlineTimerBlack').textContent=format(data.remaining.b);
});
window.addEventListener('chess-game-over',event=>{
  gameOver=true;
  const data=event.detail;
  const winner=data.winner;
  document.getElementById('winnerText').textContent=data.type==='draw'?'Draw':data.type==='resign'?(winner==='w'?'White wins by resignation':'Black wins by resignation'):winner==='w'?'White wins on time':'Black wins on time';
  document.getElementById('winOverlay').classList.add('show');
  if(data.type==='checkmate'){
    document.getElementById('winnerText').textContent=`${winner==='w'?'White':'Black'} wins`;
    showCheckmateFlash(winner);
  }
});
window.addEventListener('chess-set-local',()=>{
  mode='local';render();updateStatus();applyOnlineFlip();
  document.getElementById('drawBtn').hidden=true;
  document.getElementById('resignBtn').hidden=true;
  document.getElementById('onlineGameBar').hidden=true;
  document.getElementById('chatBtn').hidden=true;
  document.getElementById('matchChat').classList.remove('show');
  document.body.classList.remove('online-game');
});
window.addEventListener('chess-remote-move',e=>{
  if(gameOver)return;
  suppressMoveEvent=true;
  makeMove(e.detail.fr,e.detail.fc,e.detail.tr,e.detail.tc,e.detail.move||{},e.detail.promotion||null);
  suppressMoveEvent=false;
  applyOnlineFlip();
});
reset();
