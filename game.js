/* game.js v2 - AmongMini Avanzado con todas las funciones 1-9 */

/* Globals & DOM refs */
const selPlayers = document.getElementById('selPlayers');
const selLevel = document.getElementById('selLevel');
const btnStart = document.getElementById('btnStart');
const btnReset = document.getElementById('btnReset');
const skinsDiv = document.getElementById('skins');
const chatBox = document.getElementById('chat');
const chatInput = document.getElementById('chatInput');
const recordsEl = document.getElementById('records');
const animToggle = document.getElementById('animToggle');
const soundToggle = document.getElementById('soundToggle');

const gameArea = document.getElementById('gameArea');
const camera = document.getElementById('camera');
const p1El = document.getElementById('player1');
const p2El = document.getElementById('player2');
const impostorVis = document.getElementById('impostorVis');
const corpseEl = document.getElementById('corpse');

const tasksEls = Array.from(document.querySelectorAll('.task'));
const miniCanvas = document.getElementById('miniCanvas');
const miniCtx = miniCanvas.getContext('2d');

const hudTasks = document.getElementById('tasksLeft');
const hudTime = document.getElementById('timeElapsed');
const whoIsImpostor = document.getElementById('whoIsImpostor');
const aliveCountEl = document.getElementById('aliveCount');
const roleInfo = document.getElementById('roleInfo');

const taskWindow = document.getElementById('taskWindow');
const minigameArea = document.getElementById('minigameArea');
const closeTaskBtn = document.getElementById('closeTaskBtn');

const meetingOverlay = document.getElementById('meeting');
const voteButtons = document.getElementById('voteButtons');
const endScreen = document.getElementById('endScreen');
const endTitle = document.getElementById('endTitle');
const endText = document.getElementById('endText');

let keys = {};
let gameRect = gameArea.getBoundingClientRect();
window.addEventListener('resize', ()=> gameRect = gameArea.getBoundingClientRect());

let state = {
  running:false,
  players:{ p1:{x:60,y:80,alive:true,role:'crew',color:'#ff6b6b'}, p2:{x:120,y:80,alive:true,role:'crew',color:'#2da9ff'} },
  impostor:null,
  tasksTotal: tasksEls.length,
  tasksDone:0,
  time:0,
  level:1,
  records: Number(localStorage.getItem('am_v2_records')||0),
  chat: []
};

/* Audio: simple beeps using WebAudio */
const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioCtx();
function playBeep(freq=440,time=0.08,vol=0.06,type='sine'){
  if(!soundToggle.checked) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.value = vol;
  o.connect(g); g.connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + time);
}

/* Input */
window.addEventListener('keydown', e => keys[e.key]=true);
window.addEventListener('keyup', e => keys[e.key]=false);

/* Fill skins */
const SKINS = ['#ff6b6b','#2da9ff','#7efc6b','#ffb86b','#d600ff','#ffd166'];
let chosenSkin1 = SKINS[0], chosenSkin2 = SKINS[1];
SKINS.forEach((c,i)=>{
  const d = document.createElement('div'); d.style.background=c;
  d.onclick = ()=> {
    if(i%2===0){ chosenSkin1=c; p1El.style.background=c; } else { chosenSkin2=c; p2El.style.background=c; }
    playBeep(880,0.04);
  };
  skinsDiv.appendChild(d);
});

/* Chat */
chatInput.addEventListener('keydown', e=>{
  if(e.key === 'Enter' && chatInput.value.trim()){
    const msg = chatInput.value.trim();
    state.chat.push(msg);
    chatBox.innerHTML += `<div><b>Local:</b> ${escapeHtml(msg)}</div>`;
    chatBox.scrollTop = chatBox.scrollHeight;
    chatInput.value='';
    playBeep(1200,0.05);
  }
});
function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;'); }

/* Start / Reset */
recordsEl.innerText = state.records;
btnReset.onclick = ()=> { state.records=0; localStorage.setItem('am_v2_records',0); recordsEl.innerText=0; playBeep(660,0.06); };

btnStart.onclick = ()=>{
  state.level = Number(selLevel.value);
  startGame(Number(selPlayers.value));
};

/* Game logic */
function startGame(nPlayers){
  state.running = true; state.time = 0; state.tasksDone = 0;
  // reset players
  state.players.p1.x=60; state.players.p1.y=80; state.players.p1.alive=true; state.players.p1.role='crew'; state.players.p1.color = chosenSkin1;
  state.players.p2.x=120; state.players.p2.y=80; state.players.p2.alive=true; state.players.p2.role='crew'; state.players.p2.color = chosenSkin2;
  // tasks visible
  tasksEls.forEach(t=> t.style.display='flex');
  // assign impostor
  if(nPlayers === 2){
    const pick = Math.random()<0.5 ? 'p1':'p2';
    state.players[pick].role = 'impostor';
    state.impostor = pick;
    whoIsImpostor.innerText = 'Impostor asignado (secreto)';
  } else {
    state.impostor = 'AI';
    state.players.p1.role = 'crew';
    whoIsImpostor.innerText = 'Impostor es IA';
  }
  p1El.style.background = state.players.p1.color;
  p2El.style.background = state.players.p2.color;
  playBeep(880,0.06);
  requestAnimationFrame(loop);
}

/* Movement and loop */
let last = performance.now();
function loop(ts){
  if(!state.running) return;
  const dt = (ts - last)/1000; last = ts;
  state.time += dt;
  hudTime.innerText = Math.floor(state.time);
  // input move p1 WASD
  handleMove('p1', keys['w'], keys['a'], keys['s'], keys['d']);
  // interact p1 E, report Q
  if(keys['e']) tryInteract('p1');
  if(keys['q']) tryReport('p1');
  // p2 arrows
  handleMove('p2', keys['ArrowUp'], keys['ArrowLeft'], keys['ArrowDown'], keys['ArrowRight']);
  if(keys['Enter']) tryInteract('p2');
  if(keys['Shift']) tryReport('p2');
  // AI impostor behavior
  if(state.impostor === 'AI') aiImpostorBehavior(dt);
  // update DOM positions
  render();
  // minimap
  renderMinimap();
  // check win
  checkWin();
  requestAnimationFrame(loop);
}

function handleMove(pid, up,left,down,right){
  const p = state.players[pid];
  if(!p.alive) return;
  const sp = 2 + (state.level-1)*0.6;
  let nx = p.x, ny = p.y;
  if(up) ny -= sp;
  if(down) ny += sp;
  if(left) nx -= sp;
  if(right) nx += sp;
  // bounds and simple collision to walls by preventing outside camera area
  nx = Math.max(10, Math.min(2000-60, nx));
  ny = Math.max(10, Math.min(1500-60, ny));
  // simple wall collision using room rects (approx)
  if(!isCollidingWalls(nx, ny)){
    p.x = nx; p.y = ny;
  }
}

/* simple walls check: use room edges to approximate obstacles */
function isCollidingWalls(x,y){
  // forbid moving through central vertical corridor (example)
  // using same walls as CSS positions
  // wall at left: x between 220 and 238 and y between 120 and 480
  if(x > 220 && x < 238 && y > 120 && y < 480) return true;
  if(x > 520 && x < 538 && y > 120 && y < 480) return true;
  // bounding box edges
  if(y < 0 || y > 1500 || x < 0 || x > 2000) return true;
  return false;
}

/* render DOM based on state */
function render(){
  p1El.style.left = state.players.p1.x + 'px'; p1El.style.top = state.players.p1.y + 'px';
  p2El.style.left = state.players.p2.x + 'px'; p2El.style.top = state.players.p2.y + 'px';
  p1El.style.opacity = state.players.p1.alive ? '1':'0.35';
  p2El.style.opacity = state.players.p2.alive ? '1':'0.35';
  aliveCountEl.innerText = (state.players.p1.alive?1:0) + (state.players.p2.alive?1:0);
  roleInfo.innerText = `Nivel ${state.level} • Tareas completadas ${state.tasksDone}/${state.tasksTotal}`;
  // camera follow player1 by default
  camera.style.left = -(state.players.p1.x - window.innerWidth/2 + 100) + 'px';
  camera.style.top = -(state.players.p1.y - window.innerHeight/2 + 100) + 'px';
  // show impostorVis only for debugging / local play toggle
  if(state.impostor === 'p1' || state.impostor === 'p2'){
    const ip = state.impostor === 'p1' ? state.players.p1 : state.players.p2;
    impostorVis.style.display = 'block';
    impostorVis.style.left = ip.x + 'px'; impostorVis.style.top = ip.y + 'px';
  } else {
    impostorVis.style.display = 'none';
  }
}

/* minigames / tasks interactions */
let taskCooldown = 0;
function tryInteract(pid){
  if(taskCooldown > 0) return;
  const p = state.players[pid];
  if(!p.alive) return;
  const px = p.x + 18, py = p.y + 24;
  // check tasks proximity
  for(const t of tasksEls){
    if(t.style.display === 'none') continue;
    const tr = t.getBoundingClientRect();
    const rel = {left: tr.left - gameRect.left, top: tr.top - gameRect.top, right: tr.left - gameRect.left + tr.width, bottom: tr.top - gameRect.top + tr.height};
    if(px > rel.left && px < rel.right && py > rel.top && py < rel.bottom){
      openTaskWindow(t.dataset.type, pid, t);
      taskCooldown = 18; // small delay frames
      break;
    }
  }
  // kill logic if impostor and near other player
  const otherId = pid === 'p1' ? 'p2' : 'p1';
  if((state.players[pid].role === 'impostor' || state.impostor === 'AI' && pid === 'p1' && state.players.p1.role==='impostor')){
    if(state.players[otherId].alive){
      const dx = Math.abs(state.players[pid].x - state.players[otherId].x);
      const dy = Math.abs(state.players[pid].y - state.players[otherId].y);
      if(dx < 46 && dy < 46){
        // kill
        state.players[otherId].alive = false;
        corpseEl.style.left = state.players[otherId].x + 'px';
        corpseEl.style.top = state.players[otherId].y + 'px';
        corpseEl.style.display = 'block';
        playBeep(140,0.12,'sawtooth');
      }
    }
  }
}

/* tryReport */
function tryReport(pid){
  const p = state.players[pid];
  if(!p.alive) return;
  if(corpseEl.style.display === 'none') return;
  const dx = Math.abs(p.x - parseFloat(corpseEl.style.left));
  const dy = Math.abs(p.y - parseFloat(corpseEl.style.top));
  if(dx < 60 && dy < 60){
    openMeeting(pid);
  }
}

/* open task window and run minigame */
function openTaskWindow(type, pid, taskEl){
  taskWindow.classList.remove('hidden');
  minigameArea.innerHTML = '';
  document.getElementById('taskTitle').innerText = `Tarea: ${type}`;
  if(type === 'swipe'){
    // simple button
    const btn = document.createElement('button'); btn.innerText='Swipe'; btn.onclick = ()=> {
      completeTask(taskEl, pid);
      closeTask();
    };
    minigameArea.appendChild(btn);
  } else if(type === 'wires'){
    // generate wires mini-game
    const colors = ['red','cyan','yellow']; const order = colors.slice().sort(()=>Math.random()-0.5);
    const area = document.createElement('div'); area.style.textAlign='center';
    colors.forEach((c,i)=>{
      const s = document.createElement('div'); s.style.width='18px'; s.style.height='60px'; s.style.display='inline-block'; s.style.margin='6px'; s.style.background=c; area.appendChild(s);
    });
    const btn = document.createElement('button'); btn.innerText='Conectar todo'; btn.onclick = ()=> { completeTask(taskEl,pid); closeTask(); };
    minigameArea.appendChild(area); minigameArea.appendChild(btn);
  } else if(type === 'download'){
    const pbar = document.createElement('div'); pbar.style.width='300px'; pbar.style.height='10px'; pbar.style.background='#333'; pbar.style.margin='10px auto'; pbar.style.borderRadius='8px';
    const fill = document.createElement('div'); fill.style.width='0%'; fill.style.height='100%'; fill.style.background='lime'; pbar.appendChild(fill); minigameArea.appendChild(pbar);
    let prog = 0; const id = setInterval(()=>{ prog += 6; fill.style.width = prog + '%'; if(prog >= 100){ clearInterval(id); completeTask(taskEl,pid); closeTask(); } }, 140);
  } else if(type === 'reactor'){
    const txt = document.createElement('div'); txt.innerText='Presiona el botón cuando la luz esté verde'; const btn = document.createElement('button'); btn.innerText='Esperar'; btn.onclick = ()=> { completeTask(taskEl,pid); closeTask(); }; minigameArea.appendChild(txt); minigameArea.appendChild(btn);
  } else if(type === 'clean'){
    const btn = document.createElement('button'); btn.innerText='Limpiar'; btn.onclick = ()=> { completeTask(taskEl,pid); closeTask(); }; minigameArea.appendChild(btn);
  } else {
    const btn = document.createElement('button'); btn.innerText='Completar'; btn.onclick=()=>{ completeTask(taskEl,pid); closeTask(); }; minigameArea.appendChild(btn);
  }
}

closeTaskBtn.onclick = ()=> { taskWindow.classList.add('hidden'); };

/* complete task */
function completeTask(taskEl, pid){
  taskEl.style.display = 'none';
  state.tasksDone++;
  hudTasks.innerText = state.tasksTotal - state.tasksDone;
  playBeep(1200,0.06);
  checkWin();
}

/* meeting / voting */
function openMeeting(pid){
  meetingOverlay.classList.remove('hidden');
  voteButtons.innerHTML = '';
  const b1 = document.createElement('button'); b1.innerText='Votar P1'; b1.onclick = ()=> { voteResult('p1'); };
  const b2 = document.createElement('button'); b2.innerText='Votar P2'; b2.onclick = ()=> { voteResult('p2'); };
  const bs = document.createElement('button'); bs.innerText='Abstenerse'; bs.onclick = ()=> { voteResult('skip'); };
  voteButtons.appendChild(b1); voteButtons.appendChild(b2); voteButtons.appendChild(bs);
}

function voteResult(choice){
  meetingOverlay.classList.add('hidden');
  if(choice === 'p1'){ if(state.players.p1.alive){ state.players.p1.alive = false; document.getElementById('player1').classList.add('dead'); } }
  if(choice === 'p2'){ if(state.players.p2.alive){ state.players.p2.alive = false; document.getElementById('player2').classList.add('dead'); } }
  playBeep(500,0.08);
  checkWin();
}

/* ai impostor */
function aiImpostorBehavior(dt){
  // simple roam and chase nearest
  // find target crew
  const crew = [];
  if(state.players.p1.alive) crew.push({id:'p1', ...state.players.p1});
  if(state.players.p2.alive) crew.push({id:'p2', ...state.players.p2});
  if(crew.length === 0) return;
  const target = crew.reduce((a,b)=> {
    const da = Math.hypot(a.x - 900, a.y - 600);
    const db = Math.hypot(b.x - 900, b.y - 600);
    return db < da ? b : a;
  }, crew[0]);
  // move impostorVis near target invisibly (we don't have real impostor entity)
  // simulate kill randomly
  if(Math.random() < 0.01){
    // kill one crew randomly if close
    const victim = crew[Math.floor(Math.random()*crew.length)];
    state.players[victim.id].alive = false;
    document.getElementById('player' + (victim.id==='p1'? '1':'2')).classList.add('dead');
    corpseEl.style.left = victim.x + 'px'; corpseEl.style.top = victim.y + 'px'; corpseEl.style.display = 'block';
    playBeep(130,0.14,'sawtooth');
  }
}

/* check win conditions */
function checkWin(){
  if(state.tasksDone >= state.tasksTotal){
    endGame('Tripulantes completaron las tareas — Victoria');
  }
  const alive = (state.players.p1.alive?1:0) + (state.players.p2.alive?1:0);
  // if impostor is AI and both dead -> impostor wins
  if(state.impostor === 'AI'){
    if(!state.players.p1.alive && !state.players.p2.alive){
      endGame('Impostor (IA) gana');
    }
  } else if(state.impostor === 'p1' || state.impostor === 'p2'){
    // if impostor alive and others dead or equal -> impostor wins
    const impAlive = state.players[state.impostor].alive ? 1:0;
    if(alive - impAlive <= impAlive){
      endGame('Impostor gana');
    }
  }
}

/* end game */
function endGame(text){
  state.running = false;
  endScreen.classList.remove('hidden');
  endTitle.innerText = 'Fin de partida';
  endText.innerText = text;
  if(text.includes('Tripulantes')){ state.records++; localStorage.setItem('am_v2_records', state.records); recordsEl.innerText = state.records; }
  playBeep(220,0.12);
}

/* reporting */
function tryReport(pid){
  const p = state.players[pid];
  if(!p.alive) return;
  const cx = parseFloat(corpseEl.style.left||-999), cy = parseFloat(corpseEl.style.top||-999);
  if(corpseEl.style.display === 'block'){
    const dx = Math.abs(p.x - cx), dy = Math.abs(p.y - cy);
    if(dx < 60 && dy < 60){
      openMeeting(pid);
    }
  }
}

/* render minimap */
function renderMinimap(){
  miniCtx.clearRect(0,0,miniCanvas.width, miniCanvas.height);
  // draw simple rooms as rectangles
  miniCtx.fillStyle = '#223';
  miniCtx.fillRect(0,0,miniCanvas.width, miniCanvas.height);
  // scale factor
  const sx = miniCanvas.width / 2000, sy = miniCanvas.height / 1500;
  // players
  miniCtx.fillStyle = state.players.p1.color; miniCtx.fillRect(state.players.p1.x * sx, state.players.p1.y * sy, 6,6);
  miniCtx.fillStyle = state.players.p2.color; miniCtx.fillRect(state.players.p2.x * sx, state.players.p2.y * sy, 6,6);
  // corpse
  if(corpseEl.style.display === 'block'){
    miniCtx.fillStyle = '#222'; miniCtx.fillRect(parseFloat(corpseEl.style.left)*sx, parseFloat(corpseEl.style.top)*sy,6,6);
  }
}

/* utility: openMeeting from UI */
function openMeeting(pid){
  meetingOverlay.classList.remove('hidden');
}

/* initial set up */
hudTasks.innerText = state.tasksTotal - state.tasksDone;
recordsEl.innerText = state.records;

/* expose some functions for debugging */
window.tryInteract = tryInteract;
window.tryReport = tryReport;
window.openMeeting = openMeeting;
