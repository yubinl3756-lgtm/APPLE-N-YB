// 휴대폰 조작: 왼쪽 아래 조이스틱(조금 기울이면 걷기, 끝까지 밀면 달리기, 아래로 당기면 발판 아래로),
// 오른쪽 아래 버튼(평타, 스킬, 점프, 대시, 무기 교체). game.js의 keys / pressed를 그대로 누른다.
'use strict';
(() => {
  if (!TOUCH) return;
  const press = (k, on) => { if (on && !keys[k]) pressed[k] = true; keys[k] = on; };

  // 버튼
  for (const el of document.querySelectorAll('#pad [data-k]')) {
    const k = el.dataset.k, ids = new Set();
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} ids.add(e.pointerId); el.classList.add('on'); press(k, true); });
    const up = e => { ids.delete(e.pointerId); if (!ids.size) { el.classList.remove('on'); press(k, false); } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  // 조이스틱
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  let sid = null, cx = 0, cy = 0;
  const R = 46;
  function set(dx, dy) {
    const d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
    dx *= k; dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / R, ny = dy / R;
    press('left', nx < -0.25); press('right', nx > 0.25);
    press('walk', Math.abs(nx) > 0.25 && Math.abs(nx) < 0.7);   // 덜 기울이면 걷기
    press('down', ny > 0.7 && Math.abs(nx) < 0.5);
  }
  stick.addEventListener('pointerdown', e => {
    e.preventDefault(); if (sid !== null) return;
    sid = e.pointerId; try { stick.setPointerCapture(sid); } catch (_) {}
    const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    set(e.clientX - cx, e.clientY - cy);
  });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) set(e.clientX - cx, e.clientY - cy); });
  const end = e => { if (e.pointerId !== sid) return; sid = null; set(0, 0); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);

  // 도착 화면에서 아무 데나 누르면 처음부터. 첫 터치에 전체 화면(되는 기기만)
  addEventListener('pointerdown', () => {
    if (typeof reached !== 'undefined' && reached) pressed.restart = true;
    const d = document.documentElement;
    if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(() => {});
  });
  // 길게 눌러도 메뉴·확대가 뜨지 않게
  addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
})();
