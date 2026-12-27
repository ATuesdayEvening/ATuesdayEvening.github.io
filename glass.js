// The link works on its own. Glass is a small, transparent layer beneath its label.
(() => {
  const link = document.querySelector('.listen');
  const meadow = document.querySelector('.land');
  const sparks = link.querySelectorAll('.spark');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.setAttribute('aria-hidden','true');

  const N = 96, bleed = 20;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  let rx, ry, cx, cy, scale, night, lens, points, solver;
  let fill, edge, inner, shine;
  let pointerX = 0, pointerY = 0, pressure = 0, vx = 0, vy = 0;
  let lightX = 0, lightY = 0, glow = 0, frame = 0, last = 0;

  // Bake a convex refraction map from the existing meadow on resize/theme change.
  // Only sample a button-sized patch. No pixel reads or blurs in the animation loop.
  function refract() {
    const tile = document.createElement('canvas');
    const w = canvas.width, h = canvas.height;
    tile.width = w;
    tile.height = h;
    const t = tile.getContext('2d', {willReadFrequently:true});
    if (!meadow.naturalWidth) return tile;
    const rect = meadow.getBoundingClientRect();
    const zoom = Math.max(rect.width/meadow.naturalWidth, rect.height/meadow.naturalHeight);
    const [px, py] = getComputedStyle(meadow).objectPosition.split(' ').map(v=>parseFloat(v)/100);
    const dx = rect.left + (rect.width - meadow.naturalWidth*zoom)*px - cx;
    const dy = rect.top + (rect.height - meadow.naturalHeight*zoom)*py - cy;
    t.filter = night ? 'hue-rotate(-58deg) saturate(170%) brightness(75%)' : 'saturate(145%)';
    t.drawImage(meadow, w/2+dx*scale, h/2+dy*scale, meadow.naturalWidth*zoom*scale, meadow.naturalHeight*zoom*scale);
    const src = t.getImageData(0, 0, w, h).data;
    const img = t.createImageData(w,h);
    const dst = img.data;
    for (let j=0; j<h; j++) {
      const v = (j-h/2)/scale;
      for (let i=0; i<w; i++) {
        const u = (i-w/2)/scale;
        const r = (u/rx)**2 + (v/ry)**2;
        // A magnified center, compressed shoulder and inverted thin outer rim.
        const bend = clamp(1-r, 0, 1);
        const k = 1 / (.15 + Math.sqrt(bend));
        const ix = Math.round(w/2 + u*scale*(.9-.075*k));
        const iy = Math.round(h/2 + v*scale*(1.01-.34*k));
        const s = (clamp(iy,0,h-1)*w+ix)*4, d = (j*w+i)*4;
        dst[d] = src[s]; dst[d+1] = src[s+1]; dst[d+2] = src[s+2]; dst[d+3] = 255;
      }
    }
    t.putImageData(img,0,0);
    return tile;
  }

  function gradient(x,y,stops) {
    const g = ctx.createLinearGradient(-x,-y,x,y);
    for (const [pos,color] of stops) g.addColorStop(pos,color);
    return g;
  }

  function reset() {
    const box = link.getBoundingClientRect();
    rx = box.width/2; ry = box.height/2;
    cx = box.left + rx; cy = box.top + ry;
    night = document.documentElement.classList.contains('blue');
    scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.ceil((box.width + bleed*2)*scale);
    canvas.height = Math.ceil((box.height + bleed*2)*scale);
    canvas.style.width = canvas.width/scale + 'px';
    canvas.style.height = canvas.height/scale + 'px';
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
    if (solver) {
      points = new Float32Array(solver.memory.buffer, solver.init(rx,ry), N*2);
    } else {
      points = new Float32Array(N*2);
      for (let i=0; i<N; i++) {
        points[i*2] = rx*Math.cos(i*Math.PI*2/N);
        points[i*2+1] = ry*Math.sin(i*Math.PI*2/N);
      }
    }
    lens = refract();
    const tint = night ? '#0b113b' : '#2a0b27';
    fill = gradient(0, ry, [[0,'#fffeff55'],[.17,tint+'68'],[.38,tint+'bc'],[.66,tint+'b5'],[.86,tint+'56'],[1,'#ffffff48']]);
    edge = gradient(rx,0,[[0,'#fffbee'],[.1,'#fff6ff'],[.27,night?'#bdefff':'#ffd0e0'],[.5,'#ffffff76'],[.77,'#ffeaffdf'],[.9,'#fff9fa'],[1,'#c3eeff']]);
    inner = gradient(0,ry,[[0,'#fafaff98'],[.24,'#ffe4fd15'],[.57,'#6d509e0a'],[.82,night?'#88ceff39':'#ff88c03b'],[1,'#fff4ff85']]);
    shine = gradient(0,ry,[[0,'#ffffff46'],[.23,'#fff4ff0e'],[.48,'#fff0ff00'],[.77,'#fff0ff00'],[1,'#fff3ff48']]);
    pressure = vx = vy = glow = lightX = lightY = 0;
    draw();
    link.classList.add('glass');
  }

  function glint(x,y,w,h,alpha,color) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w,h);
    const g = ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = alpha;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  // Follow a section of the deformed rim with a tapered specular reflection.
  function sheen(start,end,thickness,inset,alpha,color) {
    ctx.beginPath();
    for (let dir=0;dir<2;dir++) {
      const shift = lightX*3;
      const t = shift-Math.floor(shift);
      for (let i=start;i<=end;i++) {
        const j=2*((dir ? end+start-i : i)+Math.floor(shift));
        const x = points[j] + t*(points[j+2]-points[j]);
        const y = points[j+1] + t*(points[j+3]-points[j+1]);
        const depth = inset + (dir ? thickness*Math.sin(Math.PI*(i-start)/(end-start)) : 0);
        ctx.lineTo(x*(1-depth/rx),y*(1-depth/ry));
      }
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function draw() {
    const p = points;
    const w = canvas.width/scale, h = canvas.height/scale;
    ctx.clearRect(-w/2,-h/2,w,h);
    ctx.beginPath();
    ctx.moveTo((p[0]+p[2*N-2])/2,(p[1]+p[2*N-1])/2);
    for (let i=0;i<2*N;i+=2) {
      const next=(i+2)%(2*N);
      ctx.quadraticCurveTo(p[i],p[i+1],(p[i]+p[next])/2,(p[i+1]+p[next+1])/2);
    }
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = .75;
    ctx.drawImage(lens,-w/2+lightX*4,-h/2+lightY*3,w,h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = inner;
    ctx.lineWidth = Math.min(ry*.46,12);
    ctx.stroke();
    ctx.fillStyle = shine;
    ctx.fill();
    glint(-rx*.55+lightX*rx*.25,-ry*.85,rx*.52,ry*.52,.59,'#ffedfa');
    glint(rx*.51+lightX*rx*.24,ry*.84,rx*.49,ry*.5,.57,night?'#9febff':'#ffc0db');
    if (glow>.01) glint(lightX*rx,lightY*ry,ry*2.3,ry*1.5,glow*.28,night?'#afdeff':'#ffd0ea');
    ctx.restore();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.05 + glow*.35;
    ctx.stroke();
    sheen(51,68,ry*.106,2,.93,'#fffdf5');
    sheen(55,62,ry*.064,ry*.23,.63,'#ffe6e9');
    sheen(70,81,ry*.045,1.7,.56,'#fff3fa');
    sheen(5,24,ry*.103,2.2,.77,night?'#d3f7ff':'#ffebf3');
    sheen(8,17,ry*.056,ry*.21,.58,night?'#92f4ff':'#ffbada');
    sheen(33,43,ry*.065,1.9,.42,'#f2c3ff');
    // Keep the two signature stars attached to the moving glass.
    sparks[0].style.translate = (p[N]+rx).toFixed(2)+'px '+p[N+1].toFixed(2)+'px';
    sparks[1].style.translate = (p[0]-rx).toFixed(2)+'px '+p[1].toFixed(2)+'px';
  }

  function animate(t) {
    const dt = last ? clamp((t-last)/1000,1/240,.05) : 1/60;
    last = t;
    const k = 1-Math.exp(-dt*16);
    const tx = clamp(pointerX/rx,-1,1)*pressure, ty = clamp(pointerY/ry,-1,1)*pressure;
    lightX += (tx-lightX)*k;
    lightY += (ty-lightY)*k;
    glow += (pressure-glow)*k;
    const remaining = solver.step(dt,pointerX,pointerY,vx,vy,pressure);
    const decay = Math.exp(-dt*19);
    vx *= decay; vy *= decay;
    draw();
    const moving = remaining>.035 || Math.abs(tx-lightX)+Math.abs(ty-lightY)+Math.abs(pressure-glow)>.005;
    frame = moving ? requestAnimationFrame(animate) : 0;
    if (!frame) last = 0;
  }

  let prevX=0,prevY=0,prevTime=-1000;
  function move(e) {
    if (!solver || !motion.matches || !e.isPrimary) return;
    const x = e.clientX-cx, y = e.clientY-cy;
    const dt = e.timeStamp-prevTime;
    const dx = e.clientX-prevX, dy = e.clientY-prevY;
    prevTime = e.timeStamp; prevX = e.clientX; prevY = e.clientY;
    if (Math.abs(x)>rx+96 || Math.abs(y)>ry+96) return release();
    // Smooth falloff lets the surface notice a nearby hand before it crosses the rim.
    const radius = Math.hypot(x/(rx+96),y/(ry+96));
    const mix = clamp((1-radius)*2.5,0,1);
    if (!mix) return release();
    const speed = dt>0 && dt<90 ? 1000/Math.max(4,dt) : 0;
    vx = .25*vx+.75*dx*speed;
    vy = .25*vy+.75*dy*speed;
    pressure = mix*mix*(3-2*mix);
    pointerX = x; pointerY = y;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function release() {
    if (!pressure) return;
    pressure = vx = vy = 0;
    if (!frame) frame = requestAnimationFrame(animate);
  }

  async function setup() {
    cancelAnimationFrame(frame);
    last = frame = 0;
    reset();
    if (!motion.matches || solver || !window.WebAssembly) return;
    try {
      const response = await fetch('liquid.wasm');
      if (!response.ok) return;
      const {instance} = await WebAssembly.instantiate(await response.arrayBuffer());
      solver = instance.exports;
      reset();
    } catch {
      // The static lens still works offline or if WebAssembly is disabled.
    }
  }

  link.prepend(canvas);
  setup();
  motion.addEventListener('change',setup);
  let refresh = 0;
  function scheduleReset() {
    if (!refresh) refresh = requestAnimationFrame(() => {
      refresh = 0;
      reset();
    });
  }
  if (!meadow.complete) meadow.addEventListener('load',scheduleReset,{once:true});
  new ResizeObserver(scheduleReset).observe(link);
  new MutationObserver(scheduleReset).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',scheduleReset);
  window.addEventListener('scroll',scheduleReset,{passive:true});
  window.addEventListener('pointermove',move,{passive:true});
  window.addEventListener('pointerdown',move,{passive:true});
  window.addEventListener('pointerup',e=>{ if(e.pointerType!=='mouse') release() },{passive:true});
  window.addEventListener('pointercancel',release);
  document.documentElement.addEventListener('pointerleave',release);
  window.addEventListener('blur',release);
})();
