// people forge, part 4: the wardrobe
#define RW(t) t, (int)(sizeof(t) / sizeof(t[0]))
static const Cut GAR[] = {
  { "smockM", 0, RW(SMK_M), RW(SLV_M), .505f, 0, 0, -.56f, 0, 0 },
  { "smockF", 1, RW(SMK_F), RW(SLV_F), .500f, 0, 0, -.60f, 0, 0 },
  { "tunicM", 0, RW(SMK_M), RW(SLV_M), .200f, 0, 0, -.38f, 0, 0 },   // the smock everybody wears: short sleeves, to the knee
  { "tunicF", 1, RW(SMK_F), RW(SLV_F), .190f, 0, 0, -.37f, 0, 0 },
  { "shirtM", 0, RW(SHR_M), RW(SLS_M), .500f, 0, 0, -.078f, 0, 0 },
  { "shirtF", 1, RW(SHR_F), RW(SLV_F), .190f, 0, 0, -.084f, 0, 0 },
  { "trousers", 0, RW(TRS_T), 0, 0, 0, RW(TRS_L), -9, .770f, .050f },
  { "skirt", 1, RW(SKT_T), 0, 0, 0, 0, 0, -.53f, 0, .110f } };
enum { NG = sizeof(GAR) / sizeof(GAR[0]) };
//                         hem   chest  length  bend   belt  sleeve
static const float GD[NG][6] = { { 1.36f, 1.15f, 1.025f, .0005f, 0, 1.16f }, { 1.38f, 1.13f, 1.025f, .0005f, .125f, 1.16f }, { 1.28f, 1.15f, 1.025f, .0006f, 0, 1.14f }, { 1.40f, 1.13f, 1.025f, .0005f, 0, 1.14f }, { 1.24f, 1.17f, 1.060f, .0006f, 0, 1.20f }, { 1.30f, 1.14f, 1.045f, .0006f, 0, 1.15f }, { 1.13f, 1.10f, 1.065f, .0009f, 0, 1 }, { 1.44f, 1.05f, 1.015f, .0005f, 0, 1 } };
static const int GTRI[NG] = { 1780, 1820, 1560, 1580, 1230, 1100, 960, 940 };
static Mesh garment(int g, int sim) {
  CT = &GAR[g]; FEM = CT->fem; fgSet = 0; float h = .0115f; Mesh m = net(cutSd, v3(-.72f, -.98f, -.30f), v3(.72f, .66f, .30f), h); trim(&m, cutKeep); bigParts(&m, 400); cutSnap(&m); smoothBorder(&m, 6); if (!sim) return m;
  Grid G = gridOf(sdBody, v3(-.72f, -.98f, -.30f), v3(.72f, .70f, .30f), .009f); DHEM = GD[g][0]; DCHEST = GD[g][1]; DLONG = GD[g][2]; BELTY = GD[g][4]; DSLV = GD[g][5];
  Drape D = { dAround, dAlong, dDir, dPin, .008f, dThick, 2600, GD[g][3], GD[g][4] ? dBelt : 0, g * 13 + (g == 2 ? 5 : 1) }; drape(&m, &G, &D); smoothMesh(&m, 2, .5f); smoothBorder(&m, 4); free(G.g); return m;
}
#define BFOOT .985f   /* where the blanket ends, below the hips */
// the blanket over a sleeper: a flat sheet let fall on a body lying on its back (arms along the body, toes up) and the mattress. Frame: pelvis at the origin, y to the head, -z up
static V turned(V p, float sx, float sy, float a) { p.x = fabsf(p.x) - sx; p.y -= sy; float c = cosf(a), s = sinf(a); return v3(p.x * c + p.y * s, -p.x * s + p.y * c, p.z); }
static float bx(V p, V c, V h, float r) { V q = sub(p, c); q = v3(fabsf(q.x) - h.x + r, fabsf(q.y) - h.y + r, fabsf(q.z) - h.z + r); return len(v3(fmaxf(q.x, 0), fmaxf(q.y, 0), fmaxf(q.z, 0))) + fminf(fmaxf(q.x, fmaxf(q.y, q.z)), 0) - r; }
// the made bed under it (props.js): its blanket's top is .060 below the hips (z +.060), it hangs outside +-.52; a folded smock lies at the foot
static float footLying(V q) { // the foot fallen outward and stretched a little, as nearPose() draws a sleeper's
  V r = v3(q.x, q.y + .85f, q.z); float c = cosf(.35f), s = sinf(.35f); r = v3(r.x, r.y * c - r.z * s, r.y * s + r.z * c); c = cosf(.45f); s = sinf(.45f); r = v3(r.x * c + r.z * s, r.y, -r.x * s + r.z * c); return smax(sdFootLeg(v3(r.x, r.y - .85f, r.z)), r.y - .035f, .02f); }
static float sdLying(V p) { float d = sdTrunk(p); d = smin(d, sdHandArm(turned(p, shX() + .02f, SHY, .10f)), .05f); V lg = turned(p, HIPX, 0, .07f); d = smin(d, smin(sdLeg(lg), footLying(lg), .03f), .05f) - .012f; d = smin(d, bx(p, v3(0, -.20f, .230f), v3(.526f, .84f, .176f), .024f), .02f); return smin(d, bx(p, v3(0, -.74f, .030f), v3(.225f, .175f, .042f), .02f), .03f); }
static float sdLyingW(V p) { return fminf(sdLying(p), p.y + BFOOT + .020f); }   // cloth stays on this side of the foot end
static float one1(V p) { return 1.f; } static float footLong(V p) { return 1 + .07f * ss(-.70f, -.86f, p.y); } static V upY(V p) { return v3(0, 1, 0); }
static Mesh blanket(void) { // the foot end starts as a flap hanging straight down behind the toes; its corners are cut away (tucked in)
  FEM = 0; fgSet = 0; const float X = .800f, Y1 = .38f, FL = .300f, h = .0150f; int nx = 2 * X / h, ny = (Y1 + BFOOT + FL) / h; Mesh m = meshNew((nx + 1) * (ny + 1), nx * ny * 2); int t = 0;
  for (int j = 0; j <= ny; j++) for (int i = 0; i <= nx; i++) { float x = -X + 2 * X * i / nx, a = (Y1 + BFOOT + FL) * j / ny - FL, y = a < 0 ? -BFOOT : a - BFOOT, z = -.250f + (a < 0 ? -a : 0); m.p[j * (nx + 1) + i] = v3(x, y, z - .010f * sinf(i * .21f) * sinf(j * .17f) * (a > 0)); }
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { float x = fabsf(-X + 2 * X * (i + .5f) / nx), a = (Y1 + BFOOT + FL) * (j + .5f) / ny - FL; if (a < 0 && x > .500f) continue; int p = j * (nx + 1) + i, b = p + 1, c = p + nx + 1, d = c + 1; int q[6] = { p, c, d, p, d, b }; if ((i + j) & 1) { int r[6] = { p, c, b, b, c, d }; memcpy(q, r, 24); } memcpy(m.t + t * 3, q, 24); t += 2; }
  m.nt = t; Grid G = gridOf(sdLyingW, v3(-.90f, -1.12f, -.34f), v3(.90f, .62f, .42f), .010f); Drape D = { one1, footLong, upY, 0, .014f, 0, 2600, .0060f, 0, 5, { 0, 0, 9.8f } }; normals(&m); drape(&m, &G, &D); smoothMesh(&m, 8, .5f); free(G.g); return m;
}
