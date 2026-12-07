/* ==================================================================
   MAP – ĐIỂM THU THẬP + KHÁM PHÁ
   Điểm thu thập (MAP_NODES): vị trí chọn MỘT LẦN cho mỗi map, cố định theo tên map (cùng seed -> mọi lần chơi giống nhau), chỉ chọn chỗ đi được.
   Pet nào đi ngang (tự lang thang hoặc do bạn chỉ) cũng nhặt được; hết thì mọc lại sau `respawn` giây thật (lưu giờ thật vào save).
   Khám phá: mỗi map chia lưới ô, pet đi qua ô nào thì ô đó sáng lên; đạt mốc % nhận thưởng.
   Chỉ chạy khi ở phòng chờ (không trong trận). Vẽ điểm thu thập bằng cách bọc drawMapScene (tilemap.js đã bọc trước, file này nạp sau).
   ================================================================== */

const _nodes = {};        // map id -> [{id, x, y}] (đã chọn vị trí); chưa dựng xong tilemap thì chưa có
const NODE_FX = [];       // chữ bay "+3 🍓" (toạ độ thế giới)

// điểm (x, y) của map mid có đứng được không (không dựa vào map đang xem)
function nodeWalkOK(mid, x, y){
  const T = tmGet(mid);
  if(T) return tmStandOK(T, x, y, false) && tmWalkable(T, x - 30, y, false) && tmWalkable(T, x + 30, y, false);
  return _walkable(x, y);
}
function nodesFor(mid){
  if(_nodes[mid]) return _nodes[mid];
  const cfg = MAP_NODES[mid], M = mapById(mid); if(!cfg || !M) return (_nodes[mid] = []);
  if(M.tilemap && !tmGet(mid)) return null;   // tilemap chưa dựng xong: để lần sau
  const wb = WB(mid), rng = mulberry32(hashStr('nodes:' + mid)), list = [];
  for(let tries = 0; list.length < cfg.count && tries < 6000; tries++){
    const x = 150 + rng() * (wb.w - 300), y = 250 + rng() * (wb.h - 370);
    if(!nodeWalkOK(mid, x, y) || list.some(n => Math.hypot(n.x - x, n.y - y) < 280)) continue;
    list.push({id:mid + '#' + list.length, x:Math.round(x), y:Math.round(y)});
  }
  return (_nodes[mid] = list);
}
const nodeReady = n => (PG().nodes[n.id] || 0) <= nowMs();
const nodeLeft = n => Math.max(0, Math.ceil(((PG().nodes[n.id] || 0) - nowMs()) / 1000));   // giây nữa mọc lại

function nodeCollect(p, n, mid){
  const cfg = MAP_NODES[mid], got = {};
  Object.entries(cfg.res).forEach(([k, r]) => { got[k] = r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1)); });
  resAdd(got); PG().nodes[n.id] = nowMs() + cfg.respawn * 1000;
  NODE_FX.push({mid, x:n.x, y:n.y - 50, txt:'+' + resText(got).replace(/🪙|🍖|💎/g, m => m + ' ').replace(/ $/, '').split(' ').join(' '), life:1.4, max:1.4});
  track('collect', 1, mid);
}

// ============ KHÁM PHÁ ============
const EXPL_N = EXPLORE.cols * EXPLORE.rows;
function explorePct(mid){ const e = PG().expl[mid]; if(!e) return 0; let n = 0; for(let i = 0; i < EXPL_N; i++) if(e.b[i] === '1') n++; return Math.floor(n / EXPL_N * 100); }
function exploreMark(mid, x, y){
  const wb = WB(mid), cx = Math.min(EXPLORE.cols - 1, Math.max(0, Math.floor(x / wb.w * EXPLORE.cols))), cy = Math.min(EXPLORE.rows - 1, Math.max(0, Math.floor(y / wb.h * EXPLORE.rows)));
  const i = cy * EXPLORE.cols + cx, E = PG().expl, e = E[mid] || (E[mid] = {b:'0'.repeat(EXPL_N), r:0});
  if(e.b[i] === '1') return;
  e.b = e.b.slice(0, i) + '1' + e.b.slice(i + 1);
  track('explore', 1, mid);
  const pct = explorePct(mid);
  EXPLORE.milestones.forEach(m => {
    if(pct >= m.pct && e.r < m.pct){ e.r = m.pct; resAdd(m.reward); if(typeof toast === 'function') toast('🧭 ' + mapById(mid).name + ' ' + m.pct + '% · +' + resText(m.reward)); }
  });
}

// ============ VÒNG CẬP NHẬT (gọi từ main.js mỗi khung; quét thưa ~3 lần / giây) ============
let _progAcc = 0;
function progTick(t, dt){
  if(typeof BT !== 'undefined' && BT.phase !== 'off') return;
  for(let i = NODE_FX.length - 1; i >= 0; i--){ NODE_FX[i].life -= dt; if(NODE_FX[i].life <= 0) NODE_FX.splice(i, 1); }
  _progAcc += dt; if(_progAcc < .33) return; _progAcc = 0;
  for(const p of PETS){
    if(!p.map || p.dragging || !mapUnlocked(p.map)) continue;
    exploreMark(p.map, p.x, p.y);
    if(!MAP_NODES[p.map]) continue;
    const list = nodesFor(p.map); if(!list) continue;
    for(const n of list) if(nodeReady(n) && Math.hypot(p.x - n.x, (p.y - n.y) * 1.5) < NODE_RADIUS){ nodeCollect(p, n, p.map); }
  }
}

// ============ VẼ ============
const _drawMapScene2 = drawMapScene;
drawMapScene = function(mid, t){
  _drawMapScene2(mid, t);
  if(typeof BT !== 'undefined' && BT.phase !== 'off') return;
  const list = MAP_NODES[mid] && _nodes[mid]; if(!list) return;
  const cam = (!VIEW.overview && tmGet(mid)) ? CAM : {x:0, y:0};
  cx.save(); cx.translate(-cam.x, -cam.y); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const icon = MAP_NODES[mid].icon;
  for(const n of list){
    if(n.x < cam.x - 80 || n.x > cam.x + CW + 80 || n.y < cam.y - 120 || n.y > cam.y + CH + 80) continue;   // ngoài khung nhìn
    if(nodeReady(n)){
      const bob = Math.sin(t * 3 + n.x) * 4;
      cx.globalAlpha = .3 + .12 * Math.sin(t * 3 + n.x); cx.fillStyle = '#fff6a0'; cx.beginPath(); cx.ellipse(n.x, n.y + 4, 36, 13, 0, 0, 7); cx.fill();
      cx.globalAlpha = 1; cx.font = '46px sans-serif'; cx.fillText(icon, n.x, n.y - 24 + bob);
    } else { cx.globalAlpha = .25; cx.font = '34px sans-serif'; cx.fillText(icon, n.x, n.y - 18); cx.globalAlpha = 1; }
  }
  for(const f of NODE_FX){
    if(f.mid !== mid) continue;
    const k = 1 - f.life / f.max; cx.globalAlpha = Math.min(1, f.life * 2); cx.font = '700 30px Fredoka, sans-serif'; cx.lineWidth = 5; cx.strokeStyle = 'rgba(0,0,0,.8)'; cx.fillStyle = '#fff';
    cx.strokeText(f.txt, f.x, f.y - k * 50); cx.fillText(f.txt, f.x, f.y - k * 50);
  }
  cx.restore();
};
