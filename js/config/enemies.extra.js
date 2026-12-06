/* ==================================================================
   CẤU HÌNH – QUÁI BIẾN THỂ + BOSS
   Các loại quái dưới đây DÙNG LẠI sprite của Zombie / Skeleton (khai trong enemies.data.js), chỉ khác chỉ số, cỡ, màu và cơ chế.
   Khi có sprite riêng, đổi `base` thành loại mới trong enemies.data.js. Không có đường dẫn ảnh mới ở file này.
   Trường thêm so với loại gốc:
     base    : loại quái gốc cho sprite (btLoadEnemies dùng chung ảnh, không nạp lại)
     k       : nhân cỡ vẽ (và độ cao thanh máu) so với loại gốc · filter : bộ lọc màu CSS để phân biệt · armor : giáp (giảm sát thương nhận: dmg x 100/(100+armor))
     special : {cd, windup, radius, dmgMul, trigger} — đòn đập đất có CẢNH BÁO: vòng đỏ hiện `windup` giây rồi mới gây sát thương, pet kịp chạy khỏi vòng thì né được
     boss, barW : boss hiện thanh máu to và tên · phases : mốc máu (tỉ lệ) kích hoạt giai đoạn mới: speedMul, special (ghi đè), summon {type,count}, banner
   ================================================================== */
function enemyVariant(base, o){
  const B = ENEMY_TYPES[base], k = o.k || 1;
  return Object.assign({}, B, o, {base, h:B.h * k, bar:B.bar * k});
}
Object.assign(ENEMY_TYPES, {
  runner: enemyVariant('zombie', {name:'Zombie chạy', k:.85, hp:38, dmg:7, speed:92, range:80, cd:.8, filter:'hue-rotate(85deg) saturate(1.3)'}),
  brute:  enemyVariant('zombie', {name:'Zombie khổng lồ', k:1.3, hp:240, dmg:16, speed:34, range:110, cd:2.2, armor:15, filter:'hue-rotate(200deg) saturate(1.2)',
            special:{cd:7, windup:.9, radius:150, dmgMul:1.5, trigger:230}}),
  archer: enemyVariant('skeleton', {name:'Xạ thủ xương', k:.9, hp:42, dmg:7, speed:58, range:600, stop:420, cd:1.25, filter:'hue-rotate(-60deg) saturate(1.3)',
            proj:Object.assign({}, ENEMY_TYPES.skeleton.proj, {speed:560, size:28})}),
  zombie_king: enemyVariant('zombie', {name:'Vua Zombie', k:1.9, hp:1100, dmg:22, speed:38, range:140, cd:2.0, armor:20, boss:true, barW:170,
            filter:'hue-rotate(280deg) saturate(1.4)',
            special:{cd:6, windup:1.1, radius:200, dmgMul:1.4, trigger:300},
            phases:[
              {at:.6, speedMul:1.3,  summon:{type:'runner', count:3}, banner:'Vua Zombie nổi giận!'},
              {at:.3, speedMul:1.25, special:{cd:4, windup:.9, radius:260}, summon:{type:'runner', count:4}, banner:'Vua Zombie điên cuồng!'},
            ]}),
});
