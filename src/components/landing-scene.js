export function startLandingScene() {
  const canvas = document.querySelector('#scene');
  const stage = document.querySelector('.landing-stage');
  const journey = document.querySelector('#journey');
  const cue = document.querySelector('.landing-scroll-cue');
  const cueText = document.querySelector('.landing-cue-text');
  const context = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: -10000, y: -10000, active: false };
  let width = 0;
  let height = 0;
  let points = [];
  let progress = 0;
  let animation = 0;
  let visible = true;
  let lastTime = 0;
  let burstStarted = null;
  let formed = false;

  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, value));
  const smooth = (value) => { const step = clamp(value); return step * step * (3 - 2 * step); };

  function wordPoints() {
    const buffer = document.createElement('canvas');
    const ratio = Math.min(width * .76 / 1100, height * .24 / 210, 1);
    const fontSize = Math.max(32, 175 * ratio);
    buffer.width = Math.ceil(width);
    buffer.height = Math.ceil(height);
    const drawing = buffer.getContext('2d', { willReadFrequently: true });
    drawing.fillStyle = '#fff';
    drawing.font = `700 ${fontSize}px Rooyin, monospace`;
    drawing.textAlign = 'center';
    drawing.textBaseline = 'middle';
    drawing.fillText('ECONOTES', width / 2, height * .49);
    const pixels = drawing.getImageData(0, 0, buffer.width, buffer.height).data;
    const targets = [];
    const gap = width < 700 ? 5 : 7;
    for (let y = Math.floor(height * .32); y < height * .65; y += gap) {
      for (let x = Math.floor(width * .08); x < width * .92; x += gap) {
        if (pixels[(y * buffer.width + x) * 4 + 3] > 150) targets.push({ x, y });
      }
    }
    return targets;
  }

  function resize() {
    const bounds = stage.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    const targets = wordPoints();
    const count = Math.min(targets.length, width < 700 ? 780 : 1350);
    points = Array.from({ length: count }, (_, index) => {
      const target = targets[Math.floor(index * targets.length / count)];
      const strand = index % 5;
      const x = Math.random() * width;
      const wave = Math.sin(x / width * (7 + strand) + strand * 1.8) * height * .11;
      const y = height * (.15 + strand * .17) + wave + (Math.random() - .5) * height * .20;
      return { x, y: clamp(y, 0, height), target, phase: Math.random() * Math.PI * 2, speed: .4 + Math.random() * .6, accent: Math.random() > .91, radius: .9 + Math.random() * .8 };
    });
    draw(0);
  }

  function updateScroll() {
    const distance = journey.offsetHeight - window.innerHeight;
    progress = distance > 0 ? clamp(window.scrollY / distance) : 0;
    if (progress > .91 && !formed && !reduced.matches) {
      formed = true;
      burstStarted = performance.now();
    } else if (progress < .55) {
      formed = false;
      burstStarted = null;
    }
    stage.style.setProperty('--progress', progress.toFixed(3));
    stage.style.setProperty('--intro-opacity', (1 - smooth(progress / .43)).toFixed(3));
    stage.style.setProperty('--formed-opacity', smooth((progress - .68) / .25).toFixed(3));
    cueText.textContent = progress > .92 ? 'به ابتدا برگردید' : 'آرام اسکرول کنید';
    cue.setAttribute('aria-label', progress > .92 ? 'بازگشت به ابتدای تجربه' : 'ادامهٔ تجربه');
    const intro = document.querySelector('.landing-intro');
    intro.inert = progress > .5;
    if (reduced.matches) draw(0);
  }

  function draw(time) {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    const morph = smooth((progress - .05) / .87);
    const motion = reduced.matches ? 0 : 1;
    const energy = smooth((morph - .75) / .25) * motion;
    if (burstStarted !== null && energy > 0) {
      const elapsed = time - burstStarted;
      for (let ring = 0; ring < 2; ring++) {
        const phase = (elapsed - ring * 160) / 1050;
        if (phase < 0 || phase > 1) continue;
        const radius = (20 + smooth(phase) * Math.max(width, height) * .52);
        const fade = 1 - smooth((phase - .35) / .65);
        context.save();
        context.strokeStyle = `rgba(255, 111, 48, ${fade * .95 * energy})`;
        context.lineWidth = 4 - phase;
        context.shadowColor = '#ff5722';
        context.shadowBlur = 18;
        context.beginPath();
        context.ellipse(width * .5, height * .49, radius, radius * .55, 0, 0, Math.PI * 2);
        context.stroke();
        context.restore();
      }
    }
    const positions = points.map((point) => {
      const driftX = Math.sin(time * .00027 * point.speed + point.phase) * 12 * motion;
      const driftY = Math.cos(time * .0003 * point.speed + point.phase) * 9 * motion;
      let x = point.x + driftX;
      let y = point.y + driftY;
      if (pointer.active && motion) {
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0 && distance < 115) {
          const force = (1 - distance / 115) * 34 * (1 - morph * .75);
          x += dx / distance * force;
          y += dy / distance * force;
        }
      }
      x += (point.target.x - x) * morph;
      y += (point.target.y - y) * morph;
      let glow = 0;
      if (pointer.active && motion && morph > .6) {
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const distance = Math.hypot(dx, dy);
        glow = clamp(1 - distance / 110) * smooth((morph - .6) / .4);
        if (distance > 0) { x += dx / distance * glow * 8; y += dy / distance * glow * 8; }
      }
      return { x, y, point, glow };
    });

    if (morph < .82) {
      context.lineWidth = .6;
      const stride = width < 700 ? 7 : 8;
      for (let index = 0; index < positions.length - stride; index += stride) {
        const current = positions[index];
        const next = positions[index + stride];
        const distance = Math.hypot(current.x - next.x, current.y - next.y);
        if (distance < width * .18) {
          context.strokeStyle = `rgba(153,202,199,${.3 * (1 - morph)})`;
          context.beginPath(); context.moveTo(current.x, current.y); context.lineTo(next.x, next.y); context.stroke();
        }
      }
    }
    for (const item of positions) {
      const opacity = .62 + morph * .34;
      const sparkleWave = Math.sin(time * .005 * item.point.speed + item.point.phase * 3 + item.point.target.x * .026);
      const sparkle = energy * Math.pow(clamp((sparkleWave - .86) / .14), 2);
      context.fillStyle = item.glow > .18 || sparkle > .12 ? `rgba(255,${Math.round(118 + sparkle * 68)},${Math.round(58 + sparkle * 48)},${opacity})` : item.point.accent && morph < .75 ? `rgba(255,132,83,${opacity})` : `rgba(232,245,235,${opacity})`;
      if (sparkle > .3 || item.glow > .3) {
        context.shadowColor = '#ff8244';
        context.shadowBlur = 9 * Math.max(sparkle, item.glow);
      }
      context.beginPath(); context.arc(item.x, item.y, item.point.radius + morph * .25 + item.glow + sparkle * 1.1, 0, Math.PI * 2); context.fill();
      context.shadowBlur = 0;
    }
  }

  function loop(time) {
    if (!visible || document.hidden || reduced.matches) { animation = 0; return; }
    if (time - lastTime > 30) { draw(time); lastTime = time; }
    animation = requestAnimationFrame(loop);
  }
  function start() { if (!animation && visible && !document.hidden && !reduced.matches) animation = requestAnimationFrame(loop); }

  let disposed = false;
  const onResize = () => { resize(); updateScroll(); };
  const onReducedChange = () => { resize(); updateScroll(); start(); };
  const onCue = () => window.scrollTo({ top: progress > .92 ? 0 : journey.offsetHeight - window.innerHeight, behavior: reduced.matches ? 'auto' : 'smooth' });
  const onPointerMove = (event) => { const rect = stage.getBoundingClientRect(); pointer.x = event.clientX - rect.left; pointer.y = event.clientY - rect.top; pointer.active = true; };
  const onPointerLeave = () => { pointer.active = false; };
  stage.addEventListener('pointermove', onPointerMove, { passive: true });
  stage.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('scroll', updateScroll, { passive: true });
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', start);
  reduced.addEventListener('change', onReducedChange);
  cue.addEventListener('click', onCue);
  const observer = new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; start(); });
  observer.observe(stage);
  document.fonts.ready.then(() => { if (!disposed) { resize(); updateScroll(); start(); } });
  return () => {
    disposed = true;
    cancelAnimationFrame(animation);
    observer.disconnect();
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('scroll', updateScroll);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', start);
    reduced.removeEventListener('change', onReducedChange);
    cue.removeEventListener('click', onCue);
  };
}
