/* ==================================================================
   BATTLE – THANH ĐỘI HÌNH / SKILL TRONG TRẬN
   Dưới màn hình khi đang đánh: 4 nút lệnh (Tấn công · Bảo vệ · Tập trung · Giữ vị trí) và thẻ từng pet:
   vai trò, thanh máu, nút skill có đếm ngược hồi. Bấm nút skill = tung ngay (cũng là phím 1 cho pet đang chọn).
   Chỉ ghi DOM khi giá trị thay đổi.
   ================================================================== */

const BT_MODES = [['attack','⚔️','Tấn công','Chủ động tiến tới địch'], ['protect','🛡️','Bảo vệ','Chỉ đánh địch gần vị trí đội hình'], ['focus','🎯','Tập trung','Cả đội dồn vào địch bạn bấm vào'], ['hold','✋','Giữ vị trí','Đứng yên, chỉ đánh địch trong tầm']];
let BT_SK_MIN = false;   // thanh đang thu gọn (chỉ còn nút lệnh)
let BT_SK = [];   // [{p, hp, btn, cd, last:{hp, cd, dead}}]

function btSkillBarBuild(pets){
  const box = $b('bt-skills'); box.innerHTML = ''; BT_SK = [];
  const modes = document.createElement('div'); modes.className = 'sk-modes';
  BT_MODES.forEach(m => { const b = document.createElement('button'); b.className = 'sk-mode'; b.dataset.m = m[0]; b.title = m[2] + ': ' + m[3]; b.textContent = m[1]; modes.appendChild(b); });
  box.appendChild(modes);
  const row = document.createElement('div'); row.className = 'sk-pets';
  pets.forEach(p => {
    const role = petRole(p.def), P = petProfile(p.def), sk = P && SKILLS[P.skill];
    const c = document.createElement('div'); c.className = 'sk-card'; c.dataset.i = PETS.indexOf(p);
    c.title = (role ? role.label + ' — ' + role.desc : p.def.name);
    c.appendChild(thumbNode(p.def));
    const nm = document.createElement('b'); nm.textContent = (role ? role.icon + ' ' : '') + p.def.name; c.appendChild(nm);
    const hp = document.createElement('div'); hp.className = 'sk-hp'; const hi = document.createElement('i'); hp.appendChild(hi); c.appendChild(hp);
    const btn = document.createElement('button'); btn.className = 'sk-btn'; btn.disabled = !sk;
    btn.title = sk ? sk.name + ' — ' + sk.desc : 'Không có skill';
    btn.innerHTML = (sk ? sk.icon : '—') + '<em></em>'; c.appendChild(btn);
    row.appendChild(c); BT_SK.push({p, hi, btn, cd:btn.querySelector('em'), card:c, last:{hp:-1, cd:-1, dead:null}});
  });
  box.appendChild(row);
  const syn = document.createElement('div'); syn.className = 'sk-syn';   // huy hiệu synergy: tên đầy đủ ở tooltip
  syn.textContent = BT.syn.length ? '✨ ' + BT.syn.length : '';
  syn.title = BT.syn.map(s => s.name + ': ' + s.desc).join('\n');
  modes.appendChild(syn);
  const tg = document.createElement('button'); tg.className = 'sk-toggle'; tg.title = 'Thu gọn / mở rộng thanh đội hình'; modes.appendChild(tg);
  box.classList.toggle('min', BT_SK_MIN); tg.textContent = BT_SK_MIN ? '▴' : '▾';
  box.style.display = 'flex'; btSkillBarSync();
}
function btSkillBarSync(){
  document.querySelectorAll('#bt-skills .sk-mode').forEach(b => b.classList.toggle('on', b.dataset.m === BT.mode));
}
function btSkillBarUpdate(t){
  for(const r of BT_SK){
    const p = r.p, L = r.last, frac = p.bmax ? Math.round(Math.max(0, p.bhp) / p.bmax * 100) : 0;
    if(L.hp !== frac){ L.hp = frac; r.hi.style.width = frac + '%'; }
    const dead = !!p.bdead; if(L.dead !== dead){ L.dead = dead; r.card.classList.toggle('dead', dead); r.btn.disabled = dead || r.btn.title === 'Không có skill'; }
    const left = Math.max(0, Math.ceil((p.skillReadyAt || 0) - t));
    if(L.cd !== left){ L.cd = left; r.cd.textContent = left > 0 ? left : ''; r.btn.classList.toggle('cd', left > 0); }
    const sel = !!p.selected; if(L.sel !== sel){ L.sel = sel; r.card.classList.toggle('sel', sel); }
  }
}
$b('bt-skills').addEventListener('click', e => {
  const m = e.target.closest('.sk-mode'); if(m){ btSetMode(m.dataset.m); return; }
  const tg = e.target.closest('.sk-toggle'); if(tg){ BT_SK_MIN = !BT_SK_MIN; $b('bt-skills').classList.toggle('min', BT_SK_MIN); tg.textContent = BT_SK_MIN ? '▴' : '▾'; return; }
  const b = e.target.closest('.sk-btn'), c = e.target.closest('.sk-card'); if(!c) return;
  const p = PETS[+c.dataset.i]; if(!p || BT.phase !== 'fight') return;
  if(b){ btManualSkill(p); return; }
  const was = p.selected; PETS.forEach(q => q.selected = false); p.selected = !was && !p.bdead;   // bấm thẻ pet = chọn / bỏ chọn để tự điều khiển
});
