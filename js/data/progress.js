/* ==================================================================
   DATA – TIẾN TRÌNH LÂU DÀI
   Dữ liệu người chơi (state.prog, lưu cùng game): tài nguyên, tiến hóa, thống kê, nhiệm vụ, thành tựu, quà đăng nhập, map đã mở, điểm thu thập, khám phá.
   Mọi hoạt động báo về đây qua track(loại, số lượng, map) -> cập nhật thống kê + nhiệm vụ + thành tựu. Dữ liệu cấu hình ở config/progress.js.
   Chỉ ghi vào state (saveGame lo việc lưu, tự bỏ qua khi không đổi); không đụng tới DOM trừ toast.
   ================================================================== */

// ---- thời gian (window.__NOW / __TODAY cho phép kiểm thử đổi ngày) ----
const nowMs = () => window.__NOW || Date.now();
function todayStr(){ if(window.__TODAY) return window.__TODAY; const d = new Date(nowMs()); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
function dayNum(s){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2]-1, +m[3]) / 86400000 : NaN; }
function hashStr(s){ let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---- dữ liệu mặc định + làm sạch dữ liệu đọc từ save (save cũ / hỏng / bị sửa tay đều không làm game lỗi) ----
const progDefaults = () => ({res:Object.assign({}, PROG_START), evo:{}, stats:{}, daily:{day:'', list:[]}, area:{}, ach:{}, login:{last:'', streak:0, claimed:true}, maps:{}, nodes:{}, expl:{}});
const _int = (v, max = 1e9) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
function progNormalize(raw){
  const d = progDefaults(); if(!raw || typeof raw !== 'object') return d;
  const o = (x) => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
  if(raw.res && typeof raw.res === 'object') Object.keys(RES).forEach(k => { if(k in o(raw.res)) d.res[k] = _int(raw.res[k]); });
  Object.entries(o(raw.evo)).forEach(([n, e]) => { if(e && Number.isInteger(e.s) && e.s >= 1 && e.s <= EVO_STAGES.length - 1) d.evo[n] = {s:e.s, b:(typeof e.b === 'string') ? e.b : null}; });
  Object.entries(o(raw.stats)).forEach(([k, v]) => { d.stats[k] = _int(v); });
  const dl = o(raw.daily); d.daily.day = typeof dl.day === 'string' ? dl.day : '';
  d.daily.list = (Array.isArray(dl.list) ? dl.list : []).filter(q => q && DAILY_POOL.some(x => x.id === q.id)).map(q => ({id:q.id, p:_int(q.p), c:q.c ? 1 : 0}));
  Object.entries(o(raw.area)).forEach(([k, q]) => { if(AREA_QUESTS.some(x => x.id === k) && q) d.area[k] = {p:_int(q.p), c:q.c ? 1 : 0}; });
  Object.entries(o(raw.ach)).forEach(([k, a]) => { if(ACHIEVEMENTS.some(x => x.id === k) && a) d.ach[k] = {d:a.d ? 1 : 0, c:a.c ? 1 : 0}; });
  const lg = o(raw.login); d.login = {last:typeof lg.last === 'string' ? lg.last : '', streak:_int(lg.streak, 9999), claimed:lg.claimed !== false};
  Object.entries(o(raw.maps)).forEach(([k, v]) => { if(v) d.maps[k] = true; });
  Object.entries(o(raw.nodes)).forEach(([k, v]) => { if(Number.isFinite(v)) d.nodes[k] = v; });
  const n = EXPLORE.cols * EXPLORE.rows;
  Object.entries(o(raw.expl)).forEach(([k, e]) => { if(e && typeof e.b === 'string' && e.b.length === n && /^[01]+$/.test(e.b)) d.expl[k] = {b:e.b, r:_int(e.r, 100)}; });
  return d;
}
// state.prog được tạo lười (game mới chưa có)
const PG = () => state.prog || (state.prog = progDefaults());

// ============ TÀI NGUYÊN ============
const resGet = k => PG().res[k] || 0;
const resCan = cost => Object.entries(cost || {}).every(([k, v]) => resGet(k) >= v);
function resAdd(r, mul = 1){ const R = PG().res; Object.entries(r || {}).forEach(([k, v]) => { if(k in RES) R[k] = _int((R[k] || 0) + Math.round(v * mul)); }); }
function resSpend(cost){ if(!resCan(cost)) return false; const R = PG().res; Object.entries(cost || {}).forEach(([k, v]) => { R[k] -= v; }); return true; }
const resText = r => Object.entries(r || {}).filter(([k, v]) => v && RES[k]).map(([k, v]) => RES[k].icon + v).join(' ');

// ============ THỐNG KÊ (dùng cho điều kiện mở map + thành tựu) ============
const PROG_STATS = {
  kills:     () => PG().stats.kills || 0,
  wins:      () => PG().stats.wins || 0,
  bosses:    () => PG().stats.bosses || 0,
  evolves:   () => PG().stats.evolves || 0,
  collected: () => PG().stats.collected || 0,
  fed:       () => PG().stats.fed || 0,
  maxlv:     () => Math.max(1, ...Object.values(PET_LV).map(v => v.lv || 1)),
  stage2:    () => Object.values(PG().evo).filter(e => e.s >= 2).length,
  maps:      () => MAPS.filter(m => mapUnlocked(m.id)).length,
  expl100:   () => MAPS.filter(m => explorePct(m.id) >= 100).length,
};
const progStat = k => (PROG_STATS[k] ? PROG_STATS[k]() : 0);
const STAT_KEY = {kill:'kills', win:'wins', boss:'bosses', evolve:'evolves', collect:'collected', feed:'fed'};

// ============ SỰ KIỆN: mọi hoạt động báo về đây ============
// kind: kill | win | boss | collect | feed | explore | evolve · n: số lượng · mapId: map xảy ra (cho nhiệm vụ khu vực)
function track(kind, n = 1, mapId = null){
  if(!(n > 0)) return;
  const P = PG(); if(STAT_KEY[kind]) P.stats[STAT_KEY[kind]] = (P.stats[STAT_KEY[kind]] || 0) + n;
  dailyEnsure();
  P.daily.list.forEach(q => { const D = DAILY_POOL.find(x => x.id === q.id); if(D && D.kind === kind && !q.c) q.p = Math.min(D.goal, q.p + n); });
  AREA_QUESTS.forEach(A => {
    if(A.kind !== kind || A.map !== mapId || !mapUnlocked(A.map)) return;
    const q = P.area[A.id] || (P.area[A.id] = {p:0, c:0}); if(!q.c) q.p = Math.min(A.goal, q.p + n);
  });
  achCheck();
}

// ============ THÀNH TỰU ============
function achCheck(){
  const P = PG();
  ACHIEVEMENTS.forEach(A => {
    const a = P.ach[A.id] || (P.ach[A.id] = {d:0, c:0});
    if(!a.d && progStat(A.stat) >= A.goal){ a.d = 1; if(typeof toast === 'function') toast('🏆 Thành tựu: ' + A.name); }
  });
}
function achClaim(id){
  const A = ACHIEVEMENTS.find(x => x.id === id), a = PG().ach[id]; if(!A || !a || !a.d || a.c) return false;
  a.c = 1; resAdd(A.reward); return true;
}

// ============ NHIỆM VỤ NGÀY / KHU VỰC ============
function dailyEnsure(){
  const P = PG(), day = todayStr(); if(P.daily.day === day && P.daily.list.length) return;
  const rng = mulberry32(hashStr('daily:' + day)), pool = DAILY_POOL.slice();
  for(let i = pool.length - 1; i > 0; i--){ const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  P.daily = {day, list:pool.slice(0, DAILY_COUNT).map(q => ({id:q.id, p:0, c:0}))};
}
function questClaim(kind, id){
  const P = PG(); let q, D;
  if(kind === 'daily'){ dailyEnsure(); q = P.daily.list.find(x => x.id === id); D = DAILY_POOL.find(x => x.id === id); }
  else { q = P.area[id]; D = AREA_QUESTS.find(x => x.id === id); }
  if(!q || !D || q.c || q.p < D.goal) return false;
  q.c = 1; resAdd(D.reward); return true;
}

// ============ QUÀ ĐĂNG NHẬP ============
function loginUpdate(){
  const L = PG().login, today = todayStr(); if(L.last === today) return;
  const gap = dayNum(today) - dayNum(L.last);
  L.streak = (gap === 1 ? L.streak : 0) + 1;   // liên tiếp thì cộng dồn, bỏ lỡ (hoặc lần đầu) thì về ngày 1
  L.last = today; L.claimed = false;
}
const loginDay = () => ((Math.max(1, PG().login.streak) - 1) % LOGIN_REWARDS.length);
function loginClaim(){
  const L = PG().login; if(L.claimed) return false;
  L.claimed = true; resAdd(LOGIN_REWARDS[loginDay()]); return true;
}

// ============ MỞ KHÓA MAP ============
const mapUnlocked = id => !MAP_RULES[id] || !!PG().maps[id];
const mapNeedsMet = id => (MAP_RULES[id] ? MAP_RULES[id].need : []).every(n => progStat(n.stat) >= n.goal);
const mapCanUnlock = id => !!MAP_RULES[id] && !mapUnlocked(id) && mapNeedsMet(id) && resCan(MAP_RULES[id].cost);
function mapUnlock(id){
  if(!mapCanUnlock(id)) return false;
  resSpend(MAP_RULES[id].cost); PG().maps[id] = true; achCheck(); return true;
}

// ============ THƯỞNG SAU TRẬN ============
function btRewards(win, kills, boss){
  const R = PROG_REWARD, k = win ? 1 : R.loseMul;
  return {coin:Math.round((kills * R.coinKill + (win ? R.coinWin : 0) + (boss ? R.coinBoss : 0)) * k), food:win ? R.foodWin : 0, gem:boss ? R.gemBoss : 0};
}

// ============ SỐ LƯỢNG VIỆC CÓ THỂ NHẬN (chấm đỏ trên nút nhiệm vụ) ============
function progClaimable(){
  const P = PG(); dailyEnsure(); let n = P.login.claimed ? 0 : 1;
  P.daily.list.forEach(q => { const D = DAILY_POOL.find(x => x.id === q.id); if(D && !q.c && q.p >= D.goal) n++; });
  AREA_QUESTS.forEach(A => { const q = P.area[A.id]; if(q && !q.c && q.p >= A.goal) n++; });
  ACHIEVEMENTS.forEach(A => { const a = P.ach[A.id]; if(a && a.d && !a.c) n++; });
  return n;
}

// ============ KHỞI ĐỘNG (gọi sau loadGame + initPets) ============
function progInit(){
  loginUpdate(); dailyEnsure(); achCheck();
  if(!PG().login.claimed && typeof toast === 'function') setTimeout(() => toast('🎁 Có quà đăng nhập hôm nay đang chờ bạn (nút 📜)'), 2500);
}
