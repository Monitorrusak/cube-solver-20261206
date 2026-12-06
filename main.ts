import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// Dev version of the solver (the bench builds main.ts from it).
// Cube model: corners URF UFL ULB UBR DFR DLF DBL DRB, edges UR UF UL UB DR DF DL DB FR FL BL BR.
// Moves are numbered face*3+power (faces U R F D L B; power 0 = quarter, 1 = half, 2 = counter-quarter).

const FACES = 'URFDLB';
const CN = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EN = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const NORM = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

// ---- facelet geometry: facelet f -> [x, y, z, nx, ny, nz]
const FP = [];
for (let f = 0; f < 6; f++)
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      FP.push([[c - 1, 1, r - 1], [1, 1 - r, 1 - c], [c - 1, 1 - r, 1], [c - 1, -1, 1 - r], [-1, 1 - r, c - 1], [1 - c, 1 - r, -1]][f].concat(NORM[FACES[f]]));
const fid = (p) => FP.findIndex((q) => q.every((v, i) => v === p[i]));
const slotF = (name) => {
  const pos = [0, 0, 0];
  for (const ch of name) for (let i = 0; i < 3; i++) pos[i] += NORM[ch][i];
  return [...name].map((ch) => fid([...pos, ...NORM[ch]]));
};
const CT = CN.map(slotF);
const ET = EN.map(slotF);
const rotv = (n, v) => {
  const d = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
  const cr = [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]];
  return [0, 1, 2].map((i) => n[i] * d - cr[i]);
};

// ---- cubie moves
const mkCube = () => ({ cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) });
const mul = (a, b) => ({
  cp: b.cp.map((j) => a.cp[j]),
  co: b.cp.map((j, i) => (a.co[j] + b.co[i]) % 3),
  ep: b.ep.map((j) => a.ep[j]),
  eo: b.ep.map((j, i) => (a.eo[j] + b.eo[i]) % 2),
});
const MV = [];
const MF = [];
for (let f = 0; f < 6; f++) {
  const n = NORM[FACES[f]];
  const fwd = FP.map((p, i) => (p[0] * n[0] + p[1] * n[1] + p[2] * n[2] === 1 ? fid([...rotv(n, p.slice(0, 3)), ...rotv(n, p.slice(3))]) : i));
  const src = [];
  fwd.forEach((t, i) => (src[t] = i));
  const q = mkCube();
  CT.forEach((tr, i) => {
    const s = src[tr[0]];
    const j = CT.findIndex((t) => t.includes(s));
    q.cp[i] = j;
    q.co[i] = (3 - CT[j].indexOf(s)) % 3;
  });
  ET.forEach((tr, i) => {
    const s = src[tr[0]];
    const j = ET.findIndex((t) => t.includes(s));
    q.ep[i] = j;
    q.eo[i] = ET[j].indexOf(s);
  });
  MF[f * 3] = fwd;
  MF[f * 3 + 1] = fwd.map((t) => fwd[t]);
  MF[f * 3 + 2] = MF[f * 3 + 1].map((t) => fwd[t]);
  MV[f * 3] = q;
  MV[f * 3 + 1] = mul(q, q);
  MV[f * 3 + 2] = mul(MV[f * 3 + 1], q);
}
const BASIC_MOVES = MV;

// ---- facelets <-> cubies
function parse(S) {
  const c = mkCube();
  for (let i = 0; i < 8; i++) {
    const l = CT[i].map((f) => S[f]);
    const o = l.findIndex((ch) => ch === 'U' || ch === 'D');
    c.co[i] = o;
    c.cp[i] = CN.indexOf(l[o] + l[(o + 1) % 3] + l[(o + 2) % 3]);
  }
  for (let i = 0; i < 12; i++) {
    const k = S[ET[i][0]] + S[ET[i][1]];
    let j = EN.indexOf(k);
    c.eo[i] = 0;
    if (j < 0) {
      j = EN.indexOf(k[1] + k[0]);
      c.eo[i] = 1;
    }
    c.ep[i] = j;
  }
  return c;
}
function toFace(c) {
  const S = [];
  for (let f = 0; f < 6; f++) S[9 * f + 4] = FACES[f];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) S[CT[i][(n + c.co[i]) % 3]] = CN[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) S[ET[i][(n + c.eo[i]) % 2]] = EN[c.ep[i]][n];
  return S.join('');
}
const inv = (c) => {
  const r = mkCube();
  for (let i = 0; i < 8; i++) {
    r.cp[c.cp[i]] = i;
    r.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    r.ep[c.ep[i]] = i;
    r.eo[c.ep[i]] = c.eo[i];
  }
  return r;
};
// whole-cube rotation x,y,z -> z,x,y: R->U, U->F, F->R
const rot = (v) => [v[2], v[0], v[1]];
const RP = FP.map((p) => fid([...rot(p.slice(0, 3)), ...rot(p.slice(3))]));
const RL = {};
for (const ch of FACES) {
  const nv = rot(NORM[ch]);
  RL[ch] = FACES[[0, 1, 2, 3, 4, 5].find((k) => NORM[FACES[k]].every((v, i) => v === nv[i]))];
}
const rotStr = (S) => {
  const o = [];
  for (let f = 0; f < 54; f++) o[RP[f]] = RL[S[f]];
  return o.join('');
};
const BACKF = [1, 2, 0, 4, 5, 3]; // new-frame face -> old-frame face after one rotation

// ---- coordinates
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const CB = Array.from({ length: 13 }, (_, n) => Array.from({ length: 5 }, (_, k) => 0));
for (let n = 0; n <= 12; n++) {
  CB[n][0] = 1;
  for (let k = 1; k < 5 && k <= n; k++) CB[n][k] = (n > 0 ? CB[n - 1][k - 1] + (k <= n - 1 ? CB[n - 1][k] : 0) : 0);
}
function rankP(a, n) {
  let r = 0;
  for (let i = 0; i < n - 1; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) c++;
    r += c * FACT[n - 1 - i];
  }
  return r;
}
function unrankP(r, n, a) {
  const used = [];
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    let q = (r / f) | 0;
    r %= f;
    let v = 0;
    for (; ; v++) if (!used[v]) { if (q === 0) break; q--; }
    used[v] = 1;
    a[i] = v;
  }
}
const encTw = (co) => { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; };
const decTw = (v, co) => { let s = 0; for (let i = 6; i >= 0; i--) { co[i] = v % 3; v = (v / 3) | 0; s += co[i]; } co[7] = (3 - (s % 3)) % 3; };
const encFl = (eo) => { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + eo[i]; return v; };
const decFl = (v, eo) => { let s = 0; for (let i = 10; i >= 0; i--) { eo[i] = v & 1; v >>= 1; s += eo[i]; } eo[11] = s & 1; };
function encS(ep) {
  let comb = 0;
  let k = 0;
  for (let s = 11; s >= 0; s--) if (ep[s] >= 8) comb += CB[11 - s][++k];
  const q = [];
  for (let s = 0; s < 12; s++) if (ep[s] >= 8) q.push(ep[s] - 8);
  return comb * 24 + rankP(q, 4);
}
function decS(S, ep) {
  ep.fill(-1);
  let comb = (S / 24) | 0;
  const js = [];
  for (let k = 4; k >= 1; k--) {
    let j = k - 1;
    while (CB[j + 1][k] <= comb) j++;
    comb -= CB[j][k];
    js.push(j);
  }
  const q = [0, 0, 0, 0];
  unrankP(S % 24, 4, q);
  for (let t = 0; t < 4; t++) ep[11 - js[t]] = 8 + q[t];
}

// ---- tables
const HM = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // phase 2 moves: U U2 U' R2 F2 D D2 D' L2 B2
const IH = new Uint8Array(18);
for (const m of HM) IH[m] = 1;
const NX1 = [];
const NX2 = [];
for (let last = 0; last < 7; last++) {
  const a = [];
  const b = [];
  for (let m = 0; m < 18; m++) {
    const f = (m / 3) | 0;
    if (last === 6 || (f !== last && f !== last - 3)) {
      a.push(m);
      if (IH[m]) b.push(m);
    }
  }
  NX1[last] = Int8Array.from(a);
  NX2[last] = Int8Array.from(b);
}
let TW, FM, SM, CPM, UEM, SPM, SC, PA, PB, P3, P2A, P2B;
function bfs(n1, t1, n2, t2, mset) {
  const sz = n1 * n2;
  const P = new Uint8Array(sz).fill(255);
  P[0] = 0;
  for (let d = 0, add = 1; add; d++) {
    add = 0;
    for (let i = 0; i < sz; i++)
      if (P[i] === d) {
        const a = (i / n2) | 0;
        const b = i - a * n2;
        for (let k = 0; k < mset.length; k++) {
          const m = mset[k];
          const j = t1[a * 18 + m] * n2 + t2[b * 18 + m];
          if (P[j] === 255) { P[j] = d + 1; add++; }
        }
      }
  }
  return P;
}
function initTables() {
  if (TW) return;
  const co = [];
  const eo = [];
  const ep = [];
  const cp = [];
  const ALL = Array.from({ length: 18 }, (_, i) => i);
  TW = new Uint16Array(2187 * 18);
  for (let i = 0; i < 2187; i++) for (let m = 0; m < 18; m++) { decTw(i, co); TW[i * 18 + m] = encTw(MV[m].cp.map((j, k) => (co[j] + MV[m].co[k]) % 3)); }
  FM = new Uint16Array(2048 * 18);
  for (let i = 0; i < 2048; i++) for (let m = 0; m < 18; m++) { decFl(i, eo); FM[i * 18 + m] = encFl(MV[m].ep.map((j, k) => (eo[j] + MV[m].eo[k]) % 2)); }
  SM = new Uint16Array(11880 * 18);
  for (let i = 0; i < 11880; i++) for (let m = 0; m < 18; m++) { decS(i, ep); SM[i * 18 + m] = encS(MV[m].ep.map((j) => ep[j])); }
  CPM = new Uint16Array(40320 * 18);
  for (let i = 0; i < 40320; i++) { unrankP(i, 8, cp); for (let m = 0; m < 18; m++) CPM[i * 18 + m] = rankP(MV[m].cp.map((j) => cp[j]), 8); }
  UEM = new Uint16Array(40320 * 18);
  for (let i = 0; i < 40320; i++) { unrankP(i, 8, ep); for (const m of HM) UEM[i * 18 + m] = rankP(MV[m].ep.slice(0, 8).map((j) => ep[j]), 8); }
  SPM = new Uint16Array(24 * 18);
  for (let i = 0; i < 24; i++) { unrankP(i, 4, ep); for (const m of HM) SPM[i * 18 + m] = rankP(MV[m].ep.slice(8).map((j) => ep[j - 8]), 4); }
  SC = new Uint16Array(495 * 18);
  for (let i = 0; i < 495; i++) for (let m = 0; m < 18; m++) SC[i * 18 + m] = (SM[i * 24 * 18 + m] / 24) | 0;
  PA = bfs(2187, TW, 495, SC, ALL);
  PB = bfs(2048, FM, 495, SC, ALL);
  P3 = bfs(2187, TW, 2048, FM, ALL);
  P2A = bfs(40320, CPM, 24, SPM, HM);
  P2B = bfs(40320, UEM, 24, SPM, HM);
  buildBalls(RAD);
  buildBall8();
}
// exact balls around the identity coset in (twist, flip, slice): BL[r] holds every coordinate triple within r moves (hashed bitset)
const RAD = 7;
const BS = [];
const BL = [];
const hk = (t, f, s) => Math.imul(((t * 2048 + f) * 495 + s) | 0, 0x9e3779b1);
function buildBalls(R) {
  const bitsFor = (r) => (r >= 7 ? 28 : r >= 6 ? 24 : r >= 5 ? 21 : 18);
  for (let r = 0; r <= R; r++) {
    BS[r] = 32 - bitsFor(r);
    BL[r] = new Uint32Array(1 << (bitsFor(r) - 5));
  }
  const set = (r, k) => { const h = Math.imul(k | 0, 0x9e3779b1) >>> BS[r]; BL[r][h >>> 5] |= 1 << (h & 31); };
  for (let r = 0; r <= R; r++) set(r, 0);
  const KB = new Uint32Array(18);
  let prev = new Uint32Array(0);
  let cur = Uint32Array.of(0);
  for (let r = 1; r <= R; r++) {
    const last = r === R;
    const cand = new Uint32Array(last ? 0 : cur.length * 18);
    let n = 0;
    for (let i = 0; i < cur.length; i++) {
      const k = cur[i];
      const t = (k / 1013760) | 0, f = ((k % 1013760) / 495) | 0, s = k % 495;
      if (last) {
        for (let m = 0; m < 18; m++) KB[m] = (TW[t * 18 + m] * 2048 + FM[f * 18 + m]) * 495 + SC[s * 18 + m];
        for (let m = 0; m < 18; m++) set(R, KB[m]);
      } else for (let m = 0; m < 18; m++) cand[n++] = (TW[t * 18 + m] * 2048 + FM[f * 18 + m]) * 495 + SC[s * 18 + m];
    }
    if (last) break;
    const c = cand.subarray(0, n).sort();
    const nx = new Uint32Array(n);
    let m = 0, ip = 0, ic = 0;
    for (let i = 0; i < n; i++) {
      const k = c[i];
      if (i > 0 && k === c[i - 1]) continue;
      while (ip < prev.length && prev[ip] < k) ip++;
      while (ic < cur.length && cur[ic] < k) ic++;
      if ((ip < prev.length && prev[ip] === k) || (ic < cur.length && cur[ic] === k)) continue;
      nx[m++] = k;
      for (let q = r; q <= R; q++) set(q, k);
    }
    prev = cur;
    cur = nx.subarray(0, m);
  }
}


// ---- 8 symmetries (sign flips of x, y, z) acting on the three phase-1 coordinates; ball of radius 8 stored as canonical keys
let SYT, SYF, SYS, MNT, GN, GL;
const B8 = 28;
function buildBall8() {
  SYT = new Uint16Array(8 * 2187);
  SYF = new Uint16Array(8 * 2048);
  SYS = new Uint16Array(8 * 495);
  for (let g = 0; g < 8; g++) {
    const sg = [g & 1 ? -1 : 1, g & 2 ? -1 : 1, g & 4 ? -1 : 1];
    const PS = FP.map((p) => fid([p[0] * sg[0], p[1] * sg[1], p[2] * sg[2], p[3] * sg[0], p[4] * sg[1], p[5] * sg[2]]));
    const gm = [];
    for (let m = 0; m < 18; m++) {
      const c = [];
      for (let i = 0; i < 54; i++) c[PS[i]] = PS[MF[m][i]];
      gm[m] = MF.findIndex((q) => q.every((v, i) => v === c[i]));
    }
    const walk = (n, T, tab, off) => {
      const seen = new Int32Array(n).fill(-1);
      seen[0] = 0;
      const q = [0];
      for (let h = 0; h < q.length; h++) {
        const x = q[h];
        for (let m = 0; m < 18; m++) {
          const y = T[x * 18 + m];
          const z = T[seen[x] * 18 + gm[m]];
          if (seen[y] < 0) { seen[y] = z; q.push(y); } else if (seen[y] !== z) throw new Error('symmetry not a graph automorphism');
        }
      }
      for (let i = 0; i < n; i++) tab[off + i] = seen[i];
    };
    walk(2187, TW, SYT, g * 2187);
    walk(2048, FM, SYF, g * 2048);
    walk(495, SC, SYS, g * 495);
  }
  MNT = new Uint16Array(2187);
  GN = new Uint8Array(2187);
  GL = new Uint8Array(2187 * 8);
  for (let t = 0; t < 2187; t++) {
    let b = 9999;
    for (let g = 0; g < 8; g++) { const v = SYT[g * 2187 + t]; if (v < b) { b = v; GN[t] = 0; } if (v === b) GL[t * 8 + GN[t]++] = g; }
    MNT[t] = b;
  }
  BL[8] = new Uint32Array(1 << (B8 - 5));
  BS[8] = 32 - B8;
  const set = (k) => { const h = Math.imul(k | 0, 0x9e3779b1) >>> BS[8]; BL[8][h >>> 5] |= 1 << (h & 31); };
  const KB = new Uint32Array(18);
  let prev = new Uint32Array(0);
  let cur = Uint32Array.of(0);
  set(0);
  for (let r = 1; r <= 8; r++) {
    const last = r === 8;
    const cand = new Uint32Array(last ? 0 : cur.length * 18);
    let n = 0;
    for (let i = 0; i < cur.length; i++) {
      const k = cur[i];
      const t = (k / 1013760) | 0, f = ((k % 1013760) / 495) | 0, s = k % 495;
      if (last) {
        for (let m = 0; m < 18; m++) KB[m] = canon(TW[t * 18 + m], FM[f * 18 + m], SC[s * 18 + m]);
        for (let m = 0; m < 18; m++) { const h = Math.imul(KB[m] | 0, 0x9e3779b1) >>> 4; BL[8][h >>> 5] |= 1 << (h & 31); }
      } else for (let m = 0; m < 18; m++) cand[n++] = canon(TW[t * 18 + m], FM[f * 18 + m], SC[s * 18 + m]);
    }
    if (last) break;
    const c = cand.subarray(0, n).sort();
    const nx = new Uint32Array(n);
    let m = 0, ip = 0, ic = 0;
    for (let i = 0; i < n; i++) {
      const k = c[i];
      if (i > 0 && k === c[i - 1]) continue;
      while (ip < prev.length && prev[ip] < k) ip++;
      while (ic < cur.length && cur[ic] < k) ic++;
      if ((ip < prev.length && prev[ip] === k) || (ic < cur.length && cur[ic] === k)) continue;
      nx[m++] = k;
      set(k);
    }
    prev = cur;
    cur = nx.subarray(0, m);
  }
}
function canon(t, f, s) {
  const n = GN[t];
  let g = GL[t * 8] ;
  let bf = SYF[g * 2048 + f], bs = SYS[g * 495 + s];
  for (let i = 1; i < n; i++) {
    g = GL[t * 8 + i];
    const f2 = SYF[g * 2048 + f], s2 = SYS[g * 495 + s];
    if (f2 < bf || (f2 === bf && s2 < bs)) { bf = f2; bs = s2; }
  }
  return (MNT[t] * 2048 + bf) * 495 + bs;
}

// ---- views
// a view = {cube (cubie arrays in the view frame), inv, k}
function makeViews(facelets) {
  const c0 = parse(facelets);
  const sInv = toFace(inv(c0));
  const out = [];
  for (const [s, iv] of [[facelets, 0], [sInv, 1]]) {
    let S = s;
    for (let k = 0; k < 3; k++) {
      out.push({ cube: parse(S), inv: iv, k });
      S = rotStr(S);
    }
  }
  for (let i = 0; i < 6; i++) { const b = i - (i % 3); out[i].o = [out[b + ((i + 1) % 3)].cube, out[b + ((i + 2) % 3)].cube]; }
  return out;
}
// moves in view frame -> moves of the original cube
function unmap(view, moves) {
  let r = moves.map((m) => {
    let f = (m / 3) | 0;
    for (let i = 0; i < view.k; i++) f = BACKF[f];
    return f * 3 + (m % 3);
  });
  if (view.inv) r = r.reverse().map((m) => ((m / 3) | 0) * 3 + 2 - (m % 3));
  return r;
}
const moveStr = (ms) => ms.map((m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3]).join(' ');

// ---- search
const path = new Int8Array(40);
let cnt = 0;
let lim = 0;
let stop = false;
let T = 0;
let found = null; // moves in the view frame
let EP0 = null;
let CP0 = 0;
let S0 = 0;

function p2(d, rem, cp, ue, sp, last) {
  if (rem === 0) return cp === 0 && ue === 0 && sp === 0;
  cnt++;
  const a = P2A[cp * 24 + sp];
  const b = P2B[ue * 24 + sp];
  if (a > rem || b > rem) return false;
  const l = NX2[last];
  for (let k = 0; k < l.length; k++) {
    const m = l[k];
    path[d] = m;
    if (p2(d + 1, rem - 1, CPM[cp * 18 + m], UEM[ue * 18 + m], SPM[sp * 18 + m], (m / 3) | 0)) return true;
  }
  return false;
}
const ept = new Int8Array(12);
const ept2 = new Int8Array(12);
const stats = { leaves: 0, pass1: 0, pass2: 0 };
function leaf(d, last) {
  stats.leaves++;
  const R = T - d;
  if (R < 0) return;
  if (d > 0 && IH[path[d - 1]]) return;
  let cp = CP0;
  let S = S0;
  for (let i = 0; i < d; i++) {
    cp = CPM[cp * 18 + path[i]];
    S = SM[S * 18 + path[i]];
  }
  const sp = S % 24;
  const h1 = P2A[cp * 24 + sp];
  if (h1 > R) return;
  stats.pass1++;
  for (let i = 0; i < 12; i++) ept[i] = EP0[i];
  for (let i = 0; i < d; i++) {
    const mp = MVEP[path[i]];
    for (let j = 0; j < 12; j++) ept2[j] = ept[mp[j]];
    for (let j = 0; j < 12; j++) ept[j] = ept2[j];
  }
  const ue = rankP(ept, 8);
  const h2 = P2B[ue * 24 + sp];
  if (h2 > R) return;
  stats.pass2++;
  for (let d2 = Math.max(h1, h2); d2 <= R; d2++) {
    if (p2(d, d2, cp, ue, sp, last)) {
      T = d + d2 - 1;
      found = Array.from(path.subarray(0, d + d2));
      return;
    }
  }
}
const MVEP = MV.map((m) => Int8Array.from(m.ep));
const FWD = [2, 0, 1, 5, 3, 4];
const CM0 = Int8Array.from({ length: 18 }, (_, m) => FWD[(m / 3) | 0] * 3 + (m % 3));
const CM1 = Int8Array.from({ length: 18 }, (_, m) => FWD[FWD[(m / 3) | 0]] * 3 + (m % 3));
const OT = new Int32Array(120);
const OF = new Int32Array(120);
const OS = new Int32Array(120);
const CMo = new Int32Array(20 * 20);
const CTt = new Int32Array(20 * 20);
const CFf = new Int32Array(20 * 20);
const CSs = new Int32Array(20 * 20);
const CHh = new Int32Array(20 * 20);
function p1(d, rem, t, f, sl, last) {
  const l = NX1[last];
  const nrem = rem - 1;
  cnt += l.length;
  if (cnt > lim) stop = true;
  const R = T - d - 1;
  if (R < 0) return;
  const bits = nrem <= 8 ? BL[nrem] : null;
  const sh = nrem <= 8 ? BS[nrem] : 0;
  const xb = R <= RAD ? BL[R] : null;
  const xsh = R <= RAD ? BS[R] : 0;
  const i0 = d * 2;
  const i1 = i0 + 2;
  const base = d * 20;
  let n = 0;
  for (let k = 0; k < l.length; k++) {
    const m = l[k];
    const nt = TW[t * 18 + m];
    const nf = FM[f * 18 + m];
    const ns = SC[sl * 18 + m];
    if (PA[nt * 495 + ns] > nrem || PB[nf * 495 + ns] > nrem) continue;
    if (bits === null && P3[nt * 2048 + nf] > nrem) continue;
    CMo[base + n] = m; CTt[base + n] = nt; CFf[base + n] = nf; CSs[base + n] = ns;
    CHh[base + n] = bits === null ? 0 : Math.imul(nrem === 8 ? canon(nt, nf, ns) | 0 : ((nt * 2048 + nf) * 495 + ns) | 0, 0x9e3779b1) >>> sh;
    n++;
  }
  if (bits !== null) {
    let w = 0;
    for (let j = 0; j < n; j++) { const h = CHh[base + j]; CHh[base + j] = (bits[h >>> 5] >>> (h & 31)) & 1; }
  }
  for (let j = 0; j < n; j++) {
    if (bits !== null && CHh[base + j] === 0) continue;
    const m = CMo[base + j], nt = CTt[base + j], nf = CFf[base + j], ns = CSs[base + j];
    const m0 = CM0[m];
    const m1 = CM1[m];
    const t0 = TW[OT[i0] * 18 + m0], f0 = FM[OF[i0] * 18 + m0], s0 = SC[OS[i0] * 18 + m0];
    const t1 = TW[OT[i0 + 1] * 18 + m1], f1 = FM[OF[i0 + 1] * 18 + m1], s1 = SC[OS[i0 + 1] * 18 + m1];
    if (xb !== null) {
      let h = Math.imul(((t0 * 2048 + f0) * 495 + s0) | 0, 0x9e3779b1) >>> xsh;
      if (!((xb[h >>> 5] >>> (h & 31)) & 1)) continue;
      h = Math.imul(((t1 * 2048 + f1) * 495 + s1) | 0, 0x9e3779b1) >>> xsh;
      if (!((xb[h >>> 5] >>> (h & 31)) & 1)) continue;
    } else if (PA[t0 * 495 + s0] > R || PB[f0 * 495 + s0] > R || P3[t0 * 2048 + f0] > R || PA[t1 * 495 + s1] > R || PB[f1 * 495 + s1] > R || P3[t1 * 2048 + f1] > R) continue;
    OT[i1] = t0; OF[i1] = f0; OS[i1] = s0;
    OT[i1 + 1] = t1; OF[i1 + 1] = f1; OS[i1 + 1] = s1;
    path[d] = m;
    if (nrem === 0) leaf(d + 1, (m / 3) | 0);
    else {
      p1(d + 1, nrem, nt, nf, ns, (m / 3) | 0);
      if (stop) return;
    }
  }
}
// run phase 1 at depth d1 on a view with target total <= tmax; returns {found (view frame moves), nodes}
function runDepth(view, d1, tmax, nodeLimit) {
  const c = view.cube;
  EP0 = c.ep;
  T = tmax;
  found = null;
  cnt = 0;
  lim = nodeLimit;
  stop = false;
  CP0 = rankP(c.cp, 8);
  S0 = encS(c.ep);
  const t0 = encTw(c.co);
  const f0 = encFl(c.eo);
  for (let j = 0; j < 2; j++) {
    const oc = view.o[j];
    OT[j] = encTw(oc.co);
    OF[j] = encFl(oc.eo);
    OS[j] = (encS(oc.ep) / 24) | 0;
  }
  if (d1 === 0) {
    if (t0 === 0 && f0 === 0 && S0 < 24) leaf(0, 6);
  } else p1(0, d1, t0, f0, (S0 / 24) | 0, 6);
  return { found, nodes: cnt, stopped: stop, T };
}
const dbg = {
  in8: (t, f, s) => { const h = Math.imul(canon(t, f, s) | 0, 0x9e3779b1) >>> BS[8]; return (BL[8][h >>> 5] >>> (h & 31)) & 1; },
  inR: (r, t, f, s) => { const h = Math.imul(((t * 2048 + f) * 495 + s) | 0, 0x9e3779b1) >>> BS[r]; return (BL[r][h >>> 5] >>> (h & 31)) & 1; },
  tabs: () => ({ TW, FM, SC }),
};

// ---- driver
const B = 34e6;
const VO = [0, 4, 2, 3, 1, 5];
function ok(c, ms) {
  let x = c;
  for (const m of ms) x = mul(x, MV[m]);
  return x.cp.every((v, i) => v === i) && x.ep.every((v, i) => v === i) && x.co.every((v) => v === 0) && x.eo.every((v) => v === 0);
}
function solve(facelets, budget) {
  const c0 = parse(facelets);
  const views = makeViews(facelets);
  let best = null;
  let used = 0;
  let T0 = 24;
  const take = (r, v) => {
    used += r.nodes;
    if (r.found) {
      const mv = unmap(views[v], r.found);
      if (ok(c0, mv) && (!best || mv.length < best.length)) { best = mv; T0 = mv.length - 1; }
    }
  };
  for (let d1 = 0; d1 <= 20 && !best; d1++) for (let v = 0; v < 6 && !best; v++) take(runDepth(views[v], d1, T0, 1e9), v);
  for (let d1 = 0; d1 <= 13 && used < budget; d1++)
    for (const v of VO) if (used < budget && best.length > 14 && d1 <= T0) take(runDepth(views[v], d1, T0, budget - used + 1), v);
  return { moves: best, used };
}
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
let pool = 0;
for (const id of readdirSync(I).sort()) {
  let out = '';
  try {
    const r = solve(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim(), Math.min(B + pool, 2 * B));
    pool = Math.max(0, B + pool - r.used);
    out = moveStr(r.moves);
  } catch {}
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), out + '\n');
}
