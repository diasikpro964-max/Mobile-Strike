const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const menu = document.getElementById("menu");
const hud = document.getElementById("hud");
const movePad = document.getElementById("movePad");
const lookZone = document.getElementById("lookZone");
const fireButton = document.getElementById("fire");
const reloadButton = document.getElementById("reload");

const map = [
  "1111111111111111",
  "1000000000000001",
  "1002200003300001",
  "1002000003000001",
  "1000000000002201",
  "1022220022002001",
  "1000000000002001",
  "1000030000000001",
  "1000030002222201",
  "1000030000000001",
  "1000000020000001",
  "1002220020003301",
  "1000000000003001",
  "1000000044003001",
  "1000000000000001",
  "1111111111111111"
];

let player = { x: 2.5, y: 2.5, angle: 0.15, health: 100, ammo: 30, reserve: 120 };
let keys = {};
let move = { x: 0, y: 0 };
let firing = false;
let reloading = false;
let running = false;
let lastShot = 0;
let blueScore = 0;
let redScore = 0;
let matchEndsAt = 0;
let enemies = [];
let zBuffer = [];
let flash = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

function isWall(x, y) {
  const mx = Math.floor(x), my = Math.floor(y);
  return my < 0 || my >= map.length || mx < 0 || mx >= map[0].length || map[my][mx] !== "0";
}

function resetEnemies() {
  enemies = [
    { x: 13.5, y: 2.5, hp: 100, alive: true, cooldown: 0 },
    { x: 13.5, y: 13.5, hp: 100, alive: true, cooldown: 0 },
    { x: 7.5, y: 13.5, hp: 100, alive: true, cooldown: 0 }
  ];
}

function startGame() {
  running = true;
  player = { x: 2.5, y: 2.5, angle: 0.15, health: 100, ammo: 30, reserve: 120 };
  blueScore = 0; redScore = 0;
  resetEnemies();
  matchEndsAt = performance.now() + 120000;
  menu.classList.add("hidden");
  hud.classList.remove("hidden");
  movePad.classList.remove("hidden");
  lookZone.classList.remove("hidden");
  fireButton.classList.remove("hidden");
  reloadButton.classList.remove("hidden");
  requestAnimationFrame(loop);
}
document.getElementById("start").addEventListener("click", startGame);

function shoot() {
  const now = performance.now();
  if (!running || reloading || now - lastShot < 130) return;
  if (player.ammo <= 0) { reload(); return; }
  player.ammo--;
  lastShot = now;
  flash = 1;
  document.getElementById("ammo").textContent = player.ammo;

  let target = null, targetDist = Infinity;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.x - player.x, dy = enemy.y - player.y;
    const dist = Math.hypot(dx, dy);
    let diff = Math.atan2(dy, dx) - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 0.055 && dist < targetDist && !lineBlocked(player.x, player.y, enemy.x, enemy.y)) {
      target = enemy; targetDist = dist;
    }
  }
  if (target) {
    target.hp -= 34;
    if (target.hp <= 0) {
      target.alive = false;
      blueScore++;
      document.getElementById("blueScore").textContent = blueScore;
      showMessage("ENEMY ELIMINATED");
      setTimeout(() => {
        if (running) {
          target.x = 13.5 - Math.random() * 5;
          target.y = 13.5 - Math.random() * 11;
          if (isWall(target.x, target.y)) { target.x = 13.5; target.y = 13.5; }
          target.hp = 100; target.alive = true;
        }
      }, 3000);
    }
  }
}

function reload() {
  if (reloading || player.ammo === 30 || player.reserve <= 0) return;
  reloading = true;
  showMessage("RELOAD");
  setTimeout(() => {
    const needed = 30 - player.ammo;
    const taken = Math.min(needed, player.reserve);
    player.ammo += taken;
    player.reserve -= taken;
    reloading = false;
    document.getElementById("ammo").textContent = player.ammo;
  }, 1100);
}
reloadButton.addEventListener("pointerdown", reload);
fireButton.addEventListener("pointerdown", e => { e.preventDefault(); firing = true; shoot(); });
fireButton.addEventListener("pointerup", () => firing = false);
fireButton.addEventListener("pointercancel", () => firing = false);

function lineBlocked(x1, y1, x2, y2) {
  const steps = Math.ceil(Math.hypot(x2-x1, y2-y1) * 12);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isWall(x1 + (x2-x1)*t, y1 + (y2-y1)*t)) return true;
  }
  return false;
}

let lookTouch = null;
lookZone.addEventListener("pointerdown", e => { lookTouch = { id: e.pointerId, x: e.clientX }; lookZone.setPointerCapture(e.pointerId); });
lookZone.addEventListener("pointermove", e => {
  if (!lookTouch || e.pointerId !== lookTouch.id) return;
  const dx = e.clientX - lookTouch.x;
  player.angle += dx * 0.006;
  lookTouch.x = e.clientX;
});
lookZone.addEventListener("pointerup", () => lookTouch = null);

let padTouch = null;
movePad.addEventListener("pointerdown", e => { padTouch = e.pointerId; movePad.setPointerCapture(e.pointerId); updateStick(e); });
movePad.addEventListener("pointermove", e => { if (e.pointerId === padTouch) updateStick(e); });
movePad.addEventListener("pointerup", () => { padTouch = null; move.x = 0; move.y = 0; stickAt(0, 0); });
movePad.addEventListener("pointercancel", () => { padTouch = null; move.x = 0; move.y = 0; stickAt(0, 0); });

function updateStick(e) {
  const r = movePad.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width/2);
  let dy = e.clientY - (r.top + r.height/2);
  const len = Math.hypot(dx, dy), max = 38;
  if (len > max) { dx = dx/len*max; dy = dy/len*max; }
  stickAt(dx, dy);
  move.x = dx/max;
  move.y = dy/max;
}
function stickAt(dx, dy) {
  document.getElementById("stick").style.transform = `translate(${dx}px, ${dy}px)`;
}

window.addEventListener("keydown", e => keys[e.code] = true);
window.addEventListener("keyup", e => keys[e.code] = false);

function update(dt) {
  let mx = move.x, my = move.y;
  if (keys.KeyA) mx -= 1;
  if (keys.KeyD) mx += 1;
  if (keys.KeyW) my -= 1;
  if (keys.KeyS) my += 1;
  if (keys.ArrowLeft) player.angle -= 2.1*dt;
  if (keys.ArrowRight) player.angle += 2.1*dt;

  const forward = -my;
  const strafe = mx;
  const speed = 2.65 * dt;
  const dx = (Math.cos(player.angle)*forward - Math.sin(player.angle)*strafe) * speed;
  const dy = (Math.sin(player.angle)*forward + Math.cos(player.angle)*strafe) * speed;
  if (!isWall(player.x + dx*1.15, player.y)) player.x += dx;
  if (!isWall(player.x, player.y + dy*1.15)) player.y += dy;

  if (firing) shoot();
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.cooldown -= dt;
    const dx = player.x - enemy.x, dy = player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 3.5 && !lineBlocked(enemy.x, enemy.y, player.x, player.y)) {
      enemy.x += dx/dist * .35 * dt;
      enemy.y += dy/dist * .35 * dt;
    }
    if (dist < 7 && enemy.cooldown <= 0 && !lineBlocked(enemy.x, enemy.y, player.x, player.y)) {
      enemy.cooldown = 1.2 + Math.random()*.8;
      if (Math.random() < .72) {
        player.health -= 8;
        document.getElementById("health").textContent = Math.max(0, player.health);
        if (player.health <= 0) respawn();
      }
    }
  }
  flash = Math.max(0, flash - dt*6);

  const remaining = Math.max(0, matchEndsAt - performance.now());
  const seconds = Math.ceil(remaining/1000);
  document.getElementById("timer").textContent =
    `${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
  if (remaining <= 0) endMatch();
}

function respawn() {
  redScore++;
  document.getElementById("redScore").textContent = redScore;
  player.health = 100;
  player.x = 2.5; player.y = 2.5; player.angle = .15;
  player.ammo = 30;
  document.getElementById("health").textContent = "100";
  showMessage("RESPAWN");
}

function endMatch() {
  running = false;
  showMessage(blueScore >= redScore ? "VICTORY" : "DEFEAT");
  setTimeout(startGame, 2200);
}

function showMessage(text) {
  const el = document.getElementById("message");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(showMessage.timeout);
  showMessage.timeout = setTimeout(() => el.classList.remove("show"), 900);
}

function render() {
  const w = innerWidth, h = innerHeight, horizon = h*.48;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#7da0aa"); sky.addColorStop(1, "#bdc5bd");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon);
  ctx.fillStyle = "#343a35"; ctx.fillRect(0, horizon, w, h-horizon);

  zBuffer = new Array(Math.ceil(w)).fill(Infinity);
  const fov = Math.PI/3;
  const rayCount = Math.ceil(w);
  for (let x = 0; x < rayCount; x++) {
    const rayAngle = player.angle - fov/2 + (x/rayCount)*fov;
    let dist = 0;
    const rayX = Math.cos(rayAngle), rayY = Math.sin(rayAngle);
    while (dist < 20) {
      dist += .018;
      if (isWall(player.x + rayX*dist, player.y + rayY*dist)) break;
    }
    const corrected = dist * Math.cos(rayAngle-player.angle);
    zBuffer[x] = corrected;
    const wallH = Math.min(h*2, h/corrected);
    const shade = Math.max(35, 150-corrected*8);
    const mx = Math.floor(player.x + rayX*dist), my = Math.floor(player.y + rayY*dist);
    const wallType = map[my]?.[mx] || "1";
    ctx.fillStyle = wallType === "2" ? `rgb(${shade*.75},${shade*.82},${shade*.76})`
      : wallType === "3" ? `rgb(${shade*.85},${shade*.65},${shade*.48})`
      : wallType === "4" ? `rgb(${shade*.95},${shade*.95},${shade*.75})`
      : `rgb(${shade*.72},${shade*.78},${shade*.78})`;
    ctx.fillRect(x, horizon-wallH/2, 1, wallH);
  }

  const sprites = enemies.filter(e => e.alive).map(e => {
    const dx=e.x-player.x, dy=e.y-player.y;
    const dist=Math.hypot(dx,dy);
    let angle=Math.atan2(dy,dx)-player.angle;
    while(angle<-Math.PI) angle+=Math.PI*2;
    while(angle>Math.PI) angle-=Math.PI*2;
    return { enemy:e, dist, angle };
  }).sort((a,b)=>b.dist-a.dist);

  for (const sprite of sprites) {
    if (Math.abs(sprite.angle) < fov*.75 && sprite.dist > .2 &&
        !lineBlocked(player.x, player.y, sprite.enemy.x, sprite.enemy.y)) {
      const screenX = w/2 + Math.tan(sprite.angle)*w/(2*Math.tan(fov/2));
      const size = Math.min(h*1.5, h/sprite.dist*.65);
      const y = h*.5-size*.5;
      const left = screenX-size*.25, right = screenX+size*.25;
      if (right >= 0 && left <= w) {
        for (let sx=Math.max(0,left); sx<Math.min(w,right); sx++) {
          if (sprite.dist < zBuffer[Math.floor(sx)]) drawEnemy(screenX, y, size, sprite.enemy.hp);
        }
      }
    }
  }

  const weaponW = Math.min(w*.38, 260), weaponH = weaponW*.72;
  ctx.save();
  ctx.translate(w/2, h-weaponH*.12);
  ctx.fillStyle="#22272a";
  ctx.beginPath(); ctx.moveTo(-weaponW*.28,0); ctx.lineTo(-weaponW*.16,-weaponH*.62); ctx.lineTo(weaponW*.12,-weaponH*.62); ctx.lineTo(weaponW*.34,0); ctx.fill();
  ctx.fillStyle="#5b6264"; ctx.fillRect(-weaponW*.12,-weaponH*.76,weaponW*.24,weaponH*.22);
  if (flash) {
    ctx.fillStyle=`rgba(255,220,120,${flash})`;
    ctx.beginPath(); ctx.moveTo(-weaponW*.04,-weaponH*.82); ctx.lineTo(weaponW*.16,-weaponH*1.18); ctx.lineTo(weaponW*.08,-weaponH*.76); ctx.fill();
  }
  ctx.restore();
}

function drawEnemy(cx, top, size, hp) {
  ctx.fillStyle="#1d1f22";
  ctx.fillRect(cx-size*.09, top+size*.18, size*.18, size*.34);
  ctx.fillStyle="#bd5b4b";
  ctx.fillRect(cx-size*.13, top+size*.48, size*.08, size*.28);
  ctx.fillRect(cx+size*.05, top+size*.48, size*.08, size*.28);
  ctx.fillStyle="#d58a72";
  ctx.beginPath(); ctx.arc(cx, top+size*.12, size*.095, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle="#20252a"; ctx.fillRect(cx-size*.15, top+size*.4, size*.3, size*.08);
  ctx.fillStyle="#e54e45"; ctx.fillRect(cx-size*.18, top-size*.02, size*.36*(hp/100), size*.025);
}

let last = performance.now();
function loop(now) {
  if (!running) return;
  const dt = Math.min(.05, (now-last)/1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
