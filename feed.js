// Joins the tabs into one continuous feed, in this order.
// Each page is still its own .html file: edit those as usual and the feed follows.
{
  const ORDER = ['home', 'limewash', 'paintwork', 'colours', 'about-us', 'contact-us', 'thanks'];
  const LAST = 'thanks';   // closing screen: comes after the footer, hides the menu, not a tab
  const nameOf = url => (new URL(url, location.href).pathname.split('/').pop() || '').replace(/\.html$/, '');
  const start = ORDER.indexOf(nameOf(location.href));
  const root = document.documentElement, main = document.getElementById('main');
  const head = document.querySelector('.head'), nav = document.querySelector('.nav');
  const pages = [];   // {name, title, el} for every tab now in the feed
  let current = null;
  let viewer = null;   // full-screen photo viewer, once set up

  const wrap = (name, title, nodes) => {
    const el = document.createElement('div');
    el.className = 'page';
    el.append(...nodes);
    pages.push({ name, title, el });
    return el;
  };

  // The logo scrolls away and the menu row sticks to the top
  const measure = () => {
    const above = Math.max(0, nav.getBoundingClientRect().top - head.getBoundingClientRect().top - 8);
    root.style.setProperty('--head-top', -above + 'px');
    root.style.setProperty('--bar', head.offsetHeight - above + 'px');
  };

  // Highlight the tab on screen, and keep the address and title in step
  const update = () => {
    const line = innerHeight * .45;
    let page = pages[0];
    for (const p of pages) if (p.el.getBoundingClientRect().top <= line) page = p;
    if (page === current) return;
    current = page;
    root.classList.toggle('ending', page.name === LAST);
    if (page.name === LAST) return;
    document.title = page.title;
    history.replaceState(null, '', page.name + '.html');
    nav.querySelectorAll('a').forEach(a => {
      if (nameOf(a.href) === page.name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    nav.querySelector('summary').classList.toggle('on', !!nav.querySelector('.sub [aria-current]'));
  };

  // When a downward scroll stops with the next tab's top already near the menu,
  // glide the last bit so it fills the screen. It never pulls back upwards.
  let touching = false, lastY = 0, down = false, timer;
  const settle = () => {
    if (viewer && viewer.open) return;
    if (touching || !down || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const bar = parseFloat(root.style.getPropertyValue('--bar'));
    const stops = [...pages.slice(1).map(p => p.el), ...document.querySelectorAll('.clip')];
    const stop = stops.find(el => {
      const top = el.getBoundingClientRect().top - (el.classList.contains('last') ? 0 : bar);
      return top > 2 && top < innerHeight * .35;
    });
    if (stop) stop.scrollIntoView({ behavior: 'smooth' });
  };
  const settleSoon = () => { clearTimeout(timer); timer = setTimeout(settle, 160); };

  const show = page => {
    if (page === pages[0]) scrollTo(0, 0); else page.el.scrollIntoView();
    update();
  };

  const build = async () => {
    const parts = await Promise.all(ORDER.slice(start + 1).map(async name => {
      const res = await fetch(name + '.html', { cache: 'no-cache' });
      if (!res.ok) throw new Error(name);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      doc.querySelectorAll('#main img').forEach(i => { i.loading = 'lazy'; });
      return { name, title: doc.title, nodes: [...doc.getElementById('main').children] };
    }));
    history.scrollRestoration = 'manual';
    main.append(wrap(ORDER[start], document.title, [...main.children]));
    for (const p of parts) {
      const el = wrap(p.name, p.title, p.nodes);
      if (p.name === LAST) { el.classList.add('last'); document.querySelector('.foot').after(el); } else main.append(el);
    }
    root.classList.add('feed');
    measure();
    update();

    let queued = false;
    lastY = scrollY;
    addEventListener('touchstart', () => { touching = true; }, { passive: true });
    for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { touching = e.touches.length > 0; settleSoon(); }, { passive: true });
    addEventListener('scroll', () => {
      if (scrollY !== lastY) { down = scrollY > lastY; lastY = scrollY; }
      settleSoon();
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; update(); });
    }, { passive: true });
    addEventListener('resize', measure);

    const rewind = new Audio('audio/rewind.mp3?v=3');   // sound for the "Reload" button
    rewind.preload = 'auto';
    let leaving = false;
    addEventListener('pageshow', () => { leaving = false; });   // Back button: let it be pressed again

    // Links to a tab already in the feed glide there instead of loading a page
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.origin !== location.origin || a.hash) return;
      // "Reload" on the closing screen: fly back up to a DJ rewind, fetch a fresh copy of the home page, then open it
      if (a.closest('.last')) {
        e.preventDefault();
        if (leaving) return;
        leaving = true;
        // The page flies up to the top while the record is pulled back, then reloads there.
        // If the sound can't play, it still flies up and reloads.
        const spun = new Promise(done => {
          rewind.onended = rewind.onerror = done;
          setTimeout(done, 2500);
          rewind.currentTime = 0;
          rewind.play().catch(done);
        });
        const flown = new Promise(done => {
          const from = scrollY, began = performance.now();
          const time = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1300;
          const step = now => {
            const t = time ? Math.min(1, Math.max(0, now - began) / time) : 1;
            const eased = t < .2 ? 5 * t * t : 1 - 1.25 * (1 - t) * (1 - t);   // off quickly, slowing as the record does
            scrollTo({ top: from * (1 - eased), behavior: 'instant' });
            if (t < 1) requestAnimationFrame(step); else done();
          };
          step(began);
        });
        const fresh = fetch(a.href, { cache: 'reload' }).catch(() => {});
        Promise.all([spun, flown, fresh]).then(() => { location.href = a.href; });
        return;
      }
      const page = pages.find(p => p.name === nameOf(a.href));
      if (!page) return;
      e.preventDefault();
      nav.querySelector('.menu').open = false;
      if (page !== current) history.pushState(null, '', page.name + '.html');
      show(page);
    });
    addEventListener('popstate', () => {
      if (viewer && viewer.backPressed()) return;
      const page = pages.find(p => p.name === nameOf(location.href));
      if (page) show(page); else location.reload();
    });
  };

  // Photos: an expand button on each one opens it full screen. Swiping goes on through every photo
  // in Limewash and Paintwork, then (on upright screens) the video, and past that it lands on Colours.
  const setUpPhotos = () => {
    const figures = [...document.querySelectorAll('.work figure')];
    if (!figures.length) return;
    const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const box = document.createElement('dialog');
    box.className = 'viewer';
    box.setAttribute('aria-label', 'Photos');
    box.innerHTML = `<div class="track" tabindex="-1"></div>
      <p class="info" aria-live="polite"><b></b><span></span></p>
      <button class="close" type="button" aria-label="Close photos">${icon('M6 6l12 12M18 6L6 18')}</button>
      <button class="prev" type="button" aria-label="Previous photo">${icon('M15 5l-7 7 7 7')}</button>
      <button class="fwd" type="button" aria-label="Next photo">${icon('M9 5l7 7-7 7')}</button>`;
    const track = box.querySelector('.track'), name = box.querySelector('b'), count = box.querySelector('.info span');
    const slides = figures.map(fig => {
      const slide = document.createElement('div'), img = document.createElement('img'), from = fig.querySelector('img');
      slide.className = 'slide';
      img.alt = from.alt; img.dataset.src = from.src; img.draggable = false;
      slide.append(img); track.append(slide);
      return slide;
    });
    const upright = matchMedia('(orientation:portrait)');
    const film = document.createElement('div');
    film.className = 'slide film';
    film.innerHTML = '<video muted loop playsinline preload="none" poster="images/video-start.jpg" aria-label="Slow pan across a cloudy grey limewash wall"></video><img src="images/logo.png" alt="The LimeWash Company">';
    track.append(film);
    const video = film.firstChild;
    video.muted = true;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) video.controls = true;
    const slideCount = () => figures.length + (upright.matches ? 1 : 0);
    const end = document.createElement('div');
    end.className = 'slide end';
    end.textContent = 'Colours';
    track.append(end);
    document.body.append(box);

    let at = 0, opened = 0, leaving = false, ownBack = null;
    const label = () => {
      const onFilm = at === figures.length;
      box.classList.toggle('onfilm', onFilm);
      if (at >= figures.length - 2 && upright.matches && !video.src) { video.src = 'video/limewash-wall.mp4'; video.preload = 'auto'; }
      if (onFilm) {
        if (!video.controls) video.play().catch(() => {});
        box.querySelector('.prev').hidden = false;
        return;
      }
      video.pause();
      if (video.currentTime) video.currentTime = 0;
      name.textContent = figures[at].querySelector('figcaption').textContent;
      count.textContent = `${at + 1} / ${figures.length}`;
      box.querySelector('.prev').hidden = at === 0;
      for (const i of [at, at + 1, at - 1]) {
        const img = slides[i] && slides[i].firstChild;
        if (img && !img.src) img.src = img.dataset.src;
      }
    };
    const jump = () => track.scrollTo({ left: at * track.clientWidth, behavior: 'instant' });
    const step = by => track.scrollTo({ left: (at + by) * track.clientWidth, behavior: 'smooth' });
    const open = i => {
      if (box.open) return;
      at = opened = i; leaving = false;
      box.classList.remove('going');
      label();
      root.classList.add('viewing');
      box.showModal();
      jump();
      history.pushState(null, '', location.href);   // so the phone's Back closes the photos
    };
    const shut = then => {
      box.classList.add('going');
      setTimeout(() => { video.pause(); box.close(); root.classList.remove('viewing'); }, 220);
      down = false;
      then();
    };
    const toPhoto = () => { if (at !== opened) { figures[Math.min(at, figures.length - 1)].scrollIntoView({ block: 'center', behavior: 'instant' }); update(); } };
    const close = () => {
      if (leaving) return;
      leaving = true;
      ownBack = () => shut(toPhoto);
      history.back();
    };
    const toColours = () => {
      leaving = true;
      const page = pages.find(p => p.name === 'colours');
      if (page) shut(() => show(page)); else location.href = 'colours.html';
    };
    viewer = {
      get open() { return box.open; },
      backPressed() {
        if (ownBack) { const go = ownBack; ownBack = null; go(); return true; }
        if (!box.open) return false;
        if (!leaving) { leaving = true; shut(toPhoto); }
        return true;
      }
    };
    track.addEventListener('scroll', () => {
      if (leaving || !box.open) return;
      const place = track.scrollLeft / track.clientWidth;
      if (place > slideCount() - .4) { toColours(); return; }
      const i = Math.min(slideCount() - 1, Math.round(place));
      if (i !== at) { at = i; label(); }
    }, { passive: true });
    new ResizeObserver(() => {
      if (!box.open || leaving) return;
      if (at >= slideCount()) { at = slideCount() - 1; label(); }   // turned sideways on the video, which is upright only
      jump();
    }).observe(track);
    // iPhones in Low Power Mode only allow video after a touch
    track.addEventListener('touchend', () => { if (at === figures.length && video.paused && !video.controls) video.play().catch(() => {}); }, { passive: true });
    box.querySelector('.close').addEventListener('click', close);
    box.querySelector('.prev').addEventListener('click', () => step(-1));
    box.querySelector('.fwd').addEventListener('click', () => step(1));
    box.addEventListener('cancel', e => { e.preventDefault(); close(); });
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });

    figures.forEach((fig, i) => {
      const img = fig.querySelector('img'), shot = document.createElement('div'), button = document.createElement('button');
      shot.className = 'shot';
      button.className = 'expand'; button.type = 'button';
      button.setAttribute('aria-label', 'Expand photo: ' + fig.querySelector('figcaption').textContent);
      button.innerHTML = '<span>Expand image</span>' + icon('M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7');
      img.before(shot);
      shot.append(img, button);
      // On a phone, show the words while the button is touched, and for a moment before it opens
      button.addEventListener('touchstart', () => button.classList.add('touched'), { passive: true });
      for (const t of ['touchend', 'touchcancel']) button.addEventListener(t, () => setTimeout(() => button.classList.remove('touched'), 400), { passive: true });
      shot.addEventListener('click', () => { if (!box.open) setTimeout(open, button.classList.contains('touched') ? 220 : 0, i); });
    });
  };

  // Videos start by themselves when scrolled onto, and rewind once out of sight
  const watchVideos = () => {
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    document.querySelectorAll('.clip video').forEach(v => {
      v.muted = true;
      v.src = new URL(v.getAttribute('src'), location.href).href;   // reload it here: copies brought in from another page refuse to play
      if (calm) { v.controls = true; return; }   // visitor has asked their device for less movement
      let seen = false;
      const play = () => { if (seen && v.paused) v.play().catch(() => {}); };
      new IntersectionObserver(list => { if (list.some(e => e.isIntersecting)) v.preload = 'auto'; }, { rootMargin: '150% 0px' }).observe(v);
      new IntersectionObserver(list => {
        const e = list[list.length - 1];   // the newest position, when several arrive at once
        seen = e.intersectionRatio >= .3;
        if (seen) play(); else v.pause();
        if (!e.isIntersecting && v.currentTime) v.currentTime = 0;
      }, { threshold: [0, .3] }).observe(v);
      v.addEventListener('canplay', play);
      // iPhones in Low Power Mode only allow video after a touch
      addEventListener('touchend', play, { passive: true });
    });
  };

  if (start >= 0 && start < ORDER.length - 1) build().catch(() => {}).finally(() => { watchVideos(); setUpPhotos(); });   // if anything fails, the page simply stays as it is
}
