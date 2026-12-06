/* ==================================================================
   BATTLE – ĐỊCH + SÁT THƯƠNG
   Nạp ảnh địch, sinh địch, tìm mục tiêu, trừ máu địch / pet, nổ lan của quả cầu lửa,
   AI của địch (đi tới pet gần nhất -> tấn công / ném đá / đập đất có cảnh báo -> nghỉ), đạn của quái bắn xa, giai đoạn của boss.
   ================================================================== */

// Trả về Promise (chỉ nạp 1 lần, các lần sau dùng lại kết quả). Quái biến thể (T.base) dùng chung ảnh của loại gốc.
function btLoadEnemies(){
  if(BT.enemyLoad) return BT.enemyLoad;
  const jobs = [];
  Object.entries(ENEMY_TYPES).forEach(([k,T])=>{
    if(T.base) return;
    const set = BT.frames[k] = {};
    Object.entries(T.sheets || {}).forEach(([name, spec]) => jobs.push(loadSheet(spec).then(fr => { set[name] = fr || false; if(!fr) console.warn('[BATTLE] không đọc được', spec.src, '– dùng hình tạm'); })));
  });
  return BT.enemyLoad = Promise.all(jobs).then(() => { Object.entries(ENEMY_TYPES).forEach(([k,T]) => { if(T.base) BT.frames[k] = BT.frames[T.base]; }); });
}

// ============ ĐỊCH ============
// x, y (tuỳ chọn): vị trí xuất hiện (quái được triệu hồi); không có thì xuất hiện ở rìa map
function btSpawnEnemy(typeKey, hpMul, x, y){
  const T = ENEMY_TYPES[typeKey]; if(!T) return;
  if(x === undefined){
    const side = T.boss ? 2 : Math.floor(Math.random()*3);
    if(side === 0){ x = 70; y = 220 + Math.random()*680; } else if(side === 1){ x = CW-70; y = 220 + Math.random()*680; } else { x = T.boss ? CW/2 : 200 + Math.random()*(CW-400); y = 190; }
  }
  const hp = Math.round(T.hp * hpMul);
  // st: move (đứng / đi / chạy, xem gait) · attack · hurt · cast (đang tụ lực đập đất) · recover (nghỉ sau đập).  Chết: die > 0 (đếm ngược), dk = kiểu chết (dead | dead2)
  const e = {type:typeKey, T, x, y, hp, max:hp, st:'move', gait:'walk', tm:0, cool:1, face:x < CW/2 ? 1 : -1, seed:Math.random()*10, flash:0, hurtCd:0, die:0, dieMax:0, dk:'dead', dead:false, hit:false, born:0,
             spdMul:1, phase:0, slowUntil:0, burnUntil:0, burnDps:0, burnAcc:0, burnPet:null, tauntUntil:0, tauntBy:null, sp:null, spCd:0, cast:null};
  if(T.special){ e.sp = Object.assign({}, T.special); e.spCd = T.special.cd * .5; }
  BT.enemies.push(e);
  return e;
}
function btNearestPet(x, y, maxD){
  let best = null, bd = maxD ?? 1e9;
  for(const p of PETS){ if(p.map !== BT.map || p.bdead) continue; const d = Math.hypot(p.x-x, p.y-y); if(d < bd){ bd = d; best = p; } }
  return best;
}
// Địch bị khiêu khích thì chỉ nhắm vào người khiêu khích (nếu còn sống), ngược lại nhắm pet gần nhất
function btEnemyTarget(e, t){
  if(e.tauntUntil > t && e.tauntBy && !e.tauntBy.bdead && e.tauntBy.map === BT.map) return e.tauntBy;
  return btNearestPet(e.x, e.y);
}
function btNearestEnemy(x, y, maxD){
  let best = null, bd = maxD;
  for(const e of BT.enemies){ if(e.die) continue; const d = Math.hypot(e.x-x, e.y-y); if(d < bd){ bd = d; best = e; } }
  return best;
}
function btFx(x, y, txt, col){ BT.fx.push({x, y, txt, col, life:.9, max:.9}); }
// opt: {crit} chí mạng (chữ vàng) · {dot} sát thương theo thời gian (bỏ qua giáp, không làm địch giật mình)
function btHurtEnemy(e, dmg, pet, opt){
  if(e.die) return;
  const T = e.T, dot = opt && opt.dot, crit = opt && opt.crit;
  if(T.armor && !dot) dmg = dmg * 100 / (100 + T.armor);
  e.hp -= dmg; if(!dot) e.flash = .12;
  btFx(e.x, e.y - T.bar, (crit ? '💥' : '') + Math.round(dmg), crit ? '#ffd54a' : dot ? '#ff9a4a' : '#fff');
  if(pet && BT.stat[pet.def.name]) BT.stat[pet.def.name].dmg += dmg;
  if(e.hp <= 0){
    e.hp = 0; BT.kills++; if(T.boss) BT.bossKilled = true;
    e.dk = (T.anim.dead2 && Math.random() < .5) ? 'dead2' : 'dead';   // 2 kiểu ngã, chọn ngẫu nhiên
    const D = T.anim[e.dk]; e.dieMax = e.die = D.n / D.fps + 1;       // phát hết hoạt ảnh chết, nằm thêm 0.5s rồi mờ dần 0.5s
    e.st = 'dead';
    return;
  }
  if(T.phases){ const nx = T.phases[e.phase]; if(nx && e.hp / e.max <= nx.at){ e.phase++; btEnemyPhase(e, nx); } }
  if(!dot && !T.boss && e.st === 'move' && e.hurtCd <= 0 && T.anim.hurt){   // giật mình (boss không bị giật; không ngắt đòn đang tung, tối đa 1 lần / 1.2s để không bị khóa cứng)
    e.st = 'hurt'; e.tm = 0; e.hurtCd = 1.2;
  }
}
// Boss sang giai đoạn mới: tăng tốc, đổi thông số đập đất, triệu hồi đệ, báo bằng banner
function btEnemyPhase(e, ph){
  if(ph.speedMul) e.spdMul *= ph.speedMul;
  if(ph.special && e.sp) Object.assign(e.sp, ph.special);
  if(ph.summon){
    BT.total += ph.summon.count;
    for(let i = 0; i < ph.summon.count; i++){ const a = i / ph.summon.count * 6.283; btSpawnEnemy(ph.summon.type, 1, Math.max(80, Math.min(CW-80, e.x + Math.cos(a)*150)), Math.max(180, Math.min(960, e.y + Math.sin(a)*90))); }
  }
  if(ph.banner) btBanner(ph.banner);
  BT.rings.push({x:e.x, y:e.y, r:300, life:.6, max:.6, col:'#ff7a2c'});
}
// Sát thương lên pet: giảm theo phòng thủ (def gốc theo cấp/synergy + hiệu ứng Hộ thể). Thanh máu tính sau giảm.
function btHurtPet(p, dmg, t){
  if(p.bdead) return;
  const bs = p.bst, def = (bs ? bs.def : 0) + (p.guardUntil > t ? EFFECTS.guard.def : 0);
  dmg = Math.max(1, dmg * 100 / (100 + def));
  p.bhp -= dmg; p.btFlash = t + .25;
  p.hurtAt = t; p.hurtKind = (p.def.ex && p.def.ex.dizzy && p.bhp > 0 && p.bhp < p.bmax * .3) ? 'dizzy' : 'hurt';   // máu thấp -> choáng
  btFx(p.x, p.y - 90, '-' + Math.round(dmg), '#ff6b6b');
  if(p.bhp <= 0){ p.bhp = 0; p.bdead = true; p.deadAt = t; p.isAttacking = false; p.selected = false; p.btCast = null; btFx(p.x, p.y - 60, '💀', '#fff'); }
}
// Móc vào spawnExplosion (pets.js): quả cầu lửa nổ -> gây sát thương lan cho địch trong bán kính (dành cho pet có sprite quả cầu riêng)
function battleOnBlast(x, y, map, def, kind = 'attack'){
  if(BT.phase !== 'fight' || map !== BT.map || !def) return;
  const s = btStat(def), pet = {def};
  const R = kind === 'attack' ? BATTLE_CFG.blastRadius : (def[kind+'Range'] ?? BATTLE_CFG.blastRadius);   // skill: range = bán kính nổ
  const D = s.dmg * (kind === 'attack' ? 1 : (def[kind+'Dmg'] ?? 2));                                   // skill: dmg = hệ số nhân
  BT.enemies.forEach(e => { if(!e.die && Math.hypot(e.x-x, e.y-y) <= R) btHurtEnemy(e, D, pet); });
}

// ============ ĐẠN CỦA QUÁI BẮN XA (Skeleton ném đá) ============
// Bay thẳng tới chỗ pet đứng lúc ném (không đuổi theo): pet kịp chạy đi thì ném trượt; trúng pet nào trên đường thì pet đó chịu.
function btEnemyShoot(e, tg){
  const P = e.T.proj, sx = e.x + e.face * P.dx, sy = e.y - P.dy, tx = tg.x, ty = tg.y - 40, d = Math.hypot(tx - sx, ty - sy) || 1;
  BT.shots.push({x:sx, y:sy, vx:(tx - sx)/d * P.speed, vy:(ty - sy)/d * P.speed, rot:0, life:P.life ?? 2, dmg:e.T.dmg, type:e.type, P});
}
function btUpdateShots(t, dt){
  const S = BT.shots; let n = 0;
  for(let i = 0; i < S.length; i++){
    const s = S[i];
    s.x += s.vx * dt; s.y += s.vy * dt; s.rot += (s.P.spin || 0) * dt; s.life -= dt;
    for(const p of PETS){
      if(p.map !== BT.map || p.bdead) continue;
      if(Math.hypot(s.x - p.x, s.y - (p.y - 40)) < 36){ btHurtPet(p, s.dmg, t); s.life = 0; break; }
    }
    if(s.x < -60 || s.x > CW + 60 || s.y < -60 || s.y > CH + 60) s.life = 0;
    if(s.life > 0) S[n++] = s;
  }
  S.length = n;
}

// ============ AI ============
// điểm (dx, dy) có nằm trong hình elip nền (rộng r, cao r*.55 để khớp góc nhìn của map) không
const btInEll = (dx, dy, r) => (dx/r)*(dx/r) + (dy/(r*.55))*(dy/(r*.55)) <= 1;
function btUpdateEnemy(e, t, dt){
  if(e.die){ e.die -= dt; if(e.die <= 0) e.dead = true; return; }
  e.born += dt; e.flash = Math.max(0, e.flash - dt); e.hurtCd = Math.max(0, e.hurtCd - dt); e.spCd -= dt;
  if(e.burnUntil > t){   // cháy: cộng dồn rồi trừ máu từng cục để không hiện chữ liên tục
    e.burnAcc += e.burnDps * dt;
    if(e.burnAcc >= 2){ btHurtEnemy(e, e.burnAcc, e.burnPet, {dot:true}); e.burnAcc = 0; }
    if(e.die) return;
  }
  const T = e.T, A = T.anim, tg = btEnemyTarget(e, t); if(!tg) return;
  const dx = tg.x - e.x, dy = tg.y - e.y, d = Math.hypot(dx, dy) || 1;
  e.tm += dt;
  if(e.st === 'hurt'){   // đứng khựng cho tới hết hoạt ảnh giật mình
    if(Math.floor(e.tm * A.hurt.fps) >= A.hurt.n){ e.st = 'move'; e.tm = 0; }
    return;
  }
  if(e.st === 'cast'){   // tụ lực đập đất: vòng cảnh báo (vẽ ở battle/draw.js) cố định tại chỗ đã khoá lúc bắt đầu, hết windup mới gây sát thương
    const S = e.cast;
    if(e.tm >= S.windup){
      PETS.forEach(p => { if(p.map === BT.map && !p.bdead && btInEll(p.x - S.x, p.y - S.y, S.r)) btHurtPet(p, S.dmg, t); });
      BT.rings.push({x:S.x, y:S.y, r:S.r, life:.35, max:.35, col:'#ff5a3c', fill:true});
      e.st = 'recover'; e.tm = 0; e.cast = null;
    }
    return;
  }
  if(e.st === 'recover'){ if(e.tm >= .45){ e.st = 'move'; e.tm = 0; e.cool = Math.max(e.cool, .6); } return; }
  if(Math.abs(dx) > 4) e.face = dx < 0 ? -1 : 1;
  if(e.st === 'move'){
    e.cool -= dt;
    const stop = T.stop ?? T.range * .85;
    if(d > stop){   // đi / chạy tới mục tiêu
      const run = !!A.run && d > T.range * 1.8;
      e.gait = run ? 'run' : 'walk';
      const sp = T.speed * e.spdMul * (e.slowUntil > t ? EFFECTS.slow.mul : 1) * (run ? (T.runMul ?? 1.6) : 1), w = Math.sin(t*2 + e.seed) * .3;   // lượn nhẹ
      const ox = e.x, oy = e.y;
      e.x += (dx/d - dy/d*w) * sp * dt; e.y += (dy/d + dx/d*w) * sp * dt * .6;
      if(typeof walkable === 'function' && walkable(ox, oy) && !walkable(e.x, e.y)){ e.x = ox; e.y = oy; }   // không đi xuyên vật cản (đang đứng ngoài vùng đi được — mới xuất hiện ở rìa — thì cho đi vào)
    } else e.gait = 'idle';
    for(const o of BT.enemies){   // đẩy nhau ra để không dính thành một cục
      if(o === e || o.die) continue;
      const ox = e.x - o.x, oy = (e.y - o.y) * 1.6, od = Math.hypot(ox, oy);
      if(od > 0 && od < 46){ const k = (46 - od) / 46 * 60 * dt; e.x += ox/od * k; e.y += oy/od * k * .6; }
    }
    e.x = Math.max(60, Math.min(CW-60, e.x)); e.y = Math.max(160, Math.min(980, e.y));
    if(e.sp && e.spCd <= 0 && d <= e.sp.trigger){   // đập đất: khoá vị trí mục tiêu, hiện vòng cảnh báo
      e.st = 'cast'; e.tm = 0; e.spCd = e.sp.cd + e.sp.windup;
      e.cast = {x:tg.x, y:tg.y, r:e.sp.radius, windup:e.sp.windup, dmg:T.dmg * e.sp.dmgMul};
      return;
    }
    if(e.cool <= 0 && d <= T.range){ e.st = 'attack'; e.tm = 0; e.hit = false; }
  } else if(e.st === 'attack'){
    const a = A.attack, fi = Math.floor(e.tm * a.fps);
    if(!e.hit && fi >= a.hitAt){
      e.hit = true;
      if(T.proj) btEnemyShoot(e, tg);                                   // bắn xa: tung đạn
      else if(d < T.range * 1.4) btHurtPet(tg, T.dmg, t);               // giáp lá cà: trúng nếu pet vẫn trong tầm
    }
    if(fi >= a.n){ e.st = 'move'; e.tm = 0; e.cool = T.cd; }
  }
}
