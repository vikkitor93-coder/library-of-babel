// people forge, part 1: vectors, distance fields, meshing, mesh reduction, ray casting, preview pictures
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
typedef struct { float x, y, z; } V;
static inline V v3(float x, float y, float z) { V a = { x, y, z }; return a; }
static inline V add(V a, V b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
static inline V mad(V a, V b, float s) { return v3(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-12f ? mul(a, 1 / l) : v3(0, 1, 0); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float smin(float a, float b, float k) { float h = fmaxf(k - fabsf(a - b), 0) / k; return fminf(a, b) - h * h * k * 0.25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
// ---------- shapes ----------
static inline float ell(V p, V c, V r) { p = sub(p, c); float k0 = len(v3(p.x / r.x, p.y / r.y, p.z / r.z)), k1 = len(v3(p.x / (r.x * r.x), p.y / (r.y * r.y), p.z / (r.z * r.z))); return k1 > 1e-9f ? k0 * (k0 - 1) / k1 : -fminf(r.x, fminf(r.y, r.z)); }
static inline float cap(V p, V a, V b, float ra, float rb) { V pa = sub(p, a), ba = sub(b, a); float h = clampf(dot(pa, ba) / dot(ba, ba), 0, 1); return len(sub(pa, mul(ba, h))) - mixf(ra, rb, h); }
static inline float ball(V p, V c, float r) { return len(sub(p, c)) - r; }
// value noise
static inline float hsh(int x, int y, int z) { uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + (uint32_t)z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffffff) / 16777215.0f; }
static float noise(V p) { int i = floorf(p.x), j = floorf(p.y), k = floorf(p.z); float a = p.x - i, b = p.y - j, c = p.z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
#define N_(di, dj, dk) hsh(i + di, j + dj, k + dk)
  return mixf(mixf(mixf(N_(0,0,0), N_(1,0,0), a), mixf(N_(0,1,0), N_(1,1,0), a), b), mixf(mixf(N_(0,0,1), N_(1,0,1), a), mixf(N_(0,1,1), N_(1,1,1), a), b), c) * 2 - 1; }
// a limb or trunk given by its cross-sections: rows of { y, half width, half depth, centre x, centre z }, y falling
typedef struct { float y, rx, rz, cx, cz; } Row;
static inline Row rowAt(const Row *t, int n, float y) {
  if (y >= t[0].y) return t[0]; if (y <= t[n - 1].y) return t[n - 1]; int i = 0; while (i < n - 2 && y < t[i + 1].y) i++;
  float h = t[i].y - t[i + 1].y, u = (t[i].y - y) / h; Row o; o.y = y; const float *a = &t[i > 0 ? i - 1 : i].y, *b = &t[i].y, *c = &t[i + 1].y, *d = &t[i < n - 2 ? i + 2 : i + 1].y; float *q = &o.y;
  for (int k = 1; k < 5; k++) { float hm = i > 0 ? a[0] - c[0] : h, hp = i < n - 2 ? b[0] - d[0] : h, m0 = (c[k] - a[k]) / hm * h, m1 = (d[k] - b[k]) / hp * h, u2 = u * u, u3 = u2 * u; if (i == 0) m0 = c[k] - b[k]; if (i == n - 2) m1 = c[k] - b[k];
    q[k] = (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * c[k] + (u3 - u2) * m1; }
  return o;
}
static float limb(V p, const Row *t, int n) {
  Row r = rowAt(t, n, p.y); float x = p.x - r.cx, z = p.z - r.cz, k0 = sqrtf(x * x / (r.rx * r.rx) + z * z / (r.rz * r.rz)), k1 = sqrtf(x * x / (r.rx * r.rx * r.rx * r.rx) + z * z / (r.rz * r.rz * r.rz * r.rz));
  float d = k1 > 1e-6f ? k0 * (k0 - 1) / k1 : -fminf(r.rx, r.rz), over = fmaxf(p.y - t[0].y, t[n - 1].y - p.y);
  if (over > 0) { float e = fminf(r.rx, r.rz) * 0.8f; return ell(v3(x, over, z), v3(0, 0, 0), v3(r.rx, e, r.rz)); } return d;   // rounded ends
}
typedef float (*SDF)(V);
static V grad(SDF f, V p, float e) { return v3(f(v3(p.x + e, p.y, p.z)) - f(v3(p.x - e, p.y, p.z)), f(v3(p.x, p.y + e, p.z)) - f(v3(p.x, p.y - e, p.z)), f(v3(p.x, p.y, p.z + e)) - f(v3(p.x, p.y, p.z - e))); }
// ---------- meshes ----------
typedef struct { int nv, nt; V *p, *n; int *t; float *ao; V *col; uint8_t *bi, *bw; float *uv; } Mesh;
static Mesh meshNew(int nv, int nt) { Mesh m = { 0 }; m.nv = nv; m.nt = nt; m.p = calloc(nv + 1, sizeof(V)); m.n = calloc(nv + 1, sizeof(V)); m.t = calloc(nt * 3 + 3, sizeof(int)); return m; }
static void meshFree(Mesh *m) { free(m->p); free(m->n); free(m->t); free(m->ao); free(m->col); free(m->bi); free(m->bw); free(m->uv); memset(m, 0, sizeof *m); }
static void normals(Mesh *m) { for (int i = 0; i < m->nv; i++) m->n[i] = v3(0, 0, 0); for (int i = 0; i < m->nt; i++) { int *t = m->t + i * 3; V n = cross(sub(m->p[t[1]], m->p[t[0]]), sub(m->p[t[2]], m->p[t[0]])); for (int k = 0; k < 3; k++) m->n[t[k]] = add(m->n[t[k]], n); } for (int i = 0; i < m->nv; i++) m->n[i] = norm(m->n[i]); }
// surface of a distance field (surface nets), moved onto the exact surface
static Mesh net(SDF f, V lo, V hi, float h) {
  int nx = (hi.x - lo.x) / h + 2, ny = (hi.y - lo.y) / h + 2, nz = (hi.z - lo.z) / h + 2; size_t N = (size_t)nx * ny * nz; float *g = malloc(N * sizeof(float));
#define G_(i, j, k) g[((size_t)(k) * ny + (j)) * nx + (i)]
  const int B = 4; float bd = B * h * 0.87f;
  for (int k = 0; k < nz; k += B) for (int j = 0; j < ny; j += B) for (int i = 0; i < nx; i += B) {
    float c = f(v3(lo.x + (i + 1.5f) * h, lo.y + (j + 1.5f) * h, lo.z + (k + 1.5f) * h)); int skip = fabsf(c) > bd * 2.2f;
    for (int kk = k; kk < k + B && kk < nz; kk++) for (int jj = j; jj < j + B && jj < ny; jj++) for (int ii = i; ii < i + B && ii < nx; ii++) G_(ii, jj, kk) = skip ? c : f(v3(lo.x + ii * h, lo.y + jj * h, lo.z + kk * h));
  }
  int *id = malloc(N * sizeof(int)); memset(id, -1, N * sizeof(int)); int cv = 0, ct = 0, capv = 1 << 16, capt = 1 << 17; Mesh m = meshNew(capv, capt);
  for (int k = 0; k < nz - 1; k++) for (int j = 0; j < ny - 1; j++) for (int i = 0; i < nx - 1; i++) {
    float c[8]; int s = 0; for (int q = 0; q < 8; q++) { c[q] = G_(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)); if (c[q] < 0) s |= 1 << q; } if (s == 0 || s == 255) continue;
    V a = v3(0, 0, 0); int n = 0; static const int E[12][2] = { { 0, 1 }, { 2, 3 }, { 4, 5 }, { 6, 7 }, { 0, 2 }, { 1, 3 }, { 4, 6 }, { 5, 7 }, { 0, 4 }, { 1, 5 }, { 2, 6 }, { 3, 7 } };
    for (int e = 0; e < 12; e++) { int u = E[e][0], w = E[e][1]; if ((c[u] < 0) == (c[w] < 0)) continue; float t = c[u] / (c[u] - c[w]); a = add(a, v3((u & 1) + ((w & 1) - (u & 1)) * t, ((u >> 1) & 1) + (((w >> 1) & 1) - ((u >> 1) & 1)) * t, (u >> 2) + ((w >> 2) - (u >> 2)) * t)); n++; }
    if (cv >= capv) { capv *= 2; m.p = realloc(m.p, (capv + 1) * sizeof(V)); } m.p[cv] = v3(lo.x + (i + a.x / n) * h, lo.y + (j + a.y / n) * h, lo.z + (k + a.z / n) * h); id[((size_t)k * ny + j) * nx + i] = cv++;
  }
#define I_(i, j, k) id[((size_t)(k) * ny + (j)) * nx + (i)]
#define QUAD_(a, b, c, d, fl) { int q0 = a, q1 = b, q2 = c, q3 = d; if (q0 >= 0 && q1 >= 0 && q2 >= 0 && q3 >= 0) { if (ct + 2 > capt) { capt *= 2; m.t = realloc(m.t, (capt * 3 + 3) * sizeof(int)); } int *t = m.t + ct * 3; if (fl) { t[0] = q0; t[1] = q1; t[2] = q2; t[3] = q0; t[4] = q2; t[5] = q3; } else { t[0] = q0; t[1] = q2; t[2] = q1; t[3] = q0; t[4] = q3; t[5] = q2; } ct += 2; } }
  for (int k = 1; k < nz - 1; k++) for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) { float c = G_(i, j, k); int s = c < 0;
    if ((G_(i + 1, j, k) < 0) != s) QUAD_(I_(i, j - 1, k - 1), I_(i, j, k - 1), I_(i, j, k), I_(i, j - 1, k), s)
    if ((G_(i, j + 1, k) < 0) != s) QUAD_(I_(i - 1, j, k - 1), I_(i - 1, j, k), I_(i, j, k), I_(i, j, k - 1), s)
    if ((G_(i, j, k + 1) < 0) != s) QUAD_(I_(i - 1, j - 1, k), I_(i, j - 1, k), I_(i, j, k), I_(i - 1, j, k), s) }
  m.nv = cv; m.nt = ct; free(g); free(id); m.n = realloc(m.n, (cv + 1) * sizeof(V));
  for (int i = 0; i < cv; i++) for (int it = 0; it < 3; it++) { V q = m.p[i], d = grad(f, q, h * 0.25f); float l = len(d) / (h * 0.5f); if (l < 0.05f) break; float s = clampf(f(q) / l, -h, h); m.p[i] = mad(q, norm(d), -s); }
  normals(&m); return m;
}
// drop triangles for which keep() is 0, then unused points
static void trim(Mesh *m, int (*keep)(V)) { int n = 0; for (int i = 0; i < m->nt; i++) { int *t = m->t + i * 3; V c = mul(add(add(m->p[t[0]], m->p[t[1]]), m->p[t[2]]), 1 / 3.f); if (keep(c)) { memmove(m->t + n * 3, t, 12); n++; } } m->nt = n;
  int *r = malloc(m->nv * sizeof(int)); memset(r, -1, m->nv * sizeof(int)); int c = 0; for (int i = 0; i < n * 3; i++) { int v = m->t[i]; if (r[v] < 0) r[v] = c++; m->t[i] = r[v]; } V *p = calloc(c + 1, sizeof(V)), *q = calloc(c + 1, sizeof(V)); for (int i = 0; i < m->nv; i++) if (r[i] >= 0) { p[r[i]] = m->p[i]; q[r[i]] = m->n[i]; } free(m->p); free(m->n); m->p = p; m->n = q; m->nv = c; free(r); }
// keep only connected pieces with more than minT triangles (floating crumbs go)
static void bigParts(Mesh *m, int minT) { int *u = malloc(m->nv * sizeof(int)), *c = calloc(m->nv, sizeof(int)); for (int i = 0; i < m->nv; i++) u[i] = i;
#define FIND_(a) ({ int q_ = a; while (u[q_] != q_) { u[q_] = u[u[q_]]; q_ = u[q_]; } q_; })
  for (int i = 0; i < m->nt; i++) { int a = FIND_(m->t[i * 3]); for (int k = 1; k < 3; k++) { int b = FIND_(m->t[i * 3 + k]); if (a != b) u[b] = a; } } for (int i = 0; i < m->nt; i++) c[FIND_(m->t[i * 3])]++;
  int n = 0; for (int i = 0; i < m->nt; i++) if (c[FIND_(m->t[i * 3])] >= minT) { memmove(m->t + n * 3, m->t + i * 3, 12); n++; } m->nt = n; free(u); free(c); }
// ---------- mesh reduction (quadric error, optional importance per place) ----------
typedef struct { double a[10]; } Qd;
static void qAdd(Qd *q, double a, double b, double c, double d, double w) { double *o = q->a; o[0] += w * a * a; o[1] += w * a * b; o[2] += w * a * c; o[3] += w * a * d; o[4] += w * b * b; o[5] += w * b * c; o[6] += w * b * d; o[7] += w * c * c; o[8] += w * c * d; o[9] += w * d * d; }
static double qErr(const Qd *q, V p) { const double *o = q->a; double x = p.x, y = p.y, z = p.z; return o[0] * x * x + 2 * o[1] * x * y + 2 * o[2] * x * z + 2 * o[3] * x + o[4] * y * y + 2 * o[5] * y * z + 2 * o[6] * y + o[7] * z * z + 2 * o[8] * z + o[9]; }
typedef struct { float c; int u, v, su, sv; V p; } HE; typedef struct { int *d; int n, cap; } IA;
static void iaPush(IA *a, int v) { if (a->n >= a->cap) { a->cap = a->cap ? a->cap * 2 : 8; a->d = realloc(a->d, a->cap * sizeof(int)); } a->d[a->n++] = v; }
static HE *hp_; static int hn_, hc_;
static void hPush(HE e) { if (hn_ >= hc_) { hc_ = hc_ ? hc_ * 2 : 1 << 16; hp_ = realloc(hp_, hc_ * sizeof(HE)); } int i = hn_++; while (i > 0) { int q = (i - 1) / 2; if (hp_[q].c <= e.c) break; hp_[i] = hp_[q]; i = q; } hp_[i] = e; }
static HE hPop(void) { HE r = hp_[0], e = hp_[--hn_]; int i = 0; for (;;) { int c = i * 2 + 1; if (c >= hn_) break; if (c + 1 < hn_ && hp_[c + 1].c < hp_[c].c) c++; if (hp_[c].c >= e.c) break; hp_[i] = hp_[c]; i = c; } hp_[i] = e; return r; }
static int STAY = 0;   // 1: a point only ever moves onto another one, so what is left are points of the finer shape
static void reduce(Mesh *m, int target, float (*imp)(V), float reg) {
  int nv = m->nv, nt = m->nt; Qd *Q = calloc(nv, sizeof(Qd)); IA *T = calloc(nv, sizeof(IA)); int *st = calloc(nv, sizeof(int)); uint8_t *dead = calloc(nt, 1), *gone = calloc(nv, 1); float *W = malloc(nv * sizeof(float));
  for (int i = 0; i < nv; i++) W[i] = imp ? imp(m->p[i]) : 1;
  for (int i = 0; i < nt; i++) { int *t = m->t + i * 3; V n = cross(sub(m->p[t[1]], m->p[t[0]]), sub(m->p[t[2]], m->p[t[0]])); double A = len(n) * 0.5; n = norm(n); double w = A * (W[t[0]] + W[t[1]] + W[t[2]]) / 3; for (int k = 0; k < 3; k++) { qAdd(&Q[t[k]], n.x, n.y, n.z, -dot(n, m->p[t[k]]), w); iaPush(&T[t[k]], i); } }
  // borders keep their line
  for (int i = 0; i < nt; i++) { int *t = m->t + i * 3; V fn = norm(cross(sub(m->p[t[1]], m->p[t[0]]), sub(m->p[t[2]], m->p[t[0]]))); for (int k = 0; k < 3; k++) { int a = t[k], b = t[(k + 1) % 3], sh = 0; for (int q = 0; q < T[a].n; q++) { int *s = m->t + T[a].d[q] * 3; if (s[0] == b || s[1] == b || s[2] == b) sh++; }
      if (sh == 1) { V e = sub(m->p[b], m->p[a]), n = norm(cross(e, fn)); double w = dot(e, e) * 3 * W[a]; qAdd(&Q[a], n.x, n.y, n.z, -dot(n, m->p[a]), w); qAdd(&Q[b], n.x, n.y, n.z, -dot(n, m->p[a]), w); } } }
  hn_ = 0;
#define EDGE_(uu, vv) { int u_ = uu, v_ = vv; Qd q = Q[u_]; for (int z_ = 0; z_ < 10; z_++) q.a[z_] += Q[v_].a[z_]; V pa = m->p[u_], pb = m->p[v_], best = mul(add(pa, pb), 0.5f); double *o = q.a, c = qErr(&q, best); \
    double det = o[0] * (o[4] * o[7] - o[5] * o[5]) - o[1] * (o[1] * o[7] - o[5] * o[2]) + o[2] * (o[1] * o[5] - o[4] * o[2]), sc = o[0] + o[4] + o[7]; \
    if (fabs(det) > 1e-6 * sc * sc * sc) { V o1 = v3((-o[3] * (o[4] * o[7] - o[5] * o[5]) + o[1] * (o[6] * o[7] - o[5] * o[8]) - o[2] * (o[6] * o[5] - o[4] * o[8])) / det, (-o[0] * (o[6] * o[7] - o[8] * o[5]) + o[3] * (o[1] * o[7] - o[5] * o[2]) - o[2] * (o[1] * o[8] - o[6] * o[2])) / det, (-o[0] * (o[4] * o[8] - o[5] * o[6]) + o[1] * (o[1] * o[8] - o[6] * o[2]) - o[3] * (o[1] * o[5] - o[4] * o[2])) / det); \
      if (len(sub(o1, best)) < 1.2f * len(sub(pa, pb))) { double e_ = qErr(&q, o1); if (e_ < c) { c = e_; best = o1; } } } \
    double ca = qErr(&q, pa), cb = qErr(&q, pb); if (STAY || ca < c) { c = ca; best = pa; } if (cb < c) { c = cb; best = pb; } V d_ = sub(pa, pb); double l2 = dot(d_, d_); HE h_ = { (float)((c < 0 ? 0 : c) + reg * l2 * l2 * 0.5 * (W[u_] + W[v_])), u_, v_, st[u_], st[v_], best }; hPush(h_); }
  for (int i = 0; i < nt; i++) for (int k = 0; k < 3; k++) { int a = m->t[i * 3 + k], b = m->t[i * 3 + (k + 1) % 3]; if (a < b) EDGE_(a, b) else { int sh = 0; for (int q = 0; q < T[a].n; q++) { int *s = m->t + T[a].d[q] * 3; for (int z = 0; z < 3; z++) if (s[z] == b && s[(z + 1) % 3] == a) sh = 1; } if (!sh) EDGE_(b, a) } }
  int live = nt; static int mark_[1 << 22]; memset(mark_, 0, nv * sizeof(int)); int mk = 0;
  while (live > target && hn_ > 0) {
    HE e = hPop(); int u = e.u, v = e.v; if (gone[u] || gone[v] || st[u] != e.su || st[v] != e.sv) continue;
    // common neighbours must be exactly the edge's own triangles
    mk++; int com = 0, sh = 0; for (int q = 0; q < T[u].n; q++) { int i = T[u].d[q]; if (dead[i]) continue; for (int k = 0; k < 3; k++) mark_[m->t[i * 3 + k]] = mk; }
    int mk1 = ++mk; for (int q = 0; q < T[v].n; q++) { int i = T[v].d[q]; if (dead[i]) continue; int hasU = 0; for (int k = 0; k < 3; k++) { int w = m->t[i * 3 + k]; if (w == u) hasU = 1; if (w != u && w != v && mark_[w] == mk1 - 1) { com++; mark_[w] = mk1; } } sh += hasU; } if (com != sh) continue;
    int bad = 0; for (int s = 0; s < 2 && !bad; s++) { int a = s ? v : u, b = s ? u : v; for (int q = 0; q < T[a].n; q++) { int i = T[a].d[q]; if (dead[i]) continue; int *t = m->t + i * 3; if (t[0] == b || t[1] == b || t[2] == b) continue; V p[3]; for (int k = 0; k < 3; k++) p[k] = m->p[t[k]]; V n0 = cross(sub(p[1], p[0]), sub(p[2], p[0])); for (int k = 0; k < 3; k++) if (t[k] == a) p[k] = e.p; V n1 = cross(sub(p[1], p[0]), sub(p[2], p[0])); float l1 = len(n1); if (dot(n0, n1) < 0.35f * len(n0) * l1 || l1 < 1e-10f) { bad = 1; break; }
          float lm = fmaxf(dot(sub(p[1], p[0]), sub(p[1], p[0])), fmaxf(dot(sub(p[2], p[1]), sub(p[2], p[1])), dot(sub(p[0], p[2]), sub(p[0], p[2])))); if (l1 / lm < 0.03f) { bad = 1; break; } } }
    if (bad) continue;
    m->p[u] = e.p; for (int z = 0; z < 10; z++) Q[u].a[z] += Q[v].a[z]; W[u] = fmaxf(W[u], W[v]); gone[v] = 1; st[u]++; IA nl = { 0 };
    for (int q = 0; q < T[u].n; q++) { int i = T[u].d[q], *t = m->t + i * 3; if (dead[i]) continue; if (t[0] == v || t[1] == v || t[2] == v) { dead[i] = 1; live--; } else iaPush(&nl, i); }
    for (int q = 0; q < T[v].n; q++) { int i = T[v].d[q], *t = m->t + i * 3; if (dead[i]) continue; for (int k = 0; k < 3; k++) if (t[k] == v) t[k] = u; iaPush(&nl, i); } free(T[u].d); T[u] = nl;
    mk++; for (int q = 0; q < nl.n; q++) for (int k = 0; k < 3; k++) { int w = m->t[nl.d[q] * 3 + k]; if (w != u && mark_[w] != mk) { mark_[w] = mk; EDGE_(u, w) } }
  }
  int n = 0; for (int i = 0; i < nt; i++) if (!dead[i]) { memmove(m->t + n * 3, m->t + i * 3, 12); n++; } m->nt = n;
  int *r = malloc(nv * sizeof(int)); memset(r, -1, nv * sizeof(int)); int c = 0; for (int i = 0; i < n * 3; i++) { int w = m->t[i]; if (r[w] < 0) r[w] = c++; m->t[i] = r[w]; } V *p = calloc(c + 1, sizeof(V)); for (int i = 0; i < nv; i++) if (r[i] >= 0) p[r[i]] = m->p[i]; free(m->p); m->p = p; m->nv = c; m->n = realloc(m->n, (c + 1) * sizeof(V)); normals(m);
  for (int i = 0; i < nv; i++) free(T[i].d); free(T); free(Q); free(st); free(dead); free(gone); free(W); free(r);
}
// normals of a reduced mesh taken from the fine one: the average of the fine surface around each point (radius = part of the local edge length)
static void fineNormals(Mesh *m, const Mesh *f, float part) {
  float *L = calloc(m->nv, sizeof(float)); int *c = calloc(m->nv, sizeof(int)); for (int i = 0; i < m->nt * 3; i++) { int a = m->t[i], b = m->t[i - i % 3 + (i + 1) % 3]; float l = len(sub(m->p[a], m->p[b])); L[a] += l; L[b] += l; c[a]++; c[b]++; }
  float cs = 0.012f; enum { HS = 1 << 18 }; int *head = malloc(HS * sizeof(int)), *next = malloc(f->nv * sizeof(int)); memset(head, -1, HS * sizeof(int));
#define HK_(i, j, k) (((uint32_t)(i) * 73856093u ^ (uint32_t)(j) * 19349663u ^ (uint32_t)(k) * 83492791u) & (HS - 1))
  for (int i = 0; i < f->nv; i++) { uint32_t h = HK_((int)floorf(f->p[i].x / cs), (int)floorf(f->p[i].y / cs), (int)floorf(f->p[i].z / cs)); next[i] = head[h]; head[h] = i; }
  for (int i = 0; i < m->nv; i++) { float r = clampf(part * L[i] / (c[i] + 1e-6f), 0.0015f, 0.02f); V n = v3(0, 0, 0), g = m->n[i], q = m->p[i]; for (int tr = 0; tr < 3; tr++, r *= 1.8f) { int s = ceilf(r * 1.5f / cs); int i0 = floorf(q.x / cs), j0 = floorf(q.y / cs), k0 = floorf(q.z / cs); float w = 0; n = v3(0, 0, 0);
      for (int a = -s; a <= s; a++) for (int b = -s; b <= s; b++) for (int d = -s; d <= s; d++) for (int e = head[HK_(i0 + a, j0 + b, k0 + d)]; e >= 0; e = next[e]) { V df = sub(f->p[e], q); float d2 = dot(df, df); if (d2 > r * r * 2.25f || dot(f->n[e], g) < 0.1f) continue; float ww = expf(-d2 / (r * r)); n = add(n, mul(f->n[e], ww)); w += ww; } if (w > 0.5f) break; }
    if (len(n) > 1e-6f) m->n[i] = norm(add(norm(n), mul(g, 0.15f))); }
  free(L); free(c); free(head); free(next);
}
// ---------- ray casting (for soft shading) ----------
typedef struct { V lo, hi; int l, r; } BN; typedef struct { BN *b; int nb; int *ix; V *tv; int nt; } BVH;
static V *cent_; static int ax_; static int cmpC(const void *a, const void *b) { float x = (&cent_[*(int *)a].x)[ax_], y = (&cent_[*(int *)b].x)[ax_]; return x < y ? -1 : x > y; }
static int bvhB(BVH *h, int a, int b) { int id = h->nb++; V lo = v3(1e9, 1e9, 1e9), hi = v3(-1e9, -1e9, -1e9); for (int i = a; i < b; i++) for (int k = 0; k < 3; k++) { V p = h->tv[h->ix[i] * 3 + k]; lo = v3(fminf(lo.x, p.x), fminf(lo.y, p.y), fminf(lo.z, p.z)); hi = v3(fmaxf(hi.x, p.x), fmaxf(hi.y, p.y), fmaxf(hi.z, p.z)); }
  h->b[id].lo = lo; h->b[id].hi = hi; if (b - a <= 4) { h->b[id].l = -(a + 1); h->b[id].r = b; return id; } V e = sub(hi, lo); ax_ = e.x > e.y ? (e.x > e.z ? 0 : 2) : (e.y > e.z ? 1 : 2); qsort(h->ix + a, b - a, sizeof(int), cmpC); int m = (a + b) / 2, l = bvhB(h, a, m), r = bvhB(h, m, b); h->b[id].l = l; h->b[id].r = r; return id; }
static BVH bvhMake(Mesh **ms, int n) { BVH h = { 0 }; for (int i = 0; i < n; i++) h.nt += ms[i]->nt; h.tv = malloc(h.nt * 3 * sizeof(V)); h.ix = malloc(h.nt * sizeof(int)); h.b = malloc(h.nt * 2 * sizeof(BN) + 64); cent_ = malloc(h.nt * sizeof(V)); int o = 0; for (int i = 0; i < n; i++) for (int t = 0; t < ms[i]->nt; t++, o++) { V c = v3(0, 0, 0); for (int k = 0; k < 3; k++) { V p = ms[i]->p[ms[i]->t[t * 3 + k]]; h.tv[o * 3 + k] = p; c = add(c, p); } cent_[o] = c; h.ix[o] = o; } bvhB(&h, 0, h.nt); free(cent_); return h; }
static void bvhFree(BVH *h) { free(h->b); free(h->ix); free(h->tv); }
static float cast(const BVH *h, V o, V d, float tmax) { int st[64], n = 0; st[n++] = 0; V iv = v3(1 / d.x, 1 / d.y, 1 / d.z); float best = tmax; while (n) { const BN *b = &h->b[st[--n]]; float a0 = (b->lo.x - o.x) * iv.x, a1 = (b->hi.x - o.x) * iv.x, b0 = (b->lo.y - o.y) * iv.y, b1 = (b->hi.y - o.y) * iv.y, c0 = (b->lo.z - o.z) * iv.z, c1 = (b->hi.z - o.z) * iv.z; float t0 = fmaxf(fmaxf(fminf(a0, a1), fminf(b0, b1)), fminf(c0, c1)), t1 = fminf(fminf(fmaxf(a0, a1), fmaxf(b0, b1)), fmaxf(c0, c1)); if (t1 < fmaxf(t0, 0) || t0 > best) continue;
    if (b->l < 0) { for (int i = -b->l - 1; i < b->r; i++) { V *q = h->tv + h->ix[i] * 3, e1 = sub(q[1], q[0]), e2 = sub(q[2], q[0]), p = cross(d, e2); float dt = dot(e1, p); if (fabsf(dt) < 1e-12f) continue; float id = 1 / dt; V s = sub(o, q[0]); float u = dot(s, p) * id; if (u < 0 || u > 1) continue; V qq = cross(s, e1); float v = dot(d, qq) * id; if (v < 0 || u + v > 1) continue; float t = dot(e2, qq) * id; if (t > 1e-5f && t < best) best = t; } } else { st[n++] = b->l; st[n++] = b->r; } } return best; }
// openness 0..1: rays over the half sphere, hits count less the further they are
static float openAt(const BVH *h, V p, V n, float reach, float off) { V t = norm(fabsf(n.y) < 0.9f ? cross(n, v3(0, 1, 0)) : cross(n, v3(1, 0, 0))), b = cross(n, t); float s = 0; const int N = 72; for (int i = 0; i < N; i++) { float u = (i + 0.5f) / N, a = i * 2.3999632f, r = sqrtf(u), z = sqrtf(1 - u); V d = add(add(mul(t, r * cosf(a)), mul(b, r * sinf(a))), mul(n, z)); float q = cast(h, mad(p, n, off), d, reach); s += q >= reach ? 1 : powf(q / reach, 0.6f); } return s / N; }
// ---------- preview pictures ----------
typedef struct { int w, h; float *z; V *c; } Img;
static Img imgNew(int w, int h) { Img i = { w, h, malloc(w * h * 4), calloc(w * h, sizeof(V)) }; for (int k = 0; k < w * h; k++) { i.z[k] = -1e9; i.c[k] = v3(0.16f, 0.17f, 0.19f); } return i; }
// orthographic view: turned by yaw / pitch about c, s = pixels per metre, at (ox, oy)
static void draw(Img *im, const Mesh *m, V c, float yaw, float pitch, float s, float ox, float oy, V base, int flat) {
  float cy = cosf(yaw), sy = sinf(yaw), cp = cosf(pitch), sp = sinf(pitch); V *q = malloc(m->nv * sizeof(V)), *n = malloc(m->nv * sizeof(V));
  for (int k = 0; k < 2; k++) for (int i = 0; i < m->nv; i++) { V p = k ? m->n[i] : sub(m->p[i], c), r = v3(-(p.x * cy - p.z * sy), p.y, -(p.x * sy + p.z * cy)); r = v3(r.x, r.y * cp - r.z * sp, r.y * sp + r.z * cp); if (k) n[i] = r; else q[i] = r; }
  V L1 = norm(v3(-0.45f, 0.75f, 0.55f)), L2 = norm(v3(0.8f, 0.1f, 0.4f));
  for (int i = 0; i < m->nt; i++) { int *t = m->t + i * 3; V a = q[t[0]], b = q[t[1]], d = q[t[2]]; float X[3] = { ox + a.x * s, ox + b.x * s, ox + d.x * s }, Y[3] = { oy - a.y * s, oy - b.y * s, oy - d.y * s }; float A = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (A >= 0) continue; V fn = norm(cross(sub(b, a), sub(d, a)));
    int x0 = fmaxf(0, floorf(fminf(X[0], fminf(X[1], X[2])))), x1 = fminf(im->w - 1, ceilf(fmaxf(X[0], fmaxf(X[1], X[2])))), y0 = fmaxf(0, floorf(fminf(Y[0], fminf(Y[1], Y[2])))), y1 = fminf(im->h - 1, ceilf(fmaxf(Y[0], fmaxf(Y[1], Y[2]))));
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { float px = x + 0.5f, py = y + 0.5f, w0 = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / A, w1 = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / A, w2 = 1 - w0 - w1; if (w0 < 0 || w1 < 0 || w2 < 0) continue; float z = a.z * w0 + b.z * w1 + d.z * w2; int k = y * im->w + x; if (z <= im->z[k]) continue; im->z[k] = z;
      V nn = flat ? fn : norm(add(add(mul(n[t[0]], w0), mul(n[t[1]], w1)), mul(n[t[2]], w2))); float ao = m->ao ? m->ao[t[0]] * w0 + m->ao[t[1]] * w1 + m->ao[t[2]] * w2 : 1; V col = base; if (m->col) { V cc = add(add(mul(m->col[t[0]], w0), mul(m->col[t[1]], w1)), mul(m->col[t[2]], w2)); col = v3(col.x * cc.x, col.y * cc.y, col.z * cc.z); }
      float e = (0.42f + 0.22f * nn.y) * ao + 0.62f * fmaxf(0, dot(nn, L1)) * (0.45f + 0.55f * ao) + 0.12f * fmaxf(0, dot(nn, L2)) * ao; im->c[k] = v3(col.x * col.x * e, col.y * col.y * e, col.z * col.z * e); } }
  free(q); free(n);
}
static void imgSave(Img *im, const char *fn, int ssx) { int W = im->w / ssx, H = im->h / ssx; FILE *f = fopen(fn, "wb"); fprintf(f, "P6\n%d %d\n255\n", W, H); for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { V s = v3(0, 0, 0); for (int j = 0; j < ssx; j++) for (int i = 0; i < ssx; i++) s = add(s, im->c[(y * ssx + j) * im->w + x * ssx + i]); s = mul(s, 1.0f / (ssx * ssx)); uint8_t b[3] = { (uint8_t)(clampf(sqrtf(s.x), 0, 1) * 255), (uint8_t)(clampf(sqrtf(s.y), 0, 1) * 255), (uint8_t)(clampf(sqrtf(s.z), 0, 1) * 255) }; fwrite(b, 1, 3, f); } fclose(f); free(im->z); free(im->c); }
