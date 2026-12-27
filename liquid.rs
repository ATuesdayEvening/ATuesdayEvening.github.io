// Build from this folder:
// rustc liquid.rs --edition=2021 --crate-type=cdylib --target=wasm32-unknown-unknown -C opt-level=3 -C panic=abort -C lto=fat -C strip=symbols -C link-arg=-zstack-size=32768 -o liquid.wasm
//
// A closed ring of damped, coupled oscillators. One sample every 3.75 degrees,
// clockwise on screen, with a shared pressure term for near-constant area.
// All distances are in CSS pixels and time is in seconds. No heap or imports.

const N: usize = 96;
const SPRING: f32 = 324.0;
const TENSION: f32 = 4608.0;
const DRAG: f32 = 13.6;

#[derive(Copy, Clone)]
struct Point {
    x: f32, y: f32, nx: f32, ny: f32, weight: f32,
    pos: f32, speed: f32, goal: f32,
}
const ZERO: Point = Point {
    x: 0., y: 0., nx: 0., ny: 0., weight: 0., pos: 0., speed: 0., goal: 0.,
};
struct Surface {
    ring: [Point; N],
    xy: [[f32; 2]; N],
    perimeter: f32,
    width: f32,
    height: f32,
}
static mut GLASS: Surface = Surface {
    ring: [ZERO; N], xy: [[0., 0.]; N], perimeter: 1., width: 125., height: 25.,
};

// SAFETY: The wasm module is single-threaded and never calls back into JS.
// JS reads the output buffer only between calls. Its address never changes.
#[no_mangle]
pub extern "C" fn init(rx: f32, ry: f32) -> u32 {
    let s = unsafe { &mut *std::ptr::addr_of_mut!(GLASS) };
    let rx = rx.max(1.);
    let ry = ry.max(1.);
    s.width = rx;
    s.height = ry;
    s.perimeter = 0.;
    // One quarter turn, reflected into four quadrants. Using f64 for the
    // recurrence keeps even the last point symmetric with the first.
    let (mut c, mut t) = (1.0_f64, 0.0_f64);
    for i in 0..N {
        if i % 24 == 0 { c = 1.; t = 0.; }
        let (a,b) = match i/24 {
            0 => (c, t), 1 => (-t, c), 2 => (-c,-t), _ => (t,-c),
        };
        let (a,b) = (a as f32, b as f32);
        let (x,y) = (a*rx,b*ry);
        // Slightly relax the normals at the tight ends of an ellipse. This
        // keeps the tip from folding when an inward wave reaches either end.
        let u = a * (ry/rx).clamp(0.52, 1.);
        let len = (u*u + b*b).sqrt();
        let (nx,ny) = (u/len,b/len);
        // Boundary displacement times projected arc length gives d(area).
        let weight = ry*a*nx + rx*b*ny;
        s.perimeter += weight;
        s.ring[i] = Point { x,y,nx,ny,weight, ..ZERO };
        s.xy[i] = [x,y];
        (c,t) = (c*0.9978589232386035-t*0.06540312923014306,
                 t*0.9978589232386035+c*0.06540312923014306);
    }
    s.xy.as_ptr() as u32
}

#[no_mangle]
pub extern "C" fn step(dt:f32, x:f32, y:f32, vx:f32, vy:f32, pressure:f32) -> f32 {
    let s = unsafe { &mut *std::ptr::addr_of_mut!(GLASS) };
    let power = pressure.clamp(0.,1.);
    let scale = (s.height/25.).clamp(0.54,1.15);
    let w = (s.width*0.305).clamp(21.,60.);
    let h = s.height*1.34;
    let vx = vx.clamp(-8000.,8000.);
    let vy = vy.clamp(-8000.,8000.);
    let inv = 1. / (vx*vx + vy*vy + 490.*490.).sqrt();
    let (ux,uy) = (vx*inv,vy*inv);
    let motion = (ux*ux+uy*uy).sqrt();
    let mut weighted = 0.;
    for p in &mut s.ring {
        let dx = (p.x - x)/w;
        let dy = (p.y - y)/h;
        // Broad, smooth contact patch with a short directional wake.
        let f = 1. / (1. + 0.5*(dx*dx+dy*dy));
        let normal = p.nx*ux + p.ny*uy;
        let wake = (dx*ux+dy*uy)*f;
        p.goal = power*scale*f*f*(5.35 + 4.4*motion + 3.6*normal + 6.*wake);
        weighted += p.goal*p.weight;
    }
    let mean = weighted / s.perimeter;
    for p in &mut s.ring { p.goal -= mean; }

    // Semi-implicit integration with bounded steps, including after tab sleeps.
    // Coupling the error rather than absolute height gives an exact static
    // equilibrium for every pointer position, so a stationary cursor can idle.
    let elapsed = dt.clamp(0.,0.1);
    let count = ((elapsed*240.).ceil() as usize).max(1);
    let tick = elapsed/count as f32;
    for _ in 0..count {
        let mut prev = s.ring[N-1].pos-s.ring[N-1].goal;
        let mut here = s.ring[0].pos-s.ring[0].goal;
        let mut sum = 0.;
        for i in 0..N {
            let next = &s.ring[(i+1)%N];
            let after = next.pos-next.goal;
            let p = &mut s.ring[i];
            let acc = TENSION*(prev+after-2.*here) - SPRING*here - DRAG*p.speed;
            p.speed += tick*acc;
            sum += p.speed*p.weight;
            prev = here;
            here = after;
        }
        let correction = sum / s.perimeter;
        for p in &mut s.ring {
            p.speed -= correction;
            p.pos += tick*p.speed;
        }
    }
    let mut residual_sq = 0.0_f32;
    let mut bias = 0.;
    for (p,xy) in s.ring.iter().zip(&mut s.xy) {
        let error = p.pos-p.goal;
        residual_sq = residual_sq.max(error*error + p.speed*p.speed/SPRING);
        // Smooth saturation caps fast flicks and preserves a clear text area.
        let limit = if p.pos<0. {4.8} else {9.2} * scale;
        let q = p.pos/limit;
        let amp = p.pos/(1.+q*q*q*q).sqrt().sqrt();
        xy[0] = amp;
        bias += amp*p.weight;
    }
    let bias = bias / s.perimeter;
    for (p,xy) in s.ring.iter().zip(&mut s.xy) {
        let displacement = xy[0]-bias;
        *xy = [p.x+p.nx*displacement, p.y+p.ny*displacement];
    }
    residual_sq.sqrt()
}
