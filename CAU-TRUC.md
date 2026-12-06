# Cấu trúc
index.html · css/ · js/ theo thứ tự nạp: config (world · pets · enemies · battle · roles · enemies.extra) → core → data → assets → pets → input → render → ui → maps → menu → battle → mobile → main.js
Đã gỡ hẳn tính năng trang trí / vẽ vùng đi. Vùng đi chỉ dùng WALK_POLY / FORBIDDEN (js/config/world.js).

Giai đoạn 2 thêm: config/roles.js, config/enemies.extra.js, battle/skills.js, battle/ai.js, battle/hud.js (nạp ngay sau battle/enemies.js).
