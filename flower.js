// The blossom's calyx is the hotspot. Only the five petals change angle,
// so opening and closing the bud never moves the point being clicked.
const poster = document.querySelector('.poster');
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const nativePointer = matchMedia('(forced-colors: active)');
const cursor = document.createElementNS('http://www.w3.org/2000/svg','svg');
cursor.setAttribute('viewBox','-18 -18 36 36');
cursor.setAttribute('class','click-fx');
cursor.setAttribute('aria-hidden','true');
cursor.setAttribute('focusable','false');
cursor.setAttribute('stroke-linejoin','round');
cursor.setAttribute('stroke-linecap','round');

// Back petals cup first. The two broader front petals fold over the center.
const petals = [
  [-91,-60,.65,.90], [53,-4,.65,.9], [-19,-32,.85,1.04],
  [-163,-47,.76,.82], [125,-17,.77,.82]
];
const arms=petals.map(([angle,closed,w,h],i)=>
  '<g class="arm" style="--angle:'+angle+'deg;--fold:'+closed+'deg;--w:'+w+';--h:'+h+';--step:'+i*9+'ms">'+
    '<use href="#cursor-petal"/></g>').join('');
cursor.innerHTML=`
  <defs>
    <linearGradient id="cursor-tint" x2="0" y2="1">
      <stop stop-color="var(--tip)"/>
      <stop offset=".55" stop-color="var(--silk)"/>
      <stop offset="1" stop-color="var(--heart)"/>
    </linearGradient>
    <g id="cursor-petal">
      <path fill="url(#cursor-tint)" stroke="var(--ink)" stroke-width=".85"
        d="M0 .8C-3-2-8-7-5-11Q-3-13.8 0-11Q3-13.8 5-11C8-7 3-2 0 .8Z"/>
      <path d="M0-1-2.5-7.2 0-5 2.5-7.2Z" fill="var(--heart)" opacity=".8"/>
      <path d="M-4-8.7Q-3.3-10.9-1.8-10" fill="none" stroke="white" stroke-width="1.25"/>
    </g>
  </defs>
  <path d="M0 0Q6 14 17 19" fill="none" stroke="var(--ink)" stroke-width="2.7"/>
  <path d="M0 0Q6 14 17 19" fill="none" stroke="var(--vein)" stroke-width="1.15"/>
  <path d="M10 13Q10 4 20 4Q18 12 10 13ZM11 15Q4 11 0 17Q6 20 11 15Z" fill="var(--leaf)" stroke="var(--ink)"/>
  <path d="M11 12 17 7M10 15 3 17" fill="none" stroke="var(--vein)"/>
  <g class="corolla">${arms}
    <g class="pollen">
      <circle r="4.2" fill="var(--pollen)" stroke="var(--ink)"/>
      <circle cx="-.4" cy="-.7" r="2.85" fill="var(--core)"/>
      <circle cx="-1" cy="-1.2" r="1.4" fill="white"/>
    </g>
  </g>
  <path class="calyx" fill="var(--leaf)" stroke="var(--ink)" stroke-width=".9"
    d="M2 3Q-2 4-6-1L-1 0-1-4 2-1 5-4Q6 1 2 3Z"/>
  <path class="shine" fill="white" stroke="var(--ink)" stroke-width=".5"
    d="M16-14 17-9 21-8 17-7 16-2 15-7 11-8 15-9ZM-10 9-9 12-6 13-9 14-10 17-11 14-14 13-11 12Z"/>
`;
document.body.append(cursor);

let pointer=null, pressedAt=0, opening, vanishing;
function reset() {
  clearTimeout(opening);
  clearTimeout(vanishing);
  pointer=null;
  cursor.classList.remove('shown','folding');
  poster.classList.remove('flower-pointer');
}
function locate(e) {
  cursor.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
  cursor.classList.toggle('over',!!e.target.closest?.('button,a,summary,.crown'));
}
function reveal(e) {
  const touch=e.pointerType!=='mouse';
  if (nativePointer.matches || (touch && !motion.matches)) return;
  clearTimeout(vanishing);
  locate(e);
  cursor.classList.toggle('touch',touch);
  if (!cursor.classList.contains('shown')) cursor.classList.add('shown');
  poster.classList.toggle('flower-pointer',!touch);
}
poster.addEventListener('pointerdown',e=>{
  if (!e.isPrimary || e.button!==0) return reset();
  clearTimeout(opening);
  reveal(e);
  if (!cursor.classList.contains('shown')) return;
  pointer=e.pointerId;
  pressedAt=performance.now();
  cursor.classList.add('folding');
}, {capture:true,passive:true});
poster.addEventListener('pointermove',e=>{
  if (!e.isPrimary || nativePointer.matches) return;
  if (pointer===e.pointerId && !e.buttons) reset();
  if (e.pointerType==='mouse' && !e.buttons) reveal(e);
  else if (e.pointerId===pointer) locate(e);
}, {passive:true});
window.addEventListener('pointerup',e=>{
  if (e.pointerId!==pointer) return;
  pointer=null;
  locate(e);
  // A fast tap should still show a closed bud before the petals spring open.
  const wait=motion.matches?Math.max(0,176-(performance.now()-pressedAt)):0;
  opening=setTimeout(()=>{
    cursor.classList.remove('folding');
    if (e.pointerType!=='mouse') vanishing=setTimeout(reset,300);
  },wait);
}, {capture:true,passive:true});
poster.addEventListener('pointerleave',e=>{if (e.pointerType==='mouse') reset()});
window.addEventListener('surfaceleave',reset);
window.addEventListener('blur',reset);
window.addEventListener('pagehide',reset);
motion.addEventListener('change',reset);
nativePointer.addEventListener('change',reset);
