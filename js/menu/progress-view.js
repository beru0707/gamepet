/* ==================================================================
   MENU – TIẾN TRÌNH: THANH TÀI NGUYÊN · TAB NHIỆM VỤ · KHỐI CHĂM SÓC / TIẾN HÓA · THÔNG TIN KHÓA MAP
   Chỉ dựng giao diện từ dữ liệu (data/progress.js, pets/evolution.js); bấm nút -> gọi hàm ở đó rồi vẽ lại.
   Các nút dùng thuộc tính data-pact (khác data-act của menu/body.js) nên hai bộ xử lý không đụng nhau.
   ================================================================== */

// ---------- thanh tài nguyên góc trái trên (chỉ ghi DOM khi giá trị đổi) + chấm đỏ trên nút nhiệm vụ ----------
const _resBar = document.createElement('div'); _resBar.id = 'res-bar'; document.body.appendChild(_resBar);
let _resTxt = '', _dot = null;
function resBarRender(){
  const txt = Object.keys(RES).map(k => `<span title="${RES[k].name}">${RES[k].icon} <b>${resGet(k)}</b></span>`).join('');
  if(txt !== _resTxt){ _resTxt = txt; _resBar.innerHTML = txt; }
  const n = progClaimable() > 0, b = document.getElementById('tm-quests');
  if(b && n !== _dot){ _dot = n; b.classList.toggle('dot', n); }
}
setInterval(resBarRender, 500);

const _pr = (cost, have) => Object.entries(cost).map(([k, v]) => { const ok = (have ? have(k) : resGet(k)) >= v; return `<span style="color:${ok ? '#9be45a' : '#ff8a70'}">${RES[k].icon}${v}</span>`; }).join(' ');
const _chk = (ok, t) => `<span style="color:${ok ? '#9be45a' : '#ff8a70'}">${ok ? '✓' : '✗'} ${t}</span>`;
const pbtn = (cls, act, txt, sub, dis, extra = '') => `<button class="gm-btn ${cls}" data-pact="${act}" ${extra} ${dis ? 'disabled' : ''}>${txt}${sub ? `<small>${sub}</small>` : ''}</button>`;

// ---------- chi tiết pet: chăm sóc + tiến hóa ----------
function petCareHTML(p){
  const d = p.def, e = evoOf(d.name), R = evoReq(d), L = petLv(d.name), idle = BT.phase === 'off';
  let info;
  if(R.done) info = `⭐ <b>${esc(evoTitle(d))}</b> · đã tiến hóa tối đa`;
  else info = `${e.s ? `<b>${esc(evoTitle(d))}</b> → ` : ''}<b>${esc(R.need.name)}</b>: ${_chk(R.lvOk, 'Lv ' + R.need.lv)} · ${_pr(R.need.cost)}`;
  let brDesc = '';
  if(!R.done && R.need.branch) brDesc = evoBranches(d).map(b => `<br><small>${b.icon} <b>${esc(b.name)}</b>: ${esc(b.desc)}</small>`).join('');
  const feed = pbtn('green', 'feed', 'CHO ĂN', `${resText(FEED.cost)} · +${FEED.exp} EXP`, !idle || L.lv >= LEVEL_CFG.max || !resCan(FEED.cost));
  let evo = '';
  if(!R.done){
    if(R.need.branch) evo = evoBranches(d).map(b => pbtn('red', 'evolve', `${b.icon} ${esc(b.name)}`, 'Tiến hóa', !idle || !R.can, `data-b="${b.id}" title="${esc(b.desc)}"`)).join('');
    else evo = pbtn('red', 'evolve', '⭐ TIẾN HÓA', '', !idle || !R.can);
  }
  return {info:`<div class="gcare">${info}${brDesc}</div>`, acts:feed + evo};
}

// ---------- danh sách map: thông tin khóa / khám phá ----------
function mapLockHTML(m){
  const R = MAP_RULES[m.id]; if(!R) return '';
  const needs = R.need.map(n => _chk(progStat(n.stat) >= n.goal, n.label)).join('<br>');
  return `🔒 Chưa mở khóa<br>Điều kiện:<br>${needs}<br>Chi phí: ${_pr(R.cost)}`;
}
function mapProgHTML(m){
  const n = MAP_NODES[m.id], pct = explorePct(m.id);
  return `<br>🧭 Khám phá: <b>${pct}%</b>${n ? `<br>${n.icon} ${esc(n.label)}: nhặt ${resText(Object.fromEntries(Object.entries(n.res).map(([k, r]) => [k, r[0] === r[1] ? r[0] : r[0] + '-' + r[1]])))} · mọc lại sau ${Math.round(n.respawn / 60)} phút` : ''}`;
}

// ---------- tab NHIỆM VỤ ----------
function questRow(icon, text, p, goal, reward, c, done, lock){
  const pct = Math.min(100, Math.round(p / goal * 100));
  return {icon, text, pct, p, goal, reward, c, done, lock};
}
function qrowHTML(r, k, id){
  const btn = r.c ? '<span class="qok">✓ Đã nhận</span>' : (r.done && !r.lock) ? pbtn('green sm', 'claim', 'NHẬN', '', false, `data-k="${k}" data-id="${id}"`) : '';
  return `<div class="qrow ${r.done && !r.c ? 'done' : ''} ${r.c ? 'claimed' : ''} ${r.lock ? 'lock' : ''}"><div class="qi">${r.icon}</div>
    <div class="qt"><b>${esc(r.text)}</b><div class="qbar"><i style="width:${r.pct}%"></i></div><small>${r.lock ? '🔒 Mở khóa map để làm' : r.p + '/' + r.goal + ' · Thưởng ' + resText(r.reward)}</small></div>${btn}</div>`;
}
function questsView(){
  const P = PG(); dailyEnsure(); const tab = MENU.fq || 'day';
  let rows = '', foot = '';
  if(tab === 'day'){
    rows = P.daily.list.map(q => { const D = DAILY_POOL.find(x => x.id === q.id); return qrowHTML(questRow('📅', D.text, q.p, D.goal, D.reward, q.c, q.p >= D.goal), 'daily', q.id); }).join('');
    foot = 'Làm mới mỗi ngày (' + esc(P.daily.day) + ')';
  } else if(tab === 'area'){
    rows = AREA_QUESTS.map(A => { const q = P.area[A.id] || {p:0, c:0}, lock = !mapUnlocked(A.map); return qrowHTML(questRow('📍', A.text, q.p, A.goal, A.reward, q.c, q.p >= A.goal, lock), 'area', A.id); }).join('');
    foot = 'Nhiệm vụ khu vực: làm một lần';
  } else {
    const done = ACHIEVEMENTS.filter(A => (P.ach[A.id] || {}).c).length;
    rows = ACHIEVEMENTS.map(A => { const a = P.ach[A.id] || {d:0, c:0}, pv = Math.min(A.goal, progStat(A.stat)); return qrowHTML(questRow(A.icon, A.name + ' — ' + achDesc(A), pv, A.goal, A.reward, a.c, !!a.d), 'ach', A.id); }).join('');
    foot = 'Đã nhận ' + done + '/' + ACHIEVEMENTS.length + ' thành tựu';
  }
  const L = P.login, day = loginDay(), days = LOGIN_REWARDS.map((r, i) => `<div class="qd ${(L.claimed ? i <= day : i < day) ? 'past' : ''} ${(!L.claimed && i === day) ? 'cur' : ''}"><b>Ngày ${i + 1}</b><span>${resText(r)}</span></div>`).join('');
  const detail = `<div class="gname">🎁 QUÀ ĐĂNG NHẬP</div>
    <div class="qdays">${days}</div>
    <div class="gdesc" style="flex:none;min-height:0">Chuỗi hiện tại: <b>${L.streak} ngày</b><br>${resList()}</div>
    <div class="gact">${pbtn('green', 'login', L.claimed ? 'ĐÃ NHẬN HÔM NAY' : 'NHẬN QUÀ', L.claimed ? 'Mai quay lại nhé' : resText(LOGIN_REWARDS[day]), L.claimed)}</div>`;
  return `<div class="gm-panel gm-list">${gFilters([['day', 'HẰNG NGÀY'], ['area', 'KHU VỰC'], ['ach', 'THÀNH TỰU']], tab, 'fq')}<div class="gm-qlist">${rows}</div><div class="gm-foot">${foot}</div></div><div class="gm-panel gm-detail">${detail}</div>`;
}
const achDesc = A => ({wins:'Thắng ' + A.goal + ' trận', kills:'Hạ ' + A.goal + ' địch', bosses:'Hạ boss', evolves:'Tiến hóa 1 pet', stage2:'Tiến hóa đủ 2 giai đoạn', collected:'Thu thập ' + A.goal + ' lần', fed:'Cho ăn ' + A.goal + ' lần', maxlv:'Pet đạt Lv ' + A.goal, maps:'Mở khóa mọi map', expl100:'Khám phá 100% một map'}[A.stat] || '');
const resList = () => Object.keys(RES).map(k => RES[k].icon + ' ' + RES[k].name + ': <b>' + resGet(k) + '</b>').join(' · ');

// ---------- xử lý nút ----------
document.getElementById('gm-body').addEventListener('click', e => {
  const a = e.target.closest('[data-pact]'); if(!a || a.disabled) return;
  a.blur();
  const p = PETS[MENU.pet], act = a.dataset.pact; let msg = null;
  switch(act){
    case 'feed': {
      if(!p) return; const r = petFeed(p.def.name);
      msg = r.ok ? `🍖 ${p.def.name} +${FEED.exp} EXP` + (r.up.to > r.up.from ? ` · lên Lv ${r.up.to}!` : '') : r.why === 'max' ? 'Pet đã đạt cấp tối đa' : r.why === 'cost' ? 'Không đủ thức ăn' : 'Không thể cho ăn lúc này';
      break; }
    case 'evolve': {
      if(!p) return; const ok = petEvolve(p.def.name, a.dataset.b);
      msg = ok ? `✨ ${p.def.name} đã tiến hóa: ${evoTitle(p.def)}` : 'Chưa đủ điều kiện tiến hóa'; break; }
    case 'claim': {
      const k = a.dataset.k, id = a.dataset.id;
      const D = k === 'daily' ? DAILY_POOL.find(x => x.id === id) : k === 'area' ? AREA_QUESTS.find(x => x.id === id) : ACHIEVEMENTS.find(x => x.id === id);
      const ok = k === 'ach' ? achClaim(id) : questClaim(k, id);
      msg = ok ? '🎁 Nhận ' + resText(D.reward) : 'Chưa hoàn thành'; break; }
    case 'login': { const r = LOGIN_REWARDS[loginDay()]; msg = loginClaim() ? '🎁 Nhận ' + resText(r) : 'Hôm nay đã nhận rồi'; break; }
    case 'unlockmap': {
      const id = a.dataset.id, m = mapById(id); if(!m) return;
      msg = mapUnlock(id) ? '🗺️ Đã mở khóa ' + m.name : 'Chưa đủ điều kiện hoặc tài nguyên'; break; }
  }
  if(msg) toast(msg);
  saveGame(); resBarRender(); renderMenu();
});
resBarRender();
