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

    // Links to a tab already in the feed glide there instead of loading a page
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.origin !== location.origin || a.hash) return;
      // "Reload" on the closing screen: fetch a fresh copy of the home page, then open it
      if (a.closest('.last')) {
        e.preventDefault();
        fetch(a.href, { cache: 'reload' }).catch(() => {}).finally(() => { location.href = a.href; });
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
      const page = pages.find(p => p.name === nameOf(location.href));
      if (page) show(page); else location.reload();
    });
  };

  // Videos start by themselves when scrolled onto, and rewind once out of sight
  const watchVideos = () => {
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    document.querySelectorAll('.clip video').forEach(v => {
      v.muted = true;
      let seen = false;
      const play = () => { if (seen && v.paused) v.play().catch(() => {}); };
      // Upright phones get the upright video, wider screens the wide one; swap when the phone is turned.
      // (Setting the address here also matters because copies brought in from another page refuse to play.)
      const upright = matchMedia('(max-width:700px) and (orientation:portrait)');
      const files = { tall: [v.getAttribute('src'), v.getAttribute('poster')], wide: [v.dataset.wide, v.dataset.widePoster] };
      const choose = () => {
        const [src, poster] = upright.matches || !files.wide[0] ? files.tall : files.wide;
        v.poster = poster;
        v.src = new URL(src, location.href).href;
      };
      choose();
      upright.addEventListener('change', () => { choose(); play(); });
      if (calm) v.controls = true;   // visitor has asked their device for less movement
      if (calm) return;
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

  if (start >= 0 && start < ORDER.length - 1) build().catch(() => {}).finally(watchVideos);   // if anything fails, the page simply stays as it is
}
