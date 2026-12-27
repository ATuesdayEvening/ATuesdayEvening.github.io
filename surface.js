// Both controls share one compiled Rust module, with independent water surfaces.
export const motion = matchMedia('(prefers-reduced-motion: no-preference)');
export const meadow = document.querySelector('.land');
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const N = 96;

let compiled;
export async function makeSurface() {
  if (!window.WebAssembly || !motion.matches) return null;
  try {
    compiled ??= fetch('liquid.wasm?v=2').then(async response => {
      if (!response.ok) throw new Error('Liquid module unavailable');
      return WebAssembly.compile(await response.arrayBuffer());
    });
    return new WebAssembly.Instance(await compiled).exports;
  } catch {
    // The static glass still renders if the device cannot run WebAssembly.
    return null;
  }
}

// Reconstruct the same object-fit crop in a small offscreen tile, during setup only.
export function paintScene(t, cx, cy, scale, night) {
  if (!meadow.naturalWidth) return;
  const w = t.canvas.width, h = t.canvas.height;
  const rect = meadow.getBoundingClientRect();
  const zoom = Math.max(rect.width/meadow.naturalWidth, rect.height/meadow.naturalHeight);
  const [px, py] = getComputedStyle(meadow).objectPosition.split(' ').map(v=>parseFloat(v)/100);
  const dx = rect.left + (rect.width - meadow.naturalWidth*zoom)*px - cx;
  const dy = rect.top + (rect.height - meadow.naturalHeight*zoom)*py - cy;
  t.filter = night ? getComputedStyle(meadow).getPropertyValue('--moonlight').trim() : 'saturate(145%)';
  t.drawImage(meadow, w/2+dx*scale, h/2+dy*scale, meadow.naturalWidth*zoom*scale, meadow.naturalHeight*zoom*scale);
  t.filter = 'none';
}

export function glint(ctx,x,y,w,h,alpha,color) {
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

// Smooth the deformed perimeter through the midpoints of neighboring samples.
export function perimeter(ctx, points) {
  ctx.beginPath();
  ctx.moveTo((points[0]+points[2*N-2])/2, (points[1]+points[2*N-1])/2);
  for (let i=0;i<2*N;i+=2) {
    const next=(i+2)%(2*N);
    ctx.quadraticCurveTo(points[i],points[i+1],(points[i]+points[next])/2,(points[i+1]+points[next+1])/2);
  }
  ctx.closePath();
}
