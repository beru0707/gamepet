/* ==================================================================
   CẤU HÌNH – VAI TRÒ PET + SKILL + HIỆU ỨNG + SYNERGY
   Mỗi pet có 1 vai trò (ROLES) và 1 skill chủ động (SKILLS). Chỉ số cấp 1 của pet = chỉ số gốc của vai trò + phần ghi đè riêng.
   Chỉ số (đều là số cấp 1, xem btStat ở battle/state.js để biết cách nhân theo cấp):
     hp · dmg · range (tầm đánh, px) · cd (giây giữa 2 đòn thường) · spd (nhân tốc độ đi trong trận) · def (giảm sát thương nhận: dmg x 100/(100+def))
     crit (tỉ lệ chí mạng 0..1, chí mạng x1.5) · skillCd (nhân thời gian hồi skill: 1 = bình thường, 0.8 = hồi nhanh hơn 20%)
   Thêm pet mới: chỉ cần thêm 1 dòng vào PET_PROFILE (không cần viết logic riêng cho pet).
   ================================================================== */

// type đòn thường: 'strike' = chém cận chiến trúng tối đa `hits` địch trong tầm · 'bolt' = bắn quả cầu bay tự đuổi theo mục tiêu (speed px/giây, radius > 0 = nổ lan)
// ai: cách chọn mục tiêu — 'nearest' gần nhất · 'weakest' ưu tiên địch yếu máu / địch bắn xa · 'threat' ưu tiên địch bắn xa và boss
const ROLES = {
  tank:     {label:'Tank',     icon:'🛡️', desc:'Nhiều HP, chống chịu tốt, giữ chân địch',
             base:{hp:190, dmg:9,  range:130, cd:1.8, spd:.85, def:35, crit:.03}, attack:{type:'strike', hits:2}, ai:'nearest'},
  warrior:  {label:'Chiến binh', icon:'⚔️', desc:'Sát thương cận chiến ổn định',
             base:{hp:120, dmg:15, range:150, cd:1.4, spd:1,   def:15, crit:.08}, attack:{type:'strike', hits:3}, ai:'nearest'},
  mage:     {label:'Pháp sư',  icon:'🔮', desc:'Đánh xa, gây sát thương phép',
             base:{hp:80,  dmg:17, range:380, cd:1.9, spd:.9,  def:5,  crit:.10}, attack:{type:'bolt', speed:560, radius:0, col:'#7fd0ff'}, ai:'threat'},
  assassin: {label:'Sát thủ',  icon:'🗡️', desc:'Sát thương rất cao, máu thấp, nhanh nhẹn',
             base:{hp:70,  dmg:24, range:140, cd:1.0, spd:1.35,def:5,  crit:.25}, attack:{type:'strike', hits:1}, ai:'weakest'},
  support:  {label:'Hỗ trợ',   icon:'💚', desc:'Hồi máu và hỗ trợ đồng đội',
             base:{hp:95,  dmg:8,  range:300, cd:1.7, spd:1,   def:10, crit:.05}, attack:{type:'bolt', speed:520, radius:0, col:'#9cf08a'}, ai:'nearest'},
};

// Hồ sơ từng pet: role · skill (id trong SKILLS) · stats (ghi đè chỉ số gốc của vai trò, tuỳ chọn)
const PET_PROFILE = {
  Polar:    {role:'tank',     skill:'taunt_roar'},
  Piggy:    {role:'tank',     skill:'guard_up',     stats:{hp:170, def:28, dmg:10}},
  Teddy:    {role:'warrior',  skill:'power_strike'},
  Chicken:  {role:'warrior',  skill:'whirlwind',    stats:{hp:105, cd:1.2, dmg:13, spd:1.1}},
  Penguin:  {role:'mage',     skill:'frost_nova'},
  Ducky:    {role:'mage',     skill:'tidal_splash', stats:{hp:90, dmg:15, range:350}},
  Tanuki:   {role:'assassin', skill:'shadow_execute'},
  Reindeer: {role:'support',  skill:'heal_pulse'},
};
// Dựng PET_BATTLE (chỉ số gốc cấp 1) từ vai trò + phần ghi đè
Object.entries(PET_PROFILE).forEach(([name, P]) => { PET_BATTLE[name] = Object.assign({}, ROLES[P.role].base, P.stats || {}); });
const petProfile = def => PET_PROFILE[def.name] || null;
const petRole = def => { const P = PET_PROFILE[def.name]; return P ? ROLES[P.role] : null; };

// ============ HIỆU ỨNG TRẠNG THÁI ============
//   slow : địch đi chậm (mul) trong t giây · burn : cháy, mỗi giây trừ dps x sát thương của pet · taunt : địch chỉ nhắm vào người dùng skill
//   guard: cộng thêm def (cộng, không nhân) cho pet trong t giây
const EFFECTS = {
  slow:  {t:3,   mul:.5},
  burn:  {t:3.5, dps:.35},
  taunt: {t:3.5},
  guard: {t:5,   def:40},
};

// ============ KỸ NĂNG CHỦ ĐỘNG ============
// Dùng chung hoạt ảnh đòn đánh của pet; hiệu quả được áp dụng ở giữa hoạt ảnh (xem battle/skills.js).
//   type   : 'aoe' sát thương vùng · 'strike' đánh 1 mục tiêu · 'heal' hồi máu đồng đội · 'buff' tăng hỗ trợ đồng đội
//   center : (aoe) 'self' tâm là pet · 'enemy' tâm là cụm địch trong tầm
//   mult   : hệ số nhân sát thương (heal: nhân sát thương để ra lượng hồi)    radius : bán kính tác dụng (px)     range : tầm tung skill (px)
//   cooldown : giây hồi (x chỉ số skillCd của pet)    effect : khoá trong EFFECTS    effectOn : 'enemy' (mặc định) hoặc 'ally'
//   pick   : (strike) 'nearest' | 'weakest' | 'strongest' · execBelow / execMult : mục tiêu dưới % máu này chịu thêm hệ số
//   minHit : số địch tối thiểu để tự động tung · below : (heal) có đồng đội dưới % máu này mới tự tung · trigger : (buff) có địch trong tầm này mới tự tung
const SKILLS = {
  taunt_roar:     {id:'taunt_roar',     name:'Gầm khiêu khích', icon:'📣', type:'aoe',    center:'self',  mult:.6,  radius:230, range:230, cooldown:9,  effect:'taunt', minHit:1, desc:'Gây sát thương nhẹ và buộc địch xung quanh nhắm vào pet'},
  guard_up:       {id:'guard_up',       name:'Hộ thể',          icon:'🛡️', type:'buff',   radius:320, cooldown:12, effect:'guard', effectOn:'ally', trigger:450, desc:'Tăng mạnh phòng thủ cho cả đội trong vài giây'},
  power_strike:   {id:'power_strike',   name:'Trọng kích',      icon:'💥', type:'strike', mult:2.4, range:190, cooldown:6, pick:'strongest', desc:'Đòn nặng vào địch mạnh nhất trong tầm'},
  whirlwind:      {id:'whirlwind',      name:'Lốc xoáy',        icon:'🌪️', type:'aoe',    center:'self',  mult:1.4, radius:170, range:170, cooldown:7, minHit:2, desc:'Quay tròn gây sát thương cho mọi địch xung quanh'},
  frost_nova:     {id:'frost_nova',     name:'Bão tuyết',       icon:'❄️', type:'aoe',    center:'enemy', mult:1.3, radius:160, range:380, cooldown:8, effect:'slow', minHit:2, desc:'Vùng băng làm địch đi chậm lại'},
  tidal_splash:   {id:'tidal_splash',   name:'Sóng nước',       icon:'🌊', type:'aoe',    center:'enemy', mult:2.0, radius:130, range:350, cooldown:7, minHit:1, desc:'Cột nước nổ lớn vào cụm địch'},
  shadow_execute: {id:'shadow_execute', name:'Ám sát',          icon:'🗡️', type:'strike', mult:1.6, range:320, cooldown:5, pick:'weakest', execBelow:.35, execMult:2.2, desc:'Nhắm địch yếu nhất; dưới 35% máu chịu thêm sát thương lớn'},
  heal_pulse:     {id:'heal_pulse',     name:'Xung hồi phục',   icon:'💚', type:'heal',   mult:6,   radius:290, range:290, cooldown:8, below:.65, desc:'Hồi máu cho đồng đội xung quanh'},
};

// ============ SYNERGY ĐỘI HÌNH ============
// test(đếm theo vai trò, số vai trò khác nhau) -> true thì áp mods: hpMul · dmgMul (nhân) · crit · def (cộng)
const SYNERGIES = [
  {id:'guardian',  name:'Hộ vệ',          desc:'Tank + Hỗ trợ: +10% HP cả đội',                test:(c)=>c.tank>=1 && c.support>=1,     mods:{hpMul:1.10}},
  {id:'arcane',    name:'Cộng hưởng phép', desc:'2 Pháp sư: +10% chí mạng cả đội',              test:(c)=>c.mage>=2,                      mods:{crit:.10}},
  {id:'hunter',    name:'Săn mồi',        desc:'Sát thủ + Pháp sư: +8% sát thương cả đội',     test:(c)=>c.assassin>=1 && c.mage>=1,     mods:{dmgMul:1.08}},
  {id:'frontline', name:'Tiền tuyến',     desc:'3 Tank/Chiến binh: +8 phòng thủ cả đội',       test:(c)=>c.tank + c.warrior >= 3,        mods:{def:8}},
  {id:'balance',   name:'Cân bằng',       desc:'4 vai trò khác nhau: +5% HP và sát thương',    test:(c,n)=>n >= 4,                       mods:{hpMul:1.05, dmgMul:1.05}},
];
function btSynergies(pets){
  const c = {tank:0, warrior:0, mage:0, assassin:0, support:0}; let kinds = 0;
  pets.forEach(p => { const P = petProfile(p.def); if(P){ if(!c[P.role]) kinds++; c[P.role]++; } });
  return SYNERGIES.filter(s => s.test(c, kinds));
}
