// Light baker for the Library of Babel. Path-traces soft direct light, bounce light and contact shadows for one repeating cell
// (segment x floor, both galleries) and writes the tables described in LOOK.md ("Baked light").
//   gcc -O3 -march=native -ffast-math -o bake bake.c -lm ;  ./bake <dir with scene.txt/scene.bin> [--preview]
// How it works
//  - 8-wide BVH (AVX2) over one cell. Rays wrap from cell to cell in x and y. A ray that leaves over the railing meets the facing
//    gallery 30 m away: there only the average matters, so a direction table of that average radiance is used (no noise, no cost).
//  - Every surface the light reaches is kept in small cells (hash grid: 5 cm profile cells along the corridor, 16 cm in the rooms).
//    Their irradiance is solved by iterated gathering (direct light by sampling the lamps, bounces from the previous state).
//  - Final gather: every table entry / vertex shoots stratified rays once more and reads the solved cells, so all bounces are in it.
//  Channels: 0-2 day light RGB, 3 bedroom, 4 bathroom, 5 stairwell, 6 hall lamp.  Output groups (NG): day, bed, bath, stairs, hall.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <time.h>
#include <immintrin.h>
#define PI 3.14159265358979f
#define NG 5
typedef struct { float a[3], al, emi; int grp, flags; } Mat;       // flags: 1 flat (two-sided), 2 gallery, 4 movable, 8 glows
typedef struct { int ch, nt; float pw, *t, *cdf, area, c[3], rad; char id[64]; } Lamp;
typedef struct { int grp, niv, full; float emi, a[2], b[2], nz, ny, wd, *iv; } Strip;   // a,b = [z,y]
static float FARZ = -12.0f, WASH = 1.0f; static const int KLO = -1, KHI = 10;   // chasm points further from the railing than this see only the average; floors whose strips are sampled directly from out there
static int nT, nM, nV, nO, nL, nS; static float LX, HY, RAIL, WALL, X0 = -32.f, Y0 = -0.15f, ZO = -14.9f, ZB = -33.4f;
static float *TP, *VP, *VN, *VA; static int *TM, *TO, *VO; static Mat *M; static Lamp *LA; static Strip *ST; static int (*OB)[4];
static uint64_t nrays = 0;
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec * 1e-9; }
static inline uint32_t hu(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static uint32_t rs = 12345; static inline float rnd(void) { rs = rs * 1664525u + 1013904223u; return (hu(rs) >> 8) * (1.f / 16777216.f); }
static inline float fr(float x) { return x - floorf(x); }
static inline float dot3(const float *a, const float *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static inline void cross3(const float *a, const float *b, float *c) { c[0] = a[1] * b[2] - a[2] * b[1]; c[1] = a[2] * b[0] - a[0] * b[2]; c[2] = a[0] * b[1] - a[1] * b[0]; }
static inline float norm3(float *a) { float l = sqrtf(dot3(a, a)); if (l > 1e-20f) { a[0] /= l; a[1] /= l; a[2] /= l; } return l; }
// ---------------------------------------------------------------- BVH
typedef struct { float b[6][8]; int32_t c[8]; int32_t pad[8]; } __attribute__((aligned(32))) Node8;     // minx maxx miny maxy minz maxz
typedef struct { float v0[3][8], e1[3][8], e2[3][8]; int32_t id[8]; } __attribute__((aligned(32))) Leaf8;
typedef struct { Node8 *n; int nn; Leaf8 *l; int nl; } BVH;
typedef struct { float mn[3], mx[3]; int l, r, first, cnt; } N2;
static float (*pb)[6]; static float (*pc)[3]; static int *pi_; static N2 *n2; static int nn2;
static float area6(const float *mn, const float *mx) { float a = mx[0] - mn[0], b = mx[1] - mn[1], c = mx[2] - mn[2]; return a * b + b * c + c * a; }
static int build2(int first, int cnt) {
  int me = nn2++; N2 *N = &n2[me]; float cmn[3] = {1e30f, 1e30f, 1e30f}, cmx[3] = {-1e30f, -1e30f, -1e30f};
  for (int c = 0; c < 3; c++) { N->mn[c] = 1e30f; N->mx[c] = -1e30f; }
  for (int i = first; i < first + cnt; i++) { int p = pi_[i]; for (int c = 0; c < 3; c++) { N->mn[c] = fminf(N->mn[c], pb[p][c]); N->mx[c] = fmaxf(N->mx[c], pb[p][c + 3]); cmn[c] = fminf(cmn[c], pc[p][c]); cmx[c] = fmaxf(cmx[c], pc[p][c]); } }
  N->first = first; N->cnt = cnt; N->l = N->r = -1; if (cnt <= 3) return me;
  enum { B = 24 }; float best = 1e30f; int ba = -1, bs = 0; float A = area6(N->mn, N->mx) + 1e-12f;
  for (int a = 0; a < 3; a++) {
    float w = cmx[a] - cmn[a]; if (w < 1e-6f) continue; float k = B * 0.9999f / w; int bc[B] = {0}; float bm[B][6]; for (int i = 0; i < B; i++) for (int c = 0; c < 3; c++) { bm[i][c] = 1e30f; bm[i][c + 3] = -1e30f; }
    for (int i = first; i < first + cnt; i++) { int p = pi_[i], b = (int)((pc[p][a] - cmn[a]) * k); if (b > B - 1) b = B - 1; bc[b]++; for (int c = 0; c < 3; c++) { bm[b][c] = fminf(bm[b][c], pb[p][c]); bm[b][c + 3] = fmaxf(bm[b][c + 3], pb[p][c + 3]); } }
    float ra[B]; int rc[B]; float q[6] = {1e30f, 1e30f, 1e30f, -1e30f, -1e30f, -1e30f}; int n = 0;
    for (int i = B - 1; i > 0; i--) { n += bc[i]; for (int c = 0; c < 3; c++) { q[c] = fminf(q[c], bm[i][c]); q[c + 3] = fmaxf(q[c + 3], bm[i][c + 3]); } ra[i] = n ? area6(q, q + 3) : 0; rc[i] = n; }
    float l[6] = {1e30f, 1e30f, 1e30f, -1e30f, -1e30f, -1e30f}; n = 0;
    for (int i = 0; i < B - 1; i++) { n += bc[i]; for (int c = 0; c < 3; c++) { l[c] = fminf(l[c], bm[i][c]); l[c + 3] = fmaxf(l[c + 3], bm[i][c + 3]); } if (!n || !rc[i + 1]) continue; float cost = 1.0f + (area6(l, l + 3) * ((n + 7) / 8) + ra[i + 1] * ((rc[i + 1] + 7) / 8)) * 1.1f / A; if (cost < best) { best = cost; ba = a; bs = i; } }
  }
  if (cnt <= 8 && (ba < 0 || best >= 1.1f)) return me;
  int nl = 0;
  if (ba >= 0) { int i = first, j = first + cnt - 1; float k = B * 0.9999f / (cmx[ba] - cmn[ba]); while (i <= j) { int b = (int)((pc[pi_[i]][ba] - cmn[ba]) * k); if (b > B - 1) b = B - 1; if (b <= bs) i++; else { int t = pi_[i]; pi_[i] = pi_[j]; pi_[j] = t; j--; } } nl = i - first; }
  if (nl == 0 || nl == cnt) nl = cnt / 2;
  int l = build2(first, nl), r = build2(first + nl, cnt - nl); n2[me].l = l; n2[me].r = r; return me;
}
static int conv8(BVH *B, int root, const float *tp) {
  int me = B->nn++; int ch[8], n = 0; ch[n++] = n2[root].l; ch[n++] = n2[root].r;
  while (n < 8) { int bi = -1; float ba = -1; for (int i = 0; i < n; i++) if (n2[ch[i]].l >= 0) { float a = area6(n2[ch[i]].mn, n2[ch[i]].mx); if (a > ba) { ba = a; bi = i; } } if (bi < 0) break; int k = ch[bi]; ch[bi] = n2[k].l; ch[n++] = n2[k].r; }
  for (int i = 0; i < 8; i++) { if (i >= n) { for (int c = 0; c < 3; c++) { B->n[me].b[c * 2][i] = 1e30f; B->n[me].b[c * 2 + 1][i] = -1e30f; } B->n[me].c[i] = 0; continue; }
    N2 *q = &n2[ch[i]]; for (int c = 0; c < 3; c++) { B->n[me].b[c * 2][i] = q->mn[c] - 2e-5f; B->n[me].b[c * 2 + 1][i] = q->mx[c] + 2e-5f; }
    if (q->l >= 0) { int k = conv8(B, ch[i], tp); B->n[me].c[i] = k; }
    else { int k = B->nl++; Leaf8 *f = &B->l[k]; memset(f, 0, sizeof *f); for (int j = 0; j < 8; j++) f->id[j] = -1; for (int j = 0; j < q->cnt; j++) { int p = pi_[q->first + j]; const float *t = tp + p * 9; for (int c = 0; c < 3; c++) { f->v0[c][j] = t[c]; f->e1[c][j] = t[3 + c] - t[c]; f->e2[c][j] = t[6 + c] - t[c]; } f->id[j] = p; } B->n[me].c[i] = ~k; } }
  return me;
}
static BVH makeBVH(const float *tp, int n) {
  BVH B = {0}; pb = malloc(sizeof(*pb) * n); pc = malloc(sizeof(*pc) * n); pi_ = malloc(4 * n); n2 = malloc(sizeof(N2) * (2 * (size_t)n + 2)); nn2 = 0;
  for (int i = 0; i < n; i++) { const float *t = tp + i * 9; pi_[i] = i; for (int c = 0; c < 3; c++) { pb[i][c] = fminf(t[c], fminf(t[3 + c], t[6 + c])); pb[i][c + 3] = fmaxf(t[c], fmaxf(t[3 + c], t[6 + c])); pc[i][c] = (pb[i][c] + pb[i][c + 3]) * .5f; } }
  int r = build2(0, n); B.n = aligned_alloc(32, sizeof(Node8) * (size_t)(nn2 + 1)); B.l = aligned_alloc(32, sizeof(Leaf8) * (size_t)(nn2 + 1));
  conv8(&B, r, tp); free(pb); free(pc); free(pi_); free(n2); return B;
}
// closest hit (any = 0) or any hit (any = 1) in (tmin, tmax)
static inline int isect(const BVH *B, const float *o, const float *d, float tmin, float tmax, int any, float *tout, int *prim) {
  float id[3]; for (int c = 0; c < 3; c++) id[c] = 1.f / (fabsf(d[c]) < 1e-9f ? copysignf(1e-9f, d[c]) : d[c]);
  const __m256 ix = _mm256_set1_ps(id[0]), iy = _mm256_set1_ps(id[1]), iz = _mm256_set1_ps(id[2]), oix = _mm256_set1_ps(o[0] * id[0]), oiy = _mm256_set1_ps(o[1] * id[1]), oiz = _mm256_set1_ps(o[2] * id[2]);
  const __m256 ox = _mm256_set1_ps(o[0]), oy = _mm256_set1_ps(o[1]), oz = _mm256_set1_ps(o[2]), dx = _mm256_set1_ps(d[0]), dy = _mm256_set1_ps(d[1]), dz = _mm256_set1_ps(d[2]), tmn = _mm256_set1_ps(tmin);
  const int sx = id[0] < 0, sy = id[1] < 0, sz = id[2] < 0; int st[256]; float sd[256]; int sp = 1; st[0] = 0; sd[0] = tmin; int hit = -1; __m256 tmx = _mm256_set1_ps(tmax);
  while (sp) {
    int k = st[--sp]; if (sd[sp] > tmax) continue;
    if (k < 0) {
      const Leaf8 *f = &B->l[~k];
      __m256 e1x = _mm256_load_ps(f->e1[0]), e1y = _mm256_load_ps(f->e1[1]), e1z = _mm256_load_ps(f->e1[2]), e2x = _mm256_load_ps(f->e2[0]), e2y = _mm256_load_ps(f->e2[1]), e2z = _mm256_load_ps(f->e2[2]);
      __m256 px = _mm256_fmsub_ps(dy, e2z, _mm256_mul_ps(dz, e2y)), py = _mm256_fmsub_ps(dz, e2x, _mm256_mul_ps(dx, e2z)), pz = _mm256_fmsub_ps(dx, e2y, _mm256_mul_ps(dy, e2x));
      __m256 det = _mm256_fmadd_ps(e1x, px, _mm256_fmadd_ps(e1y, py, _mm256_mul_ps(e1z, pz))), inv = _mm256_div_ps(_mm256_set1_ps(1.f), det);
      __m256 tx = _mm256_sub_ps(ox, _mm256_load_ps(f->v0[0])), ty = _mm256_sub_ps(oy, _mm256_load_ps(f->v0[1])), tz = _mm256_sub_ps(oz, _mm256_load_ps(f->v0[2]));
      __m256 u = _mm256_mul_ps(_mm256_fmadd_ps(tx, px, _mm256_fmadd_ps(ty, py, _mm256_mul_ps(tz, pz))), inv);
      __m256 qx = _mm256_fmsub_ps(ty, e1z, _mm256_mul_ps(tz, e1y)), qy = _mm256_fmsub_ps(tz, e1x, _mm256_mul_ps(tx, e1z)), qz = _mm256_fmsub_ps(tx, e1y, _mm256_mul_ps(ty, e1x));
      __m256 v = _mm256_mul_ps(_mm256_fmadd_ps(dx, qx, _mm256_fmadd_ps(dy, qy, _mm256_mul_ps(dz, qz))), inv), t = _mm256_mul_ps(_mm256_fmadd_ps(e2x, qx, _mm256_fmadd_ps(e2y, qy, _mm256_mul_ps(e2z, qz))), inv);
      const __m256 e0 = _mm256_set1_ps(-1e-6f), e9 = _mm256_set1_ps(1.000001f);
      __m256 m = _mm256_and_ps(_mm256_and_ps(_mm256_cmp_ps(u, e0, _CMP_GE_OQ), _mm256_cmp_ps(v, e0, _CMP_GE_OQ)), _mm256_and_ps(_mm256_cmp_ps(_mm256_add_ps(u, v), e9, _CMP_LE_OQ), _mm256_and_ps(_mm256_cmp_ps(t, tmn, _CMP_GT_OQ), _mm256_cmp_ps(t, tmx, _CMP_LT_OQ))));
      int mk = _mm256_movemask_ps(m); if (!mk) continue;
      float tt[8] __attribute__((aligned(32))); _mm256_store_ps(tt, t);
      while (mk) { int i = __builtin_ctz(mk); mk &= mk - 1; if (f->id[i] >= 0 && tt[i] < tmax) { tmax = tt[i]; hit = f->id[i]; if (any) return 1; } }
      tmx = _mm256_set1_ps(tmax); continue;
    }
    const Node8 *n = &B->n[k];
    __m256 a = _mm256_max_ps(_mm256_max_ps(_mm256_fmsub_ps(_mm256_load_ps(n->b[0 + sx]), ix, oix), _mm256_fmsub_ps(_mm256_load_ps(n->b[2 + sy]), iy, oiy)), _mm256_max_ps(_mm256_fmsub_ps(_mm256_load_ps(n->b[4 + sz]), iz, oiz), tmn));
    __m256 b = _mm256_min_ps(_mm256_min_ps(_mm256_fmsub_ps(_mm256_load_ps(n->b[1 - sx]), ix, oix), _mm256_fmsub_ps(_mm256_load_ps(n->b[3 - sy]), iy, oiy)), _mm256_min_ps(_mm256_fmsub_ps(_mm256_load_ps(n->b[5 - sz]), iz, oiz), tmx));
    int mk = _mm256_movemask_ps(_mm256_cmp_ps(a, _mm256_mul_ps(b, _mm256_set1_ps(1.0000004f)), _CMP_LE_OQ)); if (!mk) continue;
    float ta[8] __attribute__((aligned(32))); _mm256_store_ps(ta, a); int s0 = sp;
    while (mk) { int i = __builtin_ctz(mk); mk &= mk - 1; if (n->b[0][i] > 1e29f) continue; float t = ta[i]; int c = n->c[i], j = sp++; if (!any) while (j > s0 && sd[j - 1] < t) { sd[j] = sd[j - 1]; st[j] = st[j - 1]; j--; } sd[j] = t; st[j] = c; }
  }
  if (hit < 0) return 0; *tout = tmax; *prim = hit; return 1;
}
// ---------------------------------------------------------------- the repeating world
static BVH BV; static float *DP; static int *DI, nD;       // triangles of the cell incl. wrapped copies, and their original index
static void makeCell(const float *tp, int n, float **dp, int **di, int *nd) {
  int cap = n * 2 + 1000, k = 0; float *q = malloc(36ull * cap); int *id = malloc(4ull * cap);
  for (int i = 0; i < n; i++) for (int sx = -1; sx <= 1; sx++) for (int sy = -1; sy <= 1; sy++) {
    const float *t = tp + i * 9; float ax = sx * LX, ay = sy * HY, x0 = fminf(t[0], fminf(t[3], t[6])) + ax, x1 = fmaxf(t[0], fmaxf(t[3], t[6])) + ax, y0 = fminf(t[1], fminf(t[4], t[7])) + ay, y1 = fmaxf(t[1], fmaxf(t[4], t[7])) + ay;
    if (x1 < X0 - 1e-3f || x0 > X0 + LX + 1e-3f || y1 < Y0 - 1e-3f || y0 > Y0 + HY + 1e-3f) continue;
    if (k >= cap) { cap = cap * 3 / 2; q = realloc(q, 36ull * cap); id = realloc(id, 4ull * cap); }
    for (int v = 0; v < 3; v++) { q[k * 9 + v * 3] = t[v * 3] + ax; q[k * 9 + v * 3 + 1] = t[v * 3 + 1] + ay; q[k * 9 + v * 3 + 2] = t[v * 3 + 2]; } id[k++] = i;
  }
  *dp = q; *di = id; *nd = k;
}
typedef struct { float t, p[3], n[3]; int prim, tri, ky, st, back; } Hit;   // st: 0 hit, 1 out over the railing, 2 lost behind the walls, 3 nothing before tmax
static inline void wrapY(float *y, int *ky) { float k = floorf((*y - Y0) / HY); *y -= k * HY; *ky += (int)k; }
static inline void wrapX(float *x) { *x -= floorf((*x - X0) / LX) * LX; }
static int trace(const BVH *B, const float *dp, const int *di, const float *p, const float *d, float tmax, int any, Hit *h) {
  float o[3] = {p[0], p[1], p[2]}, ta = 0; int ky = 0; nrays++; h->st = 1; h->back = 0;
  if (o[2] > ZO) { if (d[2] > -1e-4f) return 0; float t = (ZO - o[2]) / d[2]; if (t >= tmax) { h->st = 3; return 0; } if (t > 900) return 0; ta = t; for (int c = 0; c < 3; c++) o[c] += d[c] * t; o[2] = ZO; }
  wrapX(&o[0]); wrapY(&o[1], &ky);
  for (int it = 0; it < 40; it++) {
    float tx = d[0] > 1e-9f ? (X0 + LX - o[0]) / d[0] : d[0] < -1e-9f ? (X0 - o[0]) / d[0] : 1e30f, ty = d[1] > 1e-9f ? (Y0 + HY - o[1]) / d[1] : d[1] < -1e-9f ? (Y0 - o[1]) / d[1] : 1e30f, tz = d[2] > 1e-9f ? (ZO - o[2]) / d[2] : d[2] < -1e-9f ? (ZB - o[2]) / d[2] : 1e30f;
    float te = fminf(tx, fminf(ty, tz)), left = tmax - ta, t; int pr; if (te < 0) te = 0;
    if (isect(B, o, d, 0.f, fminf(te + 1e-4f, left), any, &t, &pr)) {
      h->st = 0; if (any) return 1; h->t = ta + t; h->ky = ky; h->tri = pr; h->prim = di[pr]; for (int c = 0; c < 3; c++) h->p[c] = o[c] + d[c] * t;
      const float *q = dp + pr * 9; float e1[3] = {q[3] - q[0], q[4] - q[1], q[5] - q[2]}, e2[3] = {q[6] - q[0], q[7] - q[1], q[8] - q[2]}; cross3(e1, e2, h->n); norm3(h->n); if (dot3(h->n, d) > 0) { h->back = 1; h->n[0] = -h->n[0]; h->n[1] = -h->n[1]; h->n[2] = -h->n[2]; } return 1;
    }
    if (te >= left) { h->st = 3; return 0; }
    if (te == tz) { h->st = d[2] > 0 ? 1 : 2; return 0; }
    ta += te; for (int c = 0; c < 3; c++) o[c] += d[c] * te; if (te == tx) o[0] = d[0] > 0 ? X0 : X0 + LX; else { o[1] = d[1] > 0 ? Y0 : Y0 + HY; ky += d[1] > 0 ? 1 : -1; }
  }
  h->st = o[2] > -WALL ? 1 : 2; return 0;
}
static inline int blocked(const float *p, const float *d, float dist) { Hit h; return trace(&BV, DP, DI, p, d, dist - 2e-3f, 1, &h); }
// ---------------------------------------------------------------- solved light on surfaces (hash grid)
typedef struct { int32_t k[4]; float E[8], dir[8], ind[8]; int cnt, np, used; float *pt; } Cell;
static Cell *C; static int nC, capC; static int32_t *HT; static uint32_t HM; static __m256 zoneE[3]; static float RCELL = 0.16f;
static int isInv(const float *p) { return p[2] > -(WALL + 0.06f) && (p[0] < -6.4f || p[0] > 11.0f); }
static void keyOf(const float *p, const float *n, float j1, float j2, int32_t *k) {
  float a = fabsf(n[0]), b = fabsf(n[1]), c = fabsf(n[2]); int ax = a > b && a > c ? 0 : b > c ? 1 : 2, nb = ax * 2 + (n[ax] < 0);
  float q[3] = {p[0] + n[0] * 0.004f, p[1] + n[1] * 0.004f, p[2] + n[2] * 0.004f};
  if (isInv(p)) { const float s = 0.05f; if (ax != 1) q[1] += j1 * s; if (ax != 2) q[2] += j2 * s; k[0] = 1000000 + (ax == 0 ? 0 : nb); k[1] = (int)floorf((q[1] - Y0) / s); k[2] = (int)floorf(q[2] / s); k[3] = 0; return; }
  float s = p[2] > -(WALL + 0.06f) ? 0.2f : RCELL; int t = 0; for (int i = 0; i < 3; i++) if (i != ax) { q[i] += (t ? j2 : j1) * s; t++; }
  k[0] = (int)floorf(q[0] / s); k[1] = (int)floorf((q[1] - Y0) / s); k[2] = (int)floorf(q[2] / s); k[3] = nb + (s > 0.18f ? 8 : 0);
}
static inline uint32_t kh(const int32_t *k) { uint32_t h = hu((uint32_t)k[0] * 73856093u ^ (uint32_t)k[1] * 19349663u); return hu(h ^ (uint32_t)k[2] * 83492791u ^ (uint32_t)k[3] * 2654435761u); }
static int find(const int32_t *k) { uint32_t h = kh(k) & HM; while (HT[h] >= 0) { if (!memcmp(C[HT[h]].k, k, 16)) return HT[h]; h = (h + 1) & HM; } return -1; }
static int touch(const float *p, const float *n) { // register a surface point
  int32_t k[4]; keyOf(p, n, 0, 0, k); uint32_t h = kh(k) & HM; while (HT[h] >= 0) { if (!memcmp(C[HT[h]].k, k, 16)) break; h = (h + 1) & HM; }
  int i = HT[h], fresh = 0; int inv = k[0] >= 999999, K = inv ? 24 : 6;
  if (i < 0) { if (nC >= capC) return 0; i = HT[h] = nC++; memset(&C[i], 0, sizeof(Cell)); memcpy(C[i].k, k, 16); C[i].pt = malloc(24 * K); fresh = 1; }
  Cell *c = &C[i]; int s = c->cnt < K ? c->cnt : (int)(rnd() * (c->cnt + 1)); if (s < K) { memcpy(c->pt + s * 6, p, 12); memcpy(c->pt + s * 6 + 3, n, 12); if (c->np < K) c->np = c->cnt + 1; } c->cnt++; return fresh;
}
static __m256 lookup(const float *p, const float *n, float j1, float j2) {
  int32_t k[4]; keyOf(p, n, j1 - .5f, j2 - .5f, k); int i = find(k); if (i < 0 || !C[i].used) { keyOf(p, n, 0, 0, k); i = find(k); }
  if (i >= 0 && C[i].used) return _mm256_loadu_ps(C[i].E);
  for (int r = 1; r <= 2; r++) for (int a = -r; a <= r; a++) for (int b = -r; b <= r; b++) for (int c = -r; c <= r; c++) { int32_t q[4] = {k[0] >= 999999 ? k[0] : k[0] + a, k[1] + b, k[2] + c, k[3]}; i = find(q); if (i >= 0 && C[i].used) return _mm256_loadu_ps(C[i].E); }
  return zoneE[isInv(p) ? 0 : p[2] > -(WALL + 0.06f) ? 1 : 2];
}
// ---------------------------------------------------------------- the facing gallery as an average (pi * radiance by direction)
enum { TN = 32 }; static float TB[TN][TN][8];
static __m256 table(float dx, float dy) {
  float r = dx * dx + dy * dy; if (r > 0.985f) { float s = sqrtf(0.985f / r); dx *= s; dy *= s; }
  float u = (dx * .5f + .5f) * TN - .5f, v = (dy * .5f + .5f) * TN - .5f; int i = (int)floorf(u), j = (int)floorf(v); u -= i; v -= j; int i1 = i + 1, j1 = j + 1; if (i < 0) i = 0; if (j < 0) j = 0; if (i1 > TN - 1) i1 = TN - 1; if (j1 > TN - 1) j1 = TN - 1;
  __m256 a = _mm256_add_ps(_mm256_mul_ps(_mm256_loadu_ps(TB[j][i]), _mm256_set1_ps(1 - u)), _mm256_mul_ps(_mm256_loadu_ps(TB[j][i1]), _mm256_set1_ps(u))), b = _mm256_add_ps(_mm256_mul_ps(_mm256_loadu_ps(TB[j1][i]), _mm256_set1_ps(1 - u)), _mm256_mul_ps(_mm256_loadu_ps(TB[j1][i1]), _mm256_set1_ps(u)));
  return _mm256_add_ps(_mm256_mul_ps(a, _mm256_set1_ps(1 - v)), _mm256_mul_ps(b, _mm256_set1_ps(v)));
}
// light coming back along a gather ray (pi * radiance). kLo..kHi: floors whose strips are already counted by direct sampling
static __m256 incoming(const float *p, const float *d, int kLo, int kHi, float j1, float j2, Hit *h) {
  if (!trace(&BV, DP, DI, p, d, 1e9f, 0, h)) return h->st == 1 ? table(d[0], d[1]) : _mm256_setzero_ps();
  const Mat *m = &M[TM[h->prim]]; if (h->back && !(m->flags & 1)) return _mm256_setzero_ps();
  __m256 E = lookup(h->p, h->n, j1, j2), a = _mm256_setr_ps(m->a[0], m->a[1], m->a[2], m->al, m->al, m->al, m->al, 0), r = _mm256_mul_ps(E, a);
  if (m->grp == 0 && (h->ky < kLo || h->ky > kHi)) { float e = m->emi * PI; r = _mm256_add_ps(r, _mm256_setr_ps(e, e, e, 0, 0, 0, 0, 0)); }
  return r;
}
static void buildTable(int n) {
  static float N[TN][TN][8]; memset(N, 0, sizeof N);
  for (int j = 0; j < TN; j++) for (int i = 0; i < TN; i++) {
    float dx = (i + .5f) / TN * 2 - 1, dy = (j + .5f) / TN * 2 - 1, r = dx * dx + dy * dy; if (r > 0.985f) { if (r > 1.35f) continue; float s = sqrtf(0.985f / r); dx *= s; dy *= s; r = 0.985f; }
    float d[3] = {-dx, dy, -sqrtf(1 - r)}, s1 = rnd(), s2 = rnd(); __m256 a = _mm256_setzero_ps(); Hit h;
    for (int s = 0; s < n; s++) { float p[3] = {11.6f + 46.f * fr((s + .5f) / n + s1), Y0 + HY * fr(s * 0.61803399f + s2), ZO - 1e-3f}; a = _mm256_add_ps(a, incoming(p, d, 99, 98, rnd(), rnd(), &h)); }
    a = _mm256_mul_ps(a, _mm256_setr_ps(1.f / n, 1.f / n, 1.f / n, 0, 0, 0, 0, 0)); _mm256_storeu_ps(N[j][i], a);
  }
  memcpy(TB, N, sizeof TB);
}
// ---------------------------------------------------------------- direct light
static inline int onStrip(const Strip *s, float x) { if (s->full) return 1; x -= floorf(x / LX) * LX; for (int i = 0; i < s->niv; i++) if ((x >= s->iv[i * 2] && x <= s->iv[i * 2 + 1]) || (x - LX >= s->iv[i * 2] && x - LX <= s->iv[i * 2 + 1])) return 1; return 0; }
// adds irradiance to out[0] (surface with normal n) or to out[0..5] (n == NULL: +x -x +y -y +z -z)
static void addTo(float out[6][8], const float *n, const float *w, float v, int ch) {
  if (n) { float c = dot3(n, w); if (c > 0) { v *= c; if (ch < 0) { out[0][0] += v; out[0][1] += v; out[0][2] += v; } else out[0][ch] += v; } return; }
  for (int a = 0; a < 3; a++) { int k = a * 2 + (w[a] < 0); float q = v * fabsf(w[a]); if (ch < 0) { out[k][0] += q; out[k][1] += q; out[k][2] += q; } else out[k][ch] += q; }
}
static void directStrips(const float *p, const float *n, int ns, float s1, float s2, float out[6][8]) {
  int kLo = 0, kHi = 0; if (p[2] > -RAIL + 0.02f) { kLo = KLO; kHi = KHI; } if (p[2] > FARZ) return;
  static float est[1024]; float tot = 0; int nf = 0; static struct { int s, k; } f[1024];
  for (int k = kLo; k <= kHi; k++) for (int i = 0; i < nS && nf < 1024; i++) {
    const Strip *s = &ST[i]; float mz = (s->a[0] + s->b[0]) * .5f, my = (s->a[1] + s->b[1]) * .5f + k * HY, dz = mz - p[2], dy = my - p[1], d = sqrtf(dz * dz + dy * dy) + 1e-4f;
    float ca = -((s->a[0] - p[2]) * s->nz + (s->a[1] + k * HY - p[1]) * s->ny); if (ca <= 1e-4f) continue;
    if (n && fabsf(n[0]) < 0.02f && (s->a[0] - p[2]) * n[2] + (s->a[1] + k * HY - p[1]) * n[1] <= 0 && (s->b[0] - p[2]) * n[2] + (s->b[1] + k * HY - p[1]) * n[1] <= 0) continue;
    est[nf] = s->emi * s->wd * (ca / d + 0.02f) / d; tot += est[nf]; f[nf].s = i; f[nf].k = k; nf++; }
  for (int i = 0; i < nf; i++) {
    const Strip *s = &ST[f[i].s]; int N = (int)(ns * est[i] / tot + .5f); if (N < 1) N = 1; float q1 = fr(s1 + i * 0.37f), q2 = fr(s2 + i * 0.71f);
    for (int j = 0; j < N; j++) {
      float u = fr(j * 0.61803399f + q1), v = fr((j + .5f) / N + q2), z = s->a[0] + (s->b[0] - s->a[0]) * u - p[2], y = s->a[1] + (s->b[1] - s->a[1]) * u + f[i].k * HY - p[1], d = sqrtf(z * z + y * y) + 1e-5f, tm = atanf(80.f / d), th = (v * 2 - 1) * tm, x = d * tanf(th);
      if (!onStrip(s, p[0] + x)) continue; float r = sqrtf(d * d + x * x), w[3] = {x / r, y / r, z / r}, cl = -(w[2] * s->nz + w[1] * s->ny); if (cl <= 0 || (n && dot3(n, w) <= 0)) continue;
      if (blocked(p, w, r)) continue; addTo(out, n, w, s->emi * cl * s->wd * 2 * tm / d / N, s->grp == 0 ? -1 : s->grp == 1 ? 3 : s->grp == 2 ? 4 : 5);
    }
  }
}
static void directLamps(const float *p, const float *n, int nl, float s1, float s2, float out[6][8]) {
  int stair = p[2] < -WALL + 0.01f && p[0] < 1.5f;
  for (int i = 0; i < nL; i++) { const Lamp *l = &LA[i]; int ls = l->c[2] < -WALL && l->c[0] < 1.5f, K = stair && ls ? 1 : 0;
    for (int k = -K; k <= K; k++) {
      float c[3] = {l->c[0] - p[0], l->c[1] + k * HY - p[1], l->c[2] - p[2]}, d2 = dot3(c, c), dd = sqrtf(d2); if (dd > 24.f) continue;
      if (n && dot3(n, c) < -l->rad) continue; float bound = l->pw * l->area * .5f / fmaxf(d2 - l->rad * l->rad, 0.01f); if (bound < 2e-3f) continue;
      int N = nl; if (dd > 6 && N > 4) N = N * 2 / 3; float acc[6][8]; memset(acc, 0, sizeof acc); int seen = 0; float q1 = fr(s1 + i * 0.43f + k * .21f), q2 = fr(s2 + i * 0.77f), q3 = fr(s1 * 7.3f + s2 * 3.1f + i * .19f);
      for (int j = 0; j < N; j++) {
        if (j == 12 && !seen) break;
        float u = fr((j + .5f) / N + q1) * l->area; int a = 0, b = l->nt - 1; while (a < b) { int m = (a + b) / 2; if (l->cdf[m] < u) a = m + 1; else b = m; }
        const float *t = l->t + a * 9; float r1 = sqrtf(fr(j * 0.75487766f + q2)), r2 = fr(j * 0.56984029f + q3), b0 = 1 - r1, b1 = r1 * (1 - r2), b2 = r1 * r2, w[3]; for (int m = 0; m < 3; m++) w[m] = t[m] * b0 + t[3 + m] * b1 + t[6 + m] * b2 - p[m]; w[1] += k * HY;
        float e1[3] = {t[3] - t[0], t[4] - t[1], t[5] - t[2]}, e2[3] = {t[6] - t[0], t[7] - t[1], t[8] - t[2]}, nn[3]; cross3(e1, e2, nn); norm3(nn); float r = norm3(w), cl = -dot3(w, nn); if (cl <= 0) { continue; } if (n && dot3(n, w) <= 0) { continue; }
        if (blocked(p, w, r)) continue; seen = 1; addTo(acc, n, w, l->pw * cl * l->area / (fmaxf(r * r, 1e-4f) * N), l->ch);
      }
      if (seen) for (int a = 0; a < (n ? 1 : 6); a++) for (int m = 0; m < 8; m++) out[a][m] += acc[a][m];
    } }
}
static void onb(const float *n, float *t, float *b) { float s = n[2] >= 0 ? 1.f : -1.f, a = -1.f / (s + n[2]), c = n[0] * n[1] * a; t[0] = 1 + s * n[0] * n[0] * a; t[1] = s * c; t[2] = -s * n[0]; b[0] = c; b[1] = s + n[1] * n[1] * a; b[2] = -n[1]; }
static inline void cosdir(const float *n, const float *t, const float *b, float u, float v, float *d) { float r = sqrtf(u), z = sqrtf(fmaxf(0.f, 1 - u)), a = v * 2 * PI, x = r * cosf(a), y = r * sinf(a); for (int c = 0; c < 3; c++) d[c] = t[c] * x + b[c] * y + n[c] * z; }
// ---------------------------------------------------------------- solving the surface light
static void solve(int iters, int rays, int nee) {
  double t0 = now();
  for (int i = 0; i < nC; i++) { Cell *c = &C[i]; float o[6][8]; memset(o, 0, sizeof o); int inv = c->k[0] >= 999999, per = inv ? (nee + 1) / 2 : nee;
    for (int k = 0; k < c->np; k++) { float *q = c->pt + k * 6, p[3]; for (int m = 0; m < 3; m++) p[m] = q[m] + q[3 + m] * 0.004f; float a = rnd(), b = rnd(); directStrips(p, q + 3, per, a, b, o); if (!inv) directLamps(p, q + 3, per, b, a, o); }
    for (int m = 0; m < 8; m++) c->E[m] = c->dir[m] = o[0][m] / c->np; c->used = 1; }
  printf("  direct on %d cells %.1fs\n", nC, now() - t0);
  for (int it = 0; it < iters; it++) {
    buildTable(it < iters - 1 ? 256 : 1024); double ch = 0, tot = 0; __m256 z[3] = {_mm256_setzero_ps(), _mm256_setzero_ps(), _mm256_setzero_ps()}; int zn[3] = {0};
    for (int i = 0; i < nC; i++) { Cell *c = &C[i]; __m256 a = _mm256_setzero_ps(); float s1 = rnd(), s2 = rnd();
      for (int j = 0; j < rays; j++) { float *q = c->pt + (j % c->np) * 6, p[3], t[3], b[3], d[3]; for (int m = 0; m < 3; m++) p[m] = q[m] + q[3 + m] * 0.004f; onb(q + 3, t, b); cosdir(q + 3, t, b, fr((j + .5f) / rays + s1), fr(j * 0.61803399f + s2), d); Hit h; int in = p[2] > -RAIL + 0.02f; a = _mm256_add_ps(a, incoming(p, d, in ? KLO : 0, in ? KHI : 0, rnd(), rnd(), &h)); }
      a = _mm256_mul_ps(a, _mm256_set1_ps(1.f / rays)); float f = it < 3 ? 1.f : 1.f / (it - 1); a = _mm256_add_ps(_mm256_mul_ps(_mm256_loadu_ps(c->ind), _mm256_set1_ps(1 - f)), _mm256_mul_ps(a, _mm256_set1_ps(f))); _mm256_storeu_ps(c->ind, a);
      __m256 e = _mm256_add_ps(a, _mm256_loadu_ps(c->dir)); float o1 = c->E[1] + c->E[3] + c->E[4] + c->E[5]; _mm256_storeu_ps(c->E, e); float n1 = c->E[1] + c->E[3] + c->E[4] + c->E[5]; ch += fabsf(n1 - o1); tot += n1;
      int zi = c->k[0] >= 999999 ? 0 : c->k[3] >= 8 ? 1 : 2; z[zi] = _mm256_add_ps(z[zi], e); zn[zi]++; }
    for (int k = 0; k < 3; k++) if (zn[k]) zoneE[k] = _mm256_mul_ps(z[k], _mm256_set1_ps(0.6f / zn[k]));
    printf("  bounce %d change %.4f  %.1fs\n", it + 1, ch / tot, now() - t0); fflush(stdout);
  }
}
// ---------------------------------------------------------------- final gather
// a point in space: irradiance on the six axis directions. bad = rays that started inside something, lost = rays that left the rooms
static void spacePoint(const float *p, int R, int j0, int step, int NN, float s1, float s2, int ns, int nl, float out[6][8], int *bad, int *lost) {
  int in = p[2] > -RAIL + 0.02f, far = p[2] > FARZ; *bad = *lost = 0; __m256 acc[6]; for (int a = 0; a < 6; a++) acc[a] = _mm256_setzero_ps();
  for (int j = 0; j < R; j++) { int i = j0 + j * step; float z = 1 - 2 * fr((i + .5f) / NN + s1), a = 2 * PI * fr(i * 0.61803399f + s2), r = sqrtf(fmaxf(0, 1 - z * z)), d[3] = {r * cosf(a), z, r * sinf(a)}; Hit h; h.st = 1; h.back = 0; __m256 L;
    if (far) L = d[2] >= 0 ? table(d[0], d[1]) : table(-d[0], d[1]); else L = incoming(p, d, in ? KLO : 0, in ? KHI : 0, rnd(), rnd(), &h);
    if (h.st == 0 && h.back && !(M[TM[h.prim]].flags & 1)) (*bad)++; if (h.st == 2) (*lost)++;
    for (int c = 0; c < 3; c++) { int k = c * 2 + (d[c] < 0); acc[k] = _mm256_add_ps(acc[k], _mm256_mul_ps(L, _mm256_set1_ps(fabsf(d[c]) * 4.f / R))); }
    if (j == 15 && *bad > 6) { *bad = R; return; } }
  if (*bad * 4 > R) return;
  for (int a = 0; a < 6; a++) { __m256 o = _mm256_loadu_ps(out[a]); _mm256_storeu_ps(out[a], _mm256_add_ps(o, acc[a])); }
  if (!far && ns) directStrips(p, NULL, ns, rnd(), rnd(), out); if (nl) directLamps(p, NULL, nl, rnd(), rnd(), out);
}
enum { AC = 96, AR = 64 }; static float GA[5][AR][AC][3]; static uint8_t okA[AR][AC];   // dirs +y -y +w -w x
static float wOf(int c) { return c < 32 ? (c + .5f) / 32 * RAIL : RAIL + (c - 32 + .5f) / 64 * (WALL - RAIL); }
static void bakeA(int S, int R, int ns) {
  for (int r = 0; r < AR; r++) for (int c = 0; c < AC; c++) {
    float cw = c < 32 ? RAIL / 32 : (WALL - RAIL) / 64, s1 = rnd(), s2 = rnd(), j1 = rnd(), j2 = rnd(), j3 = rnd(), sum[6][8]; memset(sum, 0, sizeof sum); int n = 0, far = wOf(c) + 0.24f < -FARZ, SS = far ? S / 4 : S;
    for (int s = 0; s < SS; s++) { float p[3] = {11.6f + 46.f * fr((s + .5f) / SS + j1), -0.3f + (r + fr(s * 0.75487766f + j2)) / AR * HY, -(wOf(c) + (fr(s * 0.56984029f + j3) - .5f) * cw)}; float o[6][8]; memset(o, 0, sizeof o); int bad, lost; spacePoint(p, R, s, SS, SS * R, s1, s2, ns, 0, o, &bad, &lost); if (bad * 4 > R) continue; n++; for (int a = 0; a < 6; a++) for (int m = 0; m < 3; m++) sum[a][m] += o[a][m]; }
    okA[r][c] = n * 8 >= SS; float k = n ? 1.f / n : 0; for (int m = 0; m < 3; m++) { GA[0][r][c][m] = sum[2][m] * k; GA[1][r][c][m] = sum[3][m] * k; GA[2][r][c][m] = sum[5][m] * k; GA[3][r][c][m] = sum[4][m] * k; GA[4][r][c][m] = (sum[0][m] + sum[1][m]) * .5f * k; }
  }
}
static void closeDark(void) { // cells shut in behind the cornice or the books see no light at all: treat them as solid
  double tot = 0; int n = 0; for (int r = 0; r < AR; r++) for (int c = 32; c < AC; c++) if (okA[r][c]) { tot += GA[4][r][c][1]; n++; } float lim = 0.06f * tot / (n + 1);
  for (int r = 0; r < AR; r++) for (int c = 32; c < AC; c++) { float m = 0; for (int d = 0; d < 5; d++) m = fmaxf(m, GA[d][r][c][1]); if (m < lim) okA[r][c] = 0; }
}
// smooth neighbouring open cells a little, then grow the open cells into the solid ones
static void finishA(int pass) {
  static float T[AR][AC][3]; for (int d = 0; d < 5; d++) for (int it = 0; it < pass; it++) { memcpy(T, GA[d], sizeof T);
    for (int r = 0; r < AR; r++) for (int c = 0; c < AC; c++) { if (!okA[r][c]) continue; float w = 1, v[3] = {T[r][c][0], T[r][c][1], T[r][c][2]}, b[3] = {v[0], v[1], v[2]}; for (int k = 0; k < 4; k++) { int r2 = r + (k == 0) - (k == 1), c2 = c + (k == 2) - (k == 3); if (c2 < 0 || c2 >= AC) continue; r2 = (r2 + AR) % AR; if (!okA[r2][c2]) continue; float *q = T[r2][c2], g = (q[1] - b[1]) / (0.06f * (b[1] + 0.02f)), a = 0.5f * expf(-g * g); w += a; for (int m = 0; m < 3; m++) v[m] += q[m] * a; } for (int m = 0; m < 3; m++) GA[d][r][c][m] = v[m] / w; } }
  static uint8_t ok[AR][AC], nk[AR][AC]; memcpy(ok, okA, sizeof ok);
  for (int it = 0; it < 80; it++) { memcpy(nk, ok, sizeof nk); int left = 0; for (int r = 0; r < AR; r++) for (int c = 0; c < AC; c++) { if (ok[r][c]) continue; float w = 0, v[5][3] = {{0}}; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { int r2 = r + a, c2 = c + b; if ((!a && !b) || c2 < 0 || c2 >= AC) continue; if (r2 < 0 || r2 >= AR) r2 = (r2 + AR) % AR; if (!ok[r2][c2]) continue; float q = a && b ? 0.5f : 1.f; w += q; for (int d = 0; d < 5; d++) for (int m = 0; m < 3; m++) v[d][m] += GA[d][r2][c2][m] * q; } if (w > 0) { for (int d = 0; d < 5; d++) for (int m = 0; m < 3; m++) GA[d][r][c][m] = v[d][m] / w; nk[r][c] = 1; } else left++; } memcpy(ok, nk, sizeof ok); if (!left) break; }
}
// behind the book fronts there is no gallery; those columns are only read in the rest area, where the wall stands at 18.3: carry on the light in front of the shelves
static void restColumns(void) {
  for (int d = 0; d < 5; d++) for (int r = 0; r < AR; r++) { float y = -0.3f + (r + .5f) / AR * HY, t = fminf(1, fmaxf(0, (y - 3.3f) / 0.3f)); if (y < 0) t = 1;
    for (int c = y > 3.78f || y < 0 ? 32 + 52 : y < 0.07f ? 32 + 55 : 32 + 58; c < AC; c++) { float k = d == 3 ? 1.f : 1.f - 0.18f * fmaxf(0, c - 86) / (AC - 86); for (int m = 0; m < 3; m++) GA[d][r][c][m] = (GA[d][r][32 + 51][m] * (1 - t) + GA[d][r][32 + 46][m] * t) * k; } }
}
enum { BX = 16, BY = 12, BZ = 40 }; static float GB[6][BY][BZ][BX][NG]; static uint8_t okB[BY][BZ][BX], underB[BY][BZ][BX]; static const float Bmin[3] = {-1.1f, 0, 18.3f}, Bmax[3] = {5.1f, 4.3f, 33.1f};  // dirs +x -x +y -y +w -w
static inline float lum(const float *v) { return v[0] * .2126f + v[1] * .7152f + v[2] * .0722f; }
static inline void groups(const float *q, float k, float *g) { g[0] = lum(q) * k; for (int m = 1; m < NG; m++) g[m] = q[2 + m] * k; }
static void bakeB(int S, int R, int ns, int nl) {
  static const int map[6] = {0, 1, 2, 3, 5, 4};
  for (int y = 0; y < BY; y++) for (int z = 0; z < BZ; z++) for (int x = 0; x < BX; x++) {
    float s1 = rnd(), s2 = rnd(), j1 = rnd(), j2 = rnd(), j3 = rnd(), sum[6][8], c0[3] = {Bmin[0] + (x + .5f) * (Bmax[0] - Bmin[0]) / BX, Bmin[1] + (y + .5f) * (Bmax[1] - Bmin[1]) / BY, -(Bmin[2] + (z + .5f) * (Bmax[2] - Bmin[2]) / BZ)}; memset(sum, 0, sizeof sum); int n = 0, nlost = 0, c0ok = 0;
    float sumU[6][8]; memset(sumU, 0, sizeof sumU); int nU = 0;   // points under a bed count only if the whole cell is under it
    for (int s = 0; s < S; s++) { float p[3] = {c0[0] + (fr(s * 0.8191725f + j1) - .5f) * .3f, c0[1] + (fr(s * 0.6710436f + j2) - .5f) * .28f, c0[2] + (fr(s * 0.5497005f + j3) - .5f) * .3f}; if (!s) memcpy(p, c0, 12);
      if (s && c0ok) { float d[3] = {p[0] - c0[0], p[1] - c0[1], p[2] - c0[2]}, l = norm3(d); Hit h; if (l > 1e-4f && trace(&BV, DP, DI, c0, d, l, 1, &h)) continue; }
      float o[6][8]; memset(o, 0, sizeof o); int bad, lost; spacePoint(p, R, s, S, S * R, s1, s2, ns, nl, o, &bad, &lost); if (bad * 4 > R) continue; if (lost * 5 > R) { nlost++; continue; }
      int under = 0; if (p[1] < 0.9f && p[0] > 1.6f && p[2] > -28.9f) { float up[3] = {0.02f, 0.9996f, 0.02f}; Hit h; under = trace(&BV, DP, DI, p, up, 0.75f, 1, &h); }
      if (!s && !under) c0ok = 1; float (*q)[8] = under ? sumU : sum; if (under) nU++; else n++; for (int a = 0; a < 6; a++) for (int m = 0; m < 8; m++) q[a][m] += o[a][m]; }
    if (n * 8 < S && nU) { memcpy(sum, sumU, sizeof sum); n = nU; underB[y][z][x] = 1; }
    okB[y][z][x] = n * 5 >= S && n > nlost; float k = n ? 1.f / n : 0; for (int d = 0; d < 6; d++) groups(sum[map[d]], k, GB[d][y][z][x]);
  }
}
// the walkway floor and ceiling around the rest area: shadows of kiosk and fountain, the pool of the hall lamp, light falling out of the doorways
enum { RX = 160, RW = 32 }; static float GR[2][RW][RX][NG], GRb[2][RW]; static const float RX0 = -6.f, RX1 = 10.64f;
static int patchPoint(int tile, float x, float w, float *p, float *n) { // the surface itself: runner or marble below, coffer or beam above
  float d[3] = {0, tile ? 1.f : -1.f, 0}, o[3] = {x, tile ? 3.62f : 0.05f, -w}; Hit h; if (!trace(&BV, DP, DI, o, d, 0.6f, 0, &h) || h.back) return 0; if (tile == 0 && h.t < 0.03f) return 0;
  p[0] = x; p[1] = o[1] + d[1] * (h.t - 0.004f); p[2] = -w; n[0] = 0; n[1] = -d[1]; n[2] = 0; return 1;
}
static void patchLight(const float *p, const float *n, int R, int k, int NN, float s1, float s2, int ns, int nl, float *g) {
  __m256 a = _mm256_setzero_ps(); float t[3], b[3], d[3], ot[6][8]; onb(n, t, b); Hit h; for (int j = 0; j < R; j++) { int i = k + j * (NN / R); cosdir(n, t, b, fr((i + .5f) / NN + s1), fr(i * 0.61803399f + s2), d); a = _mm256_add_ps(a, incoming(p, d, 0, 0, rnd(), rnd(), &h)); }
  memset(ot, 0, sizeof ot); _mm256_storeu_ps(ot[0], _mm256_mul_ps(a, _mm256_set1_ps(1.f / R))); directStrips(p, n, ns, rnd(), rnd(), ot); if (nl) directLamps(p, n, nl, rnd(), rnd(), ot); groups(ot[0], 1, g);
}
static void bakeR(int S, int R, int ns, int nl) {
  static uint8_t ok[2][RW][RX], nk[2][RW][RX]; float p[3], n[3], g[NG];
  for (int t = 0; t < 2; t++) for (int w = 0; w < RW; w++) {
    float s1 = rnd(), s2 = rnd(), j1 = rnd(), j2 = rnd(); int c = 0, SB = S * 24; double sum = 0;
    for (int s = 0; s < SB; s++) { float ww = RAIL + (w + fr(s * 0.7549f + j1)) / RW * (WALL - RAIL); if (ww > 17.62f && t) ww = 17.62f; if (ww > 17.88f) ww = 17.88f; if (!patchPoint(t, 13 + 44 * fr((s + .5f) / SB + j2), ww, p, n)) continue; patchLight(p, n, R, s, SB * R, s1, s2, ns, 0, g); sum += g[0]; c++; } GRb[t][w] = c ? sum / c : 0;
    for (int x = 0; x < RX; x++) { float a[NG] = {0}; int m = 0; s1 = rnd(); s2 = rnd(); j1 = rnd(); j2 = rnd();
      for (int s = 0; s < S; s++) { if (!patchPoint(t, RX0 + (x + fr(s * 0.5698f + j2)) / RX * (RX1 - RX0), RAIL + (w + fr(s * 0.7549f + j1)) / RW * (WALL - RAIL), p, n)) continue; patchLight(p, n, R, s, S * R, s1, s2, ns, nl, g); for (int k = 0; k < NG; k++) a[k] += g[k]; m++; }
      ok[t][w][x] = m * 3 >= S; for (int k = 0; k < NG; k++) GR[t][w][x][k] = m ? a[k] / m : 0; }
  }
  static float T[2][RW][RX][NG]; for (int it = 0; it < 2; it++) { memcpy(T, GR, sizeof T); for (int t = 0; t < 2; t++) for (int w = 0; w < RW; w++) for (int x = 0; x < RX; x++) { if (!ok[t][w][x]) continue; for (int k = 0; k < NG; k++) { float v0 = T[t][w][x][k], a = v0, sw = 1; for (int e = 0; e < 4; e++) { int w2 = w + (e == 0) - (e == 1), x2 = x + (e == 2) - (e == 3); if (w2 < 0 || w2 >= RW || x2 < 0 || x2 >= RX || !ok[t][w2][x2]) continue; float u = T[t][w2][x2][k], g = (u - v0) / (0.15f * (v0 + 0.004f)), q = 0.6f * expf(-g * g) + 0.06f; a += u * q; sw += q; } GR[t][w][x][k] = a / sw; } } }
  for (int it = 0; it < 60; it++) { memcpy(nk, ok, sizeof nk); int left = 0; for (int t = 0; t < 2; t++) for (int w = 0; w < RW; w++) for (int x = 0; x < RX; x++) { if (ok[t][w][x]) continue; float q[NG] = {0}, c = 0; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { int w2 = w + a, x2 = x + b; if (w2 < 0 || w2 >= RW || x2 < 0 || x2 >= RX || !ok[t][w2][x2]) continue; c++; for (int k = 0; k < NG; k++) q[k] += GR[t][w2][x2][k]; } if (c > 0) { for (int k = 0; k < NG; k++) GR[t][w][x][k] = q[k] / c; nk[t][w][x] = 1; } else left++; } memcpy(ok, nk, sizeof ok); if (!left) break; }
}
static int nbB = 0;
static void finishB(void) {
  // the layer that holds the mattresses belongs to whoever lies on them: it takes the light from just above
  for (int z = 0; z < BZ; z++) for (int x = 0; x < BX; x++) { int hole = !okB[1][z][x] && okB[2][z][x] && -Bmin[2] - (z + .5f) * (Bmax[2] - Bmin[2]) / BZ > -28.9f && Bmin[0] + (x + .5f) * (Bmax[0] - Bmin[0]) / BX > 2.9f; if ((underB[1][z][x] || hole) && okB[2][z][x]) { for (int d = 0; d < 6; d++) for (int m = 0; m < NG; m++) GB[d][1][z][x][m] = GB[d][2][z][x][m]; okB[1][z][x] = 1; } }
  static uint8_t ok[BY][BZ][BX], nk[BY][BZ][BX]; memcpy(ok, okB, sizeof ok); int cnt = 0; for (int i = 0; i < BY * BZ * BX; i++) cnt += ((uint8_t *)okB)[i]; nbB = cnt;
  for (int it = 0; it < 60; it++) { memcpy(nk, ok, sizeof nk); int left = 0; for (int y = 0; y < BY; y++) for (int z = 0; z < BZ; z++) for (int x = 0; x < BX; x++) { if (ok[y][z][x]) continue; float w = 0, v[6][NG] = {{0}};
      for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { int y2 = y + a, z2 = z + b, x2 = x + c; if (y2 < 0 || y2 >= BY || z2 < 0 || z2 >= BZ || x2 < 0 || x2 >= BX || !ok[y2][z2][x2]) continue; float q = 1.f / (1 + 2 * (abs(a) + abs(b) + abs(c))); w += q; for (int d = 0; d < 6; d++) for (int m = 0; m < NG; m++) v[d][m] += GB[d][y2][z2][x2][m] * q; }
      if (w > 0) { for (int d = 0; d < 6; d++) for (int m = 0; m < NG; m++) GB[d][y][z][x][m] = v[d][m] / w; nk[y][z][x] = 1; } else left++; } memcpy(ok, nk, sizeof ok); if (!left) break; }
}
// vertices: weld equal corners, gather over the little area around each, fill the hidden ones from their neighbours
static float *VE; static int *WI, nW; static float (*WE)[NG]; static uint8_t *WK; static int *WS, *WT; static float (*WPp)[3], (*WNn)[3];   // WK: 0 hidden, 1 lit, 2 outside the rooms
static void weld(void) {
  WI = malloc(4 * nV); WPp = malloc(12 * nV); WNn = malloc(12 * nV); int *wo = malloc(4 * nV); uint32_t m = 1; while (m < (uint32_t)nV * 2) m <<= 1; int32_t *ht = malloc(4 * m); memset(ht, 255, 4 * m); m--; nW = 0;
  for (int i = 0; i < nV; i++) { float *p = VP + i * 3, *n = VN + i * 3; int32_t k[3] = {(int)lrintf(p[0] * 2000), (int)lrintf(p[1] * 2000), (int)lrintf(p[2] * 2000)}; uint32_t h = hu(k[0] * 73856093u ^ hu(k[1] * 19349663u) ^ hu(k[2] * 83492791u + VO[i])) & m;
    for (;; h = (h + 1) & m) { int w = ht[h]; if (w < 0) { ht[h] = nW; memcpy(WPp[nW], p, 12); memcpy(WNn[nW], n, 12); wo[nW] = VO[i]; WI[i] = nW++; break; } if (wo[w] == VO[i] && fabsf(WPp[w][0] - p[0]) < 6e-4f && fabsf(WPp[w][1] - p[1]) < 6e-4f && fabsf(WPp[w][2] - p[2]) < 6e-4f && dot3(WNn[w], n) > 0.985f) { WI[i] = w; break; } } }
  free(ht); free(wo); WS = calloc(nW + 2, 4); WT = malloc(4 * nV); for (int i = 0; i < nV; i++) WS[WI[i] + 1]++; for (int i = 0; i < nW; i++) WS[i + 1] += WS[i]; int *f = malloc(4 * nW); memcpy(f, WS, 4 * nW); for (int i = 0; i < nV; i++) WT[f[WI[i]]++] = i; free(f);
}
static int dbgHidden = 0; static uint8_t *WK0;
static BVH BVfull, BVopen; static float *DPfull, *DPopen; static int *DIfull, *DIopen;
static void useScene(int open) { if (open) { BV = BVopen; DP = DPopen; DI = DIopen; } else { BV = BVfull; DP = DPfull; DI = DIfull; } }
static int gatherVert(int w, int S, int R, int ns, int nl, float *res) { // 0 hidden, 1 lit, 2 outside the rooms
  int n0 = WS[w], nt = WS[w + 1] - n0; float ar[64], tot = 0; if (nt > 64) nt = 64; float *v = WPp[w], *nv = WNn[w]; float s1 = rnd(), s2 = rnd(), j1 = rnd(), j2 = rnd(), j3 = rnd(), sum[6][8]; memset(sum, 0, sizeof sum); int n = 0, cov = 0, lostN = 0; float t[3], b[3]; onb(nv, t, b);
  for (int i = 0; i < nt; i++) { int q = WT[n0 + i], a = q / 3 * 3; float *p = VP + a * 3, e1[3] = {p[3] - p[0], p[4] - p[1], p[5] - p[2]}, e2[3] = {p[6] - p[0], p[7] - p[1], p[8] - p[2]}, c[3]; cross3(e1, e2, c); ar[i] = norm3(c) + 1e-9f; tot += ar[i]; }
  for (int s = 0; s < S; s++) { // start points spread over the triangles around the corner, so edges of shadows come out soft instead of jagged
    float u = fr((s + .5f) / S + j1) * tot; int i = 0; while (i < nt - 1 && u > ar[i]) { u -= ar[i]; i++; } int q = WT[n0 + i], a = q / 3 * 3; float *p = VP + a * 3, r1 = sqrtf(fr(s * 0.75487766f + j2)), r2 = fr(s * 0.56984029f + j3), o[3], e1[3] = {p[3] - p[0], p[4] - p[1], p[5] - p[2]}, e2[3] = {p[6] - p[0], p[7] - p[1], p[8] - p[2]}, ng[3]; cross3(e1, e2, ng); norm3(ng); if (dot3(ng, nv) < 0) for (int m = 0; m < 3; m++) ng[m] = -ng[m];
    for (int m = 0; m < 3; m++) o[m] = p[m] * (1 - r1) + p[3 + m] * r1 * (1 - r2) + p[6 + m] * r1 * r2 - v[m]; float l = sqrtf(dot3(o, o)), f = l * .5f > 0.13f ? 0.13f / l : .5f; for (int m = 0; m < 3; m++) o[m] = v[m] + o[m] * f + ng[m] * 0.0015f + nv[m] * 0.001f;
    __m256 acc = _mm256_setzero_ps(); int bad = 0, near = 0, lost = 0, in = o[2] > -RAIL + 0.02f;
    for (int j = 0; j < R; j++) { int k = s + j * S; float d[3]; cosdir(nv, t, b, fr((k + .5f) / (S * R) + s1), fr(k * 0.61803399f + s2), d); Hit h; acc = _mm256_add_ps(acc, incoming(o, d, in ? KLO : 0, in ? KHI : 0, rnd(), rnd(), &h)); if (h.st == 0) { if (h.back && !(M[TM[h.prim]].flags & 1)) bad++; else if (h.t < 0.03f) near++; } else if (h.st == 2) lost++; }
    if (bad * 5 > R) continue; if (near * 20 > R * 17) { cov++; continue; } if (lost * 10 > R * 9) lostN++;
    acc = _mm256_mul_ps(acc, _mm256_set1_ps(1.f / R)); float ot[6][8]; memset(ot, 0, sizeof ot); _mm256_storeu_ps(ot[0], acc); if (ns) directStrips(o, nv, ns, rnd(), rnd(), ot); if (nl) directLamps(o, nv, nl, rnd(), rnd(), ot);
    for (int m = 0; m < 8; m++) sum[0][m] += ot[0][m]; n++;
  }
  if (n * 6 >= S && n >= cov) { groups(sum[0], 1.f / n, res); return lostN * 2 > n ? 2 : 1; } return 0;
}
static void bakeV(int S, int R, int ns, int nl) {
  WE = calloc(nW, sizeof *WE); WK = calloc(nW, 1); double t0 = now(); float g[NG]; int nk = 0; float *q = malloc(36ull * nT); int *id = malloc(4 * nT);
  // the same world without pillows, blankets and smocks
  BVfull = BV; DPfull = DP; DIfull = DI; for (int i = 0; i < nT; i++) if (!(M[TM[i]].flags & 4)) { memcpy(q + nk * 9, TP + i * 9, 36); id[nk++] = i; } int nd; makeCell(q, nk, &DPopen, &DIopen, &nd); for (int i = 0; i < nd; i++) DIopen[i] = id[DIopen[i]]; BVopen = makeBVH(DPopen, nd); free(q); free(id);
  for (int w = 0; w < nW; w++) {
    int kind = OB[VO[WT[WS[w]]]][2]; WK[w] = gatherVert(w, S, R, ns, nl, WE[w]);
    if (kind == 2) { useScene(1); int k = gatherVert(w, S, R, ns, nl, g); useScene(0); if (k == 1) { float a = WK[w] == 1 ? 0.45f : 0.88f; if (WK[w] != 1) memset(WE[w], 0, sizeof *WE); for (int m = 0; m < NG; m++) WE[w][m] = WE[w][m] * (WK[w] == 1 ? 1 - a : 0) + g[m] * a; WK[w] = 1; } }   // sheet and mattress: keep the shadow of what lies on them soft, it may be taken away
    if (!WK[w]) dbgHidden++; if ((w & 4095) == 0) { fprintf(stderr, "\r  vertices %d / %d  %.0fs ", w, nW, now() - t0); fflush(stderr); }
  }
  fprintf(stderr, "\r                                   \r");
}
static void finishV(int smooth) {
  WK0 = malloc(nW); memcpy(WK0, WK, nW);
  float (*T)[NG] = malloc(sizeof *T * nW); uint8_t *nk = malloc(nW);
  for (int it = 0; it < smooth; it++) { memcpy(T, WE, sizeof *T * nW); for (int w = 0; w < nW; w++) { if (WK[w] != 1) continue; float a[NG], sw[NG]; for (int m = 0; m < NG; m++) { a[m] = T[w][m]; sw[m] = 1; }
      for (int i = WS[w]; i < WS[w + 1]; i++) { int b = WT[i] / 3 * 3; for (int k = 0; k < 3; k++) { int u = WI[b + k]; if (u == w || WK[u] != 1 || dot3(WNn[u], WNn[w]) < 0.9f) continue; for (int m = 0; m < NG; m++) { float g = (T[u][m] - T[w][m]) / (0.07f * (T[w][m] + 0.01f)), q = 0.25f * expf(-g * g); a[m] += T[u][m] * q; sw[m] += q; } } } for (int m = 0; m < NG; m++) WE[w][m] = a[m] / sw[m]; } }
  // hidden corners (inside a wall, under a leg) and corners outside the rooms take a dark-leaning average of their lit neighbours
  for (int it = 0; it < 200; it++) { int left = 0; memcpy(nk, WK, nW); for (int w = 0; w < nW; w++) { if (WK[w] == 1 || (WK[w] == 2 && it)) continue; float s[NG] = {0}, lo[NG]; for (int m = 0; m < NG; m++) lo[m] = 1e9f; float sw = 0; for (int i = WS[w]; i < WS[w + 1]; i++) { int b = WT[i] / 3 * 3; for (int k = 0; k < 3; k++) { int u = WI[b + k]; if (u == w || WK[u] != 1) continue; float d[3] = {WPp[u][0] - WPp[w][0], WPp[u][1] - WPp[w][1], WPp[u][2] - WPp[w][2]}, q = 1.f / (dot3(d, d) + 1e-3f); sw += q; for (int m = 0; m < NG; m++) { s[m] += WE[u][m] * q; lo[m] = fminf(lo[m], WE[u][m]); } } } if (sw > 0) { for (int m = 0; m < NG; m++) WE[w][m] = 0.6f * lo[m] + 0.4f * s[m] / sw; nk[w] = WK[w] == 2 ? 3 : 1; } else if (!WK[w]) left++; } memcpy(WK, nk, nW); if (!left) break; }
  free(T); free(nk); VE = malloc(4 * NG * (size_t)nV); for (int i = 0; i < nV; i++) memcpy(VE + i * NG, WE[WI[i]], 4 * NG);
}
// ---------------------------------------------------------------- input / output
static void load(const char *dir) {
  char f[512]; snprintf(f, 512, "%s/scene.txt", dir); FILE *t = fopen(f, "r"); if (!t) { perror(f); exit(1); }
  if (fscanf(t, "%d %d %d %d %d %d", &nT, &nM, &nV, &nO, &nL, &nS) != 6 || fscanf(t, "%f %f %f %f", &LX, &HY, &RAIL, &WALL) != 4) exit(1);
  M = calloc(nM, sizeof(Mat)); for (int i = 0; i < nM; i++) { Mat *m = &M[i]; if (fscanf(t, "%f %f %f %d %f %d", &m->a[0], &m->a[1], &m->a[2], &m->grp, &m->emi, &m->flags) != 6) exit(1); m->al = lum(m->a); }
  OB = malloc(16 * (nO + 1)); for (int i = 0; i < nO; i++) if (fscanf(t, "%d %d %d %d", &OB[i][0], &OB[i][1], &OB[i][2], &OB[i][3]) != 4) exit(1);
  LA = calloc(nL + 1, sizeof(Lamp)); for (int i = 0; i < nL; i++) { Lamp *l = &LA[i]; int g; if (fscanf(t, "%d %f %d %63s", &g, &l->pw, &l->nt, l->id) != 4) exit(1); l->t = malloc(36 * l->nt); l->cdf = malloc(4 * l->nt); float mn[3] = {1e9f, 1e9f, 1e9f}, mx[3] = {-1e9f, -1e9f, -1e9f}; l->area = 0;
    for (int k = 0; k < l->nt; k++) { float *q = l->t + k * 9; for (int c = 0; c < 9; c++) { if (fscanf(t, "%f", &q[c]) != 1) exit(1); mn[c % 3] = fminf(mn[c % 3], q[c]); mx[c % 3] = fmaxf(mx[c % 3], q[c]); } float a[3] = {q[3] - q[0], q[4] - q[1], q[5] - q[2]}, b[3] = {q[6] - q[0], q[7] - q[1], q[8] - q[2]}, n[3]; cross3(a, b, n); l->area += sqrtf(dot3(n, n)) * .5f; l->cdf[k] = l->area; }
    for (int c = 0; c < 3; c++) l->c[c] = (mn[c] + mx[c]) * .5f; l->rad = .5f * sqrtf((mx[0] - mn[0]) * (mx[0] - mn[0]) + (mx[1] - mn[1]) * (mx[1] - mn[1]) + (mx[2] - mn[2]) * (mx[2] - mn[2]));
    l->ch = g == 1 ? 3 : g == 2 ? 4 : g == 0 ? 0 : (l->c[2] < -WALL ? 5 : 6);
  }
  ST = calloc(nS + 1, sizeof(Strip)); for (int i = 0; i < nS; i++) { Strip *s = &ST[i]; if (fscanf(t, "%d %f %f %f %f %f %f %f %d", &s->grp, &s->emi, &s->a[0], &s->a[1], &s->b[0], &s->b[1], &s->nz, &s->ny, &s->niv) != 9) exit(1); s->iv = malloc(8 * s->niv); float cov = 0; for (int k = 0; k < s->niv; k++) { if (fscanf(t, "%f %f", &s->iv[k * 2], &s->iv[k * 2 + 1]) != 2) exit(1); cov += s->iv[k * 2 + 1] - s->iv[k * 2]; } s->full = cov > LX - 0.01f; if (s->a[0] < -17.f) s->emi *= WASH; s->wd = hypotf(s->b[0] - s->a[0], s->b[1] - s->a[1]); }
  fclose(t); snprintf(f, 512, "%s/scene.bin", dir); FILE *b = fopen(f, "rb"); if (!b) { perror(f); exit(1); } TP = malloc(36 * nT); TM = malloc(4 * nT); TO = malloc(4 * nT); VP = malloc(12 * nV); VN = malloc(12 * nV); VO = malloc(4 * nV); VA = malloc(12 * nV);
  size_t ok = fread(TP, 36, nT, b) + fread(TM, 4, nT, b) + fread(TO, 4, nT, b) + fread(VP, 12, nV, b) + fread(VN, 12, nV, b) + fread(VO, 4, nV, b) + fread(VA, 12, nV, b); if (ok != (size_t)nT * 3 + (size_t)nV * 4) { fprintf(stderr, "scene.bin short\n"); exit(1); } fclose(b);
  float zm = -1e9f, zl = 1e9f; for (int i = 0; i < nT * 3; i++) { zm = fmaxf(zm, TP[i * 3 + 2]); zl = fminf(zl, TP[i * 3 + 2]); } ZO = zm + 0.03f; ZB = zl - 0.05f;
}
static void dump(const char *dir, const char *n, const void *d, size_t s) { char f[512]; snprintf(f, 512, "%s/%s", dir, n); FILE *o = fopen(f, "wb"); fwrite(d, 1, s, o); fclose(o); }
// ---------------------------------------------------------------- check pictures: the baked 8-bit tables, read the way the page reads them
static uint8_t *rd(const char *dir, const char *n, size_t want) { char f[512]; snprintf(f, 512, "%s/%s", dir, n); FILE *o = fopen(f, "rb"); if (!o) { perror(f); exit(1); } uint8_t *b = malloc(want); if (fread(b, 1, want, o) != want) { fprintf(stderr, "%s short\n", f); exit(1); } fclose(o); return b; }
static uint8_t *A8, *B8, *V8; static float S8 = 6;
static inline float d8(float v) { v /= 255.f; return v * v * S8; }
static void sampA(int dir, float w, float y, float *o) {
  float u = w < RAIL ? w / RAIL * 32 : 32 + (w - RAIL) / (WALL - RAIL) * 64, v = (y + 0.3f) / HY * AR; u = fminf(fmaxf(u, .5f), AC - .5f) - .5f; v = fminf(fmaxf(v, .5f), AR - .5f) - .5f; int c = (int)u, r = (int)v, c1 = c < AC - 1 ? c + 1 : c, r1 = r < AR - 1 ? r + 1 : r; u -= c; v -= r;
  for (int m = 0; m < 3; m++) { float a = A8[((dir * AR + r) * AC + c) * 3 + m] * (1 - u) + A8[((dir * AR + r) * AC + c1) * 3 + m] * u, b = A8[((dir * AR + r1) * AC + c) * 3 + m] * (1 - u) + A8[((dir * AR + r1) * AC + c1) * 3 + m] * u; o[m] = d8(a * (1 - v) + b * v); }
}
static void sampB(int dir, const float *p, float *o) {
  float x = (p[0] - Bmin[0]) / (Bmax[0] - Bmin[0]) * BX, y = (p[1] - Bmin[1]) / (Bmax[1] - Bmin[1]) * BY, z = (-p[2] - Bmin[2]) / (Bmax[2] - Bmin[2]) * BZ; x = fminf(fmaxf(x, .5f), BX - .5f) - .5f; y = fminf(fmaxf(y, .5f), BY - .5f) - .5f; z = fminf(fmaxf(z, .5f), BZ - .5f) - .5f;
  int i[3] = {(int)x, (int)y, (int)z}; float f[3] = {x - i[0], y - i[1], z - i[2]}, s[3] = {0};
  for (int k = 0; k < 8; k++) { int a = i[0] + (k & 1), b = i[1] + (k >> 1 & 1), c = i[2] + (k >> 2 & 1); float w = (k & 1 ? f[0] : 1 - f[0]) * (k & 2 ? f[1] : 1 - f[1]) * (k & 4 ? f[2] : 1 - f[2]); if (w <= 0) continue; const uint8_t *q = B8 + ((dir * BZ + c) * BX * BY + b * BX + a) * 3; for (int m = 0; m < 3; m++) s[m] += q[m] * w; } for (int m = 0; m < 3; m++) o[m] = d8(s[m]);
}
static float tone(float x) { return fminf(1, fmaxf(0, x * (2.51f * x + 0.03f) / (x * (2.43f * x + 0.59f) + 0.14f))); }
static int view(const char *dir, float day, float lamps, const char *tag, int onlyV) {
  A8 = rd(dir, "A.u8", AC * AR * 15); B8 = rd(dir, "B.u8", BX * BY * BZ * 18); V8 = rd(dir, "V.u8", 4ull * nV);
  char isV[4096] = {0}; for (int i = 0; i < nO; i++) if (OB[i][3] < 4096) isV[OB[i][3]] = 1;
  int nr = nV / 3, nk = 0; for (int i = 0; i < nT; i++) if (!isV[TO[i]]) nk++; float *q = malloc(36ull * (nr + nk)); int *src = malloc(4 * nk); memcpy(q, VP, 12ull * nV); nk = 0; for (int i = 0; i < nT; i++) if (!isV[TO[i]]) { memcpy(q + (nr + nk) * 9, TP + i * 9, 36); src[nk++] = i; }
  float *vp; int *vi, vn; makeCell(q, nr + nk, &vp, &vi, &vn); BVH VB = makeBVH(vp, vn);
  struct { const char *n; float x, y, z, yaw, pit, fov; } cam[] = { {"bedroom", 2.2f, 1.65f, -18.9f, -0.16f, -0.14f, 72}, {"bedroom2", 2.0f, 1.65f, -27.9f, PI + 0.3f, -0.16f, 72}, {"bathroom", 2.35f, 1.65f, -29.3f, -0.42f, -0.12f, 72}, {"stairs", 0.75f, 1.65f, -18.55f, 0.06f, 0.0f, 72}, {"rest", 1.7f, 1.65f, -15.45f, 0, 0.12f, 78}, {"restwide", 2.0f, 2.05f, -11.5f, 0, 0.02f, 72}, {"start", 9, 1.65f, -16.9f, -PI / 2 - 0.3f, 0.08f, 72}, {"corridor", 12, 1.65f, -16.75f, -PI / 2, -0.02f, 72}, {"underbed", 2.3f, 0.7f, -21.6f, -1.25f, -0.25f, 60} };
  enum { W = 412, HH = 618 }; uint8_t *im = malloc(W * HH * 3);
  for (int c = 0; c < (int)(sizeof cam / sizeof *cam); c++) {
    float cy = cosf(cam[c].yaw), sy = sinf(cam[c].yaw), cp = cosf(cam[c].pit), sp = sinf(cam[c].pit), f = tanf(cam[c].fov * PI / 360), o[3] = {cam[c].x, cam[c].y, cam[c].z}, R[3] = {cy, 0, -sy}, U[3] = {sy * sp, cp, cy * sp}, F[3] = {-sy * cp, sp, -cy * cp};
    for (int py = 0; py < HH; py++) for (int px = 0; px < W; px++) { float col[3] = {0};
      for (int s = 0; s < 4; s++) { float u = ((px + (s & 1) * .5f + .25f) / W * 2 - 1) * f * W / HH, v = (1 - (py + (s >> 1) * .5f + .25f) / HH * 2) * f, d[3]; for (int m = 0; m < 3; m++) d[m] = F[m] + R[m] * u + U[m] * v; norm3(d); Hit h; float L[3] = {0.35f, 0.34f, 0.33f};
        if (trace(&VB, vp, vi, o, d, 1e9f, 0, &h)) {
          float E[3], alb[3], em = 0; int room = h.p[2] < -(WALL + 0.05f); const float *t = vp + h.tri * 9; float dg = day;
          if (h.prim < nr) { int a = h.prim * 3; float e1[3] = {t[3] - t[0], t[4] - t[1], t[5] - t[2]}, e2[3] = {t[6] - t[0], t[7] - t[1], t[8] - t[2]}, w[3] = {h.p[0] - t[0], h.p[1] - t[1], h.p[2] - t[2]}, d00 = dot3(e1, e1), d01 = dot3(e1, e2), d11 = dot3(e2, e2), d20 = dot3(w, e1), d21 = dot3(w, e2), den = d00 * d11 - d01 * d01 + 1e-20f, b1 = (d11 * d20 - d01 * d21) / den, b2 = (d00 * d21 - d01 * d20) / den, b0 = 1 - b1 - b2; float g[3]; for (int m = 0; m < 3; m++) { g[m] = d8(V8[a * 4 + m]) * b0 + d8(V8[a * 4 + 4 + m]) * b1 + d8(V8[a * 4 + 8 + m]) * b2; alb[m] = VA[a * 3 + m]; } if (alb[0] < 0) { em = 5; alb[0] = alb[1] = alb[2] = 0; } float x = g[0] * dg, l = (g[1] + g[2]) * lamps; E[0] = x + l; E[1] = x * .94f + l * .9f; E[2] = x * .86f + l * .77f; }
          else { const Mat *mt = &M[TM[src[h.prim - nr]]]; memcpy(alb, mt->a, 12); em = mt->grp >= 0 ? (mt->grp == 0 ? 5 * dg : 5 * lamps) : 0; float n2[3] = {h.n[0] * h.n[0], h.n[1] * h.n[1], h.n[2] * h.n[2]}, a[3], b[3], cc[3];
            if (room) { sampB(h.n[0] > 0 ? 0 : 1, h.p, a); sampB(h.n[1] > 0 ? 2 : 3, h.p, b); sampB(h.n[2] < 0 ? 4 : 5, h.p, cc); float g[3]; for (int m = 0; m < 3; m++) g[m] = a[m] * n2[0] + b[m] * n2[1] + cc[m] * n2[2]; float x = g[0] * dg, l = (g[1] + g[2]) * lamps; E[0] = x + l; E[1] = x * .94f + l * .9f; E[2] = x * .86f + l * .77f; }
            else { sampA(4, -h.p[2], h.p[1], a); sampA(h.n[1] > 0 ? 0 : 1, -h.p[2], h.p[1], b); sampA(h.n[2] < 0 ? 2 : 3, -h.p[2], h.p[1], cc); static const float wt[3] = {1, .94f, .86f}; for (int m = 0; m < 3; m++) E[m] = (a[m] * n2[0] + b[m] * n2[1] + cc[m] * n2[2]) * wt[m] * dg; } }
          for (int m = 0; m < 3; m++) L[m] = alb[m] * E[m] + em * (m == 2 ? .75f : m == 1 ? .9f : 1); if (h.back) { L[0] = 1; L[1] = 0; L[2] = 1; if (h.prim >= nr && (M[TM[src[h.prim - nr]]].flags & 1)) L[1] = 1; }
        }
        for (int m = 0; m < 3; m++) col[m] += tone(L[m]) * .25f; }
      for (int m = 0; m < 3; m++) { float x = col[m]; x = x <= 0.0031308f ? x * 12.92f : 1.055f * powf(x, 1 / 2.4f) - 0.055f; im[(py * W + px) * 3 + m] = (uint8_t)(x * 255 + .5f); } }
    char fn[512]; snprintf(fn, 512, "%s/view_%s%s.ppm", dir, cam[c].n, tag); FILE *fo = fopen(fn, "wb"); fprintf(fo, "P6 %d %d 255\n", W, HH); fwrite(im, 1, W * HH * 3, fo); fclose(fo);
  }
  (void)onlyV; return 0;
}
int main(int ac, char **av) {
  const char *dir = ac > 1 ? av[1] : "out"; int pre = 0; float Q = 4; for (int i = 2; i < ac; i++) { if (!strcmp(av[i], "--preview")) pre = 1; if (!strncmp(av[i], "--wash=", 7)) WASH = atof(av[i] + 7); if (!strncmp(av[i], "--q=", 4)) Q = atof(av[i] + 4); } double t0 = now(); setvbuf(stdout, 0, _IOLBF, 0);
  load(dir); for (int i = 2; i < ac; i++) if (!strcmp(av[i], "--view")) { view(dir, 1, 1, "", 0); view(dir, 0.03f, 1, "_night", 0); printf("pictures %.1fs\n", now() - t0); return 0; }
  makeCell(TP, nT, &DP, &DI, &nD); BV = makeBVH(DP, nD); weld();
  printf("scene %d triangles (%d in the cell), %d nodes, %d vertices -> %d points, open plane z %.2f, %.2fs\n", nT, nD, BV.nn, nV, nW, ZO, now() - t0);
  capC = 400000; C = malloc(sizeof(Cell) * capC); HM = (1 << 20) - 1; HT = malloc(4 << 20); memset(HT, 255, 4 << 20);
  // which surface cells matter: shoot from everywhere we will need light, then from what was hit
  Hit h; float d[3];
  for (int r = 0; r < AR; r++) for (int c = 20; c < AC; c++) for (int k = 0; k < 24; k++) { float p[3] = {11.6f + 46 * rnd(), -0.3f + (r + rnd()) / AR * HY, -wOf(c)}, z = 1 - 2 * rnd(), a = 2 * PI * rnd(), q = sqrtf(1 - z * z); d[0] = q * cosf(a); d[1] = z; d[2] = q * sinf(a); if (trace(&BV, DP, DI, p, d, 1e9f, 0, &h) && !h.back) touch(h.p, h.n); }
  for (int y = 0; y < BY; y++) for (int z = 0; z < BZ; z++) for (int x = 0; x < BX; x++) for (int k = 0; k < 12; k++) { float p[3] = {Bmin[0] + (x + rnd()) * (Bmax[0] - Bmin[0]) / BX, Bmin[1] + (y + rnd()) * (Bmax[1] - Bmin[1]) / BY, -(Bmin[2] + (z + rnd()) * (Bmax[2] - Bmin[2]) / BZ)}, zz = 1 - 2 * rnd(), a = 2 * PI * rnd(), q = sqrtf(1 - zz * zz); d[0] = q * cosf(a); d[1] = zz; d[2] = q * sinf(a); if (trace(&BV, DP, DI, p, d, 1e9f, 0, &h) && !h.back) touch(h.p, h.n); }
  for (int w = 0; w < nW; w++) for (int k = 0; k < 6; k++) { float t[3], b[3], p[3]; onb(WNn[w], t, b); cosdir(WNn[w], t, b, rnd(), rnd(), d); for (int m = 0; m < 3; m++) p[m] = WPp[w][m] + WNn[w][m] * 0.004f; if (trace(&BV, DP, DI, p, d, 1e9f, 0, &h) && !h.back) touch(h.p, h.n); }
  for (int pass = 0; pass < 2; pass++) { int n = nC; for (int i = 0; i < n; i++) for (int k = 0; k < 8; k++) { float *q = C[i].pt + (int)(rnd() * C[i].np) * 6, t[3], b[3], p[3]; onb(q + 3, t, b); cosdir(q + 3, t, b, rnd(), rnd(), d); for (int m = 0; m < 3; m++) p[m] = q[m] + q[3 + m] * 0.004f; if (trace(&BV, DP, DI, p, d, 1e9f, 0, &h) && !h.back) touch(h.p, h.n); } }
  printf("surface cells %d, %.1fs, %.2f M rays\n", nC, now() - t0, nrays * 1e-6);
  solve(pre ? 6 : 10, pre ? 40 : (int)(80 * sqrtf(Q)), pre ? 6 : 12); printf("solved %.1fs, %.1f M rays (%.2f M/s)\n", now() - t0, nrays * 1e-6, nrays * 1e-6 / (now() - t0));
  bakeA(pre ? 24 : 96, pre ? 24 : (int)(32 * sqrtf(Q)), pre ? 6 : 8); closeDark(); finishA(pre ? 3 : 2); restColumns(); printf("volume A %.1fs\n", now() - t0);
  bakeB(pre ? 8 : 32, pre ? 48 : (int)(64 * sqrtf(Q)), pre ? 4 : 6, pre ? 6 : 8); finishB(); printf("volume B %.1fs (%d open cells of %d)\n", now() - t0, nbB, BX * BY * BZ);
  bakeR(pre ? 4 : 16, pre ? 24 : (int)(40 * Q), pre ? 8 : 10, pre ? 8 : 10); printf("rest-area patch %.1fs\n", now() - t0); dump(dir, "R.f32", GR, sizeof GR); dump(dir, "Rb.f32", GRb, sizeof GRb);
  bakeV(pre ? 8 : 24, pre ? 20 : (int)(40 * Q), pre ? 10 : 12, pre ? 8 : 10); finishV(2); printf("vertices %.1fs (%d hidden), %.1f M rays (%.2f M/s)\n", now() - t0, dbgHidden, nrays * 1e-6, nrays * 1e-6 / (now() - t0));
  dump(dir, "A.f32", GA, sizeof GA); dump(dir, "B.f32", GB, sizeof GB); dump(dir, "V.f32", VE, 4ull * NG * nV); dump(dir, "okA.u8", okA, sizeof okA); dump(dir, "okB.u8", okB, sizeof okB); { float *w4 = malloc(4 * nV); for (int i = 0; i < nV; i++) w4[i] = WK0[WI[i]]; dump(dir, "Vk.f32", w4, 4 * nV); }
  printf("done in %.1fs\n", now() - t0); return 0;
}
