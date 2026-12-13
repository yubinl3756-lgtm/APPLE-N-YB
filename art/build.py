"""픽셀 아트 빌드 스크립트.

art/src/<이름>.txt 파일을 읽어 PNG로 만든다.
파일 형식:
  팔레트 줄:  <글자> <색상hex>        (예: H 2b2230)
  프레임 시작: === <프레임이름>
  그 아래 줄들: 픽셀 한 칸 = 글자 한 개. '.'은 투명.
외곽선: 투명 칸과 맞닿은 칸 바깥에 자동으로 1px 외곽선을 그린다 (대각선 포함, 모서리가 각지게).
         (그 칸 색을 어둡게 한 색. 직접 '#'로 찍은 곳은 그대로 둔다)
모든 프레임은 FRAME×FRAME 칸 안에 발끝 기준 가운데 정렬된다.
"""
import sys, os, glob
from PIL import Image

FRAME = 32          # 한 프레임 크기 (액션 동작 여유 포함)
SCALE = 12          # 미리보기 확대 배율
OUTLINE_DARK = (22, 14, 28)

def hexc(h):
    h = h.strip().lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def parse(path):
    pal, frames, cur = {'.': None}, {}, None
    for raw in open(path, encoding='utf-8'):
        line = raw.rstrip('\n')
        if line.startswith(';'): continue
        if line.startswith('==='):
            cur = line[3:].strip(); frames[cur] = []; continue
        if cur is None:
            p = line.split()
            if len(p) >= 2 and len(p[0]) == 1:
                pal[p[0]] = hexc(p[1])
        elif line.strip() and not line.startswith(';'):
            frames[cur].append(line.split(';')[0].rstrip())
    return pal, frames

def render(pal, rows):
    h = len(rows); w = max(len(r) for r in rows)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); px = im.load()
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch not in pal: raise SystemExit(f'팔레트에 없는 글자 {ch!r} (줄 {y+1})')
            c = pal[ch]
            if c: px[x, y] = c + (255,)
    return im

def outline(im):
    w, h = im.size
    big = Image.new('RGBA', (w + 2, h + 2), (0, 0, 0, 0)); big.paste(im, (1, 1))
    src = big.load(); out = big.copy(); o = out.load()
    for y in range(h + 2):
        for x in range(w + 2):
            if src[x, y][3]: continue
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w + 2 and 0 <= ny < h + 2 and src[nx, ny][3]:
                    o[x, y] = OUTLINE_DARK + (255,); break
    return out

def place(im):
    f = Image.new('RGBA', (FRAME, FRAME), (0, 0, 0, 0))
    f.paste(im, ((FRAME - im.width) // 2, FRAME - im.height - 2), im)
    return f

def build(src_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    previews = []
    for path in sorted(glob.glob(os.path.join(src_dir, '*.txt'))):
        name = os.path.splitext(os.path.basename(path))[0]
        pal, frames = parse(path)
        imgs = [place(outline(render(pal, rows))) for rows in frames.values()]
        sheet = Image.new('RGBA', (FRAME * len(imgs), FRAME), (0, 0, 0, 0))
        for i, im in enumerate(imgs): sheet.paste(im, (i * FRAME, 0))
        sheet.save(os.path.join(out_dir, f'{name}.png'))
        previews.append(imgs[0])
    # 전체 미리보기 (첫 프레임끼리, 여백을 잘라 나란히)
    bg = (38, 33, 46, 255)
    crops = [im.crop(im.getbbox()) for im in previews]
    pad = 8
    pw = sum(c.width for c in crops) + pad * (len(crops) + 1)
    ph = max(c.height for c in crops) + pad * 2
    prev = Image.new('RGBA', (pw, ph), bg)
    x = pad
    for c in crops:
        prev.paste(c, (x, ph - pad - c.height), c); x += c.width + pad
    prev = prev.resize((prev.width * SCALE, prev.height * SCALE), Image.NEAREST)
    prev.save(os.path.join(out_dir, '_preview.png'))

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    build(os.path.join(here, 'src'), os.path.join(here, 'characters'))
    print('ok')
