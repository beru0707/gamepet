/* ==================================================================
   PETS – TIẾN HÓA + CHĂM SÓC
   Đọc cấu hình ở config/progress.js (EVO_STAGES, EVO_BRANCHES, FEED). Không có logic riêng cho từng pet: nhánh tiến hóa theo VAI TRÒ (config/roles.js).
   Tiến hóa đổi: chỉ số (btStat), skill chủ động (petSkill), ngoại hình (evoScaleMul / evoVisual, vẽ ở render/pet-draw.js; chưa có sprite riêng nên dùng ngoại hình tạm).
   Dữ liệu: state.prog.evo[tên pet] = {s: giai đoạn, b: id nhánh}. Pet chưa có mục = giai đoạn 0 (không mất dữ liệu pet cũ).
   ================================================================== */

const evoOf = name => { const e = PG().evo[name]; return e ? {s:e.s, b:e.b} : {s:0, b:null}; };
const evoBranches = def => { const P = petProfile(def); return (P && EVO_BRANCHES[P.role]) || []; };
const evoBranch = def => { const e = evoOf(def.name); return e.b ? (evoBranches(def).find(b => b.id === e.b) || null) : null; };
const evoStars = def => '⭐'.repeat(evoOf(def.name).s);
// Số giai đoạn tối đa pet này tiến hóa được (pet không có vai trò thì chỉ được giai đoạn 1)
const evoMax = def => evoBranches(def).length ? EVO_STAGES.length - 1 : 1;
function evoTitle(def){
  const e = evoOf(def.name); if(!e.s) return 'Chưa tiến hóa';
  const b = evoBranch(def); return e.s >= 2 && b ? b.icon + ' ' + b.name : EVO_STAGES[e.s].name;
}

// Hệ số chỉ số của tiến hóa (giai đoạn 1 + nhánh đã chọn), btStat (battle/state.js) áp lên chỉ số theo cấp
function evoMods(def){
  const out = {hpMul:1, dmgMul:1, def:0, crit:0, range:0, spdMul:1, cdMul:1}, e = evoOf(def.name);
  const add = m => { if(!m) return; Object.entries(m).forEach(([k, v]) => { if(k.endsWith('Mul')) out[k] *= v; else out[k] += v; }); };
  if(e.s >= 1) add(EVO_STAGES[1].mods);
  if(e.s >= 2){ const b = evoBranch(def); if(b) add(b.mods); }
  return out;
}

// Skill chủ động của pet sau tiến hóa (bản sao đã chỉnh; cache theo pet + giai đoạn + nhánh)
const _skCache = {};
function petSkill(def){
  const P = petProfile(def), base = P && SKILLS[P.skill]; if(!base) return null;
  const e = evoOf(def.name), key = def.name + ':' + e.s + ':' + (e.b || '');
  if(_skCache[key]) return _skCache[key];
  const sk = Object.assign({}, base);
  const apply = m => {
    if(!m) return;
    if(m.multMul && sk.mult) sk.mult = +(sk.mult * m.multMul).toFixed(2);
    if(m.radiusMul && sk.radius) sk.radius = Math.round(sk.radius * m.radiusMul);
    if(m.rangeMul && sk.range) sk.range = Math.round(sk.range * m.rangeMul);
    if(m.cooldownMul) sk.cooldown = +(sk.cooldown * m.cooldownMul).toFixed(2);
    if(m.execMultMul && sk.execMult) sk.execMult = +(sk.execMult * m.execMultMul).toFixed(2);
    if(m.effect && !sk.effect) sk.effect = m.effect;
  };
  if(e.s >= 1) apply(EVO_STAGES[1].skill);
  if(e.s >= 2){ const b = evoBranch(def); if(b) apply(b.skill); }
  return _skCache[key] = sk;
}

// Ngoại hình tạm khi chưa có sprite tiến hóa: phóng nhẹ + quầng sáng dưới chân + đổi sắc nhẹ
function evoScaleMul(def){
  const e = evoOf(def.name); if(!e.s) return 1;
  let k = 1; for(let i = 1; i <= e.s; i++) k += EVO_STAGES[i].scale || 0; return k;
}
function evoVisual(def){
  const e = evoOf(def.name); if(!e.s) return null;
  const b = e.s >= 2 ? evoBranch(def) : null, S = EVO_STAGES[1];
  return {filter:(b && b.filter) || S.filter, aura:(b && b.aura) || S.aura};
}

// Điều kiện tiến hóa lên giai đoạn kế: {next, need, lvOk, costOk, can, done}
function evoReq(def){
  const e = evoOf(def.name), next = e.s + 1;
  if(e.s >= evoMax(def)) return {done:true, next:e.s};
  const need = EVO_STAGES[next], lvOk = petLv(def.name).lv >= need.lv, costOk = resCan(need.cost);
  return {done:false, next, need, lvOk, costOk, can:lvOk && costOk};
}
function petEvolve(name, branchId){
  if(typeof BT !== 'undefined' && BT.phase !== 'off') return false;
  const p = PETS.find(q => q.def.name === name); if(!p) return false;
  const R = evoReq(p.def); if(R.done || !R.can) return false;
  if(R.need.branch){ if(!evoBranches(p.def).some(b => b.id === branchId)) return false; }
  resSpend(R.need.cost);
  PG().evo[name] = {s:R.next, b:R.need.branch ? branchId : (evoOf(name).b || null)};
  track('evolve', 1);
  return true;
}

// ============ CHĂM SÓC: cho ăn lấy EXP ============
function petFeed(name){
  if(typeof BT !== 'undefined' && BT.phase !== 'off') return {ok:false};
  const L = petLv(name); if(L.lv >= LEVEL_CFG.max) return {ok:false, why:'max'};
  if(!resSpend(FEED.cost)) return {ok:false, why:'cost'};
  const u = petAddExp(name, FEED.exp); track('feed', 1);
  return {ok:true, up:u};
}
