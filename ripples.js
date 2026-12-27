import {clamp, motion, meadow} from './surface.js?v=2';

// The outgoing crest is transient. Only the narrow wave front samples the
// photograph, never the text, links, or the entire live document.
const poster = document.querySelector('.poster');
const music = poster.querySelector('.listen');
const emblem = poster.querySelector('.garden-switch');
const sheet = document.createElement('canvas');
const water = sheet.getContext('2d',{willReadFrequently:true});
const circle = 2*Math.PI;
const ease = t => Math.max(0,1-t*t*(3-2*t));
const rand = (a,b) => a+(b-a)*Math.random();
let wave = null;
const effects = new Set();

function cancelWave() {
  if (wave) cancelAnimationFrame(wave.frame);
  for (const effect of effects) effect.cancel();
  effects.clear();
  wave = null;
  sheet.remove();
}
window.addEventListener('resize',cancelWave);
motion.addEventListener('change',cancelWave);
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) cancelWave();
});

function animate(element, frames, delay, duration) {
  if (!element.animate) return;
  const effect = element.animate(frames,{delay:1000*delay,duration,easing:'ease-out'});
  effects.add(effect);
  effect.onfinish = effect.oncancel = () => effects.delete(effect);
}

function awaken(origin, arrival, fromTree) {
  const distance = el => {
    const b = el.getBoundingClientRect();
    return Math.hypot(b.left+b.width/2-origin.x,b.top+b.height/2-origin.y);
  };
  // Compute all positions before starting any effects.
  const targets = [...poster.querySelectorAll('.halo,.dust .spark,.stem:not(.spent)')];
  const times = targets.map(el=>arrival(distance(el)));
  const soundAt = arrival(distance(music)-music.offsetWidth*.33);
  const treeAt = fromTree ? Infinity : arrival(distance(emblem)-emblem.offsetWidth*.42);
  targets.forEach((el,i)=>{
    const start = times[i];
    if (el.matches('.born,.returning') && fromTree) {
      // Stems arrive beneath the advancing edge of the wave.
      el.style.setProperty('--sprout-delay',Math.max(0,start-.13)+'s');
    } else if (el.matches('.rooted')) {
      animate(el,[{rotate:'0deg'},{rotate:'9deg',offset:.24},{rotate:'-4deg',offset:.58},{rotate:'0deg'}],start,780);
    } else if (el.matches('.halo')) {
      animate(el,[{scale:1,opacity:.95},{scale:1.115,opacity:1,offset:.33},
        {scale:.986,opacity:1,offset:.74},{scale:1,opacity:1}],start-.09,760);
    } else {
      animate(el,[{scale:1},{scale:1.82,offset:.29},{scale:1}],start-.055,430);
    }
  });
  return { soundAt, treeAt };
}

// Reusable refractive beads. Stretch along the velocity vector at launch.
function droplet(night) {
  const tile = document.createElement('canvas');
  tile.width=tile.height=48;
  const g=tile.getContext('2d',{willReadFrequently:true});
  g.translate(24,24);
  const body = g.createRadialGradient(0,-5,2,0,0,21);
  body.addColorStop(0,'#270d3233');
  body.addColorStop(.59,night?'#9093f75a':'#f185b854');
  body.addColorStop(.87,night?'#94f1ffad':'#ffd7dbbc');
  body.addColorStop(1,'#faf4fffd');
  g.fillStyle = body;
  g.beginPath();
  g.arc(0,0,21,0,circle);
  g.fill();
  g.fillStyle='#fffafa';
  g.beginPath();
  g.ellipse(-7,-10,7,3.7,-.65,0,circle);
  g.fill();
  g.beginPath();
  g.arc(9,11,2.3,0,circle);
  g.fill();
  return tile;
}

function spray(r) {
  const drops = [];
  const scale = clamp(r/54,.75,1.25);
  for(let i=0;i<18;i++) {
    const theta = circle*(i+Math.random()*.5)/18;
    const v = rand(200,490)*scale;
    const a = rand(2,5.5)*scale;
    for (let j=0;j<(i%2?2:3);j++) {
      const angle=theta+rand(-.105,.105);
      drops.push({u:Math.cos(angle),v:Math.sin(angle), speed:v*rand(.75,1.3),
        size:j===0?a:rand(.8,2.35)*scale, life:rand(.48,.96),
        delay:.075+rand(0,.066)+j*.014});
    }
  }
  return drops;
}

function drawSpray(w,t) {
  for(const drop of w.drops) {
    const age=t-drop.delay;
    if(age<0 || age>drop.life) continue;
    const friction=Math.exp(-age*2.8);
    const dist=w.r*.94+drop.speed*(1-friction)/2.8;
    const x=dist*drop.u, y=dist*drop.v+235*age*age;
    const vx=drop.u*drop.speed*friction, vy=drop.v*drop.speed*friction+470*age;
    const a=age/drop.life;
    const d=2*drop.size*(1-.57*a*a);
    const h=d*(1+1.6*Math.exp(-age*10));
    water.save();
    water.translate(x,y);
    water.rotate(Math.atan2(vy,vx)-Math.PI/2);
    water.globalAlpha=Math.min(1,age*33)*ease(a);
    water.drawImage(w.bead,-d*.5,-h*.5,d,h);
    water.restore();
  }
}

// Ring cross section: a dark leading shoulder, a thin sunlit crest and
// a train of lower, slower waves behind it. Cap refraction at 15%.
function crest(w, radius, amplitude, band, sample) {
  if (radius<=1 || amplitude<.008) return;
  const c = water;
  const outer = radius+band*.48;
  const inner = Math.max(0,radius-band*.9);
  if (sample && w.pattern && radius>band) {
    const shift = 1+Math.min(.09,band*.27/radius);
    w.pattern.setTransform(new DOMMatrix([w.zoom*shift,0,0,w.zoom*shift,w.dx*shift,w.dy*shift]));
    c.globalAlpha=amplitude*.15;
    c.strokeStyle=w.pattern;
    c.lineWidth=band*.84;
    c.beginPath();
    c.arc(0,0,radius,0,circle);
    c.stroke();
  }
  const g = c.createRadialGradient(0,0,inner,0,0,outer);
  g.addColorStop(0,'#27154100');
  g.addColorStop(.18,'#27133c4b');
  g.addColorStop(.38,w.night?'#636be224':'#ef92b12b');
  g.addColorStop(.56,'#ffffff06');
  g.addColorStop(.65,w.night?'#bcefff83':'#ffd9df87');
  g.addColorStop(.7,'#fff9ffda');
  g.addColorStop(.75,'#e8d2ff42');
  g.addColorStop(.82,'#3f28624d');
  g.addColorStop(1,'#6c358900');
  c.globalAlpha=amplitude;
  c.lineWidth=outer-inner;
  c.strokeStyle=g;
  c.beginPath();
  c.arc(0,0,(outer+inner)/2,0,circle);
  c.stroke();
}

function advance(now) {
  const w=wave;
  // Bound paint bandwidth on high-refresh screens while preserving elapsed time.
  if (now-w.last<10) {
    w.frame=requestAnimationFrame(advance);
    return;
  }
  w.last=now;
  const t=Math.max(0,(now-w.start)/1000);
  const radius=t<.14?w.r*t/.14:w.r+(t-.14)*w.speed;
  const a=radius/w.max;
  water.clearRect(-w.x,-w.y,w.width+2,w.height+2);
  if (t>=w.treeAt) {
    w.treeAt=Infinity;
    emblem.dispatchEvent(new Event('watercrest'));
  }
  if (t>=w.soundAt) {
    w.soundAt=Infinity;
    music.dispatchEvent(new CustomEvent('watercrest',{detail:{fromRight:w.x>w.width/2}}));
  }
  if(a>1.24) {
    sheet.remove();
    wave=null;
    return;
  }
  const gain=w.intensity*clamp(t*14,0,1)*Math.exp(-a*2.05)*ease(clamp((a-.63)/.55,0,1));
  const band=clamp(9+radius*.044,11,48)*(w.drops.length?1:1.65);
  crest(w,radius,gain,band,true);
  crest(w,radius*.942-w.r*.31,gain*.59,band*.78,false);
  if (w.drops.length) crest(w,radius*.85-w.r*.62,gain*.31,band*.57,false);
  if(t<1.25) drawSpray(w,t);
  w.frame=requestAnimationFrame(advance);
}

export function releaseWater(button) {
  cancelWave();
  if (!water || !motion.matches) return;
  const root=poster.getBoundingClientRect();
  const box=button.getBoundingClientRect();
  const x=box.left+box.width/2-root.left, y=box.top+box.height/2-root.top;
  const fromTree=button===emblem;
  const r=fromTree?box.width/2:23;
  const {width,height}=root;
  const max=Math.hypot(Math.max(width-x,x),Math.max(height-y,y));
  const speed=Math.max(620,(max-r)/1.33);
  const scale=Math.min(window.devicePixelRatio,1.6,Math.sqrt(1250000/(width*height)));
  sheet.width=Math.ceil(width*scale);
  sheet.height=Math.ceil(height*scale);
  sheet.className='ripples';
  sheet.setAttribute('aria-hidden','true');
  water.setTransform(scale,0,0,scale,x*scale,y*scale);
  const arrival = d=>.14+Math.max(0,d-r)/speed;
  const night=document.documentElement.classList.contains('blue');
  const zoom=Math.max(width/meadow.naturalWidth,height/meadow.naturalHeight);
  const [px,py]=getComputedStyle(meadow).objectPosition.split(' ').map(v=>parseFloat(v)/100);
  const dx=(width-meadow.naturalWidth*zoom)*px-x;
  const dy=(height-meadow.naturalHeight*zoom)*py-y;
  wave={x,y,r,width,height,max,speed,night,zoom,dx,dy,start:performance.now(),last:0,
    ...awaken({x:x+root.left,y:y+root.top},arrival,fromTree),intensity:fromTree?1:.64,
    pattern:meadow.naturalWidth?water.createPattern(meadow,'no-repeat'):null,
    bead:fromTree?droplet(night):null,drops:fromTree?spray(r):[]};
  poster.querySelector('.art').after(sheet);
  wave.frame=requestAnimationFrame(advance);
}

// Only a deliberate tap sends moonlight back across the sky. Escape can
// always restore sunset immediately, without introducing another wave.
const moon = poster.querySelector('.switch');
moon.addEventListener('click',()=>releaseWater(moon));
