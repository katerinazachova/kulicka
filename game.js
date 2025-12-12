// game.js — jednoduchá hra: klikni na kuličku, skóre se uloží do localStorage
(function(){
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const timeDisplay = document.getElementById('timeDisplay');
  const scoreDisplay = document.getElementById('scoreDisplay');
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const resetBtn = document.getElementById('resetBtn');
  const bestList = document.getElementById('bestList');
  const recentList = document.getElementById('recentList');
  const playerNameInput = document.getElementById('playerName');
  const endOverlay = document.getElementById('endOverlay');
  const endScoreEl = document.getElementById('endScore');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const closeOverlayBtn = document.getElementById('closeOverlayBtn');
  const finalCountdown = document.getElementById('finalCountdown');

  const STORAGE_KEY = 'page4_click_ball_scores';
  const GAME_TIME = 30; // seconds

  let width = canvas.width;
  let height = canvas.height;

  let ball = { x: width/2, y: height/2, r: 28, vx: 3, vy: 2 };
  let score = 0;
  let timeLeft = GAME_TIME;
  let running = false;
  let rafId = null;
  let lastTime = null;
  let hitPulse = 0; // 0..1, for glow effect
  let hitList = []; // floating +1 texts
  let particles = [];

  function rand(min, max){ return Math.random()*(max-min)+min }

  function resize(){
    // keep canvas size attributes (pixels) but allow CSS scaling; no dynamic resize here
    width = canvas.width; height = canvas.height;
  }

  function resetBall(){
    ball.r = 24 + Math.floor(rand(-4,8));
    ball.x = rand(ball.r, width - ball.r);
    ball.y = rand(ball.r, height - ball.r);
    ball.vx = rand(-3.5, 3.5) || 2;
    ball.vy = rand(-3.5, 3.5) || 2;
  }

  function draw(){
    ctx.clearRect(0,0,width,height);
    // glow when hit
    if (hitPulse > 0){
      const gp = hitPulse;
      const gRad = ball.r * (1.4 + gp*1.6);
      const grad = ctx.createRadialGradient(ball.x, ball.y, ball.r*0.2, ball.x, ball.y, gRad);
      grad.addColorStop(0, `rgba(255,111,111,${0.45*gp})`);
      grad.addColorStop(1, 'rgba(255,111,111,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, gRad, 0, Math.PI*2); ctx.fill();
    }

    // ball
    ctx.beginPath();
    // subtle radial shading
    const bGrad = ctx.createRadialGradient(ball.x - ball.r*0.3, ball.y - ball.r*0.3, ball.r*0.1, ball.x, ball.y, ball.r);
    bGrad.addColorStop(0, '#ffffff');
    bGrad.addColorStop(0.3, '#ffd9d9');
    bGrad.addColorStop(1, '#ff6b6b');
    ctx.fillStyle = bGrad;
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI*2);
    ctx.fill();

    // small shadow
    ctx.beginPath();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.ellipse(ball.x+8, ball.y+12, ball.r*0.72, ball.r*0.36, 0, 0, Math.PI*2);
    ctx.fill();

    // draw hit +1 texts
    ctx.font = '600 20px Inter, Arial';
    ctx.textAlign = 'center';
    hitList.forEach(h=>{
      const alpha = Math.max(0, 1 - h.age/0.7);
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillText('+1', h.x, h.y - h.age*50);
    });

    // draw particles (confetti)
    particles.forEach(p=>{
      const alpha = Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size, p.size*0.7, p.rot, 0, Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  function update(dt){
    // dt in seconds
    ball.x += ball.vx * dt * 60; // scale to make speeds reasonable
    ball.y += ball.vy * dt * 60;

    // update hit pulse and texts
    if (hitPulse > 0) hitPulse = Math.max(0, hitPulse - dt*2.8);
    hitList.forEach(h=> h.age += dt);
    // remove old
    for(let i = hitList.length -1; i>=0; --i) if (hitList[i].age > 0.7) hitList.splice(i,1);
    // particles update
    for(let i = particles.length-1; i>=0; --i){
      const p = particles[i];
      p.age += dt;
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      p.vy += 0.06; // gravity
      p.rot += p.spin * dt * 8;
      if (p.age > p.life) particles.splice(i,1);
    }

    // bounce
    if (ball.x - ball.r < 0){ ball.x = ball.r; ball.vx *= -1 }
    if (ball.x + ball.r > width){ ball.x = width - ball.r; ball.vx *= -1 }
    if (ball.y - ball.r < 0){ ball.y = ball.r; ball.vy *= -1 }
    if (ball.y + ball.r > height){ ball.y = height - ball.r; ball.vy *= -1 }
  }

  function gameLoop(ts){
    if (!lastTime) lastTime = ts;
    const dt = (ts - lastTime)/1000; // seconds
    lastTime = ts;

    update(dt);
    draw();

    // timer update happens every second by setInterval; here we only draw
    if (running) rafId = window.requestAnimationFrame(gameLoop);
  }

  // click handling: if click inside ball => score++, respawn ball
  canvas.addEventListener('click', function(e){
    if (!running) return;
    const rect = canvas.getBoundingClientRect();
    // account for CSS scaling
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const dx = x - ball.x;
    const dy = y - ball.y;
    if (dx*dx + dy*dy <= ball.r*ball.r){
      score += 1;
      scoreDisplay.textContent = score;
      // small feedback: increase speed slightly
      ball.vx *= 1.08; ball.vy *= 1.08;
      // respawn to random place
      resetBall();
      // hit visual
      hitPulse = 1;
      hitList.push({x: ball.x, y: ball.y, age: 0});
      // spawn confetti particles
      spawnParticles(ball.x, ball.y, 12);
      // wiggle dancing leopard
      const leopard = document.getElementById('leopard');
      if (leopard){
        leopard.classList.remove('wiggle');
        // reflow to restart animation
        void leopard.offsetWidth;
        leopard.classList.add('wiggle');
      }
      const penguin = document.getElementById('penguin');
      if (penguin){
        penguin.classList.remove('wiggle');
        void penguin.offsetWidth;
        penguin.classList.add('wiggle');
      }
    }
  });

  function spawnParticles(x,y,count){
    const colors = ['#ffd166','#ff7eb6','#7ee7c7','#6ea8fe','#ffd6a5'];
    for(let i=0;i<count;i++){
      particles.push({
        x:x + rand(-6,6),
        y:y + rand(-6,6),
        vx: rand(-4,4),
        vy: rand(-6,-1),
        size: rand(3,8),
        rot: rand(0,Math.PI*2),
        spin: rand(-2,2),
        age: 0,
        life: rand(0.6,1.2),
        color: colors[Math.floor(rand(0,colors.length))]
      });
    }
  }

  // Timer interval
  let timerInterval = null;
  function startTimer(){
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(()=>{
      if (!running) return;
      timeLeft -= 1;
      timeDisplay.textContent = timeLeft;

      // show final countdown beside canvas during last 10 seconds
      if (finalCountdown){
        if (timeLeft <= 10 && timeLeft > 0){
          finalCountdown.style.display = 'block';
          finalCountdown.textContent = timeLeft;
          finalCountdown.classList.add('pulse');
        } else {
          finalCountdown.style.display = 'none';
          finalCountdown.classList.remove('pulse');
        }
      }

      if (timeLeft <= 0){
        endGame();
      }
    }, 1000);
  }

  function stopTimer(){ if (timerInterval) clearInterval(timerInterval); timerInterval = null }

  function startGame(){
    if (running) return;
    // require player name
    const pname = (playerNameInput.value || '').trim();
    const nameErrorEl = document.getElementById('nameError');
    if (!pname){
      if (nameErrorEl){ nameErrorEl.style.display = 'block'; }
      playerNameInput.focus();
      return;
    } else {
      if (nameErrorEl){ nameErrorEl.style.display = 'none'; }
    }
    running = true;
    score = 0; scoreDisplay.textContent = score;
    timeLeft = GAME_TIME; timeDisplay.textContent = timeLeft;
    // reset time bar
    const timeFill = document.getElementById('timeFill'); if (timeFill) timeFill.style.width = '100%';
    // hide final countdown initially
    if (finalCountdown){ finalCountdown.style.display = 'none'; finalCountdown.classList.remove('pulse'); }
    resetBall();
    lastTime = null;
    rafId = requestAnimationFrame(gameLoop);
    startTimer();
  }

  function stopGame(){
    if (!running) return;
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    stopTimer();
  }

  function resetGame(){
    stopGame();
    score = 0; scoreDisplay.textContent = score;
    timeLeft = GAME_TIME; timeDisplay.textContent = timeLeft;
    const timeFill = document.getElementById('timeFill'); if (timeFill) timeFill.style.width = '100%';
    if (finalCountdown){ finalCountdown.style.display = 'none'; finalCountdown.classList.remove('pulse'); }
    resetBall(); draw();
  }

  function endGame(){
    stopGame();
    saveScore();
    loadScores();
    // hide final countdown
    if (finalCountdown){ finalCountdown.style.display = 'none'; finalCountdown.classList.remove('pulse'); }
    // show full-screen overlay with smiling emoji and score
    if (endOverlay){
      if (endScoreEl) endScoreEl.textContent = score;
      endOverlay.style.display = 'flex';
      endOverlay.setAttribute('aria-hidden', 'false');
    } else {
      setTimeout(()=> alert('Konec hry! Tvoje skóre: ' + score), 50);
    }
  }

  // persistence
  function loadStored(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    }catch(e){ return [] }
  }

  function saveStored(list){
    try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(list)) }catch(e){}
  }

  function saveScore(){
    const name = (playerNameInput.value || 'Hráč').trim();
    const stored = loadStored();
    const entry = { name: name, score: score, time: new Date().toISOString() };
    stored.push(entry);
    // keep last 50
    while(stored.length > 50) stored.shift();
    saveStored(stored);
  }

  function loadScores(){
    const stored = loadStored();
    // recent: last 5
    recentList.innerHTML = '';
    stored.slice(-5).reverse().forEach(s => {
      const li = document.createElement('li');
      li.textContent = `${s.name} — ${s.score} (${new Date(s.time).toLocaleString()})`;
      recentList.appendChild(li);
    });

    // best: top 5 with medals for top 3
    const best = stored.slice().sort((a,b)=>b.score - a.score).slice(0,5);
    bestList.innerHTML = '';
    const medals = ['🥇','🥈','🥉'];
    best.forEach((s, i) =>{
      const li = document.createElement('li');
      // medal for top 3
      const medalSpan = document.createElement('span');
      medalSpan.className = 'medal';
      if (i < 3) {
        medalSpan.textContent = medals[i];
        medalSpan.title = i === 0 ? '1. místo' : i === 1 ? '2. místo' : '3. místo';
      } else {
        medalSpan.textContent = '';
      }
      const text = document.createElement('span');
      text.textContent = `${s.name} — ${s.score}`;
      li.appendChild(medalSpan);
      li.appendChild(text);
      bestList.appendChild(li);
    });
  }

  // wire buttons
  startBtn.addEventListener('click', ()=> startGame());
  stopBtn.addEventListener('click', ()=> stopGame());
  resetBtn.addEventListener('click', ()=> resetGame());

  // hide error when user types name
  if (playerNameInput){
    playerNameInput.addEventListener('input', function(){
      const nameErrorEl = document.getElementById('nameError'); if (nameErrorEl) nameErrorEl.style.display = 'none';
    });
  }

  // overlay controls
  if (playAgainBtn){
    playAgainBtn.addEventListener('click', function(){
      if (endOverlay){ endOverlay.style.display = 'none'; endOverlay.setAttribute('aria-hidden','true'); }
      // start a fresh game
      resetGame();
      startGame();
    });
  }

  if (closeOverlayBtn){
    closeOverlayBtn.addEventListener('click', function(){
      if (endOverlay){ endOverlay.style.display = 'none'; endOverlay.setAttribute('aria-hidden','true'); }
    });
  }

  // init
  resize();
  resetBall();
  draw();
  // ensure timeFill initial
  const timeFillInit = document.getElementById('timeFill'); if (timeFillInit) timeFillInit.style.width = '100%';
  loadScores();
})();