/* ==================================================================
   BATTLE – SKILL + ĐÒN THƯỜNG THEO VAI TRÒ
   Đọc cấu hình ở config/roles.js (ROLES, SKILLS, EFFECTS). Không có logic riêng cho từng pet:
   pet chỉ khai vai trò + id skill, ở đây áp dụng theo `type` của skill.
   Luồng: AI / phím 1 / nút skill -> btCast (kích hoạt hoạt ảnh đòn đánh) -> tới giữa hoạt ảnh btPetAct (áp hiệu quả).
   ================================================================== */

// ---- sát thương: chí mạng x1.5 ----
function btRoll(s, mult){ const crit = Math.random() < s.crit; return {d: s.dmg * mult * (crit ? 1.5 : 1), crit}; }
const btAlive = e => !e.die && !e.dead;
function btRing(x, y, r, col, life, fill){ BT.rings.push({x, y, r, life:life || .45, max:life || .45, col, fill:!!fill}); }

// ---- hiệu ứng lên địch / đồng đội ----
function btEffectEnemy(e, key, t, pet, s){
  const E = EFFECTS[key]; if(!E) return;
  if(key === 'slow') e.slowUntil = t + E.t;
  else if(key === 'burn'){ e.burnUntil = t + E.t; e.burnDps = s.dmg * E.dps; e.burnPet = pet; }
  else if(key === 'taunt'){ e.tauntUntil = t + E.t; e.tauntBy = pet; if(e.st === 'attack' && !e.T.boss){ e.st = 'move'; e.tm = 0; } }
}

// ---- kế hoạch tung skill: trả về {x, y, enemy?} nếu ĐÁNG tung lúc này, không thì null ----
function btSkillPlan(p, s, sk, t, force){
  const E = BT.enemies, R = sk.range ?? s.range;
  if(sk.type === 'aoe'){
    if(sk.center === 'self'){
      let n = 0; E.forEach(e => { if(btAlive(e) && Math.hypot(e.x-p.x, e.y-p.y) <= sk.radius) n++; });
      return (n >= (sk.minHit || 1) || force) ? {x:p.x, y:p.y} : null;
    }
    let best = null, bn = 0;   // tâm là địch trong tầm mà quanh nó có nhiều địch nhất
    E.forEach(e => {
      if(!btAlive(e) || Math.hypot(e.x-p.x, e.y-p.y) > R) return;
      let n = 0; E.forEach(o => { if(btAlive(o) && Math.hypot(o.x-e.x, o.y-e.y) <= sk.radius) n++; });
      if(n > bn){ bn = n; best = e; }
    });
    if(best && (bn >= (sk.minHit || 1) || force)) return {x:best.x, y:best.y, enemy:best};
    return force ? {x:p.x + (p.facingLeft ? -110 : 110), y:p.y} : null;
  }
  if(sk.type === 'strike'){
    let best = null, bv = -1e9;
    E.forEach(e => {
      if(!btAlive(e)) return; const d = Math.hypot(e.x-p.x, e.y-p.y); if(d > R) return;
      const v = sk.pick === 'weakest' ? -e.hp / e.max * 1000 - d * .1 : sk.pick === 'strongest' ? e.max - d * .1 : -d;
      if(v > bv){ bv = v; best = e; }
    });
    return best ? {x:best.x, y:best.y, enemy:best} : (force ? {x:p.x, y:p.y} : null);
  }
  if(sk.type === 'heal'){
    let hurt = false;
    PETS.forEach(q => { if(q.map === BT.map && !q.bdead && q.bmax && q.bhp / q.bmax < (sk.below ?? .65) && Math.hypot(q.x-p.x, q.y-p.y) <= sk.radius) hurt = true; });
    return (hurt || force) ? {x:p.x, y:p.y} : null;
  }
  if(sk.type === 'buff'){
    const near = BT.enemies.some(e => btAlive(e) && Math.hypot(e.x-p.x, e.y-p.y) <= (sk.trigger || 450));
    return (near || force) ? {x:p.x, y:p.y} : null;
  }
  return null;
}
// ---- kích hoạt skill: dùng hoạt ảnh đòn đánh, hiệu quả áp ở giữa hoạt ảnh (btPetAct) ----
function btCast(p, s, sk, plan, t){
  if(!p.def.attackAnimFrames || p.isAttacking || p.bdead) return false;
  p.btCast = {sk, plan}; p.skillReadyAt = t + sk.cooldown * s.skillCd; p.btAimed = false;
  triggerAttack(p);
  if(!p.isAttacking){ p.btCast = null; p.skillReadyAt = 0; return false; }
  return true;
}
// người chơi bấm phím 1 / nút skill: tung ngay nếu sẵn sàng (không cần đủ điều kiện tự động)
function btManualSkill(p){
  if(BT.phase !== 'fight' || BT.paused || !p || p.bdead || p.map !== BT.map) return false;
  const P = petProfile(p.def), sk = P && SKILLS[P.skill]; if(!sk) return false;
  const t = BT.nowT, s = p.bst || btStat(p.def);
  if(t < (p.skillReadyAt || 0)){ toast(sk.name + ' đang hồi'); return false; }
  const plan = btSkillPlan(p, s, sk, t, true); if(!plan) return false;
  return btCast(p, s, sk, plan, t);
}

// ---- tới giữa hoạt ảnh đánh: áp đòn thường (theo vai trò) hoặc skill đã chọn ----
function btPetAct(p, s, t){
  const c = p.btCast; p.btCast = null;
  if(c) return btApplySkill(p, s, c.sk, c.plan, t);
  const role = petRole(p.def), A = role ? role.attack : {type:'strike', hits:99};   // pet chưa có vai trò: chém mọi địch trong tầm như trước
  if(A.type === 'strike'){
    const list = [];
    BT.enemies.forEach(e => { if(btAlive(e)){ const d = Math.hypot(e.x-p.x, e.y-p.y); if(d <= s.range) list.push([d, e]); } });
    list.sort((a, b) => a[0] - b[0]);
    const tg = p.btTgt;
    if(tg && btAlive(tg)){ const i = list.findIndex(x => x[1] === tg); if(i > 0) list.unshift(list.splice(i, 1)[0]); }   // mục tiêu đang khoá luôn bị đánh đầu tiên
    list.slice(0, A.hits).forEach(([d, e]) => { const r = btRoll(s, 1); btHurtEnemy(e, r.d, p, {crit:r.crit}); });
  } else if(A.type === 'bolt'){
    let e = p.btTgt && btAlive(p.btTgt) && Math.hypot(p.btTgt.x-p.x, p.btTgt.y-p.y) <= s.range + 80 ? p.btTgt : btNearestEnemy(p.x, p.y, s.range + 80);
    if(!e) return;
    const r = btRoll(s, 1);
    BT.bolts.push({x:p.x + (p.facingLeft ? -40 : 40), y:p.y - 45, tgt:e, tx:e.x, ty:e.y, speed:A.speed, dmg:r.d, crit:r.crit, pet:p, col:A.col, radius:A.radius || 0, life:2.5});
  }
}
function btApplySkill(p, s, sk, plan, t){
  const name = sk.icon + ' ' + sk.name; btFx(p.x, p.y - 120, name, '#fff');
  if(sk.type === 'aoe'){
    const cx0 = sk.center === 'self' ? p.x : plan.x, cy0 = sk.center === 'self' ? p.y : plan.y;
    btRing(cx0, cy0, sk.radius, sk.effect === 'slow' ? '#7fd0ff' : '#ffb347', .5, true);
    BT.enemies.forEach(e => {
      if(!btAlive(e) || !btInEll(e.x - cx0, e.y - cy0, sk.radius * 1.15)) return;
      const r = btRoll(s, sk.mult); btHurtEnemy(e, r.d, p, {crit:r.crit});
      if(sk.effect && sk.effectOn !== 'ally') btEffectEnemy(e, sk.effect, t, p, s);
    });
  } else if(sk.type === 'strike'){
    let e = plan.enemy && btAlive(plan.enemy) ? plan.enemy : btNearestEnemy(p.x, p.y, sk.range);
    if(!e) return;
    let m = sk.mult; if(sk.execBelow && e.hp / e.max < sk.execBelow) m *= sk.execMult;
    const r = btRoll(s, m); btHurtEnemy(e, r.d, p, {crit:r.crit});
    btRing(e.x, e.y, 60, '#ffffff', .3);
    if(sk.effect) btEffectEnemy(e, sk.effect, t, p, s);
  } else if(sk.type === 'heal'){
    btRing(p.x, p.y, sk.radius, '#8dff9a', .6, true);
    PETS.forEach(q => {
      if(q.map !== BT.map || q.bdead || !q.bmax || Math.hypot(q.x-p.x, q.y-p.y) > sk.radius) return;
      const amt = Math.min(q.bmax - q.bhp, s.dmg * sk.mult); if(amt <= 0) return;
      q.bhp += amt; btFx(q.x, q.y - 100, '+' + Math.round(amt), '#8dff9a');
      if(BT.stat[p.def.name]) BT.stat[p.def.name].heal = (BT.stat[p.def.name].heal || 0) + amt;
    });
  } else if(sk.type === 'buff'){
    btRing(p.x, p.y, sk.radius, '#ffd54a', .6, true);
    PETS.forEach(q => { if(q.map === BT.map && !q.bdead && Math.hypot(q.x-p.x, q.y-p.y) <= sk.radius) q.guardUntil = t + EFFECTS[sk.effect].t; });
  }
}

// ---- quả cầu của pháp sư / hỗ trợ: tự đuổi theo mục tiêu, trúng thì gây sát thương (radius > 0: nổ lan) ----
function btUpdateBolts(t, dt){
  const B = BT.bolts; let n = 0;
  for(let i = 0; i < B.length; i++){
    const b = B[i];
    if(b.tgt && btAlive(b.tgt)){ b.tx = b.tgt.x; b.ty = b.tgt.y - b.tgt.T.h * .4; }
    const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy) || 1, step = b.speed * dt;
    b.life -= dt;
    if(d <= step + 18){
      if(b.radius > 0) BT.enemies.forEach(e => { if(btAlive(e) && Math.hypot(e.x-b.tx, e.y-b.ty) <= b.radius) btHurtEnemy(e, b.dmg, b.pet, {crit:b.crit}); });
      else if(b.tgt && btAlive(b.tgt)) btHurtEnemy(b.tgt, b.dmg, b.pet, {crit:b.crit});
      btRing(b.tx, b.ty, 36, b.col, .25);
      b.life = 0;
    } else { b.x += dx / d * step; b.y += dy / d * step; }
    if(b.life > 0) B[n++] = b;
  }
  B.length = n;
}
function btUpdateRings(dt){
  const R = BT.rings; let n = 0;
  for(let i = 0; i < R.length; i++){ const r = R[i]; r.life -= dt; if(r.life > 0) R[n++] = r; }
  R.length = n;
}

// ---- thưởng sau mỗi đợt: hồi 20% máu cho pet còn sống ----
function btWaveReward(){
  let any = false;
  PETS.forEach(p => {
    if(p.map !== BT.map || p.bdead || !p.bmax) return;
    const amt = Math.min(p.bmax - p.bhp, p.bmax * .2); if(amt <= 0) return;
    p.bhp += amt; btFx(p.x, p.y - 100, '+' + Math.round(amt), '#8dff9a'); any = true;
  });
  return any;
}
