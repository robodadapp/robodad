const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'); const { execFileSync } = require('child_process');
const ROOT = process.env.ROBODAD_ROOT || '/home/user/robodad', S = process.argv[2], OUT = process.argv[3], ONLY = process.argv[4];
const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html' };
const TEMPO = { skater:1.3, gamer:1.25, eighties:1.2, nineties:1.15, coach:1.15, chef:1.05, dojo:1.15, bucket:1.05, filmi:1.05, modern:1, fifties:.95, labdad:.95, xmas:1.1, bookworm:.8, professor:.8, grandpa:.68 };
const LOOK = { modern:'classic', eighties:'arcade', nineties:'vhs', bucket:'y2k', fifties:'diner', skater:'skate', gamer:'gamer', filmi:'bolly', xmas:'winter', professor:'chalk', labdad:'lab', bookworm:'library', coach:'gym' };
const MOMENTS = { hello:{ hand:'palm', cap:'Oh. You’re home.' }, try:{ hand:'point', cap:'One more try.' }, did:{ hand:'fist', cap:'YOU DID IT!' }, trick:{ hand:'point', cap:'Dad hack incoming.' } };
const FPS = 30, LEAD = 250, TAIL = 900;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{ width:1080, height:1920 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'rd.test') return r.continue();
    const fp = u.pathname === '/stage' ? path.join(S, 'render/stage.html') : path.join(ROOT, u.pathname);
    if (!fs.existsSync(fp)) return r.fulfill({ status:404, body:'' }); r.fulfill({ body:fs.readFileSync(fp), contentType:types[path.extname(fp)] || 'text/plain' }); });
  const dads = Object.keys(TEMPO).filter(d => !ONLY || ONLY.split(',').includes(d));
  for (const dad of dads) for (const [m, cfg] of Object.entries(MOMENTS)) {
    await p.goto('http://rd.test/stage'); await p.evaluate(() => document.fonts.ready);
    const len = Math.round(4000 / TEMPO[dad]);
    await p.evaluate(({ dad, look, m, cfg, len }) => {
      if (look !== 'classic') document.documentElement.dataset.look = look;
      document.documentElement.dataset.theme = 'light';
      const AV = window.RoboAvatars, el = document.getElementById('avHero');
      el.innerHTML = AV.AVATARS[dad].svg; el.classList.add('rig-host');
      document.getElementById('capt').textContent = cfg.cap; document.getElementById('tag').textContent = AV.AVATARS[dad].name + ' · robodad.app';
      const INK = 'var(--ink)', SKIN = 'var(--skin, var(--metal))';
      const HAND = { palm:`<rect x="50.5" y="40" width="9" height="10.5" rx="3.5" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/><path d="M52.6 40.5 v-3 M55 40.2 v-4 M57.4 40.5 v-3" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M52.6 40.5 v-3 M55 40.2 v-4 M57.4 40.5 v-3" stroke="${SKIN}" stroke-width="1.2" stroke-linecap="round"/>`,
        point:`<rect x="53.2" y="33.5" width="3.6" height="10" rx="1.8" fill="${SKIN}" stroke="${INK}" stroke-width="1.6"/><rect x="50.5" y="42" width="9" height="8.5" rx="3.5" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>`,
        fist:`<rect x="50" y="41" width="10" height="9.5" rx="4" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/><path d="M52.6 43.4 v2.6 M55 43 v3 M57.4 43.4 v2.6 M51.2 47.6 h4.6" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"/>` };
      const sleeve = el.querySelector('.body path')?.getAttribute('fill') || 'var(--metal)';
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'pf-hand');
      g.innerHTML = `<rect x="51" y="49" width="8" height="30" rx="2" fill="${sleeve}" stroke="${INK}" stroke-width="1.6"/>` + HAND[cfg.hand];
      el.querySelector('.rig').appendChild(g); el.style.setProperty('--pf-t', len + 'ms'); el.classList.add('pf-' + m);
    }, { dad, look: LOOK[dad] || 'classic', m, cfg, len });
    await p.waitForTimeout(150);
    await p.evaluate(() => { window._anims = document.getAnimations(); window._anims.forEach(a => a.pause()); });
    const dir = path.join(S, 'render/frames'); fs.rmSync(dir, { recursive:true, force:true }); fs.mkdirSync(dir, { recursive:true });
    const total = LEAD + len + TAIL, n = Math.ceil(total / 1000 * FPS);
    for (let f = 0; f < n; f++) {
      const t = f * 1000 / FPS;
      await p.evaluate(t => window._anims.forEach(a => { const name = a.animationName || ''; a.currentTime = name.startsWith('pf-') ? Math.max(0, t - 250) : t + 2000; }), t);
      await p.screenshot({ path: path.join(dir, String(f).padStart(4, '0') + '.png') });
    }
    const out = path.join(OUT, `${dad}_${m}.mp4`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', out]);
    fs.copyFileSync(path.join(dir, String(Math.round(n * 0.55)).padStart(4, '0') + '.png'), path.join(OUT, `${dad}_${m}_mid.png`));
    fs.copyFileSync(path.join(dir, '0000.png'), path.join(OUT, `${dad}_${m}_first.png`));
    console.log(out, n, 'frames');
  }
  await b.close();
})();
