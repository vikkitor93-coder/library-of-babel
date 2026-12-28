// people forge, part 5: hair. Every style is the scalp pushed out by a thickness that runs to nothing at the hairline;
// locks are broad ridges along the way the hair falls.
static int HS_;                       // style
enum { H_SHORT, H_SIDE, H_BUN, H_LONG, H_CURLY, H_BOB, H_RING, H_BEARD, H_N };
static const char *HNAME[] = { "hairShort", "hairSide", "hairBun", "hairLong", "hairCurly", "hairBob", "hairRing", "beard" };
static const int HTRI[] = { 600, 660, 720, 780, 760, 760, 380, 230 };
static float scalp(V p) { V q = v3(fabsf(p.x), p.y, p.z); return smin(ell(q, v3(0, .1575f, .0070f), v3(.0755f, .0825f, .0930f)), ell(q, v3(0, .1420f, -.0300f), v3(.0610f, .0640f, .0580f)), .030f); }
static float lineAt(float az, const float *T, int n) { float u = clampf(az / 3.14159f, 0, .9999f) * (n - 1); int i = u; u -= i; u = u * u * (3 - 2 * u); return mixf(T[i], T[i + 1], u); }
//                              front                                   temple      ear                         behind                       nape
static const float LINE_S[13] = { .2010f, .1995f, .1960f, .1840f, .1560f, .1080f, .1440f, .1180f, .0800f, .0560f, .0480f, .0460f, .0460f };
static const float LINE_F[13] = { .2030f, .2020f, .1990f, .1880f, .1650f, .1300f, .1420f, .1150f, .0840f, .0640f, .0560f, .0540f, .0540f };
static const float LINE_L[13] = { .2030f, .2020f, .1980f, .1700f, .0900f, .0300f, .0200f, .0100f, .0000f, .0000f, .0000f, .0000f, .0000f };
static float HAMP = 1;   // 0: smooth hair for the far set
static float ridge(float s, float w) { if (HAMP == 0) return .5f; float a = s / w - floorf(s / w); return 1 - fabsf(a * 2 - 1); }      // 0..1..0 across one lock
static int NEARP = 0;    // 1: the near pass (forge.c): the locks begin a little behind the hairline, so that this is a calm line; a smoother knot; ends that are nearly straight
static float sdHair(V p) {
  float d = scalp(p), az = atan2f(fabsf(p.x), -(p.z - .004f)), top = ss(.150f, .215f, p.y), back = ss(1.2f, 2.4f, az), n = noise(mul(p, 38)) * HAMP, T, L, k = 1;
  #define LOCKS_ if (NEARP) { k = ss(.004f, .034f, p.y - L); n *= k; }
  switch (HS_) {
    case H_SHORT: L = lineAt(az, LINE_S, 13); LOCKS_ T = mixf(.0060f, .0135f, top) + .0020f * n * (.4f + top) + .0018f * ridge(p.z + p.x * .5f + .006f * noise(mul(p, 60)), .021f) * top; T += .004f * ss(.7f, 0, az) * top; break;
    case H_SIDE: { L = lineAt(az, LINE_S, 13); LOCKS_ float u = p.x + .030f, sw = u > 0 ? ss(0, .055f, u) : ss(0, .03f, -u) * .5f; T = mixf(.0075f, .0100f + .0150f * sw, top) + .0060f * ss(.9f, .1f, az) * top * (u > 0); T += .0024f * k * ridge(p.z + .010f * noise(mul(p, 30)), .0200f) * (.25f + top); T -= .0045f * expf(-u * u / .00003f) * top; break; }
    case H_BUN: { L = lineAt(az, LINE_F, 13); LOCKS_ float a = atan2f(p.x, p.y - .185f + .0f); T = .0070f + .0022f * k * ridge(a + .15f * noise(mul(p, 30)), .22f) + .0035f * back; break; }
    case H_CURLY: { L = lineAt(az, LINE_F, 13) - .012f * back; V q = mul(p, 62); float b = 1 - fabsf(noise(q)), c = 1 - fabsf(noise(add(mul(q, 1.9f), v3(7, 3, 1)))); if (HAMP == 0) b = c = .8f; T = mixf(.0240f, .0340f, top) + .0110f * (b - .5f) + .0060f * (c - .5f) + .0050f * n; T *= mixf(.55f, 1, ss(.0f, .035f, p.y - L)); break; }
    case H_RING: { L = lineAt(az, LINE_S, 13); T = .0070f + .0020f * n; float U = mixf(.120f, .168f, ss(1.0f, 1.7f, az)); T = mixf(T, -.0040f, ss(U - .012f, U + .010f, p.y)); break; }
    case H_LONG: case H_BOB: { L = lineAt(az, LINE_L, 13); LOCKS_ T = mixf(.0110f, .0130f, top) + .0030f * k * ridge(atan2f(p.x, p.y - .10f) + .2f * noise(mul(p, 22)), .20f); T -= .0055f * expf(-(p.x + .012f) * (p.x + .012f) / .00002f) * top * ss(2.2f, 1.6f, az); break; }
    default: L = 0; T = 0;
  }
  if (HS_ == H_BEARD) { // follows the jaw; leaves the lips free
    float s = sdHead(p), x = fabsf(p.x); float in = fminf(mixf(.060f, .100f, ss(.030f, .062f, x)) - p.y, p.y + .012f); in = fminf(in, .0550f + .012f * 0 - p.z * 0 - 0); in = fminf(in, .012f - p.z); float mo = sqrtf(x * x / (.0265f * .0265f) + (p.y - .0545f) * (p.y - .0545f) / (.0100f * .0100f)) - 1; in = fminf(in, mo * .012f);
    float mu = fminf(.0265f - x, .0058f - fabsf(p.y - .0690f + x * .16f)); in = fmaxf(in, mu); return s - mixf(-.004f, .0068f + .0020f * n, ss(-.001f, NEARP ? .012f : .011f, in));
  }
  float r = d - mixf(-.0050f, T, ss(-.003f, HS_ == H_CURLY ? .012f : .018f, p.y - L));
  if (HS_ == H_BUN) { V c = v3(0, .186f, .1120f); V q = sub(p, c); float a = atan2f(q.x, q.y), rr = len(v3(q.x, q.y, 0)); float b = ell(p, c, v3(.0360f, .0350f, .0290f)) - (NEARP ? .0014f : .0030f) * ridge(a + rr * 26, .52f); r = smin(r, b, .010f); }
  if (HS_ == H_LONG || HS_ == H_BOB) { // the falling part: a curtain around head and neck, open in front
    static const Row A[] = { { .175f, .0850f, .1010f, 0, .008f }, { .130f, .0925f, .1080f, 0, .010f }, { .070f, .0930f, .0980f, 0, .020f }, { .010f, .0880f, .0780f, 0, .038f }, { -.050f, .0920f, .0590f, 0, .060f }, { -.110f, .0980f, .0400f, 0, .082f }, { -.180f, .0800f, .0220f, 0, .096f } };
    static const Row B[] = { { .175f, .0860f, .1020f, 0, .008f }, { .130f, .0950f, .1100f, 0, .010f }, { .080f, .0990f, .1060f, 0, .012f }, { .035f, .0970f, .0980f, 0, .012f }, { .005f, .0820f, .0820f, 0, .014f }, { -.010f, .0600f, .0600f, 0, .016f } };
    float c = HS_ == H_LONG ? limb(p, A, 7) : limb(p, B, 6); float aw = atan2f(p.x, p.z + .10f); c -= .0045f * ridge(aw + .10f * noise(v3(p.x * 20, p.y * 7, p.z * 20)), HS_ == H_LONG ? .235f : .20f);
    float x = fabsf(p.x), open = HS_ == H_LONG ? (-.026f + .30f * (.100f - p.y) * (p.y < .100f) - .22f * (p.y - .100f) * (p.y > .100f)) - p.z : (-.030f - .30f * (p.y - .08f)) - p.z;   // > 0 in front of the curtain's edge
    if (HS_ == H_BOB) { float f = p.y - (.158f + .06f * x); if (p.y > .12f && x < .066f) open = fminf(open, -f); }   // a fringe down to the brows
    c = smax(c, open, .010f); r = smin(r, c, .012f); if (HS_ == H_LONG) r = smax(r, -(p.y + .165f + (NEARP ? .008f : .02f) * noise(v3(p.x * 40, 0, 0))), .012f);
  }
  return r;
}
// eyebrows: a thin raised band on the brow
static float sdBrow(V p) { float x = fabsf(p.x), u = (x - .0125f) / .0365f, yc = .1452f + .0052f * sinf(clampf(u, 0, 1) * 2.2f) - .0052f * u * u, hw = P2(.0050f, .0034f) * (1 - .58f * clampf(u, 0, 1)); float in = fminf(fminf(u * .0365f, (1 - u) * .0365f), hw - fabsf(p.y - yc)); if (p.z > -.03f) in = -1; return sdHead(p) - mixf(-.0030f, .0016f, ss(-.0006f, .0022f, in)); }
// the part of the hair, beard or brow that lies inside the skin is never seen
static int hairKeep(V p) { return sdHead(p) > -.0016f && (HS_ != H_BEARD || p.y > -.030f); }
static int browKeep(V p) { return sdHead(p) > -.0007f; }
