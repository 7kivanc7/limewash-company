// At the bottom of a page, scrolling down once more opens the next tab.
// The next page is whatever the "Keep scrolling" link (class "next") points to.
{
  const next = document.querySelector('a.next');
  const menu = document.querySelector('.menu');
  const PAUSE = 200;    // ms without scrolling that counts as a new scroll
  const SETTLE = 700;   // ms after a page opens before it can move on
  let opened = performance.now(), last = opened, ready = false, moved = 0, startX = 0, startY = 0, leaving = false;

  const atBottom = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 8;
  const canLeave = () => !leaving && !(menu && menu.open) && atBottom() &&
    performance.now() - opened > SETTLE && !(window.visualViewport && visualViewport.scale > 1.05);
  const go = () => { leaving = true; location.href = next.href; };

  // Mouse wheel and trackpad: leftover momentum never counts, only a fresh scroll
  addEventListener('wheel', e => {
    const now = performance.now();
    if (now - last > PAUSE) { ready = canLeave(); moved = 0; }
    last = now;
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    moved += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    if (ready && !leaving && moved > 70) go();
  }, { passive: true });

  // Phones and tablets: a swipe up that starts at the bottom
  addEventListener('touchstart', e => {
    ready = e.touches.length === 1 && canLeave();
    startX = e.touches[0].clientX; startY = e.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchend', e => {
    const up = startY - e.changedTouches[0].clientY, across = Math.abs(startX - e.changedTouches[0].clientX);
    if (ready && !leaving && up > 60 && up > across * 1.5) go();
    ready = false;
  }, { passive: true });

  // Coming back with the browser's Back button
  addEventListener('pageshow', () => { leaving = ready = false; opened = last = performance.now(); });
}
