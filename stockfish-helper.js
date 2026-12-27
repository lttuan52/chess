(function(){
  const mascotToggle=document.getElementById('mascotToggle');
  const mascotPanel=document.getElementById('mascotPanel');
  const mascotSpeech=document.getElementById('mascotSpeech');
  const codeForm=document.getElementById('mascotCodeForm');
  const codeInput=document.getElementById('mascotCode');
  const blackout=document.getElementById('mascotBlackout');
  let wrongAttempts=0;
  let unlocked=false;
  let engine=null;
  let enabled=false;

  mascotToggle.onclick=()=>{
    const open=mascotPanel.hidden;
    mascotPanel.hidden=!open;
    mascotToggle.setAttribute('aria-expanded',String(open));
  };

  codeForm.addEventListener('submit',event=>{
    event.preventDefault();
    const enteredCode=codeInput.value.trim().toUpperCase();
    const pointCodes={
      'STONE100':100,
      'ORACLE250':250,
      'ANCIENT500':500
    };
    if(Object.prototype.hasOwnProperty.call(pointCodes,enteredCode)){
      const redeemed=JSON.parse(localStorage.getItem('stone-oracle-redeemed')||'[]');
      if(redeemed.includes(enteredCode)){
        mascotSpeech.textContent='That relic has already yielded its points.';
        codeInput.value='';
        return;
      }
      workshopState.balance+=pointCodes[enteredCode];
      saveWorkshop();
      updateChessPoints();
      redeemed.push(enteredCode);
      localStorage.setItem('stone-oracle-redeemed',JSON.stringify(redeemed));
      mascotSpeech.textContent=`The stone grants ${pointCodes[enteredCode]} Chess Points.`;
      codeInput.value='';
      return;
    }
    if(enteredCode=== 'JUSTINISTHEBESTCHESSPLAYERLOL'){
      unlocked=true;
      wrongAttempts=0;
      mascotSpeech.textContent='The ancient gears awaken.';
      codeInput.value='';
      createStockfishButton();
      vanishOracle();
      return;
    }
    wrongAttempts++;
    if(wrongAttempts===1)mascotSpeech.textContent='I recommend you to leave.';
    if(wrongAttempts===2)mascotSpeech.textContent='Stop it.';
    if(wrongAttempts>=3){
      mascotPanel.hidden=true;
      mascotToggle.hidden=true;
      blackout.classList.add('show');
      blackout.setAttribute('aria-hidden','false');
      mockInDeepVoice();
    }
  });

  function mockInDeepVoice(){
    if(!('speechSynthesis' in window))return;
    const voices=speechSynthesis.getVoices();
    const preferred=voices.find(voice=>/male|daniel|mark|david|fred/i.test(voice.name))
      ||voices.find(voice=>voice.lang?.startsWith('en'))
      ||voices[0];
    const mocker=new SpeechSynthesisUtterance('You dare return, chess player? Pathetic. Ha ha ha ha ha.');
    if(preferred)mocker.voice=preferred;
    mocker.pitch=.18;
    mocker.rate=.68;
    mocker.volume=1;
    speechSynthesis.cancel();
    speechSynthesis.speak(mocker);
  }

  function boardFEN(){
    const rows=[];
    for(let r=0;r<8;r++){
      let empty=0,row='';
      for(let c=0;c<8;c++){
        const piece=typeof board==='undefined'?null:board[r][c];
        if(!piece){empty++;continue;}
        if(empty){row+=empty;empty=0;}
        let letter=piece.piece==='k'?'k':piece.piece==='q'?'q':piece.piece==='r'?'r':piece.piece==='b'?'b':piece.piece==='n'?'n':'p';
        if(piece.type==='w')letter=letter.toUpperCase();
        row+=letter;
      }
      if(empty)row+=empty;
      rows.push(row);
    }
    let castling='';
    if(typeof board!=='undefined'){
      if(board[7]?.[4]?.piece==='k'&&board[7]?.[4]?.type==='w'&&!board[7][4].moved){
        if(board[7]?.[7]?.piece==='r'&&board[7]?.[7]?.type==='w'&&!board[7][7].moved)castling+='K';
        if(board[7]?.[0]?.piece==='r'&&board[7]?.[0]?.type==='w'&&!board[7][0].moved)castling+='Q';
      }
      if(board[0]?.[4]?.piece==='k'&&board[0]?.[4]?.type==='b'&&!board[0][4].moved){
        if(board[0]?.[7]?.piece==='r'&&board[0]?.[7]?.type==='b'&&!board[0][7].moved)castling+='k';
        if(board[0]?.[0]?.piece==='r'&&board[0]?.[0]?.type==='b'&&!board[0][0].moved)castling+='q';
      }
    }
    const ep=typeof enPassant!=='undefined'&&enPassant?`${String.fromCharCode(97+enPassant.c)}${enPassant.pawnRow===3?6:3}`:'-';
    return `${rows.join('/')} ${typeof turn!=='undefined'&&turn==='b'?'b':'w'} ${castling||'-'} ${ep} 0 1`;
  }

  function clearArrows(){document.querySelectorAll('.suggestion-arrow').forEach(arrow=>arrow.remove());}
  function drawArrow(move){
    clearArrows();
    if(!move||move.length<4)return;
    const fr=8-(Number(move[1])-0),fc=move.charCodeAt(0)-97;
    const tr=8-(Number(move[3])-0),tc=move.charCodeAt(2)-97;
    const from=document.querySelector(`.square[data-r="${fr}"][data-c="${fc}"]`);
    const to=document.querySelector(`.square[data-r="${tr}"][data-c="${tc}"]`);
    if(!from||!to)return;
    const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
    const dx=b.left+b.width/2-(a.left+a.width/2),dy=b.top+b.height/2-(a.top+a.height/2);
    const angle=Math.atan2(dy,dx)*180/Math.PI;
    const arrow=document.createElement('div');
    arrow.className='suggestion-arrow';
    arrow.style.setProperty('--arrow-length',`${Math.max(20,Math.hypot(dx,dy)-b.width*.25)}px`);
    arrow.style.setProperty('--arrow-angle',`${angle}deg`);
    from.appendChild(arrow);
  }

  function requestSuggestion(){
    if(!enabled||!engine)return;
    clearArrows();
    engine.postMessage(`position fen ${boardFEN()}`);
    engine.postMessage('go depth 12');
  }

  function toggleStockfish(){
    if(!unlocked)return;
    enabled=!enabled;
    if(enabled){
      if(!engine){
        engine=new Worker('stockfish.js');
        engine.onmessage=event=>{
          const line=typeof event.data==='string'?event.data:String(event.data);
          const match=line.match(/(?:^|\s)bestmove\s([a-h][1-8][a-h][1-8][qrbn]?)/);
          if(match)drawArrow(match[1]);
        };
        engine.postMessage('uci');
        engine.postMessage('isready');
      }
      requestSuggestion();
      const arrowButton=document.getElementById('stockfishArrowButton');
      if(arrowButton)arrowButton.textContent='Disable arrows';
    }else{
      clearArrows();
      const arrowButton=document.getElementById('stockfishArrowButton');
      if(arrowButton)arrowButton.textContent='Enable arrows';
    }
  }

  function vanishOracle(){
    const oracle=document.getElementById('stoneMascot');
    if(!oracle)return;
    const sigils=document.createElement('div');
    sigils.className='oracle-sigil-burst';
    sigils.innerHTML=`<span>ᚠ</span><span>ᛟ</span><span>⟟</span><span>✦</span><span>ꙮ</span><span>ᚷ</span><span>⌖</span><span>☽</span>`;
    oracle.appendChild(sigils);
    oracle.classList.add('oracle-unsealing');
    setTimeout(()=>oracle.classList.add('oracle-disappear'),900);
    setTimeout(()=>{
      oracle.remove();
      createStockfishButton();
    },2100);
  }

  function createStockfishButton(){
    if(document.getElementById('stockfishArrowButton'))return;
    const button=document.createElement('button');
    button.id='stockfishArrowButton';
    button.className='stockfish-arrow-button';
    button.type='button';
    button.textContent='Enable arrows';
    button.onclick=toggleStockfish;
    document.body.appendChild(button);
  }

  document.addEventListener('click',()=>{if(enabled)setTimeout(requestSuggestion,350);});
})();
