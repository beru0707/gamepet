/* ==================================================================
   CẤU HÌNH – TIẾN TRÌNH LÂU DÀI
   Toàn bộ DỮ LIỆU của: tài nguyên, nuôi pet, tiến hóa, mở khóa map, điểm thu thập, khám phá, nhiệm vụ, thành tựu, quà đăng nhập.
   Logic nằm ở data/progress.js · pets/evolution.js · map/nodes.js · menu/progress-view.js. Muốn cân bằng game chỉ cần sửa file này.
   Vòng chơi: đánh trận / thu thập / nhiệm vụ -> tài nguyên -> cho pet ăn (EXP) · tiến hóa pet · mở map mới -> đánh mạnh hơn.
   ================================================================== */

// ============ TÀI NGUYÊN ============
const RES = {
  coin: {icon:'🪙', name:'Xu'},
  food: {icon:'🍖', name:'Thức ăn'},
  gem:  {icon:'💎', name:'Tinh thạch'},
};
const PROG_START = {coin:100, food:6, gem:0};   // vốn ban đầu của người chơi mới

// Thưởng sau mỗi trận (thua nhận loseMul phần xu; thức ăn chỉ khi thắng; tinh thạch khi hạ boss)
const PROG_REWARD = {coinKill:2, coinWin:40, coinBoss:80, foodWin:3, gemBoss:1, loseMul:.5};

// Chăm sóc pet: cho ăn tốn thức ăn, đổi lấy EXP (cộng thẳng vào cấp của pet)
const FEED = {cost:{food:3}, exp:25};

// ============ TIẾN HÓA ============
// Giai đoạn 1: mọi pet. Giai đoạn 2: chọn 1 trong 2 nhánh theo VAI TRÒ của pet (EVO_BRANCHES[role]).
// lv = cấp tối thiểu · cost = tài nguyên tốn · scale = phóng to thêm (ngoại hình tạm: phóng nhẹ + quầng sáng + đổi sắc, chưa có sprite riêng)
// mods (chỉ số): hpMul · dmgMul (nhân) · def · crit · range (cộng) · spdMul · cdMul (nhân; cdMul < 1 = đánh nhanh hơn)
// skill (chỉnh skill chủ động của pet): multMul · radiusMul · rangeMul · cooldownMul · execMultMul (nhân) · effect (gán hiệu ứng nếu skill đang chưa có)
const EVO_STAGES = [
  null,
  {name:'Tiến hóa I', lv:8,  cost:{coin:250, gem:1}, scale:.06, filter:'saturate(1.15) brightness(1.05)', aura:'#ffd54a',
    mods:{hpMul:1.2, dmgMul:1.15, def:5}, skill:{multMul:1.2, cooldownMul:.9}},
  {name:'Tiến hóa II', lv:16, cost:{coin:800, gem:3}, scale:.06, branch:true},
];
// 2 nhánh cho mỗi vai trò: khác nhau về hướng phát triển để người chơi chọn theo đội hình
const EVO_BRANCHES = {
  tank: [
    {id:'bulwark', name:'Thành Lũy', icon:'🏰', desc:'Máu và phòng thủ rất cao, skill rộng hơn và hồi nhanh hơn',
      mods:{hpMul:1.35, def:15, spdMul:.95}, skill:{radiusMul:1.25, cooldownMul:.85}, filter:'hue-rotate(30deg) saturate(1.25)', aura:'#6fb8ff'},
    {id:'crusher', name:'Phá Giáp', icon:'🔨', desc:'Tank nhưng đánh đau: sát thương và chí mạng cao, skill mạnh hơn',
      mods:{dmgMul:1.5, hpMul:1.1, crit:.08}, skill:{multMul:1.5}, filter:'hue-rotate(-30deg) saturate(1.25)', aura:'#ff7a45'},
  ],
  warrior: [
    {id:'berserk', name:'Cuồng Chiến', icon:'🔥', desc:'Sát thương và chí mạng cao, đánh nhanh, skill gây cháy',
      mods:{dmgMul:1.3, crit:.12, cdMul:.9}, skill:{multMul:1.3, effect:'burn'}, filter:'hue-rotate(-30deg) saturate(1.3)', aura:'#ff7a45'},
    {id:'ironblade', name:'Thiết Kiếm', icon:'🛡️', desc:'Cân bằng công thủ: thêm máu và phòng thủ, skill hồi nhanh',
      mods:{hpMul:1.3, def:12, dmgMul:1.15}, skill:{cooldownMul:.8}, filter:'hue-rotate(30deg) saturate(1.2)', aura:'#6fb8ff'},
  ],
  mage: [
    {id:'archmage', name:'Đại Pháp Sư', icon:'🔮', desc:'Sát thương phép và tầm đánh tăng mạnh, skill nổ rộng hơn',
      mods:{dmgMul:1.35, range:60}, skill:{multMul:1.35, radiusMul:1.15}, filter:'hue-rotate(35deg) saturate(1.3)', aura:'#b58cff'},
    {id:'frostfire', name:'Băng Hỏa', icon:'❄️', desc:'Skill hồi rất nhanh và phủ vùng rộng, chí mạng cao',
      mods:{dmgMul:1.2, crit:.1}, skill:{cooldownMul:.7, radiusMul:1.3}, filter:'hue-rotate(-35deg) saturate(1.3)', aura:'#7fd0ff'},
  ],
  assassin: [
    {id:'shadow', name:'Bóng Đêm', icon:'🌑', desc:'Chí mạng và tốc độ vượt trội, skill hồi nhanh',
      mods:{crit:.2, spdMul:1.15, dmgMul:1.15}, skill:{cooldownMul:.8}, filter:'hue-rotate(40deg) saturate(1.2) brightness(.95)', aura:'#b58cff'},
    {id:'reaper', name:'Tử Thần', icon:'💀', desc:'Sát thương rất cao, skill hành quyết mạnh hơn nhiều, gây cháy',
      mods:{dmgMul:1.4}, skill:{multMul:1.3, execMultMul:1.4, effect:'burn'}, filter:'hue-rotate(-40deg) saturate(1.35)', aura:'#ff5a3c'},
  ],
  support: [
    {id:'saint', name:'Thánh Dược', icon:'💚', desc:'Hồi máu mạnh hơn và phủ rộng hơn, thêm máu',
      mods:{dmgMul:1.4, hpMul:1.15}, skill:{multMul:1.4, radiusMul:1.2}, filter:'hue-rotate(30deg) saturate(1.25)', aura:'#8dff9a'},
    {id:'aegis', name:'Hộ Vệ', icon:'🛡️', desc:'Bền bỉ: máu và phòng thủ cao, skill hồi nhanh',
      mods:{hpMul:1.4, def:15}, skill:{cooldownMul:.8}, filter:'hue-rotate(-30deg) saturate(1.2)', aura:'#ffd54a'},
  ],
};

// ============ MỞ KHÓA MAP ============
// Map không có trong MAP_RULES = luôn mở (Đồng cỏ, và Lửa vì là map chiến đấu). need: điều kiện (stat xem ở PROG_STATS) · cost: tài nguyên tốn khi mở.
const MAP_RULES = {
  beach: {need:[{stat:'wins',   goal:1, label:'Thắng 1 trận'}],                                                    cost:{coin:300}},
  jura:  {need:[{stat:'bosses', goal:1, label:'Hạ Vua Zombie'}, {stat:'maxlv', goal:8, label:'Có pet đạt Lv 8'}],   cost:{coin:900, gem:2}},
};

// ============ ĐIỂM THU THẬP TRÊN MAP ============
// Mỗi map có vài điểm cố định (vị trí chọn tự động trong vùng đi được, giống nhau mọi lần chơi). Pet đi ngang qua (tự đi lang thang hoặc do bạn chỉ) sẽ nhặt.
// res: {tài nguyên: [ít nhất, nhiều nhất]} · respawn: giây thật để mọc lại (lưu theo giờ thật nên cả khi tắt game vẫn tính)
const MAP_NODES = {
  grass: {icon:'🍓', label:'Bụi quả',     count:6, respawn:240, res:{food:[2,4]}},
  fire:  {icon:'🪨', label:'Quặng lửa',   count:4, respawn:300, res:{coin:[15,25]}},
  beach: {icon:'🐚', label:'Vỏ sò',       count:5, respawn:240, res:{coin:[12,20], food:[1,2]}},
  jura:  {icon:'💎', label:'Tinh thể',    count:3, respawn:900, res:{gem:[1,1], coin:[20,30]}},
};
const NODE_RADIUS = 90;   // pet cách điểm thu thập chừng này (px) thì nhặt được

// ============ KHÁM PHÁ ============
// Mỗi map chia lưới cols x rows ô; pet đi qua ô nào thì ô đó "đã khám phá". Đạt mốc % thì nhận thưởng 1 lần.
const EXPLORE = {cols:8, rows:4, milestones:[{pct:50, reward:{coin:80}}, {pct:100, reward:{coin:150, gem:1}}]};

// ============ NHIỆM VỤ ============
// kind: kill (hạ địch) · win (thắng trận) · boss (hạ boss) · collect (thu thập) · feed (cho ăn) · explore (ô mới khám phá) · evolve (tiến hóa)
const DAILY_COUNT = 3;   // mỗi ngày bốc ngẫu nhiên (cố định theo ngày) chừng này nhiệm vụ trong DAILY_POOL
const DAILY_POOL = [
  {id:'d_kill',    kind:'kill',    goal:30, text:'Hạ 30 địch',                   reward:{coin:60}},
  {id:'d_win',     kind:'win',     goal:1,  text:'Thắng 1 trận',                 reward:{coin:80, food:2}},
  {id:'d_collect', kind:'collect', goal:8,  text:'Thu thập 8 điểm tài nguyên',   reward:{food:4}},
  {id:'d_feed',    kind:'feed',    goal:3,  text:'Cho pet ăn 3 lần',             reward:{coin:50}},
  {id:'d_boss',    kind:'boss',    goal:1,  text:'Hạ boss Vua Zombie',           reward:{gem:1, coin:40}},
  {id:'d_explore', kind:'explore', goal:12, text:'Khám phá 12 ô bản đồ mới',     reward:{coin:50}},
];
// Nhiệm vụ theo khu vực: làm 1 lần, chỉ tính khi hoạt động diễn ra ở map đó (map phải được mở)
const AREA_QUESTS = [
  {id:'a_grass',   map:'grass', kind:'collect', goal:10, text:'Hái 10 bụi quả ở Đồng cỏ',           reward:{food:6, coin:60}},
  {id:'a_grass_x', map:'grass', kind:'explore', goal:20, text:'Khám phá 20 ô ở Đồng cỏ',            reward:{coin:100}},
  {id:'a_fire',    map:'fire',  kind:'win',     goal:3,  text:'Thắng 3 trận ở Lửa',                 reward:{coin:200, gem:1}},
  {id:'a_beach',   map:'beach', kind:'collect', goal:8,  text:'Nhặt 8 vỏ sò ở Bãi biển',            reward:{coin:120, food:4}},
  {id:'a_jura',    map:'jura',  kind:'collect', goal:3,  text:'Thu 3 tinh thể ở Jura Tempest',      reward:{gem:2}},
];

// ============ THÀNH TỰU ============
// stat: tên chỉ số (PROG_STATS, bên data/progress.js) · goal: mức cần đạt · reward: nhận 1 lần
const ACHIEVEMENTS = [
  {id:'first_win', icon:'🏆', name:'Chiến thắng đầu tiên', stat:'wins',      goal:1,   reward:{coin:50}},
  {id:'kill50',    icon:'👾', name:'Thợ săn zombie',       stat:'kills',     goal:50,  reward:{coin:100}},
  {id:'kill300',   icon:'☠️', name:'Kẻ hủy diệt',          stat:'kills',     goal:300, reward:{coin:200, gem:1}},
  {id:'boss',      icon:'👑', name:'Kẻ diệt vua',          stat:'bosses',    goal:1,   reward:{gem:1}},
  {id:'evo1',      icon:'⭐', name:'Lột xác',               stat:'evolves',   goal:1,   reward:{coin:100}},
  {id:'evo2',      icon:'🌟', name:'Đỉnh cao tiến hóa',    stat:'stage2',    goal:1,   reward:{gem:2}},
  {id:'collect50', icon:'🧺', name:'Người hái lượm',       stat:'collected', goal:50,  reward:{coin:100, food:5}},
  {id:'feed15',    icon:'🍖', name:'Người nuôi pet',       stat:'fed',       goal:15,  reward:{coin:80}},
  {id:'lv20',      icon:'💪', name:'Cấp tối đa',           stat:'maxlv',     goal:20,  reward:{gem:2}},
  {id:'maps',      icon:'🗺️', name:'Nhà thám hiểm',        stat:'maps',      goal:4,   reward:{gem:2, coin:200}},
  {id:'explore',   icon:'🧭', name:'Khám phá trọn vẹn',    stat:'expl100',   goal:1,   reward:{gem:1, coin:100}},
];

// ============ QUÀ ĐĂNG NHẬP (chu kỳ 7 ngày liên tiếp; bỏ lỡ 1 ngày thì về ngày 1) ============
const LOGIN_REWARDS = [
  {coin:50}, {food:5}, {coin:80}, {food:8}, {coin:120, gem:1}, {food:10}, {gem:2, coin:200},
];
