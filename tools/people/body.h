// people forge, part 2: the sculpt. Metres for a body of 1.72 m, y up, facing -z, +x = the person's right.
// Frames: trunk = the hip line (pelvis joint) at the origin; head = the neck joint (0, .56, 0 in the trunk frame);
// arm / leg = the joint at the origin with the limb hanging down -y.
static int FEM;                      // 0 male, 1 female: which body is being sculpted
#define P2(m, f) (FEM ? (f) : (m))
static const float ARM_A = 0.6108652f, LEG_A = 0.1047198f, UA = .29f, FA = .25f, TH = .43f, SH = .42f, NECK_Y = .56f, SHY = .468f, HIPX = .085f;
static float shX(void) { return P2(.178f, .160f); }
// into the frame of the right arm / right leg (mirrored for the left)
static V toArm(V p) { p.x = fabsf(p.x) - shX(); p.y -= SHY; float c = cosf(ARM_A), s = sinf(ARM_A); return v3(p.x * c + p.y * s, -p.x * s + p.y * c, p.z); }
static V fromArm(V p, int side) { float c = cosf(ARM_A), s = sinf(ARM_A); V q = v3(p.x * c - p.y * s + shX(), p.x * s + p.y * c + SHY, p.z); if (side < 0) q.x = -q.x; return q; }
static V toLeg(V p) { p.x = fabsf(p.x) - HIPX; float c = cosf(LEG_A), s = sinf(LEG_A); return v3(p.x * c + p.y * s, -p.x * s + p.y * c, p.z); }
static V fromLeg(V p, int side) { float c = cosf(LEG_A), s = sinf(LEG_A); V q = v3(p.x * c - p.y * s + HIPX, p.x * s + p.y * c, p.z); if (side < 0) q.x = -q.x; return q; }
#define ROWS(t) t, (int)(sizeof(t) / sizeof(t[0]))
// ---------- the bare body (what the clothes hang on) ----------
static const Row TRUNK_M[] = { { .575, .056, .058, 0, .016 }, { .545, .070, .066, 0, .014 }, { .515, .120, .074, 0, .012 }, { .475, .158, .088, 0, .008 }, { .41, .168, .104, 0, .002 }, { .33, .162, .113, 0, -.004 }, { .23, .150, .107, 0, .000 }, { .13, .143, .099, 0, .002 }, { .04, .152, .105, 0, .008 }, { -.05, .166, .117, 0, .014 }, { -.11, .160, .108, 0, .014 } };
static const Row TRUNK_F[] = { { .575, .049, .051, 0, .016 }, { .545, .061, .058, 0, .014 }, { .515, .104, .066, 0, .012 }, { .475, .138, .078, 0, .008 }, { .41, .146, .092, 0, .002 }, { .33, .140, .098, 0, .000 }, { .23, .122, .090, 0, .000 }, { .14, .117, .085, 0, .002 }, { .05, .142, .099, 0, .008 }, { -.05, .173, .119, 0, .015 }, { -.11, .168, .112, 0, .016 } };
static const Row ARM_R[] = { { .02, .040, .046, 0, 0 }, { -.03, .052, .056, 0, 0 }, { -.09, .050, .055, 0, 0 }, { -.17, .044, .049, 0, -.001 }, { -.25, .039, .043, 0, 0 }, { -.29, .038, .042, 0, .002 }, { -.335, .0405, .0435, 0, 0 }, { -.40, .037, .041, 0, 0 }, { -.47, .029, .034, 0, 0 }, { -.52, .0220, .0290, 0, 0 }, { -.575, .0190, .0275, 0, 0 } };
static const Row LEG_R[] = { { .00, .060, .080, -.004, .006 }, { -.06, .080, .092, .000, .007 }, { -.14, .080, .090, 0, .004 }, { -.25, .071, .079, 0, .000 }, { -.35, .060, .066, 0, -.003 }, { -.43, .0535, .0585, 0, -.004 }, { -.48, .0495, .0535, 0, .002 }, { -.55, .0525, .0590, .001, .011 }, { -.62, .0500, .0565, .001, .012 }, { -.70, .0400, .0455, 0, .008 }, { -.78, .0310, .0365, 0, .005 }, { -.83, .0305, .0375, 0, .005 }, { -.87, .0320, .0400, 0, .006 } };
static float sdDelt(V q) { return ell(q, v3(-.006f, -.024f, .002f), v3(.050f, .066f, .054f)); }
static float sdArm(V q) { float k = P2(1.f, .88f); q.x /= k; q.z /= k; return smin(limb(q, ROWS(ARM_R)), sdDelt(q), .02f) * k; }
static float sdLeg(V q) { return limb(q, ROWS(LEG_R)); }
static float sdTrunk(V p) {
  float d = FEM ? limb(p, ROWS(TRUNK_F)) : limb(p, ROWS(TRUNK_M)), x = fabsf(p.x);
  if (FEM) d = smin(d, ell(v3(x, p.y, p.z), v3(.066f, .325f, -.072f), v3(.056f, .056f, .050f)), .035f);
  else d = smin(d, ell(v3(x, p.y, p.z), v3(.070f, .355f, -.066f), v3(.075f, .055f, .046f)), .04f);
  d = smin(d, ell(v3(x, p.y, p.z), v3(.070f, -.055f, .070f), v3(P2(.078f, .086f), .078f, P2(.062f, .068f))), .05f);   // seat
  d = smin(d, ell(v3(x, p.y, p.z), v3(.075f, .40f, .070f), v3(.062f, .085f, .040f)), .05f);                          // shoulder blades
  d = smin(d, cap(v3(x, p.y, p.z), v3(.030f, .590f, .028f), v3(P2(.142f, .127f), .490f, .012f), .026f, .036f), .04f);          // the slope from neck to shoulder
  return d;
}
static float sdNeck(V p) { p.y -= NECK_Y; return cap(p, v3(0, -.08f, .018f), v3(0, .06f, .014f), P2(.058f, .049f), P2(.052f, .043f)); }
static float sdFootLeg(V p);
static float sdBody(V p) { float d = smin(sdTrunk(p), sdArm(toArm(p)), .05f); V q = toLeg(p); d = smin(d, p.y < -.70f ? sdFootLeg(q) : sdLeg(q), .035f); return smin(d, sdNeck(p), .035f); }

// ---------- the head (frame: neck joint; crown .240, chin .010, ears at z 0) ----------
static const V EYE = { .0312f, .1232f, -.0690f }; static const float ER = .0121f;      // eyeball
static float LID;                                                                      // 1 = the opening between the lids is cut
static float earSd(V p, float x) {
  // ear frame: u out from the head and back, w thickness, y up (leaning back)
  V q = sub(v3(x, p.y, p.z), v3(.0735f, .1115f, .0085f)); float a = .22f, y = q.y * cosf(a) + q.z * sinf(a), z = -q.y * sinf(a) + q.z * cosf(a), b = .52f, u = z * cosf(b) + q.x * sinf(b), w = -z * sinf(b) + q.x * cosf(b);
  V e = v3(u - .0065f, y, w); float d = ell(e, v3(0, .0045f, 0), v3(.0165f, .0265f, .0052f)); d = smin(d, ell(e, v3(-.004f, -.022f, 0), v3(.0095f, .0105f, .0048f)), .006f);   // shell, lobe
  float in = ell(e, v3(-.0015f, .0055f, .0062f), v3(.0112f, .0195f, .0056f)); d = smax(d, -in, .003f);                                                                   // hollow behind the rim
  d = smin(d, cap(e, v3(-.004f, .012f, .0012f), v3(.0035f, -.010f, .0016f), .0024f, .0028f), .003f);                                                                     // inner ridge
  return smin(d, ell(e, v3(-.0125f, -.0035f, .0012f), v3(.0042f, .0052f, .0040f)), .003f);                                                                             // the flap in front of the ear hole
}
static float sdHead(V p) {
  float x = fabsf(p.x), s = P2(1.f, .955f); V q = v3(x, p.y, p.z);
  float d = ell(q, v3(0, .1575f, .0070f), v3(.0755f, .0825f, .0930f));                                         // skull
  d = smin(d, ell(q, v3(0, .1420f, -.0300f), v3(P2(.0615f, .0590f), .0640f, .0580f)), .030f);                  // forehead
  d = smin(d, ell(q, v3(0, .0820f, -.0400f), v3(.0500f, .0520f, .0480f)), .028f);                              // middle of the face
  float jw = P2(.0475f, .0420f), jaw = fminf(cap(q, v3(.0520f, .0850f, .0030f), v3(jw, .0440f, -.0090f), .0135f, .0125f), cap(q, v3(jw, .0440f, -.0090f), v3(P2(.0170f, .0125f), .0235f, -.0690f), .0125f, .0135f));
  d = smin(d, jaw, .026f); d = smin(d, ell(q, v3(0, .0420f, -.0380f), v3(P2(.0430f, .0390f), .0270f, .0420f)), .022f);
  d = smin(d, ell(q, v3(0, .0225f, -.0740f), v3(P2(.0185f, .0155f), .0140f, .0150f)), .016f);                    // chin
  d = smin(d, ell(q, v3(.0455f, .1010f, -.0490f), v3(.0205f, .0155f, .0240f)), .022f);                         // cheekbones
  d = smin(d, ell(q, v3(.0330f, .0690f, -.0520f), v3(.0230f, .0260f, .0250f)), .024f);                         // cheeks
  d = smin(d, cap(q, v3(.0060f, .1420f, -.0800f), v3(.0440f, .1440f, -.0620f), P2(.0095f, .0075f), P2(.0085f, .0070f)), .020f);  // brow
  d = smax(d, -ell(q, v3(.0305f, .1235f, -.0915f), v3(.0215f, .0125f, .0145f)), .014f);                        // eye sockets
  d = smin(d, ball(q, EYE, ER + .0016f), .0050f);                                                              // lids over the eyeball
  d = smin(d, cap(q, v3(0, .1330f, -.0810f), v3(0, .0930f, -.1000f), P2(.0072f, .0060f), P2(.0088f, .0078f)), .0120f);           // bridge of the nose
  d = smin(d, ell(q, v3(0, .0875f, -.1035f), v3(P2(.0098f, .0088f), .0088f, .0098f)), .0070f);                  // tip
  d = smin(d, ell(q, v3(P2(.0118f, .0104f), .0840f, -.0935f), v3(.0066f, .0072f, .0095f)), .0060f);             // wings
  d = smax(d, -ell(q, v3(.0062f, .0772f, -.0985f), v3(.0032f, .0036f, .0056f)), .0025f);                       // nostrils
  d = smin(d, ell(q, v3(0, .0565f, -.0725f), v3(.0275f, .0200f, .0180f)), .0120f);                             // the mouth's roundness
  float fl = P2(1.f, 1.22f);
  d = smin(d, cap(q, v3(.0040f, .0602f, -.0892f), v3(.0215f, .0562f, -.0785f), .0040f * fl, .0018f), .0045f);    // upper lip
  d = smin(d, cap(q, v3(0, .0508f, -.0885f), v3(.0200f, .0540f, -.0785f), .0050f * fl, .0018f), .0050f);        // lower lip
  d = smax(d, -cap(q, v3(0, .0558f, -.0965f), v3(.0240f, .0556f, -.0825f), .0014f, .0010f), .0030f);           // the line between them, corners a touch up
  d = smax(d, -ell(q, v3(0, .0390f, -.0950f), v3(.0150f, .0040f, .0065f)), .0070f);                            // hollow under the lip
  if (LID > 0) { // the opening: an almond, cut down to just behind the eyeball's surface
    float u = (x - .0316f) / .0152f, up = .0049f * (1 - u * u) * (1 + .22f * u), lo = -.0038f * (1 - u * u), yc = .1232f + .0011f * u, o = fmaxf(p.y - yc - up, lo - (p.y - yc)); if (fabsf(u) > 1) o = fmaxf(o, (fabsf(u) - 1) * .0152f);
    float hole = fmaxf(fmaxf(o * .8f, ER - .0012f - len(sub(q, EYE))), p.z + .060f); d = smax(d, -hole, .0009f);
  }
  d /= 1; d = smin(d, earSd(p, x), .0060f);
  // neck, with the two long muscles and the hollow between them
  float nk = cap(q, v3(0, -.0850f, .0220f), v3(0, .0620f, .0200f), P2(.0570f, .0475f), P2(.0520f, .0430f)); nk = smin(nk, cap(q, v3(.0100f, -.0900f, -.0330f), v3(.0500f, .0720f, .0200f), .0095f, .0110f), .024f);
  if (!FEM) nk = smin(nk, ell(q, v3(0, -.0080f, -.0330f), v3(.0085f, .0130f, .0085f)), .016f);
  nk = smin(nk, cap(q, v3(.0300f, .0270f, .0280f), v3(P2(.1420f, .1270f), -.0760f, .0120f), .0180f, .0280f), .040f);                         // slope to the shoulders (fills the neckline)
  nk = smin(nk, ell(q, v3(0, -.1250f, .0100f), v3(P2(.150f, .128f), .0430f, .0680f)), .060f);                     // spreading into the shoulders
  nk = smin(nk, ell(q, v3(0, -.1650f, -.0220f), v3(.080f, .0900f, .0600f)), .040f);                              // top of the chest (seen in an open collar)
  (void)s; return smin(d, nk, .0160f);
}

// ---------- the hand (frame: the arm's; wrist joint at y -.54; fingers -y, palm towards -x, thumb towards -z) ----------
static V hv(float a, float b, float c) { return v3(c, -.54f - a, b); }                 // along the hand, across it (thumb side minus), back of the hand plus
typedef struct { V p[4]; float r[4]; } Fing; static Fing FG[5]; static int fgSet = 0;
// Every finger stands clear of its neighbour (3 mm at the root, 8 at the tips) so that each keeps a surface of its own; the thumb stands half way to its
// opposite, so that no grip bends it far from here. Joints: p[0] .. p[2], tip p[3]; the page has the same places (PN.R, src/people-geo.js: ./forge joints prints them)
static void fingers(void) {
  const float L[4][3] = { { .0440f, .0255f, .0200f }, { .0485f, .0300f, .0210f }, { .0450f, .0280f, .0205f }, { .0350f, .0205f, .0185f } }, B[4] = { -.0310f, -.0100f, .0108f, .0302f }, A0[4] = { .0890f, .0920f, .0885f, .0815f }, SP[4] = { -.080f, -.018f, .045f, .120f }, CU[4] = { .16f, .18f, .21f, .25f };
  for (int f = 0; f < 4; f++) { V p = hv(A0[f], B[f], -.0005f); float c = CU[f]; FG[f].p[0] = p; for (int k = 0; k < 3; k++) { V dir = v3(-sinf(c), -cosf(c) * cosf(SP[f]), cosf(c) * sinf(SP[f])); p = mad(p, dir, L[f][k]); FG[f].p[k + 1] = p; c += k ? .20f : .26f; } float w = f == 3 ? .86f : f == 1 ? 1.03f : 1; FG[f].r[0] = .0094f * w; FG[f].r[1] = .0086f * w; FG[f].r[2] = .0077f * w; FG[f].r[3] = .0062f * w; }
  FG[4].p[0] = hv(.0180f, -.0200f, -.0070f); FG[4].p[1] = hv(.0560f, -.0430f, -.0230f); FG[4].p[2] = hv(.0835f, -.0545f, -.0345f); FG[4].p[3] = hv(.1035f, -.0580f, -.0455f); FG[4].r[0] = .0130f; FG[4].r[1] = .0106f; FG[4].r[2] = .0096f; FG[4].r[3] = .0076f; fgSet = 1;
}
static float sdHandArm(V p) { // forearm, wrist and hand
  if (!fgSet) fingers(); float k = P2(1.f, .90f); V q = v3(p.x / k, p.y, p.z / k), h = v3(q.x, -.54f + (p.y + .54f) / P2(1.f, .94f), q.z); if (p.y > -.54f) h.y = p.y;
  float d = limb(q, ROWS(ARM_R)), m = 1e9f; static const float B0[4] = { -.0165f, -.0055f, .0060f, .0165f };
  for (int f = 0; f < 4; f++) m = smin(m, cap(h, hv(.004f, B0[f], .001f), add(FG[f].p[0], v3(-.0005f, 0, 0)), .0142f, .0108f), .0120f);
  m = smin(m, cap(h, hv(.0180f, -.0170f, -.0080f), hv(.0500f, -.0330f, -.0165f), .0135f, .0118f), .0140f); m = smin(m, cap(h, hv(.0220f, .0200f, -.0070f), hv(.0620f, .0250f, -.0075f), .0115f, .0100f), .0120f);   // the two pads
  for (int f = 0; f < 4; f++) m = smin(m, ball(h, add(FG[f].p[0], v3(.0042f, 0, 0)), .0070f), .0060f);   // knuckles
  for (int f = 0; f < 5; f++) { float t = 1e9f; for (int k2 = 0; k2 < 3; k2++) t = smin(t, cap(h, FG[f].p[k2], FG[f].p[k2 + 1], FG[f].r[k2], FG[f].r[k2 + 1]), .0030f); V u = norm(sub(FG[f].p[3], FG[f].p[2])), in = f == 4 ? norm(v3(-.35f, -.25f, .85f)) : v3(-1, 0, 0); in = norm(mad(in, u, -dot(in, u)));
    t = smin(t, ball(h, mad(mad(FG[f].p[3], u, -.0050f), in, .0012f), FG[f].r[3] * 1.10f), .0040f);   // the soft end
    m = smin(m, t, f == 4 ? .0130f : .0036f); }
  return smin(d, m, .0180f) * k;
}
// ---------- the foot (frame: the leg's; ankle joint at y -.85, sole at -.92; toes -z; inner side -x) ----------
static float sdFootLeg(V p) { // skin of the lower leg and foot
  float d = sdLeg(p); V q = v3(p.x, p.y + .85f, p.z);
  d = smin(d, ell(q, v3(-.0290f, .0080f, .0040f), v3(.0095f, .0125f, .0115f)), .014f); d = smin(d, ell(q, v3(.0300f, -.0020f, .0100f), v3(.0095f, .0135f, .0105f)), .014f);   // ankle bones
  d = smin(d, ell(q, v3(0, .4180f, -.0420f), v3(.0260f, .0320f, .0190f)), .024f);                                                                                         // knee cap
  float f = ell(q, v3(0, -.0410f, .0330f), v3(.0310f, .0300f, .0330f)); f = smin(f, cap(q, v3(0, -.0060f, -.0080f), v3(-.0080f, -.0430f, -.1130f), .0330f, .0210f), .030f);
  f = smin(f, cap(q, v3(.0150f, -.0480f, .0200f), v3(.0230f, -.0550f, -.1050f), .0220f, .0150f), .024f); f = smin(f, ell(q, v3(.0010f, -.0540f, -.1230f), v3(.0465f, .0165f, .0300f)), .020f);
  f = smax(f, -ell(q, v3(-.0480f, -.0800f, -.0400f), v3(.0280f, .0230f, .0480f)), .016f);                                                                                  // arch
  static const float T[5][5] = { { -.0290f, -.1400f, -.0245f, -.1790f, .0128f }, { -.0070f, -.1450f, -.0045f, -.1770f, .0092f }, { .0090f, -.1410f, .0110f, -.1690f, .0088f }, { .0235f, -.1330f, .0255f, -.1580f, .0084f }, { .0365f, -.1210f, .0385f, -.1430f, .0080f } };
  for (int i = 0; i < 5; i++) f = smin(f, cap(q, v3(T[i][0], -.0545f, T[i][1]), v3(T[i][2], -.0590f, T[i][3]), T[i][4] * 1.05f, T[i][4]), .0055f);
  f = smax(f, -(q.y + .0695f), .0060f); return smin(d, f, .0240f);
}

// the head as seen from far away: skull, jaw, cheeks, nose and neck, no small features (they would eat the few triangles it gets)
static float sdHeadFar(V p) {
  V q = v3(fabsf(p.x), p.y, p.z); float d = ell(q, v3(0, .1575f, .0070f), v3(.0755f, .0825f, .0930f)); d = smin(d, ell(q, v3(0, .1300f, -.0300f), v3(P2(.0640f, .0610f), .0700f, .0600f)), .035f); d = smin(d, ell(q, v3(0, .0720f, -.0380f), v3(P2(.0560f, .0520f), .0540f, .0520f)), .035f);
  d = smin(d, ell(q, v3(0, .0270f, -.0600f), v3(P2(.0270f, .0230f), .0180f, .0280f)), .030f); d = smin(d, cap(q, v3(0, .1300f, -.0800f), v3(0, .0880f, -.1020f), .0080f, .0120f), .0140f);
  float n = cap(q, v3(0, -.1050f, .0220f), v3(0, .0620f, .0200f), P2(.0610f, .0520f), P2(.0530f, .0440f)); n = smin(n, ell(q, v3(0, -.1150f, -.0050f), v3(P2(.120f, .104f), .0450f, .0700f)), .050f); return smin(d, n, .018f);
}
