/* ==================================================================
   BATTLE – DIỄN BIẾN
   Vào trận, bắt đầu, vòng cập nhật mỗi khung (updateBattle: đợt địch, pet, địch), tổng kết, về phòng chờ.
   Cuối file: nối nút bấm với hàm.
   ================================================================== */

function btOpen(){
  if(BT.phase !== 'off' || (typeof PETS === 'undefined') || !PETS.length) return;
  BT.phase = 'entering';
  if(MENU.open) setMenuOpen(false);
  // màn hình chờ (dùng lại makeLoader của phòng chờ): nạp xong map + địch + ảnh MỌI pet rồi mới vào trận
  const L = makeLoader(), bar = L.querySelector('#ld-bar'), txt = L.querySelector('#ld-txt'), pct = L.querySelector('#ld-pct');
  L.firstChild.textContent = '⚔️ Chuẩn bị vào trận';
  btPreload((done, total, label) => {
    const p = Math.round(done / total * 100); bar.style.width = p + '%'; pct.textContent = p + '%'; if(label) txt.textContent = label;
  }).catch(e => console.error('[battle]', e)).then(() => {
    try{ btEnterScene(); }catch(e){ console.error('[battle]', e); }
    txt.textContent = 'Sẵn sàng!'; bar.style.width = '100%'; pct.textContent = '100%';
    L.style.opacity = '0'; setTimeout(() => L.remove(), 450);
  });
}
// đổi sang map chiến đấu (chạy khi màn hình chờ đang che toàn màn hình)
function btEnterScene(){
  BT.map = btMapId();
  BT.lobby = ACTIVE_MAP;
  BT.snap = PETS.map(p => ({p, map:p.map, x:p.x, y:p.y}));
  if(VIEW.overview) setOverview(false);
  PETS.forEach(p => { p.map = null; p.selected = false; p.target = null; p.isAttacking = false; p.hasFired = false; p.bdead = false; });
  PROJECTILES.length = 0; EXPLOSIONS.length = 0;
  BT.enemies = []; BT.shots = []; BT.fx = []; BT.bolts = []; BT.rings = [];
  setActiveMap(BT.map);
  BT.phase = 'pick';   // chọn pet trước (pick.js), xong mới sang 'prep'
  $b('bt-open').style.display = 'none';
  btPickShow();
}

// ============ BẮT ĐẦU ============
async function btStart(){
  if(BT.phase !== 'prep') return;
  const pets = btPlaced(); if(!pets.length){ toast('Hãy đặt ít nhất 1 pet'); return; }
  const go = $b('bt-go'); go.disabled = true; go.textContent = 'Đang tải…';
  await Promise.all(pets.map(btReady));
  go.textContent = 'Bắt đầu';
  // chỉ số trận = chỉ số theo cấp x synergy của đội hình
  BT.syn = btSynergies(pets);
  pets.forEach(p => {
    const s = btStat(p.def);
    BT.syn.forEach(y => { const m = y.mods; if(m.hpMul) s.hp = Math.round(s.hp * m.hpMul); if(m.dmgMul) s.dmg = Math.round(s.dmg * m.dmgMul); if(m.crit) s.crit += m.crit; if(m.def) s.def += m.def; });
    p.bst = s; p.bmax = p.bhp = s.hp; p.bdead = false; p.btNext = 0; p.btHit = false; p.btAimed = false; p.selected = false; p.target = null;
    p._bspd = s.spd; p.btHome = {x:p.x, y:p.y}; p.btTgt = null; p.btTgtT = 0; p.btCast = null; p.guardUntil = 0; p.skillReadyAt = BT.nowT + 2;   // skill sẵn sàng sau 2 giây
  });
  BT.snapPlaced = pets.length; BT.stat = {}; pets.forEach(p => BT.stat[p.def.name] = {dmg:0});
  BT.kills = 0; BT.total = BATTLE_CFG.waves.reduce((a,w)=>a+w.count, 0);
  BT.mode = 'attack'; BT.focus = null; BT.bossKilled = false; BT.bolts = []; BT.rings = [];
  BT.waveIdx = 0; BT.waveState = 'rest'; BT.restUntil = BT.nowT + 1.5; BT.spawned = 0; BT.elapsed = 0; BT.enemies = []; BT.shots = []; BT.fx = [];
  $b('bt-bar').style.display = 'none'; $b('bt-hud').style.display = 'block';
  BT.phase = 'fight';
  btSkillBarBuild(pets);
  btBanner('Sẵn sàng!');
}

// ============ VÒNG CẬP NHẬT (gọi từ main.js mỗi khung) ============
function updateBattle(t, dt){
  BT.nowT = t;
  if(BT.phase === 'off'){ if(OV.style.display !== 'none') OV.style.display = 'none'; return; }
  if(BT.bannerT > 0){ BT.bannerT -= dt; if(BT.bannerT <= 0) $b('bt-banner').style.display = 'none'; }
  if(BT.phase === 'pick' || BT.phase === 'prep' || BT.phase === 'fight'){
    if(VIEW.overview) setOverview(false);
    if(ACTIVE_MAP !== BT.map) setActiveMap(BT.map);
  }
  if(BT.phase === 'fight') btFight(t, dt);
  { let n = 0; for(const f of BT.fx){ f.life -= dt; f.y -= 40*dt; if(f.life > 0) BT.fx[n++] = f; } BT.fx.length = n; }
  btUpdateRings(dt);
  if(BT.phase === 'fight') btSkillBarUpdate(t);
  btDraw(t);
}
function btFight(t, dt){
  BT.elapsed += dt;
  const W = BATTLE_CFG.waves, alive = BT.enemies.filter(e => !e.die).length;
  // --- đợt địch ---
  if(BT.waveIdx < W.length){
    const w = W[BT.waveIdx];
    if(BT.waveState === 'rest'){
      if(t >= BT.restUntil){ BT.waveState = 'spawn'; BT.spawned = 0; BT.nextAt = t; btBanner(w.name ? 'Đợt ' + (BT.waveIdx+1) + ' / ' + W.length + ' — ' + w.name : 'Đợt ' + (BT.waveIdx+1) + ' / ' + W.length); }
    } else if(BT.waveState === 'spawn'){
      if(t >= BT.nextAt && BT.spawned < w.count){ btSpawnEnemy(w.type, w.hpMul ?? (1 + BATTLE_CFG.hpGrow*BT.waveIdx)); BT.spawned++; BT.nextAt = t + w.gap; }
      if(BT.spawned >= w.count) BT.waveState = 'clear';
    } else if(BT.waveState === 'clear' && alive === 0){ if(BT.waveIdx < W.length - 1 && btWaveReward()) btBanner('Hoàn thành đợt! Pet hồi 20% máu'); BT.waveIdx++; BT.waveState = 'rest'; BT.restUntil = t + BATTLE_CFG.waveRest; }
  }
  // --- pet (AI + đòn đánh: battle/ai.js) ---
  for(const p of PETS) btPetTick(p, t, dt);
  // --- địch ---
  BT.enemies.forEach(e => btUpdateEnemy(e, t, dt));
  BT.enemies = BT.enemies.filter(e => !e.dead);
  btUpdateShots(t, dt);
  btUpdateBolts(t, dt);
  // --- kết thúc ---
  const left = BT.total - BT.kills, myAlive = btPlaced().filter(p => !p.bdead).length;
  const hud = 'Đợt ' + Math.min(BT.waveIdx+1, W.length) + '/' + W.length + '  ·  Địch còn: ' + left + '  ·  Pet: ' + myAlive + '/' + BT.snapPlaced;
  if(hud !== BT._hud){ BT._hud = hud; $b('bt-hud').textContent = hud; }
  if(myAlive === 0) btEnd(false);
  else if(BT.waveIdx >= W.length && BT.enemies.length === 0) btEnd(true);
}

// ============ TỔNG KẾT + VỀ PHÒNG CHỜ ============
function btEnd(win){
  BT.phase = 'result'; BT.shots = []; BT.bolts = []; BT.rings = []; $b('bt-hud').style.display = 'none'; $b('bt-skills').style.display = 'none';
  const mm = Math.floor(BT.elapsed/60), ss = Math.floor(BT.elapsed%60);
  const used = PETS.filter(p => BT.stat[p.def.name] && p.bmax);
  // EXP: mọi pet tham chiến (kể cả pet đã ngã) nhận như nhau; thua thì nhân hệ số expLose
  const expGain = Math.round((BT.kills * LEVEL_CFG.expKill + (win ? LEVEL_CFG.expWin : 0) + (BT.bossKilled ? LEVEL_CFG.expBoss : 0)) * (win ? 1 : LEVEL_CFG.expLose));
  const lvUp = {}; used.forEach(p => { lvUp[p.def.name] = petAddExp(p.def.name, expGain); });
  const rw = btRewards(win, BT.kills, BT.bossKilled), bm = btMapId();   // phần thưởng + ghi nhận cho nhiệm vụ / thành tựu (progress.js)
  resAdd(rw); track('kill', BT.kills, bm); if(win) track('win', 1, bm); if(BT.bossKilled) track('boss', 1, bm);
  savePetLv();
  const rows = used.map(p => { const u = lvUp[p.def.name], up = u.to > u.from;
    return `<tr><td>${esc(p.def.name)}</td><td>${Math.round(BT.stat[p.def.name].dmg)}</td><td>${p.bdead ? '✖' : Math.round(p.bhp) + '/' + p.bmax}</td><td>${up ? `<b style="color:#ffd54a">⬆ Lv ${u.from}→${u.to}</b>` : 'Lv ' + u.to}${u.need ? ` <small style="opacity:.75">${u.exp}/${u.need}</small>` : ' <small style="opacity:.75">MAX</small>'}</td></tr>`; }).join('');
  $b('bt-res').innerHTML = `<div class="card"><h2>${win ? '🏆 Chiến thắng!' : '💀 Thất bại'}</h2>
    <div>⏱ Thời gian: <b>${mm}:${String(ss).padStart(2,'0')}</b></div>
    <div>👾 Hạ gục: <b>${BT.kills}/${BT.total}</b> địch</div>
    <div>🐾 Pet sống sót: <b>${used.filter(p=>!p.bdead).length}/${used.length}</b></div>
    ${BT.bossKilled ? '<div>👑 Đã hạ <b>Vua Zombie</b> (+' + LEVEL_CFG.expBoss + ' EXP)</div>' : ''}
    <div>🎁 Phần thưởng: <b style="color:#ffd54a">${resText(rw) || '—'}</b></div>
    <div>✨ Mỗi pet nhận: <b style="color:#ffd54a">+${expGain} EXP</b></div>
    <table><tr><th>Pet</th><th>Sát thương</th><th>Máu</th><th>Cấp</th></tr>${rows}</table>
    <button class="bt-btn" id="bt-back" style="background:linear-gradient(180deg,#6fd13e,#3d9a1e)">Về phòng chờ</button></div>`;
  $b('bt-res').style.display = 'flex';
  $b('bt-back').onclick = btExit;
}
function btExit(){
  if(BT.phase !== 'result' && BT.phase !== 'prep' && BT.phase !== 'pick') return;
  BT.phase = 'leaving'; BT.chosen = null; $b('bt-pick').style.display = 'none'; $b('bt-sp').style.display = 'none'; BT.paused = false; $b('bt-res').style.display = 'none'; $b('bt-bar').style.display = 'none'; $b('bt-hud').style.display = 'none'; $b('bt-skills').style.display = 'none';
  btFade(()=>{
    BT.snap.forEach(s => { const p = s.p; Object.assign(p, {map:s.map, x:s.x, y:s.y, vx:0, vy:0, target:null, isAttacking:false, hasFired:false, attackTime:0, bdead:false, btAimed:false, selected:false, idleUntil:0, nextTurn:0, bst:null, _bspd:1, btCast:null, btTgt:null, guardUntil:0, _autoGo:false}); if(p.tvx !== undefined){ p.tvx = 0; p.tvy = 0; } });
    PROJECTILES.length = 0; EXPLOSIONS.length = 0; BT.enemies = []; BT.shots = []; BT.fx = []; BT.bolts = []; BT.rings = []; BT.focus = null;
    setActiveMap(BT.lobby);
    BT.phase = 'off'; $b('bt-open').style.display = '';
    try{ saveGame(); }catch(e){}
    toast('Đã về phòng chờ');
  });
}

// ============ NỐI NÚT VỚI HÀM ============
$b('bt-open').addEventListener('click', btOpen);
$b('bt-quit').addEventListener('click', ()=>{ if(BT.phase === 'prep') btExit(); });
$b('bt-go').addEventListener('click', btStart);
