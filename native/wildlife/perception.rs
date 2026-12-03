// Build from the repository root with the wasm32-unknown-unknown target installed.
// rustc --edition=2021 --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C panic=abort -C strip=symbols native/wildlife/perception.rs -o src/asset-studio/perception.wasm
// One private, single-threaded instance per consumer. No allocations or memory growth.
const CAP: usize = 512;
const EVENTS: usize = 48;
const GRID: usize = 1024;
static mut FISH: [[f64; 4]; CAP] = [[0.; 4]; CAP];
static mut NEAREST: [[i32; 5]; CAP] = [[-1; 5]; CAP];
static mut SOURCES: [[f64; 4]; EVENTS] = [[0.; 4]; EVENTS];
static mut HITS: [u32; EVENTS] = [0; EVENTS];

#[no_mangle]
pub fn fish() -> *mut f64 { (&raw mut FISH).cast() }
#[no_mangle]
pub fn nearest() -> *mut i32 { (&raw mut NEAREST).cast() }
#[no_mangle]
pub fn sources() -> *mut f64 { (&raw mut SOURCES).cast() }
#[no_mangle]
pub fn hits() -> *mut u32 { (&raw mut HITS).cast() }

// Keep slot order for equal scores. Events can change between consecutive animals.
#[no_mangle]
pub fn audible(n: usize, x: f64, y: f64, z: f64) -> usize {
    let mut count = 0;
    for i in 0..n.min(EVENTS) {
        let [sx, sy, sz, radius2] = unsafe { SOURCES[i] };
        let dx = sx - x;
        let dy = (sy - y) * 0.65;
        let dz = sz - z;
        if dx * dx + dy * dy + dz * dz <= radius2 {
            unsafe { HITS[count] = i as u32; }
            count += 1;
        }
    }
    count
}

fn bucket(x: i32, z: i32) -> usize {
    ((x.wrapping_mul(73856093) ^ z.wrapping_mul(19349663)) as usize) & (GRID - 1)
}

// Match the JS 2 m cells and reverse insertion order, including distance ties.
#[no_mangle]
pub fn school(n: usize) {
    let mut heads = [usize::MAX; GRID];
    let mut next = [usize::MAX; CAP];
    let mut cells = [(0, 0); CAP];
    let n = n.min(CAP);
    for i in 0..n {
        let [x, _, z, _] = unsafe { FISH[i] };
        let cell = ((x * 0.5).floor() as i32, (z * 0.5).floor() as i32);
        cells[i] = cell;
        let key = bucket(cell.0, cell.1);
        next[i] = heads[key];
        heads[key] = i;
    }
    for i in 0..n {
        let [x, y, z, reach] = unsafe { FISH[i] };
        let (cx, cz) = cells[i];
        let mut ids = [-1; 5];
        let mut dists = [reach * reach; 5];
        for u in cx-1..=cx+1 {
            for v in cz-1..=cz+1 {
                let mut j = heads[bucket(u, v)];
                while j != usize::MAX {
                    let k = j;
                    j = next[k];
                    if k == i || cells[k] != (u, v) { continue; }
                    let [px, py, pz, _] = unsafe { FISH[k] };
                    let dx = px - x;
                    let dy = py - y;
                    let dz = pz - z;
                    let d = dx * dx + dy * dy + dz * dz;
                    if d >= dists[4] { continue; }
                    let mut pos = 4;
                    while pos > 0 && d < dists[pos - 1] {
                        ids[pos] = ids[pos - 1];
                        dists[pos] = dists[pos - 1];
                        pos -= 1;
                    }
                    ids[pos] = k as i32;
                    dists[pos] = d;
                }
            }
        }
        unsafe { NEAREST[i] = ids; }
    }
}
