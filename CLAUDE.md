# CLAUDE.md – Ghi chú phiên làm việc (Chiến Thú Hỗn Chiến – Khu Vườn Tiến Hóa)

> Quy tắc: **cuối mỗi phiên, cập nhật mục "Nhật ký phiên" và "Việc tiếp theo" bên dưới**, để phiên sau (khi bị limit/mất ngữ cảnh) đọc là làm tiếp được.

## Dự án
- Game HTML5 Canvas + JS thuần (không Unity/Godot/Phaser). Script nạp theo thứ tự cố định trong `index.html`, biến toàn cục dùng chung.
- Repo: `beru0707/gamepet`, nhánh làm việc: `upgrade/phase1-stability`.
- Quy tắc từ người dùng: đọc code thật trước khi sửa, không viết lại game, không đường dẫn asset giả, giữ tương thích bản lưu (migration có phiên bản), không để API key ở frontend, báo cáo mỗi giai đoạn (file đổi, tính năng, lỗi đã sửa, đã/chưa test). Trả lời tiếng Việt, ngắn gọn, nói thật phần chưa test.

## Kiến trúc nhanh
- Lưu game: `js/data/game-save.js`, khóa `petmap_pure_v2`, `SAVE_VERSION = 3`, thêm bước vào `SAVE_MIGRATIONS` khi đổi cấu trúc. Trong trận `saveGame` bị chặn; kết quả trận lưu qua `savePetLv()`.
- Cấu hình dữ liệu: `js/config/roles.js` (vai trò/skill/synergy), `enemies.extra.js`, `battle.js`, `progress.js` (tài nguyên, tiến hóa, map, nhiệm vụ, thành tựu).
- Trận đánh: `js/battle/*` (state, flow, ai, skills, enemies, hud). Tiến trình: `js/data/progress.js` (`track()` là trung tâm sự kiện), `js/pets/evolution.js`, `js/map/nodes.js`, UI `js/menu/progress-view.js` + `body.js`/`menu.js`.
- Mốc test hỗ trợ: `window.__NOW/__TODAY` ghi đè ngày; `window.GAME_RUNNING` báo game đã chạy.

## Cách test
- `for f in $(find js -name '*.js'); do node --check $f; done`
- Server: `python3 -m http.server 8765` tại thư mục repo, rồi Playwright/Chromium (xem mẫu `p3b.js` trong scratchpad nếu còn).
- Push: `git -c push.negotiate=true push -u origin upgrade/phase1-stability`; kiểm tra bằng `git ls-remote --heads origin`. Cảnh báo hook "unpushed commits" thường là báo sai, so `ls-remote` với `git rev-parse HEAD`.

## Nhật ký phiên
- **P1 (888e4d1):** version hóa bản lưu + migration, ghi localStorage an toàn, sửa số sát thương không hiện.
- **P2 (c34158e, 86f267a, 79d6dbb):** vai trò pet, skill theo dữ liệu, AI chiến đấu, quái/boss mới, synergy, thanh skill gọn; sửa pet lúc ẩn lúc hiện (NaN `animPhase`).
- **P3 (25c8ab0):** tài nguyên, tiến hóa 2 giai đoạn + nhánh, cho ăn, nhiệm vụ ngày/khu vực, 11 thành tựu, quà đăng nhập 7 ngày, mở khóa map + khám phá %, bản lưu v3. Đã push.

- **P4 (đang làm):** đã chụp thử cỡ điện thoại ngang 844x390 (Playwright, isMobile): bản đồ, menu nhiệm vụ, chi tiết pet, chọn pet, HUD trận đều vừa khung; chi tiết pet/map cuộn được khi màn thấp (`@media (max-height:460px)` trong css/menu.css). đổi toàn bộ PNG -> WebP bằng `tools/to-webp.py` (54MB -> 12MB; tải trang ~11MB, 0 lỗi 404; PNG gốc giữ làm dự phòng, `tryImg` thử .webp trước rồi lùi về .png). Màn chuẩn bị trận chỉ dựng lại DOM khi trạng thái đổi (trước đây mỗi 0,6s); interval nút ⚙️ chỉ ghi DOM khi đổi. Đã chạy một trận đầy đủ (Playwright, địch bị ép chết cho nhanh): màn thưởng + cộng xu đúng.

## Chưa test / còn hở (P3)
- Trận đầy đủ đã chạy tới màn thưởng (địch bị ép chết); chưa kiểm tra điểm nhiệm vụ sau trận bằng tay.
- Chưa test riêng: đổi ngày, chuỗi đăng nhập, migration v2→v3 với bản lưu thật, nhặt điểm thu thập trên map.
- `nodeCollect` (js/map/nodes.js) dựng chữ bằng chuỗi replace/split/join rối, nên đơn giản hóa.
- Chưa thử điện thoại dọc / màn nhỏ hơn 844x390; `CAU-TRUC.md` chưa cập nhật (README đã có mục P3).

## Việc tiếp theo
1. Test nốt các mục "chưa test" ở trên.
2. **Giai đoạn 4 còn lại:** kiểm tra điện thoại dọc, đo FPS khi nhiều pet + địch, cân nhắc xóa PNG gốc khỏi bản deploy (còn làm dự phòng), interval 250ms của `mobile/layout.js` và 500ms của `resBarRender`.
