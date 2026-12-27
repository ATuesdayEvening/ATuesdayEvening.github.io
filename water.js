import { releaseWater } from './ripples.js?v=2';
import { clamp, meadow, motion, makeSurface, glint, perimeter, paintScene, N } from './surface.js?v=2';

const trigger = document.querySelector('.garden-switch');
const tree = trigger.querySelector('img');
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d',{willReadFrequently:true});
const distortion = .15;
const tau = Math.PI * 2;
const pad = 10;
const active = () => trigger.getAttribute('aria-pressed') === 'true';
let radius, size, dpi, cx, cy, night, ring, solver;
let tint, rim, bevel, sky, clearTree, wetTree;

function tile() {
  const el = document.createElement('canvas');
  el.width = el.height = canvas.width;
  return el.getContext('2d', {willReadFrequently:true});
}

// Sample the sky on a spherical lens. Keep the actual vector sharp underneath
// and mix in at most 15% of a separately refracted, softly defocused copy.
function optics() {
  const w = canvas.width, r = radius*dpi;
  const world = tile(), sharp = tile(), wet = tile();
  paintScene(world,cx,cy,dpi,night);
  const icon = trigger.querySelector('picture').offsetWidth*dpi;
  sharp.drawImage(tree,(w-icon)/2,(w-icon*1.1)/2,icon,icon*1.1);
  // Tint before refraction so both the dry and submerged tree use the same ink.
  if (night) {
    sharp.globalCompositeOperation='source-in';
    sharp.fillStyle='#9ee5ff';
    sharp.fillRect(0,0,w,w);
  }
  wet.filter = 'blur('+Math.max(.65, r*.024)+'px)';
  wet.drawImage(sharp.canvas,0,0);
  wet.filter = 'none';
  const src = world.getImageData(0,0,w,w).data;
  const blur = wet.getImageData(0,0,w,w).data;
  const pool = world.createImageData(w,w), ink = wet.createImageData(w,w);
  const map = u => clamp(Math.round(w*.5+u*r),0,w-1);
  for (let i=0;i<w;i++) {
    const v = (i-w*.5)/r;
    const drift = .034*Math.sin(10*v+1.2) + .012*Math.sin(22*v);
    for (let j=0;j<w;j++) {
      const u = (j-w*.5)/r;
      const curve = Math.sqrt(Math.max(0,1-u*u-v*v));
      const k = 1.16-.33/(.18+curve);
      const s = (map(v*k)*w+map(u*k))*4;
      const t = (map(v*1.033-2*drift*u)*w+map(u*1.036+drift))*4;
      const d = (i*w+j)*4;
      for (let c=0;c<4;c++) {
        pool.data[d+c] = src[s+c];
        ink.data[d+c] = blur[t+c];
      }
    }
  }
  world.putImageData(pool,0,0);
  wet.putImageData(ink,0,0);
  sky = world.canvas;
  clearTree = sharp.canvas;
  wetTree = wet.canvas;
  tint = ctx.createRadialGradient(0,0,0,0,0,radius);
  const deep = night ? '#03193f' : '#280f2c';
  tint.addColorStop(0,deep+'98');
  tint.addColorStop(.64,deep+'87');
  tint.addColorStop(.84,deep+'54');
  tint.addColorStop(.94,night?'#85b2ff3a':'#ffbee240');
  tint.addColorStop(1,'#e0edff51');
  rim = ctx.createLinearGradient(-.6*radius,-radius,.8*radius,radius);
  rim.addColorStop(0,'#fffef7');
  rim.addColorStop(.32,night?'#95dfffc0':'#ffe6f3c0');
  rim.addColorStop(.51,'#f6e6ff65');
  rim.addColorStop(.77,night?'#a8eeffcb':'#ffc3e4e3');
  rim.addColorStop(1,'#fffcea');
  bevel = ctx.createLinearGradient(0,-radius,0,radius);
  bevel.addColorStop(0,'#ffffff9e');
  bevel.addColorStop(.17,'#fff1ff08');
  bevel.addColorStop(.65,'#a3b4f406');
  bevel.addColorStop(.92,night?'#85cfff40':'#ffd7fc28');
  bevel.addColorStop(1,'#fffaffb9');
}

let handX=0, handY=0, strength=0, dx=0, dy=0, lightX=0, lightY=0;
let radiusCleared=0, opening=0, impulse=0, clearSince=null, last=0, frame=0;
let exposed=false, flashAt=null, flash=0;


function streak(angle, length, width, depth, opacity, color) {
  const a = angle+lightX*.19-lightY*.13;
  const ca = Math.cos(a), sa = Math.sin(a);
  const start = a-length/2, end = a+length/2;
  const r = radius-depth;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0,0,r,start,end);
  ctx.quadraticCurveTo(r*Math.cos(end)+r*length*.27*Math.sin(end),
    r*Math.sin(end)-r*length*.27*Math.cos(end),(r-width)*ca,(r-width)*sa);
  ctx.quadraticCurveTo(r*Math.cos(start)-r*length*.27*Math.sin(start),
    r*Math.sin(start)+r*length*.27*Math.cos(start),r*Math.cos(start),r*Math.sin(start));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paint() {
  const r = radius;
  const half = size/2;
  const wet = 1-clamp(radiusCleared-.03,0,1);
  ctx.clearRect(-half,-half,size,size);
  ctx.save();
  ctx.scale(1+impulse,1+impulse);
  perimeter(ctx,ring);
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = .64*wet;
  ctx.drawImage(sky,-half-2+lightX*r*.042,-half-2+lightY*r*.042,size+4,size+4);
  ctx.globalAlpha = .26+.74*wet;
  ctx.fillStyle = tint;
  ctx.fill();
  ctx.globalAlpha = .12+.88*wet;
  ctx.strokeStyle = bevel;
  ctx.lineWidth = r*.23;
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = .18+.82*wet;
  ctx.lineWidth = .96;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.restore();

  // The clear front advances through the mark before reaching the meniscus.
  const amount = distortion*wet;
  ctx.globalAlpha = 1-amount;
  ctx.drawImage(clearTree,-half,-half,size,size);
  ctx.globalAlpha = 1;
  if (amount>0) {
    ctx.save();
    if (radiusCleared>0) {
      ctx.beginPath();
      ctx.arc(0,0,r*radiusCleared,0,tau);
      ctx.clip();
      ctx.drawImage(clearTree,-half,-half,size,size);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(-half,-half,size,size);
      ctx.arc(0,0,r*radiusCleared,0,tau);
      ctx.clip('evenodd');
    }
    ctx.globalAlpha = amount;
    ctx.drawImage(wetTree,-half+lightX*r*.038,-half+lightY*r*.038,size,size);
    ctx.restore();
  }
  if (radiusCleared>0 && radiusCleared<1 && opening<.98) {
    // The clearing follows the outward ring.
    ctx.save();
    ctx.strokeStyle=night?'#d8fcff':'#ffe2e9';
    ctx.globalAlpha=.58*Math.sin(Math.PI*radiusCleared);
    ctx.beginPath();
    ctx.arc(0,0,r*radiusCleared,0,tau);
    ctx.lineWidth=1.15;
    ctx.stroke();
    ctx.restore();
  }
  if (flash>0) {
    ctx.save();
    perimeter(ctx,ring);
    ctx.clip();
    const energy=Math.sin(flash*Math.PI);
    const wash=night?'#cafaff':'#fff4ba';
    ctx.rotate(.38);
    glint(ctx,r*(1.45-flash*2.9),0,r*.37,r*1.52,.46*energy,wash);
    ctx.restore();
  }
  if (wet<=0) return;
  ctx.save();
  ctx.scale(1+impulse,1+impulse);
  perimeter(ctx,ring);
  ctx.clip();
  const highlight = night ? '#9edfff' : '#ffd5e6';
  glint(ctx,r*(-.45+lightX*.19),r*(-.79+lightY*.12),r*.58,r*.29,.5*wet,night?'#bcf0ff':'#fff9fb');
  glint(ctx,r*(.42-lightX*.12),r*(.84-lightY*.08),r*.55,r*.22,.56*wet,highlight);
  glint(ctx,r*lightX,r*lightY,r*.56,r*.51,.15*wet*Math.hypot(lightX,lightY),'#fff6ed');
  ctx.globalAlpha = wet;
  streak(-2.24,1.04,r*.06,r*.064,.92,'#fffdf4');
  streak(-2.59,.35,r*.027,r*.16,.75,night?'#9ee7ff':'#fff6ef');
  streak(-.75,.64,r*.029,r*.071,.71,'#edfaff');
  streak(.94,1.01,r*.055,r*.076,.85,night?'#e0ffff':'#fff6fc');
  streak(1.58,.4,r*.028,r*.061,.57,highlight);
  streak(2.7,.6,r*.025,r*.06,.68,'#c1d7ff');
  ctx.restore();
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}
function update(t) {
  const dt = last ? clamp((t-last)/1000,.002,.05) : 1/60;
  last=t;
  const k = 1-Math.exp(-dt*15);
  const x = clamp(handX/radius,-1,1)*strength;
  const y = clamp(handY/radius,-1,1)*strength;
  lightX += (x-lightX)*k;
  lightY += (y-lightY)*k;
  let residual = 0;
  if (solver) residual = solver.step(dt, handX,handY,dx,dy,strength*.28);
  dx *= Math.exp(-dt*20);
  dy *= Math.exp(-dt*20);
  if (clearSince!==null) {
    const age = Math.max(0,(t-clearSince)/1000);
    radiusCleared = Math.min(1.03,opening+age*6.8);
    impulse = .07*Math.sin(age*24)*Math.exp(-age*6);
    if (!exposed && age>.56) {
      const f = clamp((age-.56)/.83,0,1);
      radiusCleared *= 1-f*f*(3-2*f);
    }
    if (age > (exposed ? .24 : 1.4)) {
      impulse = 0;
      clearSince = null;
    }
  }
  if (flashAt!==null) {
    flash=clamp((t-flashAt)/510,0,1);
    if (flash>=1) { flashAt=null; flash=0 }
  }
  paint();
  frame = 0;
  if (flashAt!==null || clearSince!==null || (!exposed && (residual>.035 || Math.abs(x-lightX)+Math.abs(y-lightY)>.004))) schedule();
  else last = 0;
}

let prev=0;
function move(e) {
  if (!motion.matches || !e.isPrimary || !ring || (exposed && clearSince===null)) return;
  const x = e.clientX-cx, y = e.clientY-cy;
  const distance = Math.hypot(x,y)/radius;
  if (distance>2.3) return leave();
  const speed = e.timeStamp-prev;
  const factor = speed>0 && speed<90 ? 1000/Math.max(speed,4) : 0;
  dx = .3*dx + .7*(x-handX)*factor;
  dy = .3*dy + .7*(y-handY)*factor;
  strength = clamp((2.3-distance)/1.3,0,1);
  handX=x;handY=y;prev=e.timeStamp;
  schedule();
}
function leave() {
  if (!strength || !ring) return;
  strength=dx=dy=prev=0;
  schedule();
}

function splash() {
  exposed=active();
  if (!ring) return;
  opening=radiusCleared;
  if (!motion.matches) {
    radiusCleared = exposed ? 1.03 : 0;
    paint();
    return;
  }
  flashAt=null;
  flash=0;
  clearSince=performance.now();
  releaseWater(trigger);
  schedule();
}

function resize() {
  if (!tree.naturalWidth || !ctx) return;
  night = document.documentElement.classList.contains('blue');
  const box = trigger.getBoundingClientRect();
  const d = box.width;
  radius = d/2-1;
  cx = box.left+d/2; cy = box.top+d/2;
  size = d+pad*2;
  canvas.width=canvas.height=Math.ceil(size*clamp(window.devicePixelRatio,1.5,2.5));
  dpi=canvas.width/size;
  canvas.style.width=canvas.style.height=size+'px';
  ctx.setTransform(dpi,0,0,dpi,canvas.width/2,canvas.height/2);
  if (solver) {
    ring = new Float32Array(solver.memory.buffer,solver.init(radius,radius),N*2);
  } else {
    ring = new Float32Array(N*2);
    for (let i=0;i<N;i++) {
      ring[2*i] = radius*Math.cos(tau*i/N);
      ring[2*i+1] = radius*Math.sin(tau*i/N);
    }
  }
  optics();
  strength=dx=dy=lightX=lightY=impulse=0;
  if (!active()) exposed=false;
  radiusCleared=exposed ? 1.03 : 0;
  paint();
  trigger.classList.add('submerged');
}

let pending=0;
function refresh() {
  if (!pending) pending = requestAnimationFrame(()=>{ pending=0; resize() });
}
async function setup() {
  cancelAnimationFrame(frame);
  frame=last=0;
  clearSince=flashAt=null;
  flash=0;
  refresh();
  if (!solver && motion.matches) {
    solver=await makeSurface();
    if (solver) refresh();
  }
}
if (ctx) {
  canvas.setAttribute('aria-hidden','true');
  trigger.append(canvas);
  tree.addEventListener('load',refresh);
  meadow.addEventListener('load',refresh);
  new ResizeObserver(refresh).observe(trigger);
  new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',refresh);
  window.addEventListener('scroll',refresh,{passive:true});
  window.addEventListener('pointermove',move,{passive:true});
  window.addEventListener('pointerdown',move,{passive:true});
  window.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')leave()},{passive:true});
  window.addEventListener('surfaceleave',leave);
  window.addEventListener('blur',leave);
  document.documentElement.addEventListener('pointerleave',leave);
  trigger.addEventListener('watercrest',()=>{
    if (!motion.matches || !ring) return;
    flashAt=performance.now();
    schedule();
  });
  trigger.addEventListener('click',splash);
  motion.addEventListener('change',setup);
  setup();
}
