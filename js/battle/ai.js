/* ==================================================================
   BATTLE – AI PET
   Chọn mục tiêu theo vai trò (có khoá mục tiêu, không đổi liên tục), chế độ lệnh (BT.mode), tự tung skill, về vị trí đội hình khi hết địch.
   Chế độ: attack (mặc định, chủ động tiến tới) · protect (chỉ đánh địch gần vị trí đội hình, không đuổi xa) ·
           focus (cả đội dồn vào BT.focus, bấm vào địch để chọn) · hold (đứng yên, chỉ đánh địch trong tầm).
   ================================================================== */

const BT_LOCK = 1.2;        // giây tối thiểu giữ 1 mục tiêu trước khi cân nhắc đổi
const BT_SWITCH_GAP = 70;   // mục tiêu mới phải tốt hơn mục tiêu cũ chừng này điểm mới đổi
const BT_PROTECT_LEASH = 420;
const BT_PROTECT_SHOOTER = 800;   // quái bắn xa trong tầm này vẫn bị đánh ở chế độ Bảo vệ

// điểm càng cao càng nên đánh. Phụ thuộc kiểu ai của vai trò (ROLES[...].ai)
function btScore(p, s, e){
  const d = Math.hypot(e.x - p.x, e.y - p.y), role = petRole(p.def), ai = role ? role.ai : 'nearest', shooter = e.T.proj ? 1 : 0;
  let v = -d;
  if(ai === 'weakest') v += (1 - e.hp / e.max) * 400 + shooter * 150;
  else if(ai === 'threat') v += shooter * 220 + (e.T.boss ? 100 : 0);
  return v;
}
function btPickTarget(p, s, t){
  const mode = BT.mode, home = p.btHome || p;
  if(mode === 'focus' && BT.focus && btAlive(BT.focus)) return BT.focus;
  const cur = p.btTgt;
  const ok = e => {
    if(!btAlive(e)) return false;
    if(mode === 'hold') return Math.hypot(e.x - p.x, e.y - p.y) <= s.range;
    if(mode === 'protect'){ const dh = Math.hypot(e.x - home.x, e.y - home.y); return dh <= BT_PROTECT_LEASH || (!!e.T.proj && dh <= BT_PROTECT_SHOOTER); }   // không đuổi địch cận chiến ra xa, nhưng vẫn xử lý quái bắn xa
    return true;
  };
  const curOk = cur && ok(cur);
  if(curOk && t < (p.btTgtT || 0)) return cur;   // đang trong thời gian khoá
  let best = null, bv = -1e9;
  for(const e of BT.enemies){ if(!ok(e)) continue; const v = btScore(p, s, e); if(v > bv){ bv = v; best = e; } }
  if(curOk && best !== cur && bv - btScore(p, s, cur) < BT_SWITCH_GAP) best = cur;   // chưa đủ lý do để đổi
  if(best !== cur){ p.btTgt = best; }
  p.btTgtT = t + BT_LOCK;
  return best;
}

// Quyết định hành động của 1 pet do AI điều khiển: skill > đòn thường > tiến tới > về chỗ
function btPetThink(p, s, t){
  const e = btPickTarget(p, s, t);
  const P = petProfile(p.def), sk = P && SKILLS[P.skill];
  if(sk && t >= (p.skillReadyAt || 0)){
    const plan = btSkillPlan(p, s, sk, t, false);
    if(plan && btCast(p, s, sk, plan, t)) return;
  }
  if(e){
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if(d <= s.range){
      if(p._autoGo){ p.target = null; p._autoGo = false; }
      if(t >= (p.btNext || 0)){ triggerAttack(p); p.btNext = t + s.cd; }
    } else if(BT.mode !== 'hold'){   // còn xa: đi tới điểm cách địch ~70% tầm đánh
      const k = (d - s.range * .7) / d;
      p.target = {x:p.x + (e.x - p.x) * k, y:p.y + (e.y - p.y) * k}; p._autoGo = true; p.idleUntil = 0; p.nextTurn = 0;
    } else if(p._autoGo){ p.target = null; p._autoGo = false; }
  } else if(BT.mode !== 'hold' && p.btHome){   // hết địch: về vị trí đội hình
    if(Math.hypot(p.btHome.x - p.x, p.btHome.y - p.y) > 50){ p.target = {x:p.btHome.x, y:p.btHome.y}; p._autoGo = true; p.idleUntil = 0; p.nextTurn = 0; }
    else if(p._autoGo){ p.target = null; p._autoGo = false; }
  } else if(p._autoGo){ p.target = null; p._autoGo = false; }
}

// Cập nhật 1 pet trong trận mỗi khung (gọi từ btFight)
function btPetTick(p, t, dt){
  if(p.map !== BT.map || p.bdead) return;
  const s = p.bst || btStat(p.def);
  // người chơi chọn pet / tắt tự động: bỏ đường đi tự động
  if((p.selected || !BT.auto) && p._autoGo){ p.target = null; p._autoGo = false; }
  if(BT.auto && !p.selected && !p.isAttacking && p.def.attackAnimFrames) btPetThink(p, s, t);
  if(!p.manual && !p.isAttacking && !p.target) p.idleUntil = Math.max(p.idleUntil || 0, t + .3);   // đứng giữ chỗ
  if(p.isAttacking){
    if(!p.btAimed){   // vừa bắt đầu đòn: tự quay + ngắm vào mục tiêu (ưu tiên mục tiêu đang khoá, rồi địch gần nhất trong tầm)
      const kd = p.atkKind || 'attack', c = p.btCast;
      const reach = (kd !== 'attack' && p.def[kd+'BallFrames']) ? (p.def[kd+'Reach'] ?? 650) : (c ? (c.sk.range ?? s.range) : s.range);
      let e = c && c.plan.enemy && btAlive(c.plan.enemy) ? c.plan.enemy : (p.btTgt && btAlive(p.btTgt) && Math.hypot(p.btTgt.x-p.x, p.btTgt.y-p.y) <= reach + 30 ? p.btTgt : btNearestEnemy(p.x, p.y, reach));
      if(e){ p.facingLeft = e.x < p.x; p.dir = dirOf(e.x - p.x, e.y - p.y); p.target = {x:e.x, y:e.y}; }
      p.btAimed = true;
    }
    const kind = p.atkKind || 'attack';
    if(kind !== 'attack' && p.def[kind+'BallFrames']){ /* skill1 có quả cầu (sprite riêng): sát thương tính lúc nổ (battleOnBlast) */ }
    else if(kind !== 'attack'){   // skill1 của sprite riêng: sát thương lan quanh pet ở giữa hoạt ảnh (skill1Dmg = hệ số nhân, skill1Range = tầm; mặc định x2 sát thương, tầm x1.3)
      if(!p.btHit && p.attackFrame >= Math.floor((p.def[kind+'AnimFrames'] || 10)*.5)){
        p.btHit = true; const R = p.def[kind+'Range'] ?? s.range*1.3, D = s.dmg * (p.def[kind+'Dmg'] ?? 2);
        BT.enemies.forEach(e => { if(!e.die && Math.hypot(e.x-p.x, e.y-p.y) <= R) btHurtEnemy(e, D, p); });
      }
    } else if(!p.def.fireball && !p.btHit && p.attackFrame >= Math.floor((p.def.attackAnimFrames || 10)*.5)){   // đòn / skill theo vai trò: áp ở giữa hoạt ảnh
      p.btHit = true; btPetAct(p, s, t);
    }
    return;
  }
  if(p.btAimed){ p.target = null; p.btAimed = false; }
  p.btHit = false;
}

// ---- chế độ lệnh + chọn mục tiêu bằng cách bấm vào địch ----
function btSetMode(m){
  BT.mode = m; if(m !== 'focus') BT.focus = null;
  if(typeof btSkillBarSync === 'function') btSkillBarSync();
}
// bấm vào 1 con địch trên map -> cả đội tập trung đánh nó (chế độ 'focus'). Trả về true nếu đã nhận cú bấm.
function btClickEnemy(pos){
  if(BT.phase !== 'fight' || BT.paused) return false;
  let hit = null;
  BT.enemies.forEach(e => {
    if(!btAlive(e)) return;
    const h = e.T.h * .75;
    if(Math.abs(pos.x - e.x) < h * .35 && pos.y > e.y - h && pos.y < e.y + 25 && (!hit || e.y > hit.y)) hit = e;
  });
  if(!hit) return false;
  BT.focus = hit; btSetMode('focus'); toast('🎯 Tập trung: ' + (hit.T.name || hit.type));
  return true;
}
