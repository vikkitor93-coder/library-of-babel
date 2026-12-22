// people forge, part 3: clothes. A loose shape around the body is cut open at hem, cuffs and neck, given a little more
// cloth than it needs, and dropped on the body: gravity, contact and buckling make the folds.
typedef struct { V lo; float h; int nx, ny, nz; float *g; } Grid;
static Grid gridOf(SDF f, V lo, V hi, float h) { Grid G = { lo, h, (hi.x - lo.x) / h + 2, (hi.y - lo.y) / h + 2, (hi.z - lo.z) / h + 2, 0 }; G.g = malloc((size_t)G.nx * G.ny * G.nz * 4); for (int k = 0; k < G.nz; k++) for (int j = 0; j < G.ny; j++) for (int i = 0; i < G.nx; i++) G.g[((size_t)k * G.ny + j) * G.nx + i] = f(v3(lo.x + i * h, lo.y + j * h, lo.z + k * h)); return G; }
static float gridAt(const Grid *G, V p, V *gr) {
  float x = clampf((p.x - G->lo.x) / G->h, 0, G->nx - 1.001f), y = clampf((p.y - G->lo.y) / G->h, 0, G->ny - 1.001f), z = clampf((p.z - G->lo.z) / G->h, 0, G->nz - 1.001f); int i = x, j = y, k = z; x -= i; y -= j; z -= k; const float *g = G->g + ((size_t)k * G->ny + j) * G->nx + i; int a = G->nx; size_t b = (size_t)G->nx * G->ny;
  float c00 = mixf(g[0], g[1], x), c10 = mixf(g[a], g[a + 1], x), c01 = mixf(g[b], g[b + 1], x), c11 = mixf(g[a + b], g[a + b + 1], x), c0 = mixf(c00, c10, y), c1 = mixf(c01, c11, y);
  gr->z = c1 - c0; gr->y = mixf(c10 - c00, c11 - c01, z); gr->x = mixf(mixf(g[1] - g[0], g[a + 1] - g[a], y), mixf(g[b + 1] - g[b], g[a + b + 1] - g[a + b], y), z); return mixf(c0, c1, z);
}
typedef struct { int a, b; float L, k; } Con;
static int cmpE(const void *a, const void *b) { const int *x = a, *y = b; return x[0] != y[0] ? x[0] - y[0] : x[1] - y[1]; }
// ex(p) / ey(p): how much longer the cloth is than the start shape, around and along (dir gives "along" at p)
typedef struct { float (*around)(V); float (*along)(V); V (*dir)(V); int (*pin)(V); float thick; float (*thickAt)(V); int steps; float bend; float (*belt)(V); int seed; V g; } Drape;
static void drape(Mesh *m, const Grid *body, const Drape *D) {
  int nv = m->nv, nt = m->nt; int (*E)[3] = malloc(nt * 3 * sizeof *E); for (int i = 0; i < nt; i++) for (int k = 0; k < 3; k++) { int a = m->t[i * 3 + k], b = m->t[i * 3 + (k + 1) % 3], o = m->t[i * 3 + (k + 2) % 3]; E[i * 3 + k][0] = a < b ? a : b; E[i * 3 + k][1] = a < b ? b : a; E[i * 3 + k][2] = o; }
  qsort(E, nt * 3, sizeof *E, cmpE); Con *C = malloc(nt * 6 * sizeof(Con)); int nc = 0;
  #define REST_(a, b) ({ V d_ = sub(m->p[b], m->p[a]), c_ = mul(add(m->p[a], m->p[b]), .5f), u_ = D->dir(c_); float al_ = dot(d_, u_), ac_ = sqrtf(fmaxf(0, dot(d_, d_) - al_ * al_)), ea_ = D->along(c_), er_ = D->around(c_); sqrtf(al_ * al_ * ea_ * ea_ + ac_ * ac_ * er_ * er_); })
  for (int i = 0; i < nt * 3;) { int j = i + 1; while (j < nt * 3 && E[j][0] == E[i][0] && E[j][1] == E[i][1]) j++; C[nc++] = (Con){ E[i][0], E[i][1], REST_(E[i][0], E[i][1]), 1 }; if (j - i == 2) C[nc++] = (Con){ E[i][2], E[i + 1][2], REST_(E[i][2], E[i + 1][2]), D->bend }; i = j; }
  // shuffle so errors do not run in one direction
  srand(D->seed + 7); for (int i = nc - 1; i > 0; i--) { int j = ((unsigned)rand() * 32768u + rand()) % (i + 1); Con t = C[i]; C[i] = C[j]; C[j] = t; }
  V *v = calloc(nv, sizeof(V)), *q = malloc(nv * sizeof(V)); uint8_t *pin = calloc(nv, 1); for (int i = 0; i < nv; i++) { pin[i] = D->pin && D->pin(m->p[i]); m->p[i] = add(m->p[i], mul(v3(hsh(i, D->seed, 1) - .5f, hsh(i, D->seed, 2) - .5f, hsh(i, D->seed, 3) - .5f), .0030f)); }
  const float dt = 1 / 900.f; for (int s = 0; s < D->steps; s++) {
    float damp = s < D->steps * 3 / 4 ? .9985f : .990f; V gv = D->g.x || D->g.y || D->g.z ? D->g : v3(0, -9.8f, 0); for (int i = 0; i < nv; i++) { q[i] = m->p[i]; if (pin[i]) { v[i] = v3(0, 0, 0); continue; } v[i] = mul(v[i], damp); v[i] = mad(v[i], gv, dt); float sp = len(v[i]); if (sp > 2.5f) v[i] = mul(v[i], 2.5f / sp); m->p[i] = mad(m->p[i], v[i], dt); }
    for (int c = 0; c < nc; c++) { Con *k = &C[c]; V d = sub(m->p[k->b], m->p[k->a]); float l = len(d); if (l < 1e-9f) continue; float wa = !pin[k->a], wb = !pin[k->b], w = wa + wb; if (w == 0) continue; float e = l - k->L; if (k->k < 1 && e > 0) continue; V z = mul(d, e / l / w * k->k); m->p[k->a] = mad(m->p[k->a], z, wa); m->p[k->b] = mad(m->p[k->b], z, -wb); }
    for (int i = 0; i < nv; i++) { if (pin[i]) continue; V g; float th = D->thickAt ? D->thickAt(m->p[i]) : D->thick, d = gridAt(body, m->p[i], &g) - th; if (d < 0) { V n = norm(g); m->p[i] = mad(m->p[i], n, -d); V mv = sub(m->p[i], q[i]); mv = mad(mv, n, -dot(mv, n)); m->p[i] = mad(m->p[i], mv, -.35f); } if (D->belt) { float b = D->belt(m->p[i]); if (b > 0 && d > .003f) m->p[i] = mad(m->p[i], norm(g), -(d - .003f) * b * .05f); } }
    for (int i = 0; i < nv; i++) if (!pin[i]) v[i] = mul(sub(m->p[i], q[i]), 1 / dt);
  }
  free(E); free(C); free(v); free(q); free(pin); normals(m);
}
static int *borderOf(const Mesh *m) { // next border point of every border point, -1 inside
  int *nx = malloc(m->nv * sizeof(int)); memset(nx, -1, m->nv * sizeof(int)); int (*E)[3] = malloc(m->nt * 3 * sizeof *E); for (int i = 0; i < m->nt * 3; i++) { int a = m->t[i], b = m->t[i - i % 3 + (i + 1) % 3]; E[i][0] = a < b ? a : b; E[i][1] = a < b ? b : a; E[i][2] = a < b; }
  qsort(E, m->nt * 3, sizeof *E, cmpE); for (int i = 0; i < m->nt * 3;) { int j = i + 1; while (j < m->nt * 3 && E[j][0] == E[i][0] && E[j][1] == E[i][1]) j++; if (j - i == 1) { if (E[i][2]) nx[E[i][0]] = E[i][1]; else nx[E[i][1]] = E[i][0]; } i = j; } free(E); return nx; }
static void smoothMesh(Mesh *m, int n, float k) {
  V *a = malloc(m->nv * sizeof(V)); float *c = malloc(m->nv * 4); int *nx = borderOf(m), *pv = malloc(m->nv * 4); memset(pv, -1, m->nv * 4); for (int i = 0; i < m->nv; i++) if (nx[i] >= 0) pv[nx[i]] = i;
  for (int it = 0; it < n; it++) { memset(a, 0, m->nv * sizeof(V)); memset(c, 0, m->nv * 4); for (int i = 0; i < m->nt * 3; i++) { int u = m->t[i], w = m->t[i - i % 3 + (i + 1) % 3]; a[u] = add(a[u], m->p[w]); a[w] = add(a[w], m->p[u]); c[u]++; c[w]++; }
    for (int i = 0; i < m->nv; i++) if (nx[i] >= 0 && pv[i] >= 0) { a[i] = add(m->p[nx[i]], m->p[pv[i]]); c[i] = 2; } for (int i = 0; i < m->nv; i++) if (c[i] > 0) m->p[i] = add(mul(m->p[i], 1 - k), mul(a[i], k / c[i])); }
  free(a); free(c); free(nx); free(pv); normals(m);
}
static void smoothBorder(Mesh *m, int n) { int *nx = borderOf(m), *pv = malloc(m->nv * 4); memset(pv, -1, m->nv * 4); for (int i = 0; i < m->nv; i++) if (nx[i] >= 0) pv[nx[i]] = i; V *a = malloc(m->nv * sizeof(V)); while (n--) { memcpy(a, m->p, m->nv * sizeof(V)); for (int i = 0; i < m->nv; i++) if (nx[i] >= 0 && pv[i] >= 0) m->p[i] = mad(mul(a[i], .5f), add(a[nx[i]], a[pv[i]]), .25f); } free(a); free(nx); free(pv); normals(m); }

// ---------- the start shapes ----------
typedef struct { const char *name; int fem; const Row *trunk; int nt; const Row *sleeve; int ns; float cuff; const Row *leg; int nl; float hem, legCut, top; } Cut;
static const Row SMK_M[] = { { .575, .078, .074, 0, .014 }, { .545, .098, .080, 0, .013 }, { .497, .148, .090, 0, .010 }, { .43, .186, .118, 0, .004 }, { .33, .190, .130, 0, 0 }, { .18, .192, .136, 0, 0 }, { .02, .200, .146, 0, .004 }, { -.15, .214, .160, 0, .006 }, { -.35, .232, .176, 0, .006 }, { -.52, .244, .188, 0, .006 }, { -.70, .254, .198, 0, .006 } };
static const Row SMK_F[] = { { .575, .070, .066, 0, .014 }, { .545, .088, .072, 0, .013 }, { .497, .133, .080, 0, .010 }, { .43, .166, .108, 0, .000 }, { .33, .168, .132, 0, -.008 }, { .18, .164, .126, 0, 0 }, { .05, .176, .132, 0, .004 }, { -.10, .202, .152, 0, .008 }, { -.32, .226, .174, 0, .008 }, { -.52, .242, .190, 0, .008 }, { -.74, .256, .204, 0, .008 } };
static const Row SHR_M[] = { { .575, .078, .074, 0, .014 }, { .545, .098, .080, 0, .013 }, { .497, .148, .090, 0, .010 }, { .43, .182, .118, 0, .004 }, { .33, .182, .130, 0, 0 }, { .18, .176, .130, 0, 0 }, { .03, .180, .134, 0, .004 }, { -.10, .190, .142, 0, .008 }, { -.22, .196, .146, 0, .008 } };
static const Row SHR_F[] = { { .575, .070, .066, 0, .014 }, { .545, .088, .072, 0, .013 }, { .497, .133, .080, 0, .010 }, { .43, .162, .108, 0, .000 }, { .33, .162, .132, 0, -.008 }, { .18, .148, .116, 0, 0 }, { .05, .166, .124, 0, .004 }, { -.08, .194, .144, 0, .010 }, { -.24, .206, .154, 0, .010 } };
static const Row SLV_M[] = { { .02, .046, .056, 0, 0 }, { -.05, .058, .068, 0, 0 }, { -.18, .057, .067, 0, 0 }, { -.30, .058, .065, 0, 0 }, { -.42, .058, .063, 0, 0 }, { -.60, .057, .061, 0, 0 } };
static const Row SLV_F[] = { { .02, .041, .051, 0, 0 }, { -.05, .051, .061, 0, 0 }, { -.18, .051, .061, 0, 0 }, { -.30, .054, .060, 0, 0 }, { -.42, .056, .060, 0, 0 }, { -.60, .056, .060, 0, 0 } };
static const Row SLS_M[] = { { .02, .045, .055, 0, 0 }, { -.05, .055, .064, 0, 0 }, { -.18, .050, .058, 0, 0 }, { -.30, .047, .052, 0, 0 }, { -.42, .043, .047, 0, 0 }, { -.60, .038, .042, 0, 0 } };   // shirt sleeves
static const Row TRS_T[] = { { .16, .148, .110, 0, .004 }, { .06, .162, .116, 0, .008 }, { -.04, .178, .130, 0, .014 }, { -.10, .172, .122, 0, .014 } };
static const Row TRS_L[] = { { .00, .070, .092, 0, .006 }, { -.08, .094, .108, 0, .006 }, { -.25, .086, .094, 0, .000 }, { -.43, .078, .082, 0, .000 }, { -.60, .075, .082, 0, .008 }, { -.78, .072, .080, 0, .004 }, { -.95, .070, .078, 0, .004 } };
static const Row SKT_T[] = { { .20, .122, .092, 0, .004 }, { .12, .128, .096, 0, .004 }, { .02, .164, .124, 0, .008 }, { -.10, .194, .150, 0, .010 }, { -.30, .226, .180, 0, .010 }, { -.50, .250, .206, 0, .010 }, { -.72, .272, .228, 0, .010 } };
static const Cut *CT;
static float cutSd(V p) { float d = 1e9f; if (CT->trunk) d = limb(p, CT->trunk, CT->nt); if (CT->sleeve) d = smin(d, limb(toArm(p), CT->sleeve, CT->ns), .022f); if (CT->leg) d = smin(d, limb(toLeg(p), CT->leg, CT->nl), .040f); return d; }
static int inSleeve(V p) { if (!CT->sleeve || fabsf(p.x) < .19f) return 0; V q = toArm(p); return q.y > -.66f && fabsf(q.x) < .125f && limb(q, CT->sleeve, CT->ns) < limb(p, CT->trunk, CT->nt) - .004f; }
// the neckline: where the cloth meets an upright oval around the neck (reaching further down in front); > 0 inside the hole
static float neckR(V p) { float x = p.x / (CT->fem ? .078f : .086f), z = (p.z + .006f) / (CT->fem ? .086f : .092f); return sqrtf(x * x + z * z); }
static int inNeck(V p) { return p.y > .44f && neckR(p) < 1.6f; }
static float neckCut(V p) { return 1 - neckR(p); }
static int cutKeep(V p) {
  if (CT->sleeve && inSleeve(p)) return toArm(p).y > -CT->cuff; if (CT->sleeve && inNeck(p) && neckCut(p) > 0) return 0;
  if (CT->top && p.y > CT->top) return 0; if (CT->leg) return toLeg(p).y > -CT->legCut; return p.y > CT->hem;
}
// move the ragged border left by cutting onto the cut itself
static void cutSnap(Mesh *m) {
  int *bd = calloc(m->nv, 4); for (int i = 0; i < m->nt * 3; i++) bd[m->t[i]] += m->t[i - i % 3 + (i + 1) % 3] - m->t[i - i % 3 + (i + 2) % 3];
  for (int i = 0; i < m->nv; i++) { if (!bd[i]) continue; V *p = &m->p[i]; int sd = p->x < 0 ? -1 : 1; if (CT->sleeve && inSleeve(*p)) { V q = toArm(*p); q.y = -CT->cuff; *p = fromArm(q, sd); } else if (CT->sleeve && inNeck(*p)) { float r = neckR(*p); p->x /= r; p->z = (p->z + .006f) / r - .006f; } else if (CT->top && p->y > CT->top - .03f) p->y = CT->top; else if (CT->leg) { V q = toLeg(*p); q.y = -CT->legCut; *p = fromLeg(q, sd); } else p->y = CT->hem; }
  free(bd); normals(m);
}
static float DHEM, DCHEST, DLONG;
static float DSLV; static float dAround(V p) { if (inSleeve(p)) return DSLV; return mixf(DHEM, DCHEST, ss(CT->hem, .40f, p.y)); }
static float dAlong(V p) { return inSleeve(p) ? DLONG + .05f : DLONG; }
static V dDir(V p) { float s = p.x < 0 ? -1 : 1; if (inSleeve(p)) return v3(-s * sinf(ARM_A), cosf(ARM_A), 0); if (CT->leg && p.y < -.08f) return v3(-s * sinf(LEG_A), cosf(LEG_A), 0); return v3(0, 1, 0); }
static int dPin(V p) { return CT->top ? p.y > CT->top - .012f : inNeck(p) && neckCut(p) > -.10f; }
static float dThick(V p) { return CT->sleeve && CT->hem > -.3f ? mixf(.018f, .008f, ss(0, .12f, p.y)) : .008f; }   // a shirt lies over the trousers
static float BELTY; static float dBelt(V p) { return fabsf(p.x) < .19f ? 1 - ss(.006f, .016f, fabsf(p.y - BELTY)) : 0; }
