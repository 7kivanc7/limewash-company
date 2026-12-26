/* The LimeWash Company: movement and the paint-it-yourself wall.
   Every page still reads normally if this file does not run. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

/* menu stays at the top once the logo has scrolled away */
const head = $('.head'), nav = $('.nav');
let stick = 0;
const measure = () => { stick = Math.max(0, nav.offsetTop - 6); head.style.setProperty('--stick', -stick + 'px'); };
head.style.paddingBottom = '10px'; head.style.marginBottom = '14px';
measure(); addEventListener('resize', measure); addEventListener('load', measure);

/* anything that follows the scroll registers a function here */
const movers = [];
let queued = false;
const run = () => {
  queued = false;
  head.classList.toggle('stuck', scrollY > stick + 2);
  for (const f of movers) f(innerHeight);
};
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); addEventListener('load', queue);

/* 0 to 1 as an element rises from one height on screen to another, always finishing before the page runs out */
const rise = (el, h, from, to) => {
  const top = el.getBoundingClientRect().top + scrollY, end = document.documentElement.scrollHeight - h - 4;
  const b = Math.min(top - h * to, end), a = Math.min(top - h * from, b - h * .2);
  return clamp((scrollY - a) / (b - a));
};
if (!calm) {
  /* opening photo drifts closer as you leave it */
  $$('.banner').forEach(b => {
    const img = $('img', b); img.style.transformOrigin = '25% 70%';
    movers.push(() => {
      const r = b.getBoundingClientRect(), p = clamp((stick - scrollY) / -r.height);
      img.style.transform = p ? `translateY(${p * 7}%) scale(${1 + p * .1})` : '';
    });
  });
  /* photos brushed on */
  $$('.pair img,.row .photo').forEach(img => {
    img.classList.add('brush');
    movers.push(h => {
      const p = step(0, 1, rise(img, h, .96, .42));
      img.style.setProperty('--m', (1 - p) * 100 + '%');
      img.classList.toggle('brush', p < 1);
    });
  });
  /* words fill in */
  $$('.fill').forEach(el => {
    const words = el.textContent.trim().split(/\s+/); el.textContent = '';
    const spans = words.map((w, i) => { const s = document.createElement('span'); s.textContent = w; el.append(s, i < words.length - 1 ? ' ' : ''); return s; });
    movers.push(h => {
      const p = rise(el, h, .88, .46) * (words.length + 1);
      spans.forEach((s, i) => s.style.opacity = .22 + .78 * clamp(p - i));
    });
  });
}

/* tap a photo to see it full size */
const photos = $$('.pair img,.row .photo');
if (photos.length && window.HTMLDialogElement) {
  const box = document.createElement('dialog'); box.className = 'viewer'; box.setAttribute('aria-label', 'Photo');
  const big = new Image(), shut = document.createElement('button'); shut.type = 'button'; shut.textContent = 'Close';
  box.append(big, shut); document.body.append(box);
  let from = null;
  const morph = f => document.startViewTransition && !calm ? document.startViewTransition(f) : (f(), null);
  const close = () => {
    if (!box.open) return;
    const t = morph(() => { box.close(); from.style.viewTransitionName = 'photo'; });
    const done = () => { from.style.viewTransitionName = ''; };
    t ? t.finished.then(done, done) : done();
  };
  photos.forEach(img => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'zoom'; b.setAttribute('aria-label', 'Enlarge photo: ' + img.alt);
    if (img.classList.contains('photo')) b.classList.add('photo');
    img.replaceWith(b); b.append(img);
    b.addEventListener('click', async () => {
      from = img; big.src = img.src; big.alt = img.alt;
      try { await big.decode(); } catch (e) {}
      img.style.viewTransitionName = 'photo';
      morph(() => { img.style.viewTransitionName = ''; box.showModal(); });
    });
  });
  box.addEventListener('click', close);
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });
}

const wall = $('.wall');
if (wall) try { paintWall(wall); } catch (e) { wall.classList.remove('live', 'ready', 'still'); $('.try', wall).hidden = true; }
run();

function paintWall(wall) {
  const cv = $('canvas', wall), steps = $$('.step', wall), panel = $('.try', wall);
  const gl = cv.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return;
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;varying vec2 v;
uniform sampler2D T,S,U;uniform vec2 px;uniform vec3 coat,base,next;uniform float sweep,sun;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
vec3 lay(vec3 c,vec3 w,float t,float p,float tone,float o){
  p*=1.3;float on=smoothstep(t,t+.018,p);float wet=1.-smoothstep(.03,.28,p-t);
  vec3 k=w*(1.+(tone-.5)*.13)*mix(1.,.86,wet);
  return mix(c,k,on*mix(o,o*.78,wet)*(.9+.1*tone));}
void main(){
  vec2 q=v*px/min(px.x,px.y)*1.;vec2 uv=vec2(v.x,1.-v.y);
  vec3 t=texture2D(T,uv).rgb,s=texture2D(S,uv).rgb;vec4 u=texture2D(U,uv);
  float cloud=fbm(q*2.6+fbm(q*3.4)*1.3),grain=fbm(q*46.);
  vec3 c=vec3(.765,.655,.585)*(.88+.24*cloud)*(.965+.07*grain);
  c=mix(c,c*vec3(.93,.9,.88),smoothstep(.5,.72,fbm(q*vec2(1.6,5.)+9.)));
  c=lay(c,base,t.r,coat.r,s.r,.46);c=lay(c,base,t.g,coat.g,s.g,.66);c=lay(c,base,t.b,coat.b,s.b,.86);
  c=lay(c,next,t.g,sweep,s.g,.94);
  c=mix(c,u.rgb*(1.+(s.b-.5)*.12),u.a*.94*(1.-smoothstep(t.g,t.g+.018,sweep*1.3)));
  float lime=smoothstep(.2,1.,coat.b);
  c*=1.+(cloud-.5)*(.1+.42*lime)+(grain-.5)*.05;
  vec2 w=vec2(q.x+q.y*.55-sun,q.y);
  float g=smoothstep(.0,.09,w.x)*smoothstep(.62,.53,w.x);
  g*=1.-.55*smoothstep(.035,.0,abs(w.x-.31));
  c*=mix(1.,.94+.12*g,lime);
  c*=1.04-.16*length(v-vec2(.35,.7));
  gl_FragColor=vec4(c,1.);}`;
  const pr = gl.createProgram();
  for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(pr, s);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const loc = {}; ['T', 'S', 'U', 'px', 'coat', 'base', 'next', 'sweep', 'sun'].forEach(n => loc[n] = gl.getUniformLocation(pr, n));
  const tex = ['T', 'S', 'U'].map((n, i) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.uniform1i(loc[n], i); return t;
  });
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);

  /* every brush stroke: when it lands (T) and its bristle marks (S) */
  let W = 0, H = 0, shape = '';
  const hand = document.createElement('canvas'), hc = hand.getContext('2d');
  function strokes() {
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const T = new Uint8Array(W * H * 4).fill(255), S = new Uint8Array(W * H * 4).fill(128);
    const sw = Math.min(W, H) * .13, len = sw * 2.9;
    const bristle = Array.from({ length: 24 }, () => { let a = Array.from({ length: 48 }, R); return a.map((x, i) => (x * 2 + a[(i + 1) % 48] + a[(i + 47) % 48]) / 4); });
    for (let k = 0; k < 3; k++) {
      const list = [];
      for (let y = 0; y < H + sw; y += sw * .62) for (let x = -len * .2; x < W + len * .3; x += len * .42) {
        const cx = x + (R() - .5) * len * .3, cy = y + (R() - .5) * sw * .6;
        list.push([cx, cy, clamp((k % 2 ? 1 - cx / W : cx / W) * .62 + cy / H * .22 + R() * .1), (R() < .5 ? 1 : -1) * (.3 + R() * .75)]);
      }
      list.sort((a, b) => a[2] - b[2]);
      for (const [cx, cy, t0, ang] of list) {
        const c = Math.cos(ang), s = Math.sin(ang), L = len * (.75 + R() * .4) / 2, B = sw * (.8 + R() * .35) / 2;
        const br = bristle[R() * 24 | 0], tone = .32 + R() * .36, ex = Math.abs(c) * L + Math.abs(s) * B, ey = Math.abs(s) * L + Math.abs(c) * B;
        for (let y = Math.max(0, cy - ey | 0); y < Math.min(H, cy + ey); y++) for (let x = Math.max(0, cx - ex | 0); x < Math.min(W, cx + ex); x++) {
          const dx = x - cx, dy = y - cy, a = (dx * c + dy * s) / L, b = (dy * c - dx * s) / B;
          if (b <= -1 || b >= 1) continue;
          const f = (b + 1) * 23.4, i = f | 0, w = br[i] + (br[i + 1] - br[i]) * (f - i);
          if (Math.abs(a) > .72 + w * .28 - b * b * .1) continue;
          const o = (y * W + x) * 4 + k, t = (t0 + (a + 1) * .025) * 238;
          if (t < T[o]) T[o] = t;
          S[o] = 255 * clamp(tone * .55 + w * .5);
        }
      }
    }
    for (let i = 3; i < T.length; i += 4) T[i] = S[i] = 255;
    [T, S].forEach((d, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); });
  }
  function size() {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 1.5);
    if (!w || !h) return;
    cv.width = w * d; cv.height = h * d; gl.viewport(0, 0, cv.width, cv.height);
    /* phones change height as the address bar hides: only rebuild for a real change of shape */
    const key = Math.round(w / h * 3) + '';
    if (key !== shape) {
      shape = key; const m = 640 / Math.min(w, h); W = Math.min(1280, w * m) | 0; H = Math.min(1280, h * m) | 0;
      hand.width = W; hand.height = H; strokes(); handDirty = true;
    }
    wake();
  }

  let base = rgb('#ece6da'), next = base, pick = '#8f9a78', sweep = 0, sweeping = false, target = 0, cur = calm ? 1 : 0, seen = false, handDirty = true, awake = false, demo = null, invited = false, last = 0;
  const wake = () => { if (!awake && seen) { awake = true; last = performance.now(); requestAnimationFrame(frame); } };

  function frame(now) {
    const dt = Math.min(50, now - last); last = now; awake = false; let more = false;
    if (Math.abs(target - cur) > .0004) { cur += (target - cur) * (1 - Math.exp(-dt / 90)); more = true; } else cur = target;
    if (sweeping) { sweep += dt / 1900; more = true; if (sweep >= 1) { base = next; sweep = 0; sweeping = false; hc.clearRect(0, 0, W, H); handDirty = true; } }
    if (demo) {
      more = true; const to = Math.min(1, demo.t + dt / 750);
      while (demo.t < to) { demo.t = Math.min(to, demo.t + .02); const e = demo.t, x = W * (.2 + .6 * e), y = H * (demo.y + Math.sin(e * 5) * .025); if (demo.x !== undefined) dab(demo.x, demo.yy, x, y); demo.x = x; demo.yy = y; }
      if (demo.t >= 1) demo = null;
    }
    if (handDirty) { gl.activeTexture(gl.TEXTURE2); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, hand); handDirty = false; }
    gl.uniform2f(loc.px, cv.width, cv.height);
    gl.uniform3f(loc.coat, clamp((cur - .03) / .25), clamp((cur - .28) / .23), clamp((cur - .51) / .23));
    gl.uniform3fv(loc.base, base); gl.uniform3fv(loc.next, next);
    gl.uniform1f(loc.sweep, sweep); gl.uniform1f(loc.sun, .15 + cur * .55);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!calm) {
      const at = [[-1, 0, .21, .27], [.28, .34, .46, .52], [.54, .6, .72, .78]];
      steps.forEach((el, i) => { const [a, b, c, d] = at[i], o = step(a, b, cur) * (1 - step(c, d, cur)); el.style.opacity = o; el.style.transform = `translateY(${(1 - step(a, b, cur)) * 30 - step(c, d, cur) * 30}px)`; });
      const ready = cur > .82; wall.classList.toggle('ready', ready);
      if (ready && !invited) { invited = true; swipe(); more = true; }
    }
    if (more) wake();
  }

  /* one movement of the brush, bristle by bristle */
  const hairs = Array.from({ length: 34 }, (_, i) => { const q = k => Math.abs(Math.sin(i * k + 1) * 43758.5453 % 1); return [i / 33 * 2 - 1, .62 + .38 * q(12.9), q(7.3), q(3.7)]; });
  let dirX = 0, dirY = 1, run = 0;
  function dab(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); if (l < .5) return;
    dirX = dirX * .6 - dy / l * .4; dirY = dirY * .6 + dx / l * .4;
    const m = Math.hypot(dirX, dirY) || 1, nx = dirX / m, ny = dirY / m, r = Math.min(W, H) * .075;
    hc.strokeStyle = pick; hc.lineCap = 'butt'; run += l; const ex = dx / l * .6, ey = dy / l * .6;
    for (const [o, a, q, z] of hairs) {
      /* each bristle touches down, and runs dry, at its own moment */
      if (run < q * r * .9 || (demo && demo.t > .93 + z * .07)) continue;
      const dry = 1 - .55 * step(r * (9 + z * 9), r * (22 + z * 20), run), ox = nx * o * r, oy = ny * o * r;
      hc.lineWidth = r * 2 / 34 * (1.5 + q * 1.3); hc.globalAlpha = a * dry * .8;
      hc.beginPath(); hc.moveTo(x0 + ox - ex, y0 + oy - ey); hc.lineTo(x1 + ox, y1 + oy); hc.stroke();
    }
    handDirty = true; wake();
  }
  let lane = 0;
  function swipe() { if (calm) return; dirX = 0; dirY = 1; run = 0; demo = { t: 0, y: [.3, .46, .2, .38][lane++ % 4] }; wake(); }

  let pen = null;
  const spot = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  cv.addEventListener('pointerdown', e => { if (!wall.classList.contains('ready') || e.button) return; demo = null; pen = spot(e); dirX = 0; dirY = 1; run = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
  cv.addEventListener('pointermove', e => { if (!pen) return; for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = spot(c); dab(...pen, ...p); pen = p; } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => cv.addEventListener(t, () => pen = null));

  const pots = $$('.pots button', panel);
  pots.forEach(b => { b.style.setProperty('--c', b.dataset.c); b.addEventListener('click', () => { pick = b.dataset.c; pots.forEach(p => p.setAttribute('aria-pressed', p === b)); swipe(); }); });
  $('.all', panel).addEventListener('click', () => { demo = null; if (sweeping) base = next; next = rgb(pick); if (calm) { base = next; hc.clearRect(0, 0, W, H); handDirty = true; } else { sweep = 0; sweeping = true; } wake(); });

  wall.classList.add('live'); panel.hidden = false;
  if (calm) { wall.classList.add('still', 'ready'); target = cur = 1; }
  else movers.push(h => { const r = wall.getBoundingClientRect(); target = clamp(-r.top / (r.height - h)); wake(); });
  cv.addEventListener('webglcontextlost', () => { wall.classList.remove('live', 'ready', 'still'); panel.hidden = true; });
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) { if (!shape) size(); wake(); } }, { rootMargin: '60% 0px' }).observe(wall);
  addEventListener('resize', () => { if (shape) size(); });
}
})();
