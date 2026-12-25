// people forge: makes every shape the page needs and writes them to one binary file.   ./forge out.bin preview.ppm [only]
#include "core.h"
#include "body.h"
#include "cloth.h"
#include "garments.h"
#include "hair.h"
// bones: the numbers are shared with src/people-near.js
enum { B_TOR, B_CHE, B_NKH, B_HEA, B_AL = 4, B_AR = 13, B_LL = 22, B_LR = 28, B_SF = 38, B_SB = 40, B_HM = 42, B_CUR = 44, B_N = 45 };   // arm: shoulder half, upper, elbow half, fore, fore twist, hand, fingers 1, fingers 2, thumb; leg: hip half, thigh, knee half, shin, ankle half, foot. 34..37 eyes and lids (made in the page). SF, SB: lower skirt, front and back, left and right
static void half(float *w, int p, int h, int c, float t, float k) { if (t < .5f) { w[p] += k * (1 - 2 * t); w[h] += k * 2 * t; } else { w[h] += k * (2 - 2 * t); w[c] += k * (2 * t - 1); } }
static void trunkW(float *w, V p, float k) { float c = ss(.06f, .34f, p.y); w[B_TOR] += k * (1 - c); w[B_CHE] += k * c; }
static void armW(float *w, V p, float k, int skin) { // k = how much of the point belongs to the arm (rest: trunk, by the caller)
  int b = p.x < 0 ? B_AL : B_AR; V q = toArm(p); float t = -q.y, e = ss(UA - .050f, UA + .050f, t), f = 1 - e; if (skin) f = 1 - ss(UA - .035f, UA + .040f, t), e = 1 - f; float lo = e > .5f ? 2 * e - 1 : 0;
  if (e < .5f) { w[b + 1] += k * (1 - 2 * e); w[b + 2] += k * 2 * e; } else w[b + 2] += k * (2 - 2 * e);
  if (lo > 0) { float tw = ss(UA + .05f, UA + FA - .015f, t), h = skin ? ss(UA + FA - .022f, UA + FA + .022f, t) : 0; float a = lo * k * (1 - h); w[b + 3] += a * (1 - tw); w[b + 4] += a * tw; w[b + 5] += lo * k * h; }
}
static int EVEN = 0;   // 1: of the skirt's seven bones the ones left out give their share to one of the same side (a long hem would be frayed otherwise)
static int sideOf(int b) { return b >= B_SF && b < B_CUR ? (b - B_SF) % 2 ? 1 : -1 : 0; }
static void evenW(float *w) { for (;;) { int n = 0, lo = -1; for (int j = 0; j < B_N; j++) if (w[j] > 0) { n++; if (lo < 0 || w[j] < w[lo]) lo = j; } if (n <= 4) return; float x = w[lo]; w[lo] = 0; int to = -1; for (int j = 0; j < B_N; j++) if (w[j] > 0 && sideOf(j) == sideOf(lo) && (to < 0 || w[j] > w[to])) to = j; if (to < 0) { float s = 0; for (int j = 0; j < B_N; j++) s += w[j]; for (int j = 0; j < B_N; j++) w[j] *= (s + x) / s; } else w[to] += x; } }
static void bindW(Mesh *m, void (*f)(V, float *)) { m->bi = calloc(m->nv, 4); m->bw = calloc(m->nv, 4); for (int i = 0; i < m->nv; i++) { float w[B_N] = { 0 }; f(m->p[i], w); if (EVEN) evenW(w); int id[4]; float v[4], s = 0; for (int k = 0; k < 4; k++) { int b = 0; for (int j = 1; j < B_N; j++) if (w[j] > w[b]) b = j; id[k] = b; v[k] = w[b]; s += w[b]; w[b] = -1; } int left = 255; for (int k = 3; k > 0; k--) { int q = lroundf(fmaxf(0, v[k]) / s * 255); m->bw[i * 4 + k] = q; m->bi[i * 4 + k] = q ? id[k] : 0; left -= q; } m->bw[i * 4] = left; m->bi[i * 4] = id[0]; } }
static void wHead(V p, float *w) { p.y -= NECK_Y; float t = ss(-.070f, .040f, p.y + .25f * p.z * (p.y < .06f)); half(w, B_CHE, B_NKH, B_HEA, t, 1); }
static void wLong(V p, float *w) { p.y -= NECK_Y; float t = ss(-.13f, .045f, p.y); half(w, B_CHE, B_NKH, B_HEA, t, 1); }
static void wHeadOnly(V p, float *w) { w[B_HEA] = 1; }
static void wArm(V p, float *w) {
  armW(w, p, 1, 1); int b = p.x < 0 ? B_AL : B_AR; float hd = w[b + 5]; if (hd < .5f) return; V q = toArm(p); if (!fgSet) fingers(); float best = 1e9f; int bf = 0; for (int f = 0; f < 5; f++) for (int k = 0; k < 3; k++) { float d = cap(q, FG[f].p[k], FG[f].p[k + 1], FG[f].r[k], FG[f].r[k + 1]); if (d < best) { best = d; bf = f; } }
  V d0 = norm(sub(FG[bf].p[1], FG[bf].p[0])); float s = dot(sub(q, FG[bf].p[0]), d0);
  if (bf == 4) { float t = ss(.016f, .042f, s); w[b + 8] = hd * t; w[b + 5] = hd * (1 - t); return; }
  float L0 = len(sub(FG[bf].p[1], FG[bf].p[0])), a = ss(-.010f, .009f, s), c = ss(L0 - .008f, L0 + .008f, s); w[b + 5] = hd * (1 - a); w[b + 6] = hd * a * (1 - c); w[b + 7] = hd * a * c;
}
static void legW(float *w, V p, float k, int skin) { int b = p.x < 0 ? B_LL : B_LR; V q = toLeg(p); float t = -q.y, n = ss(TH - .055f, TH + .055f, t); half(w, b + 1, b + 2, b + 3, n, k); if (skin) { float a = ss(TH + SH - .050f, TH + SH + .025f, t); float m = w[b + 3]; w[b + 3] = m * (1 - a) * (1 - a); w[b + 4] = m * 2 * a * (1 - a); w[b + 5] = m * a * a; } }
static void wLeg(V p, float *w) { legW(w, p, 1, 1); }
// the top of the shoulder belongs to the trunk (as the shoulder blade does); the arm takes over across a slanting plane through the joint
static float armShare(V p) { V q = toArm(p); float dT = limb(p, CT->trunk, CT->nt), dA = limb(q, CT->sleeve, CT->ns), c = (fabsf(p.x) - shX()) * .940f - (p.y - SHY) * .342f; return fminf(clampf(.72f + (dT - dA) / .105f, 0, 1), ss(-.052f, .056f, c - .004f)); }
static float hipDrop(V p) { return mixf(-.005f, -.100f, clampf((p.z + .12f) / .25f, 0, 1)); }       // the bend line of the hip: high in front, low behind
static void wGar(V p, float *w) {
  float a = CT->sleeve ? armShare(p) : 0; if (CT->sleeve && fabsf(p.x) > .22f && -toArm(p).y > .16f && limb(toArm(p), CT->sleeve, CT->ns) < limb(p, CT->trunk, CT->nt)) a = 1;   // a sleeve stays a sleeve, however low its cuff hangs
  if (a > 0) { float t = ss(0, 1, a); int b = p.x < 0 ? B_AL : B_AR; float u = t; if (u < .5f) { trunkW(w, p, 1 - 2 * u); w[b] += 2 * u; } else { w[b] += 2 - 2 * u; armW(w, p, 2 * u - 1, 0); } if (a > .999f) return; if (p.y > .06f) return; memset(w, 0, B_N * sizeof(float)); }
  float yc = hipDrop(p); int tr = CT->leg != 0, sk = !tr && CT->hem < -.2f; float t = tr ? ss(yc + .060f, yc - .075f, p.y) : sk ? ss(yc + .050f, yc - .120f, p.y) : ss(yc + .010f, yc - .160f, p.y) * .60f;
  if (sk) {   // a skirt: the front lies on both thighs (bones SF: they follow the thigh but never twist), the back stays under the person who sits (bones SB); the last of the front hangs over the knees
    float rs = ss(-.120f, .120f, p.x), fr = ss(2.25f, 1.35f, fabsf(atan2f(p.x, .010f - p.z))), n = ss(-TH + .100f, -TH - .030f, p.y), c = ss(-TH + .090f, -TH - .020f, p.y) * (1 - ss(.015f, .075f, fabsf(p.x))) * fr; trunkW(w, p, 1); if (t <= 0) return; for (int j = 0; j < B_N; j++) w[j] *= 1 - t;
    w[B_CUR] += t * c; for (int s = 0; s < 2; s++) { float k = t * (s ? rs : 1 - rs); w[B_HM + s] += k * (fr - c) * n; w[B_SF + s] += k * (fr - c) * (1 - n); w[B_SB + s] += k * (1 - fr); } return; }
  float rs = tr ? ss(-.016f, .016f, p.x) : ss(-.120f, .120f, p.x); trunkW(w, p, 1);  if (t <= 0) return; for (int j = 0; j < B_N; j++) w[j] *= t < .5f ? 1 - 2 * t : 0;
  float hh = t < .5f ? 2 * t : 2 - 2 * t, lo = t < .5f ? 0 : 2 * t - 1; w[B_LL] += hh * (1 - rs); w[B_LR] += hh * rs; if (lo <= 0) return;
  if (tr) { float q[B_N] = { 0 }; legW(q, v3(fabsf(p.x) + 1e-4f, p.y, p.z), lo, 0); for (int j = 0; j < 6; j++) { w[B_LL + j] += q[B_LR + j] * (1 - rs); w[B_LR + j] += q[B_LR + j] * rs; } }
}
// the collar gets an edge: a strip turned in and down. Hems and cuffs stay open (the page draws the inside of the cloth, in the dark)
static void lining(Mesh *m, float *ao, void (*wf)(V, float *), Mesh *out, float **oao) {
  int *nx = borderOf(m), nb = 0; for (int i = 0; i < m->nv; i++) if (nx[i] >= 0) nb++;
  { int *pv = malloc(m->nv * 4); V *q = malloc(m->nv * sizeof(V)); memset(pv, -1, m->nv * 4); for (int i = 0; i < m->nv; i++) if (nx[i] >= 0) pv[nx[i]] = i;   // a hem is a clean edge: the teeth of the cut are smoothed away
    for (int it = 0; it < 16; it++) { memcpy(q, m->p, m->nv * sizeof(V)); for (int i = 0; i < m->nv; i++) if (nx[i] >= 0 && pv[i] >= 0 && q[i].y < -.2f) m->p[i] = mad(mul(q[i], .5f), add(q[pv[i]], q[nx[i]]), .25f); } free(pv); free(q); } Mesh o = meshNew(m->nv + nb * 4 + 16, m->nt + nb * 7); memcpy(o.p, m->p, m->nv * sizeof(V)); memcpy(o.n, m->n, m->nv * sizeof(V)); memcpy(o.t, m->t, m->nt * 12); o.nv = m->nv; o.nt = m->nt; float *A = calloc(o.nv + nb * 4 + 16, 4); memcpy(A, ao, m->nv * 4); char *seen = calloc(m->nv, 1);
  V *src = malloc((o.nv + nb * 4 + 16) * sizeof(V)); memcpy(src, m->p, m->nv * sizeof(V));
  for (int i = 0; i < m->nv; i++) { if (nx[i] < 0 || seen[i]) continue; int L[4096], n = 0, j = i; V c = v3(0, 0, 0); while (j >= 0 && !seen[j] && n < 4096) { seen[j] = 1; L[n++] = j; c = add(c, m->p[j]); j = nx[j]; } if (n < 6) continue; c = mul(c, 1.f / n); int neck = CT->sleeve && c.y > .4f, waist = CT->top && c.y > CT->top - .05f; V up = dDir(m->p[L[0]]); if (waist || !neck) continue; int b = o.nv; float dep = neck ? .016f : c.y < 0 ? (EVEN ? .170f : .060f) : .050f, inn = neck ? .002f : c.y < 0 ? (EVEN ? .034f : .046f) : .012f;   // a long hem swings: one sees further up into it
    for (int k = 0; k < n; k++) { V p = m->p[L[k]], nn = m->n[L[k]], in = sub(c, p); in = sub(in, mul(up, dot(in, up))); in = norm(in); V e = mad(p, in, .0050f), t = mad(mad(e, up, neck ? -dep : dep), in, inn);
      V P[4] = { p, e, e, t }, N[4] = { mul(up, neck ? 1 : -1), mul(up, neck ? 1 : -1), in, in }; float a0 = ao[L[k]], AA[4] = { a0 * .85f, a0 * .6f, a0 * .55f, neck ? .30f : .20f }; (void)nn; for (int z = 0; z < 4; z++) { o.p[o.nv] = P[z]; o.n[o.nv] = N[z]; src[o.nv] = z == 3 ? mad(p, up, neck ? -dep : dep) : p; A[o.nv++] = AA[z]; } }
    for (int k = 0; k < n; k++) { int a = b + k * 4, d = b + ((k + 1) % n) * 4; int T[4][3] = { { d, a, a + 1 }, { d, a + 1, d + 1 }, { d + 2, a + 2, a + 3 }, { d + 2, a + 3, d + 3 } }; for (int z = 0; z < 4; z++) { memcpy(o.t + o.nt * 3, T[z], 12); o.nt++; } }
    if (!neck) { int cc = o.nv; o.p[cc] = mad(c, up, EVEN && c.y < 0 ? dep + .05f : dep); o.n[cc] = mul(up, -1); src[cc] = o.p[cc]; A[o.nv++] = .14f; for (int k = 0; k < n; k++) { int T[3] = { b + ((k + 1) % n) * 4 + 3, b + k * 4 + 3, cc }; memcpy(o.t + o.nt * 3, T, 12); o.nt++; } } }
  V *keep = o.p; o.p = src; bindW(&o, wf); o.p = keep; free(src); free(nx); free(seen); *out = o; *oao = A;
}
static FILE *FO; static int NPIECE = 0;
// ---------- the light set: the same bodies cut into rigid parts, one per bone, with a few triangles each ----------
enum { G_TOR, G_UA, G_FA, G_HD, G_TH, G_SH, G_FT, G_HE };
static float share(const float *w, int g) { // how much of a point moves with a part (right side for limbs)
  int a = B_AR, l = B_LR; switch (g) { case G_TOR: return w[B_TOR] + w[B_CHE] + .6f * (w[B_AL] + w[B_AR] + w[B_LL] + w[B_LR]) + .4f * w[B_NKH]; case G_UA: return .5f * w[a] + w[a + 1] + .5f * w[a + 2]; case G_FA: return .5f * w[a + 2] + w[a + 3] + w[a + 4]; case G_HD: return w[a + 5] + w[a + 6] + w[a + 7] + w[a + 8]; case G_TH: return .5f * w[l] + w[l + 1] + .5f * w[l + 2]; case G_SH: return .5f * w[l + 2] + w[l + 3] + .4f * w[l + 4] + w[B_SF + 1] + w[B_SB + 1]; case G_FT: return .6f * w[l + 4] + w[l + 5]; default: return w[B_HEA] + w[B_NKH]; } }
static void (*CW)(V, float *); static int CG; static float CMIN, CYLO, CYHI;
static int kPart(V p) { float w[B_N] = { 0 }; if (CG != G_TOR && CG != G_HE && p.x < -.012f) return 0; if (p.y < CYLO || p.y > CYHI) return 0; CW(p, w); if (CG == G_TH && CMIN < 0) return share(w, G_TH) + share(w, G_SH) > -CMIN; return share(w, CG) > CMIN; }
static Mesh copyOf0(const Mesh *f) { Mesh m = meshNew(f->nv, f->nt); memcpy(m.p, f->p, f->nv * sizeof(V)); memcpy(m.n, f->n, f->nv * sizeof(V)); memcpy(m.t, f->t, f->nt * 12); return m; }
static float *thinAo(const Mesh *f, BVH *b, float reach, float off) { float *a = malloc(f->nv * 4); for (int i = 0; i < f->nv; i += 5) a[i] = openAt(b, f->p[i], f->n[i], reach, off); return a; }
// shade of a coarse point = average of the fine surface's shade around it (a single sample deep in a fold would stain the whole triangle)
static void gatherAo(Mesh *m, const Mesh *f, const float *fa) {
  float *L = calloc(m->nv, 4); int *c = calloc(m->nv, 4); for (int i = 0; i < m->nt * 3; i++) { int a = m->t[i], b = m->t[i - i % 3 + (i + 1) % 3]; float l = len(sub(m->p[a], m->p[b])); L[a] += l; L[b] += l; c[a]++; c[b]++; }
  for (int i = 0; i < m->nv; i++) { float r = clampf(.55f * L[i] / (c[i] + 1e-6f), .012f, .035f), w = 0, s = 0; for (int j = 0; j < f->nv; j += 5) { V d = sub(f->p[j], m->p[i]); float q = dot(d, d); if (q > r * r * 4 || dot(f->n[j], m->n[i]) < .15f) continue; float k = expf(-q / (r * r)); w += k; s += k * fa[j]; } if (w > .3f) m->ao[i] = s / w; }
  free(L); free(c);
}
static void put(const char *name, Mesh *m, int mirror);
static void lightPart(const char *name, const Mesh *f, const float *fao, void (*wf)(V, float *), int g, float min, float ylo, float yhi, int tris) {
  Mesh q = copyOf0(f); CW = wf; CG = g; CMIN = min; CYLO = ylo; CYHI = yhi; trim(&q, kPart); bigParts(&q, 60); normals(&q); Mesh m = copyOf0(&q); reduce(&m, tris, 0, .10f); fineNormals(&m, &q, .55f);
  m.ao = malloc(m.nv * 4); for (int i = 0; i < m.nv; i++) { float b = 1e9f, a = 1; for (int j = 0; j < f->nv; j += 5) { V d = sub(f->p[j], m.p[i]); float q2 = dot(d, d); if (q2 < b) { b = q2; a = fao[j]; } } m.ao[i] = a; }
  float A = g == G_UA || g == G_FA || g == G_HD ? ARM_A : g == G_TH || g == G_SH || g == G_FT ? LEG_A : 0, c = cosf(A), s = sinf(A), drop = g == G_FA ? UA : g == G_HD ? UA + FA : g == G_SH ? TH : g == G_FT ? TH + SH : 0; // into the frame of its bone
  for (int i = 0; i < m.nv; i++) { V p = m.p[i], n = m.n[i]; if (A > 0) { p.x -= A == ARM_A ? shX() : HIPX; if (A == ARM_A) p.y -= SHY; p = v3(p.x * c + p.y * s, -p.x * s + p.y * c + drop, p.z); n = v3(n.x * c + n.y * s, -n.x * s + n.y * c, n.z); } if (g == G_HE) p.y -= NECK_Y; m.p[i] = p; m.n[i] = n; }
  m.bi = calloc(m.nv + 1, 4); m.bw = calloc(m.nv + 1, 4); put(name, &m, 0); meshFree(&q); meshFree(&m);
}
static void put(const char *name, Mesh *m, int mirror) { // positions in the trunk frame
  char nm[16] = { 0 }; strncpy(nm, name, 15); int32_t h[4] = { m->nv, m->nt, m->uv ? 1 : 0, mirror }; V lo = v3(1e9, 1e9, 1e9), hi = v3(-1e9, -1e9, -1e9); for (int i = 0; i < m->nv; i++) { lo = v3(fminf(lo.x, m->p[i].x), fminf(lo.y, m->p[i].y), fminf(lo.z, m->p[i].z)); hi = v3(fmaxf(hi.x, m->p[i].x), fmaxf(hi.y, m->p[i].y), fmaxf(hi.z, m->p[i].z)); }
  fwrite(nm, 1, 16, FO); fwrite(h, 4, 4, FO); fwrite(&lo, 4, 3, FO); fwrite(&hi, 4, 3, FO); for (int i = 0; i < m->nv; i++) { uint16_t q[3] = { (uint16_t)lroundf((m->p[i].x - lo.x) / (hi.x - lo.x) * 65535), (uint16_t)lroundf((m->p[i].y - lo.y) / (hi.y - lo.y) * 65535), (uint16_t)lroundf((m->p[i].z - lo.z) / (hi.z - lo.z) * 65535) }; fwrite(q, 2, 3, FO); }
  for (int i = 0; i < m->nv; i++) { int8_t q[3] = { (int8_t)lroundf(m->n[i].x * 127), (int8_t)lroundf(m->n[i].y * 127), (int8_t)lroundf(m->n[i].z * 127) }; fwrite(q, 1, 3, FO); } for (int i = 0; i < m->nv; i++) { uint8_t a = lroundf(clampf(m->ao[i], 0, 1) * 255); fwrite(&a, 1, 1, FO); }
  fwrite(m->bi, 4, m->nv, FO); fwrite(m->bw, 4, m->nv, FO); if (m->uv) for (int i = 0; i < m->nv * 2; i++) { uint16_t q = lroundf(clampf(m->uv[i], 0, 1) * 65535); fwrite(&q, 2, 1, FO); } for (int i = 0; i < m->nt * 3; i++) { uint16_t q = m->t[i]; fwrite(&q, 2, 1, FO); } NPIECE++; printf("%-12s %5d points %5d triangles\n", name, m->nv, m->nt);
}
static Mesh copyOf(const Mesh *f) { Mesh m = meshNew(f->nv, f->nt); memcpy(m.p, f->p, f->nv * sizeof(V)); memcpy(m.n, f->n, f->nv * sizeof(V)); memcpy(m.t, f->t, f->nt * 12); return m; }
static void aoOf(Mesh *m, BVH *b, float reach, float off) { free(m->ao); m->ao = malloc(m->nv * 4 + 4); for (int i = 0; i < m->nv; i++) m->ao[i] = openAt(b, m->p[i], m->n[i], reach, off); }
static Mesh mirrored(const Mesh *f) { Mesh m = copyOf(f); for (int i = 0; i < m.nv; i++) { m.p[i].x *= -1; m.n[i].x *= -1; } for (int i = 0; i < m.nt; i++) { int t = m.t[i * 3 + 1]; m.t[i * 3 + 1] = m.t[i * 3 + 2]; m.t[i * 3 + 2] = t; } return m; }
// the skin pieces in the trunk frame
static float fHead(V p) { return sdHead(sub(p, v3(0, NECK_Y, 0))); }
static float fHeadFar(V p) { return sdHeadFar(sub(p, v3(0, NECK_Y, 0))); } static int kHeadFar(V p) { return p.y > NECK_Y - .125f; }
static float fHair(V p) { return sdHair(sub(p, v3(0, NECK_Y, 0))); }
static float fBrow(V p) { return sdBrow(sub(p, v3(0, NECK_Y, 0))); }
static float fArm(V p) { return sdHandArm(toArm(p)); }
static float fLeg(V p) { return sdFootLeg(toLeg(p)); }
static int kHead(V p) { float y = p.y - NECK_Y, x = fabsf(p.x); return y > -.150f + 1.15f * (p.z + .02f) * (p.z > -.02f) + .45f * fmaxf(0, x - .06f) && x < .112f; }
static int kArm(V p) { return -toArm(p).y > .140f; } static int kHand(V p) { return -toArm(p).y > .470f; } static int kLeg(V p) { return -toLeg(p).y > .070f && p.y < -.060f; } static int kFoot(V p) { return -toLeg(p).y > .690f; }
static int kHair(V p) { return hairKeep(sub(p, v3(0, NECK_Y, 0))); } static int kBrow(V p) { return browKeep(sub(p, v3(0, NECK_Y, 0))); }
static float iHead(V p) { // where a head needs its triangles
  V q = v3(fabsf(p.x), p.y - NECK_Y, p.z); float w = .45f; if (q.y < -.02f) return .10f; if (q.z < -.02f && q.y > .0f && q.y < .17f) w = 2.2f; float e = len(v3((q.x - .0315f) / .022f, (q.y - .1235f) / .0125f, 0)); if (q.z < -.05f) w = fmaxf(w, 20 * ss(1.5f, .7f, e)); w = fmaxf(w, 22 * ss(1.5f, .7f, len(v3(q.x / .029f, (q.y - .0555f) / .0110f, 0))) * (q.z < -.07f)); w = fmaxf(w, 18 * ss(1.5f, .7f, len(v3(q.x / .022f, (q.y - .0830f) / .0130f, 0))) * (q.z < -.075f)); w = fmaxf(w, 3.0f * ss(1.3f, .8f, len(v3((q.x - .080f) / .022f, (q.y - .1115f) / .036f, 0)))); return w; }
static float iArm(V p) { float t = -toArm(p).y; return t > .53f ? 2.2f : t < .20f ? .25f : t > .25f && t < .34f ? 2.0f : .8f; } static float iLeg(V p) { float t = -toLeg(p).y; return t > .84f ? 1.8f : t < .40f ? .35f : .8f; }
static void face(const char *fn, Mesh *fine, int asleep) {
  LID = !asleep;
  const int W = 256, H = 384; float *o = malloc(W * H * 12); Mesh *l[1] = { fine }; BVH b = bvhMake(l, 1);
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float az = (x + .5f) / W * 1.95f, yy = .002f + (1 - (y + .5f) / H) * .208f; V d = v3(sinf(az), 0, -cosf(az)), s = v3(0, yy, -.010f); float t = .135f; for (int i = 0; i < 60; i++) { float q = sdHead(mad(s, d, t)); if (q < .0002f) break; t -= q * .8f; if (t < .02f) break; }
    V p = mad(s, d, t), n = norm(grad(sdHead, p, .0012f)), P = add(p, v3(0, NECK_Y, 0)); float ao = openAt(&b, P, n, .030f, .0008f), soft = openAt(&b, P, n, .012f, .0006f), px = fabsf(p.x); V c = v3(1, 1, 1);
    float dk = clampf((1 - ao) * 1.15f, 0, .85f); c = v3(1 - dk * .62f, 1 - dk * .92f, 1 - dk * 1.0f); float cr = clampf((1 - soft) * .9f, 0, .7f); c = mul(c, 1 - cr * .35f);
    #define TINT(k, r, g, bb) { float k_ = clampf(k, 0, 1); c = v3(c.x * mixf(1, r, k_), c.y * mixf(1, g, k_), c.z * mixf(1, bb, k_)); }
    float lx = px / .0243f, lm = .0557f, up = lm + (.0088f - .0016f * expf(-px * px / .00001f)) * (1 - lx * lx), lo = lm - .0098f * (1 - powf(lx, 2.4f)); float lip = p.z < -.06f && lx < 1 ? fminf(ss(up + .0010f, up - .0012f, p.y), ss(lo - .0010f, lo + .0016f, p.y)) * ss(1, .86f, lx) : 0; TINT(lip, P2(.90f, .86f), P2(.70f, .60f), P2(.66f, .58f));
    float ln = p.z < -.06f ? expf(-(p.y - .0556f) * (p.y - .0556f) / .0000012f) * ss(1.02f, .90f, lx) : 0; TINT(ln * .62f, .45f, .30f, .28f);
    float u = (px - .0316f) / .0152f, uy = .1232f + .0011f * u, eu = .0049f * (1 - u * u) * (1 + .22f * u), el = -.0038f * (1 - u * u); if (p.z < -.045f && fabsf(u) < 1.22f) { float du = p.y - uy - eu, dl = p.y - uy - el, e = ss(1.20f, .96f, fabsf(u)); if (fabsf(u) > 1) { du = p.y - uy; dl = du; } if (asleep) { TINT(e * expf(-(dl - .0002f) * (dl - .0002f) / .0000016f) * (.70f + .20f * u), .24f, .17f, .15f); TINT(e * .22f * expf(-(du - .0030f) * (du - .0030f) / .0000060f), .60f, .46f, .42f); } else TINT(e * expf(-(du - .0004f) * (du - .0004f) / .0000016f) * (.72f + .28f * u) , .22f, .16f, .14f); if (!asleep) TINT(e * .55f * expf(-(dl + .0004f) * (dl + .0004f) / .0000010f), .45f, .34f, .30f); if (!asleep) TINT(e * .30f * expf(-(du - .0052f) * (du - .0052f) / .0000060f), .60f, .46f, .42f); }   // lashes, lid crease
    float ck = expf(-((px - .043f) * (px - .043f) / .00030f + (p.y - .082f) * (p.y - .082f) / .00030f)) * (p.z < -.02f), ns = expf(-(px * px / .00012f + (p.y - .086f) * (p.y - .086f) / .00012f)) * (p.z < -.08f), er = ss(.074f, .082f, px); TINT(ck * .8f + ns * .7f + er * .7f, 1.0f, .905f, .885f);
    if (!FEM) { float jw = ss(.078f, .058f, p.y) * ss(-.005f, .012f, p.y) * ss(1.35f, 1.0f, az) * (1 - lip) + .5f * (px < .026f) * ss(.0745f, .071f, p.y) * ss(.063f, .067f, p.y); TINT(jw * .45f, .84f, .85f, .88f); } { float bu = clampf((px - .0125f) / .0365f, 0, 1), by = .1452f + .0052f * sinf(bu * 2.2f) - .0052f * bu * bu; TINT(expf(-(p.y - by) * (p.y - by) / .000022f) * ss(.008f, .016f, px) * ss(.054f, .044f, px) * (p.z < -.04f) * .30f, .6f, .5f, .45f); }
    float edge = ss(1.0f, .93f, (x + .5f) / W); c = v3(mixf(1, c.x, edge), mixf(1, c.y, edge), mixf(1, c.z, edge)); float *q = o + (y * W + x) * 3; q[0] = c.x; q[1] = c.y; q[2] = c.z; }
  FILE *f = fopen(fn, "wb"); fprintf(f, "P6\n%d %d\n255\n", W, H); for (int i = 0; i < W * H * 3; i++) fputc(lroundf(clampf(o[i], 0, 1) * 255), f); fclose(f); free(o); bvhFree(&b); LID = 1;
}
static float iHair(V p) { return p.y > NECK_Y + .16f || p.z < 0 ? 1.4f : 1; }
int main(int c, char **a) {
  FO = fopen(a[1], "wb"); fwrite(&NPIECE, 4, 1, FO); LID = 1; Img im = imgNew(4400, 4200); int slot = 0; V skin = v3(.86f, .68f, .56f), linen = v3(.88f, .84f, .74f), hairC = v3(.36f, .25f, .18f);
  Mesh flo = meshNew(4, 2); flo.p[0] = v3(-2, -.9215f, -2); flo.p[1] = v3(2, -.9215f, -2); flo.p[2] = v3(2, -.9215f, 2); flo.p[3] = v3(-2, -.9215f, 2); int ft[6] = { 0, 2, 1, 0, 3, 2 }; memcpy(flo.t, ft, 24);
  Mesh HF[2], AF[2], AL[2], LF, LL, G[NG]; FEM = 0; LF = net(fLeg, v3(-.02f, -.95f, -.25f), v3(.26f, -.03f, .14f), .0026f); trim(&LF, kLeg); LL = mirrored(&LF);
  for (int s = 0; s < 2; s++) { FEM = s; fgSet = 0; HF[s] = net(fHead, v3(-.13f, NECK_Y - .20f, -.14f), v3(.13f, NECK_Y + .26f, .13f), .0018f); trim(&HF[s], kHead); normals(&HF[s]); AF[s] = net(fArm, v3(.22f, -.24f, -.12f), v3(.70f, .36f, .10f), .0017f); trim(&AF[s], kArm); normals(&AF[s]); AL[s] = mirrored(&AF[s]); }
  for (int g = 0; g < NG; g++) G[g] = garment(g, 1);
  // clothes
  for (int g = 0; g < NG; g++) { CT = &GAR[g]; FEM = CT->fem; fgSet = 0; Mesh m = copyOf(&G[g]); reduce(&m, GTRI[g], 0, .02f); fineNormals(&m, &G[g], .45f); Mesh *l[8] = { &G[g], &HF[FEM], &AF[FEM], &AL[FEM], &LF, &LL }; int nl = 6; if (!strncmp(CT->name, "shirt", 5)) l[nl++] = &G[6]; BVH b = bvhMake(l, nl); aoOf(&m, &b, .17f, .005f);
    { float *fa = thinAo(&G[g], &b, .17f, .005f), *fs = thinAo(&G[g], &b, .050f, .0025f); for (int i = 0; i < G[g].nv; i += 5) fa[i] *= mixf(.50f, 1.f, clampf((fs[i] - .30f) / .62f, 0, 1)); free(fs); gatherAo(&m, &G[g], fa); /* wide shade and the shade inside the folds, averaged over the cloth around each point */ char nm[20]; const char *K = CT->name; int sm = !strncmp(K, "smock", 5), sh = !strncmp(K, "shirt", 5), S = FEM ? 'F' : 'M';
      if (sm || sh) { snprintf(nm, 20, "L%s%c", sm ? "robe" : "torso", S); lightPart(nm, &G[g], fa, wGar, G_TOR, .42f, sm ? -.090f : -.075f, 9, 78); }
      if (sm) { snprintf(nm, 20, "Luarm%c", S); lightPart(nm, &G[g], fa, wGar, G_UA, .36f, -9, 9, 18); snprintf(nm, 20, "Lfslv%c", S); lightPart(nm, &G[g], fa, wGar, G_FA, .36f, -9, 9, 16); }
      if (!strcmp(K, "shirtM")) { lightPart("LuarmS", &G[g], fa, wGar, G_UA, .36f, -9, 9, 18); lightPart("LfslvS", &G[g], fa, wGar, G_FA, .36f, -9, 9, 16); }
      if (!strcmp(K, "trousers")) { lightPart("Lthigh", &G[g], fa, wGar, G_TH, .34f, -9, .04f, 22); }
      free(fa); }
    bvhFree(&b); Mesh o; float *oa; EVEN = !strncmp(CT->name, "smock", 5); lining(&m, m.ao, wGar, &o, &oa); EVEN = 0; o.ao = oa; if (!strncmp(CT->name, "tunic", 5) || !strncmp(CT->name, "smock", 5)) put(CT->name, &o, 0);   /* the smock with long sleeves: only for players (lobby-look.js). The others only lend their shape to the light set */
    float yw[2] = { .5f, 2.6f }; for (int k = 0; k < 2; k++) { float ox = 270 + (slot % 8) * 550, oy = 1050 + (slot / 8) * 1500; draw(&im, &o, v3(0, -.10f, 0), yw[k], 0, 800, ox, oy, linen, 0); draw(&im, &HF[FEM], v3(0, -.10f, 0), yw[k], 0, 800, ox, oy, skin, 0); draw(&im, &AF[FEM], v3(0, -.10f, 0), yw[k], 0, 800, ox, oy, skin, 0); draw(&im, &AL[FEM], v3(0, -.10f, 0), yw[k], 0, 800, ox, oy, skin, 0); draw(&im, &LF, v3(0, -.10f, 0), yw[k], 0, 800, ox, oy, skin, 0); draw(&im, &LL, v3(0, -.10f, 0), yw[k], 0, 800, ox, oy, skin, 0); slot++; } }
  // skin
  for (int s = 0; s < 2; s++) { FEM = s; fgSet = 0; Mesh *l[4] = { &HF[s], &G[s] }; BVH b = bvhMake(l, 2); Mesh m = copyOf(&HF[s]); reduce(&m, 1560, iHead, .004f); fineNormals(&m, &HF[s], .30f); aoOf(&m, &b, .10f, .0025f); m.uv = malloc(m.nv * 8); for (int i = 0; i < m.nv; i++) { V q = sub(m.p[i], v3(0, NECK_Y, 0)); m.uv[i * 2] = clampf(atan2f(fabsf(q.x), -(q.z + .010f)) / 1.95f, 0, 1); m.uv[i * 2 + 1] = clampf((q.y - .002f) / .208f, 0, 1); } bindW(&m, wHead); put(s ? "headF" : "headM", &m, 0); { Mesh fr = net(fHeadFar, v3(-.14f, NECK_Y - .18f, -.14f), v3(.14f, NECK_Y + .26f, .13f), .0050f); trim(&fr, kHeadFar); normals(&fr); float *fa = thinAo(&fr, &b, .10f, .0040f); lightPart(s ? "LheadF" : "LheadM", &fr, fa, wHeadOnly, G_HE, .25f, -9, 9, 76); free(fa); meshFree(&fr); } bvhFree(&b); { char fn[300]; for (int sl = 0; sl < 2; sl++) { snprintf(fn, 300, "%s.face%s%s.ppm", a[1], s ? "F" : "M", sl ? "s" : ""); face(fn, &HF[s], sl); } }
    float yw[3] = { 0, .7f, 1.5708f }; for (int k = 0; k < 3; k++) draw(&im, &m, v3(0, NECK_Y + .08f, 0), yw[k], .05f, 1500, 350 + (s * 3 + k) * 700, 3560, skin, 0);
    BVH b2; Mesh *l2[3] = { &G[s ? 5 : 2], &AF[s] }; b2 = bvhMake(l2, 2); Mesh n = copyOf(&AF[s]); reduce(&n, 390, iArm, .010f); fineNormals(&n, &AF[s], .32f); aoOf(&n, &b2, .06f, .002f); bindW(&n, wArm); put(s ? "armF" : "armM", &n, 1); { float *fa = thinAo(&AF[s], &b2, .06f, .002f); if (s) lightPart("Lfarm", &AF[s], fa, wArm, G_FA, .16f, -9, 9, 16); else lightPart("Lhand", &AF[s], fa, wArm, G_HD, .14f, -9, 9, 16); free(fa); } bvhFree(&b2);
    Mesh *l3[2] = { &G[s], &AF[s] }; b2 = bvhMake(l3, 2); Mesh hf = copyOf(&AF[s]); trim(&hf, kHand); Mesh h = copyOf(&hf); reduce(&h, 310, iArm, .010f); fineNormals(&h, &hf, .32f); aoOf(&h, &b2, .06f, .002f); bindW(&h, wArm); put(s ? "handF" : "handM", &h, 1); bvhFree(&b2); draw(&im, &h, fromArm(v3(0, -.62f, 0), 1), s ? -1.2f : 1.2f, 0, 2200, 4000, 3300 + s * 500, skin, 0); }
  { FEM = 0; Mesh *l[3] = { &G[1], &LF, &flo }; BVH b = bvhMake(l, 3); Mesh m = copyOf(&LF); reduce(&m, 440, iLeg, .010f); fineNormals(&m, &LF, .35f); aoOf(&m, &b, .14f, .002f); bindW(&m, wLeg); put("leg", &m, 1); { float *fa = thinAo(&LF, &b, .10f, .002f); lightPart("LshinB", &LF, fa, wLeg, G_SH, .16f, -9, 9, 16); lightPart("Lfoot", &LF, fa, wLeg, G_FT, .14f, -9, 9, 15); free(fa); } Mesh *l2[3] = { &G[6], &LF, &flo }; b = bvhMake(l2, 3); Mesh ff = copyOf(&LF); trim(&ff, kFoot); Mesh f = copyOf(&ff); reduce(&f, 200, iLeg, .010f); fineNormals(&f, &ff, .35f); aoOf(&f, &b, .10f, .002f); bindW(&f, wLeg); put("foot", &f, 1); }
  { // blanket: a good one for people close by, a light one for the rest
    Mesh f = blanket(); Mesh *l[1] = { &f }; BVH b = bvhMake(l, 1); for (int k = 0; k < 2; k++) { Mesh m = copyOf(&f); reduce(&m, k ? 90 : 760, 0, .02f); fineNormals(&m, &f, .45f); aoOf(&m, &b, .14f, .004f); bindW(&m, wHeadOnly); put(k ? "coverL" : "cover", &m, 0); if (0) { draw(&im, &m, v3(0, -.35f, 0), .5f, 1.1f, 620, 3950, 2750, v3(.40f, .47f, .57f), 0); draw(&im, &m, v3(0, -.35f, 0), 1.2f, .7f, 620, 3950, 2250, v3(.40f, .47f, .57f), 0); } } bvhFree(&b); }
  // hair
  for (HS_ = 0; HS_ < H_N; HS_++) { FEM = HS_ == H_BUN || HS_ == H_LONG || HS_ == H_BOB; Mesh f = net(fHair, v3(-.135f, NECK_Y - .19f, -.15f), v3(.135f, NECK_Y + .29f, .17f), .0026f); trim(&f, kHair); bigParts(&f, 300); normals(&f); Mesh m = copyOf(&f); reduce(&m, HTRI[HS_], iHair, .02f); fineNormals(&m, &f, .40f); Mesh *l[2] = { &HF[FEM], &f }; BVH b = bvhMake(l, 2); aoOf(&m, &b, .07f, .002f); bindW(&m, HS_ == H_LONG ? wLong : wHeadOnly); put(HNAME[HS_], &m, 0); { char nm[20]; snprintf(nm, 20, "L%s", HNAME[HS_]); HAMP = 0; Mesh fr = net(fHair, v3(-.135f, NECK_Y - .19f, -.15f), v3(.135f, NECK_Y + .29f, .17f), .0050f); HAMP = 1; trim(&fr, kHair); bigParts(&fr, 200); normals(&fr); float *fa = thinAo(&fr, &b, .07f, .003f); lightPart(nm, &fr, fa, wHeadOnly, G_HE, .5f, -9, 9, HS_ == H_BEARD ? 14 : HS_ == H_RING ? 24 : HS_ == H_LONG ? 60 : HS_ == H_BUN ? 48 : 42); free(fa); } bvhFree(&b);
    float yw[1] = { HS_ == H_BEARD ? .5f : 2.0f }; draw(&im, &m, v3(0, NECK_Y + .06f, 0), yw[0], .05f, 1300, 260 + HS_ * 520, 4000, hairC, 0); draw(&im, &HF[FEM], v3(0, NECK_Y + .06f, 0), yw[0], .05f, 1300, 260 + HS_ * 520, 4000, skin, 0); }
  for (int s = 0; s < 2; s++) { FEM = s; Mesh f = net(fBrow, v3(-.06f, NECK_Y + .128f, -.12f), v3(.06f, NECK_Y + .162f, -.03f), .0012f); trim(&f, kBrow); bigParts(&f, 40); normals(&f); Mesh m = copyOf(&f); reduce(&m, 72, 0, .02f); fineNormals(&m, &f, .4f); m.ao = malloc(m.nv * 4); for (int i = 0; i < m.nv; i++) m.ao[i] = 1; bindW(&m, wHeadOnly); put(s ? "browF" : "browM", &m, 0); }
  fseek(FO, 0, SEEK_SET); fwrite(&NPIECE, 4, 1, FO); fclose(FO); imgSave(&im, a[2], 2); return 0;
}
