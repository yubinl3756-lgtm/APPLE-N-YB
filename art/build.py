"""픽셀 아트 빌드 스크립트 (부위 조립 방식).

캐릭터마다 두 파일을 쓴다.
  src/<이름>.parts.txt  색 팔레트 + 부위(머리, 몸통, 팔, 다리…)를 픽셀 하나하나 글자로 그린 것
  src/<이름>.anim.txt   동작별 프레임: 각 프레임에 어떤 부위를 어디에 놓을지 적은 것

부위 파일 형식
  <글자> <색hex>            팔레트 ('.'은 투명)
  @tone <이름> A>B C>D ...  색 바꾸기 규칙 (예: 뒤쪽 팔다리를 어둡게)
  === <부위이름>            그 아래 줄들이 부위 그림
동작 파일 형식
  anim <동작이름> <초당 프레임>
  frame [ms] [rot=90] [ground] [flash]  새 프레임 시작. ms: 그 프레임을 보여줄 시간, rot: 몸 전체를 시계 방향으로 돌림(공중제비),
                             ground: 돌린 몸을 공중 대신 바닥에 눕힘, flash: 맞았을 때 몸 전체를 하얗게 번쩍
  <부위> <x> <y> [tone]      부위의 왼쪽 위를 (x, y)에 놓음. 적은 순서대로 겹쳐 그림
같은 부위를 여러 동작에서 재사용하므로, 동작이 늘어나도 새로 그릴 부위만 추가하면 된다.
외곽선은 조립이 끝난 뒤 바깥쪽에 1px 자동으로 그린다.
"""
import os, glob, json
from PIL import Image

FRAME = 64
OX, OY = 8, 16      # 동작 파일 좌표(48×48 기준)를 64×64 프레임 안으로 옮기는 값. 큰 이펙트가 잘리지 않게 여백을 둔다
SCALE = 10
OUTLINE = (26, 20, 38, 255)   # 아주 까만색 대신 짙은 남색
BG = (38, 33, 46, 255)

def hexc(h):
    h = h.strip().lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) + (255,)

def parse_parts(path):
    pal, tones, parts, cur = {'.': None}, {}, {}, None
    for raw in open(path, encoding='utf-8'):
        line = raw.rstrip('\n')
        if not line.strip() or line.startswith(';'): continue
        if line.startswith('==='):
            cur = line[3:].strip(); parts[cur] = []; continue
        if line.startswith('@tone'):
            _, name, *rules = line.split()
            tones[name] = dict(r.split('>') for r in rules); continue
        if cur is None:
            k, v = line.split()[:2]; pal[k] = hexc(v)
        else:
            parts[cur].append(line.split(';')[0].rstrip())
    return pal, tones, parts

def parse_anim(path):
    anims, cur, frame = [], None, None
    for raw in open(path, encoding='utf-8'):
        line = raw.split(';')[0].strip()
        if not line: continue
        w = line.split()
        if w[0] == 'anim':
            cur = {'name': w[1], 'fps': float(w[2]), 'frames': []}; anims.append(cur)
        elif w[0] == 'frame':
            frame = []; cur['frames'].append(frame)
            ms = next((int(x) for x in w[1:] if x.isdigit()), int(1000 / cur['fps']))
            rot = next((int(x[4:]) for x in w[1:] if x.startswith('rot=')), 0)
            cur.setdefault('ms', []).append(ms); cur.setdefault('rot', []).append(rot)
            cur.setdefault('flags', []).append({x for x in w[1:] if x in ('ground', 'flash')})
        else:
            frame.append((w[0], int(w[1]), int(w[2]), w[3] if len(w) > 3 else None))
    return anims

ROT = {90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}
SPIN_CENTER = (32, 36)   # 회전한 몸을 놓을 프레임 안 위치

GROUND_Y = OY + 47      # 발바닥 아래 줄 (프레임 좌표)

def spin(im, rot, ground=False):
    """몸 전체를 자기 중심으로 90도 단위 회전 (픽셀이 깨지지 않음). ground면 바닥에 닿게 놓는다"""
    if not rot: return im
    box = im.getbbox(); body = im.crop(box).transpose(ROT[rot])
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    y = GROUND_Y - body.height if ground else SPIN_CENTER[1] - body.height // 2
    out.paste(body, (SPIN_CENTER[0] - body.width // 2, y), body)
    return out

def flash(im):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3]: px[x, y] = (255, 255, 255, 255)
    return im

def compose(frame, pal, tones, parts, where, rot=0, flags=()):
    im = Image.new('RGBA', (FRAME, FRAME), (0, 0, 0, 0)); px = im.load()
    for name, x0, y0, tone in frame:
        if name not in parts: raise SystemExit(f'{where}: 없는 부위 {name}')
        tmap = tones.get(tone, {}) if tone else {}
        for y, row in enumerate(parts[name]):
            for x, ch in enumerate(row):
                if ch == '.': continue
                ch = tmap.get(ch, ch)
                if ch not in pal: raise SystemExit(f'{where}: 팔레트에 없는 글자 {ch!r} (부위 {name})')
                X, Y = x0 + x + OX, y0 + y + OY
                if 0 <= X < FRAME and 0 <= Y < FRAME: px[X, Y] = pal[ch]
    im = spin(im, rot, 'ground' in flags)
    if 'flash' in flags: im = flash(im)
    return outline(im)

def outline(im):
    src = im.load(); out = im.copy(); o = out.load()
    for y in range(FRAME):
        for x in range(FRAME):
            if src[x, y][3]: continue
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < FRAME and 0 <= ny < FRAME and src[nx, ny][3]:
                    o[x, y] = OUTLINE; break
    return out

def on_bg(im):
    b = Image.new('RGBA', im.size, BG); b.paste(im, (0, 0), im); return b

def build(here):
    src, out = os.path.join(here, 'src'), os.path.join(here, 'characters')
    os.makedirs(out, exist_ok=True)
    overview = []
    meta = {}
    for ppath in sorted(glob.glob(os.path.join(src, '*.parts.txt'))):
        name = os.path.basename(ppath)[:-len('.parts.txt')]
        pal, tones, parts = parse_parts(ppath)
        anims = parse_anim(os.path.join(src, name + '.anim.txt'))
        cols = max(len(a['frames']) for a in anims)
        sheet = Image.new('RGBA', (FRAME * cols, FRAME * len(anims)), (0, 0, 0, 0))
        rows = []
        meta[name] = {'sheet': f'{name}.png', 'frame': FRAME,
                      'anims': {a['name']: {'row': r, 'ms': a['ms']} for r, a in enumerate(anims)}}
        for r, a in enumerate(anims):
            imgs = [compose(f, pal, tones, parts, f'{name}/{a["name"]}', a['rot'][i], a['flags'][i]) for i, f in enumerate(a['frames'])]
            for c, im in enumerate(imgs): sheet.paste(im, (c * FRAME, r * FRAME))
            # 동작별 움직이는 미리보기
            gif = [on_bg(im).resize((FRAME * SCALE, FRAME * SCALE), Image.NEAREST).convert('P', palette=Image.ADAPTIVE) for im in imgs]
            gif[0].save(os.path.join(out, f'{name}_{a["name"]}.gif'), save_all=True, append_images=gif[1:],
                        duration=a['ms'], loop=0, disposal=2)
            rows.append(imgs)
        sheet.save(os.path.join(out, f'{name}.png'))
        overview.append(rows)
    # 게임에서 읽는 동작 목록 (파일을 바로 열어도 되게 js로)
    with open(os.path.join(out, 'sprites.js'), 'w', encoding='utf-8') as f:
        f.write('// build.py가 만든 파일. 직접 고치지 말 것\nwindow.SPRITES = ' + json.dumps(meta, ensure_ascii=False) + ';\n')
    # 전체 미리보기: 캐릭터별 모든 동작의 모든 프레임
    pad = 2
    allrows = [r for rows in overview for r in rows]
    w = max(len(r) for r in allrows) * (FRAME + pad) + pad
    h = len(allrows) * (FRAME + pad) + pad
    prev = Image.new('RGBA', (w, h), BG)
    for i, r in enumerate(allrows):
        for j, im in enumerate(r): prev.paste(im, (pad + j * (FRAME + pad), pad + i * (FRAME + pad)), im)
    prev.resize((w * 6, h * 6), Image.NEAREST).save(os.path.join(out, '_preview.png'))

if __name__ == '__main__':
    build(os.path.dirname(os.path.abspath(__file__)))
    print('ok')
