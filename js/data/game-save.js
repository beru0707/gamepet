/* ==================================================================
   DATA – LƯU GAME
   Trạng thái game (dữ liệu thú, cấp độ) + lưu / tải localStorage.
   Bản lưu có số phiên bản (v). Đổi cấu trúc: tăng SAVE_VERSION và thêm 1 bước vào SAVE_MIGRATIONS.
   Bản lưu cũ (không có v) được coi là phiên bản 1 và tự nâng cấp khi tải; khóa lưu vẫn là SAVE nên không mất dữ liệu.
   ================================================================== */

const SAVE_VERSION = 3;

// GAME STATE
let state = { v:SAVE_VERSION, petsData:[], activeMap:null };
// Cấp độ + EXP của từng pet, tra theo tên: PET_LV['Chicken'] = {lv, exp}. Lưu cùng game; chưa có = cấp 1, 0 EXP.
const PET_LV = {};
function petLv(name){ return PET_LV[name] || (PET_LV[name] = {lv:1, exp:0}); }   // activeMap: map đang xem, mở lại game vào đúng map này

// ---- Nâng cấp bản lưu: SAVE_MIGRATIONS[n] đổi bản lưu từ phiên bản n lên n+1 ----
const SAVE_MIGRATIONS = {
  1: s => {   // v1 (bản gốc, chưa có số phiên bản) -> v2: chuẩn hóa kiểu dữ liệu, thêm trường v
    s.petsData = Array.isArray(s.petsData) ? s.petsData : [];
    s.petLv = (s.petLv && typeof s.petLv === 'object') ? s.petLv : {};
    return s;
  },
  2: s => {   // v2 -> v3: thêm s.prog (tài nguyên, tiến hóa, nhiệm vụ, map đã mở...). Người chơi cũ giữ nguyên quyền vào các map họ đang dùng (không bị khóa map đang có pet).
    const P = (s.prog && typeof s.prog === 'object') ? s.prog : {}; P.maps = (P.maps && typeof P.maps === 'object') ? P.maps : {};
    (s.petsData || []).forEach(x => { if(x && typeof x.map === 'string') P.maps[x.map] = true; });
    if(typeof s.activeMap === 'string') P.maps[s.activeMap] = true;
    s.prog = P; return s;
  },
};
function migrateSave(s){
  let v = Number.isInteger(s.v) && s.v >= 1 ? s.v : 1;
  if(v > SAVE_VERSION) return s;   // bản lưu từ phiên bản game mới hơn: không đụng vào, chỉ đọc phần hiểu được
  while(v < SAVE_VERSION){ const step = SAVE_MIGRATIONS[v]; if(step) s = step(s); v++; }
  s.v = SAVE_VERSION; return s;
}

// Ghi an toàn: không ném lỗi (đầy bộ nhớ / bị chặn localStorage), chỉ ghi khi nội dung thật sự đổi
let _lastSaved = null, _saveWarned = false;
function writeSave(obj){
  let json; try { json = JSON.stringify(obj); } catch(e){ return false; }
  if(json === _lastSaved) return true;
  try { localStorage.setItem(SAVE, json); _lastSaved = json; return true; }
  catch(e){ if(!_saveWarned){ _saveWarned = true; console.warn('[SAVE] không ghi được localStorage:', e); } return false; }
}
function readSave(){
  try { return localStorage.getItem(SAVE); } catch(e){ return null; }
}

function saveGame(){
  state.v = SAVE_VERSION;
  state.petsData = PETS.map(p => ({id:p.def.name, x:Math.round(p.x), y:Math.round(p.y), map:p.map}));
  state.petLv = PET_LV;
  writeSave(state);
}
// Lưu riêng cấp độ (kể cả khi đang trong trận, lúc saveGame bị chặn) để không mất EXP nếu tải lại ở màn kết quả
function savePetLv(){
  let s = {}; try { s = JSON.parse(readSave() || '{}') || {}; } catch(e){ s = {}; }
  s.v = SAVE_VERSION; s.petLv = PET_LV; s.prog = state.prog;
  writeSave(s);
}
function loadGame(){
  const raw = readSave(); if(!raw) return;
  let s;
  try { s = JSON.parse(raw); if(!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('bản lưu không phải object'); }
  catch(e){   // dữ liệu hỏng: giữ lại bản sao để người chơi / dev cứu được, rồi chơi tiếp bằng dữ liệu mặc định
    console.warn('[SAVE] bản lưu hỏng, chuyển sang bản dự phòng:', e);
    try { localStorage.setItem(SAVE + '_corrupt', raw); } catch(_){}
    return;
  }
  s = migrateSave(s);
  if(Array.isArray(s.petsData)) state.petsData = s.petsData.filter(x => x && typeof x === 'object');
  if(typeof s.activeMap === 'string') state.activeMap = s.activeMap;
  if(s.petLv && typeof s.petLv === 'object') Object.keys(s.petLv).forEach(k => { const v = s.petLv[k]; if(v && v.lv) PET_LV[k] = {lv:Math.min(LEVEL_CFG.max, Math.max(1, v.lv|0)), exp:Math.max(0, v.exp|0)}; });
  if(typeof progNormalize === 'function') state.prog = progNormalize(s.prog);   // làm sạch dữ liệu tiến trình (thiếu / hỏng -> mặc định)
  _lastSaved = raw; _savedById = null;
}
// Map đã lưu để mở lại; nếu map đó không còn trong MAPS thì dùng map đầu tiên
function savedActiveMap(){ return (state.activeMap && mapById(state.activeMap) && mapUnlocked(state.activeMap)) ? state.activeMap : MAPS[0].id; }
// Dữ liệu đã lưu của 1 thú, tra theo id (= tên). Bản lưu cũ chưa có id thì tra theo thứ tự cũ trong PET_DEF.
let _savedById = null;
function savedPet(def){
  if(!_savedById){ _savedById = {}; (state.petsData || []).forEach((s,i) => { const k = (s && s.id) || (PET_DEF[i] && PET_DEF[i].name); if(k) _savedById[k] = s; }); }
  return _savedById[def.name] || {};
}
