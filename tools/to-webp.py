#!/usr/bin/env python3
"""Đổi PNG -> WebP (giữ alpha). Sprite: q90; ảnh nền lớn: q85; tileset pixel-art: lossless.
Dùng: python3 tools/to-webp.py [--rewrite]   (--rewrite: sửa đường dẫn .png -> .webp trong js/css/html/json rồi báo cáo)
Không xóa PNG gốc."""
import sys, os, re
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = {'.git', 'tools', 'node_modules'}
def opts(path):
    if 'spritesheet' in path or path.startswith('assets/maps/'): return dict(lossless=True, method=6)
    if path.startswith('assets/background/'): return dict(quality=85, method=6)
    return dict(quality=90, method=6)
conv = []
for d, ds, fs in os.walk(ROOT):
    ds[:] = [x for x in ds if x not in SKIP]
    for f in fs:
        if not f.lower().endswith('.png'): continue
        p = os.path.join(d, f); rel = os.path.relpath(p, ROOT).replace(os.sep, '/')
        out = p[:-4] + '.webp'
        if not os.path.exists(out) or os.path.getsize(out) == 0 or os.path.getmtime(out) < os.path.getmtime(p):
            Image.open(p).convert('RGBA').save(out + '.tmp', 'WEBP', **opts(rel)); os.replace(out + '.tmp', out)   # ghi tạm rồi đổi tên: bị ngắt giữa chừng không để lại file rỗng
        conv.append(rel)
a = sum(os.path.getsize(os.path.join(ROOT, r)) for r in conv); b = sum(os.path.getsize(os.path.join(ROOT, r[:-4] + '.webp')) for r in conv)
print(f'{len(conv)} ảnh: {a/1e6:.1f}MB -> {b/1e6:.1f}MB')
if '--rewrite' in sys.argv:
    n = 0
    for d, ds, fs in os.walk(ROOT):
        ds[:] = [x for x in ds if x not in SKIP]
        for f in fs:
            if not f.endswith(('.js', '.css', '.html', '.json')): continue
            p = os.path.join(d, f); s = open(p, encoding='utf8').read(); t = s
            for r in conv:
                t = t.replace(r, r[:-4] + '.webp')
            if t != s: open(p, 'w', encoding='utf8').write(t); n += 1
    print('đã sửa', n, 'file')
