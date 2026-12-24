// Steer K hash machines at once (n-mine, see tools/mine/README in n-mine-status.md).
// Machine m reads the digits (R0[i] + OFF[m][i]) mod 95, i = 0..H-1, with the library's hashRange (key KEYm[m]),
// and must end with the 64-bit output T[m]. The free digits R0[p0 .. p0+len) are chosen here; every other digit of R0 is fixed.
// The 64-bit state of one machine is two 32-bit registers: h1 (depends on the digits only) and h2 (digits and h1).
// Registers in order r = 0..K-1: h1 of machine r; r = K..2K-1: h2 of machine r-K.
// Level-L block: 4096 digit strings that give the same output for registers 0..L-1 (from fixed inputs): built from 4 level-(L-1) blocks
// by meeting in the middle on register L-1. Region for register R (R >= 1): 4 level-R blocks, one path through them sets register R.
// Regions stand in the order R = 2K-1 .. 1, then 7 plain digits for register 0. Paths are picked from the last region backwards.
// usage: steer in.bin out.bin     in: int32 H,K,p0; uint64 seed; uint32 keys[K]; uint32 T[K][2]; uint8 R0[H]; uint8 OFF[K][H]
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <time.h>

typedef uint32_t u32; typedef uint64_t u64; typedef uint8_t u8;
#define P1 0x01000193u
#define P2 0x5bd1e995u
#define NALT 4096
static int H, K, P0; static u8 *R0, **OFF; static u32 *KEYS, (*T)[2];
static u32 IP1, IP2, IC1, IC2;
static u64 rs;
static u64 rnd(void) { rs += 0x9e3779b97f4a7c15ull; u64 z = rs; z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ull; z = (z ^ (z >> 27)) * 0x94d049bb133111ebull; return z ^ (z >> 31); }
static u32 inv(u32 a) { u32 x = a; for (int i = 0; i < 6; i++) x *= 2 - a * x; return x; }
static u32 ixs13(u32 x) { return x ^ (x >> 13) ^ (x >> 26); }
static u32 ixs15(u32 x) { return x ^ (x >> 15) ^ (x >> 30); }
static u32 ixs16(u32 x) { return x ^ (x >> 16); }
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec * 1e-9; }
static inline u8 md(int m, int pos, u8 d) { int v = d + OFF[m][pos]; return v >= 95 ? v - 95 : v; }
static inline void stepF(u32 *a, u32 *b, u32 d) { u32 h1 = (*a ^ d) * P1; u32 h2 = (*b ^ d ^ (h1 >> 15)) * P2; h2 ^= h2 >> 13; *a = h1; *b = h2; }
static inline void stepB(u32 *a, u32 *b, u32 d) { u32 h1n = *a, h2n = *b; u32 t = ixs13(h2n) * IP2; *b = t ^ d ^ (h1n >> 15); *a = (h1n * IP1) ^ d; }
static void finInv(u32 H1, u32 H2, u32 *a, u32 *b) { u32 h2 = (ixs15(H2) * IC2) ^ (H1 >> 16); u32 h1c = ixs13(H1), h1b = h1c ^ h2, h1a = h1b * IC1; *a = ixs16(h1a); *b = h2; }
static void fin(u32 a, u32 b, u32 *H1, u32 *H2) { u32 h1 = a, h2 = b; h1 ^= h1 >> 16; h1 *= 0x85ebca6bu; h1 ^= h2; h1 ^= h1 >> 13; h2 = (h2 ^ (h1 >> 16)) * 0xc2b2ae35u; h2 ^= h2 >> 15; *H1 = h1; *H2 = h2; }

// register r: machine and kind
static inline int rm(int r) { return r < K ? r : r - K; }
static inline int rh2(int r) { return r >= K; }
// run register r forward over digits s[0..len) at pos; v = its value, aux = h1 of the machine at the start (for h2 registers)
static inline u32 regF(int r, u32 v, u32 aux, int pos, const u8 *s, int len) {
  int m = rm(r); const u8 *o = OFF[m] + pos;
  if (!rh2(r)) { for (int i = 0; i < len; i++) { int d = s[i] + o[i]; if (d >= 95) d -= 95; v = (v ^ d) * P1; } return v; }
  u32 a = aux, b = v; for (int i = 0; i < len; i++) { int d = s[i] + o[i]; if (d >= 95) d -= 95; stepF(&a, &b, d); } return b;
}
// backward; aux = h1 of the machine at the END
static inline u32 regB(int r, u32 v, u32 aux, int pos, const u8 *s, int len) {
  int m = rm(r); const u8 *o = OFF[m] + pos;
  if (!rh2(r)) { for (int i = len - 1; i >= 0; i--) { int d = s[i] + o[i]; if (d >= 95) d -= 95; v = (v * IP1) ^ d; } return v; }
  u32 a = aux, b = v; for (int i = len - 1; i >= 0; i--) { int d = s[i] + o[i]; if (d >= 95) d -= 95; stepB(&a, &b, d); } return b;
}
static u32 h1F(int m, u32 a, int pos, const u8 *s, int len) { const u8 *o = OFF[m] + pos; for (int i = 0; i < len; i++) { int d = s[i] + o[i]; if (d >= 95) d -= 95; a = (a ^ d) * P1; } return a; }

typedef struct { int pos, len, n; u8 *alt; } Block;
static u32 *cur;   // register values at the current place (valid for the registers that the blocks so far keep fixed)

// hash table: key -> payload (u32), open addressing
typedef struct { u32 *k, *v; u8 *used; u64 mask; } Tab;
static void tabInit(Tab *t, int bits) { u64 n = 1ull << bits; t->mask = n - 1; t->k = malloc(n * 4); t->v = malloc(n * 4); t->used = calloc(n, 1); }
static void tabClear(Tab *t) { memset(t->used, 0, t->mask + 1); }
static void tabFree(Tab *t) { free(t->k); free(t->v); free(t->used); }
static inline u64 hsh(u32 k) { return (u64)(k * 0x9e3779b1u); }
static void tabPut(Tab *t, u32 k, u32 v) { u64 i = hsh(k) & t->mask; while (t->used[i]) { if (t->k[i] == k) return; i = (i + 1) & t->mask; } t->used[i] = 1; t->k[i] = k; t->v[i] = v; }
static int tabGet(Tab *t, u32 k, u32 *v) { u64 i = hsh(k) & t->mask; while (t->used[i]) { if (t->k[i] == k) { *v = t->v[i]; return 1; } i = (i + 1) & t->mask; } return 0; }

// plain MITM for register 0 (h1 of machine 0) over 7 digits: from v to target tau; want up to `want` solutions (digit strings) into out
static int plain7(int pos, u32 v, u32 tau, int want, u8 *out, Tab *tab) {
  tabClear(tab);
  for (int i = 0; i < 95 * 95 * 95; i++) { u8 s[3] = { i % 95, (i / 95) % 95, i / 9025 }; tabPut(tab, regF(0, v, 0, pos, s, 3), i); }
  int got = 0; u64 tries = 0; const u32 M4 = 95u * 95 * 95 * 95; u32 start = rnd() % M4;
  for (u32 c = 0; c < M4 && got < want; c++) {
    u32 j = (start + c * 2654435761u) % M4; u8 s[7]; s[3] = j % 95; s[4] = (j / 95) % 95; s[5] = (j / 9025) % 95; s[6] = j / 857375;
    u32 w = regB(0, tau, 0, pos + 3, s + 3, 4), i; tries++;
    if (tabGet(tab, w, &i)) { s[0] = i % 95; s[1] = (i / 95) % 95; s[2] = i / 9025; memcpy(out + (size_t)got * 7, s, 7); got++; }
  }
  return got;
}

static int LEN[40];
static Tab TAB1, TAB2;
static Block build(int L, int pos);
// MITM on register r over 4 blocks: from value v (aux h1 values at the 5 boundaries in hb) to tau.
// F forward pairs, B backward pairs; collects up to want matches as index quadruples.
static int mitm4(int r, Block *b, u32 v, u32 tau, const u32 *hb, int F, int B, int want, int (*q)[4]) {
  Tab *t = &TAB2; tabClear(t);
  int n0 = b[0].n, n1 = b[1].n, n2 = b[2].n, n3 = b[3].n;
  u32 *v1 = malloc(4 * n0);
  for (int a = 0; a < n0; a++) v1[a] = regF(r, v, hb[0], b[0].pos, b[0].alt + (size_t)a * b[0].len, b[0].len);
  int per = F / n0; if (per < 1) per = 1; if (per > n1) per = n1;
  for (int a = 0; a < n0; a++) for (int k = 0; k < per; k++) { int c = (int)(rnd() % n1); u32 w = regF(r, v1[a], hb[1], b[1].pos, b[1].alt + (size_t)c * b[1].len, b[1].len); tabPut(t, w, (u32)a << 16 | c); }
  free(v1);
  u32 *w3 = malloc(4 * n3);
  for (int d = 0; d < n3; d++) w3[d] = regB(r, tau, hb[4], b[3].pos, b[3].alt + (size_t)d * b[3].len, b[3].len);
  int got = 0; int perB = B / n3; if (perB < 1) perB = 1;
  for (int round = 0; got < want && round < 64; round++) {
    for (int d = 0; d < n3 && got < want; d++) for (int k = 0; k < perB && got < want; k++) {
      int c = (int)(rnd() % n2); u32 w = regB(r, w3[d], hb[3], b[2].pos, b[2].alt + (size_t)c * b[2].len, b[2].len), ab;
      if (tabGet(t, w, &ab)) { q[got][0] = ab >> 16; q[got][1] = ab & 0xffff; q[got][2] = c; q[got][3] = d; got++; }
    }
    if (want == NALT) break;   // building: one pass
  }
  free(w3); return got;
}

// a block of level L at pos (neutral for registers 0..L-1 from the inputs in cur[]); updates cur[0..L-1]
static Block build(int L, int pos) {
  Block B = { pos, LEN[L], 0, NULL };
  if (L == 1) {
    u32 tau = (u32)rnd(); B.alt = malloc((size_t)NALT * 7); B.n = plain7(pos, cur[0], tau, NALT, B.alt, &TAB1); cur[0] = tau; return B;
  }
  int r = L - 1; Block sb[4]; u32 hb[5]; int m = rm(r); u32 v = cur[r]; int p = pos;
  for (int i = 0; i < 4; i++) { hb[i] = cur[m]; sb[i] = build(L - 1, p); p += sb[i].len; } hb[4] = cur[m];
  if (!rh2(r)) for (int i = 0; i < 5; i++) hb[i] = 0;
  u32 tau = (u32)rnd(); int (*q)[4] = malloc(sizeof(int[4]) * NALT);
  int got = mitm4(r, sb, v, tau, hb, 1 << 22, 1 << 22, NALT, q);
  B.n = got; B.alt = malloc((size_t)got * B.len);
  for (int g = 0; g < got; g++) { u8 *o = B.alt + (size_t)g * B.len; for (int i = 0; i < 4; i++) { memcpy(o, sb[i].alt + (size_t)q[g][i] * sb[i].len, sb[i].len); o += sb[i].len; } }
  for (int i = 0; i < 4; i++) free(sb[i].alt); free(q);
  cur[r] = tau;
  if (L >= 4) fprintf(stderr, "  level %d block at %d: %d alternatives\n", L, pos, got);
  return B;
}

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "usage: steer in.bin out.bin\n"); return 1; }
  FILE *f = fopen(argv[1], "rb"); if (!f) return 1; u64 seed;
  if (fread(&H, 4, 1, f) != 1 || fread(&K, 4, 1, f) != 1 || fread(&P0, 4, 1, f) != 1 || fread(&seed, 8, 1, f) != 1) return 1;
  KEYS = malloc(4 * K); T = malloc(8 * K); R0 = malloc(H); OFF = malloc(sizeof(u8 *) * K);
  if (fread(KEYS, 4, K, f) != (size_t)K || fread(T, 8, K, f) != (size_t)K || fread(R0, 1, H, f) != (size_t)H) return 1;
  for (int m = 0; m < K; m++) { OFF[m] = malloc(H); if (fread(OFF[m], 1, H, f) != (size_t)H) return 1; }
  fclose(f); rs = seed; IP1 = inv(P1); IP2 = inv(P2); IC1 = inv(0x85ebca6bu); IC2 = inv(0xc2b2ae35u);
  int n = 2 * K; LEN[1] = 7; for (int L = 2; L < n; L++) LEN[L] = 4 * LEN[L - 1];
  int len = 7; for (int R = 1; R < n; R++) len += 4 * LEN[R];
  fprintf(stderr, "steer: H %d, %d machines, %d registers, region %d..%d (%d digits)\n", H, K, n, P0, P0 + len, len);
  if (P0 + len > H) { fprintf(stderr, "region does not fit\n"); return 2; }
  tabInit(&TAB1, 21); tabInit(&TAB2, 23);
  double t0 = now();
  // machine states at p0 (prefix) and the states needed at p0+len (targets pulled back through the suffix)
  u32 (*S)[2] = malloc(8 * K), (*Q)[2] = malloc(8 * K);
  for (int m = 0; m < K; m++) {
    u32 a = 0x811c9dc5u ^ KEYS[m], b = 0x9747b28cu + KEYS[m];
    for (int i = 0; i < P0; i++) stepF(&a, &b, md(m, i, R0[i])); S[m][0] = a; S[m][1] = b;
    finInv(T[m][0], T[m][1], &a, &b);
    for (int i = H - 1; i >= P0 + len; i--) stepB(&a, &b, md(m, i, R0[i])); Q[m][0] = a; Q[m][1] = b;
  }
  cur = malloc(4 * n); for (int m = 0; m < K; m++) { cur[m] = S[m][0]; cur[K + m] = S[m][1]; }
  // build the regions, R = n-1 .. 1
  Block reg[40][4]; u32 rin[40], hbr[40][5]; int pos = P0;
  for (int R = n - 1; R >= 1; R--) {
    int m = rm(R); rin[R] = cur[R];
    for (int i = 0; i < 4; i++) { hbr[R][i] = cur[m]; reg[R][i] = build(R, pos); pos += reg[R][i].len; }
    hbr[R][4] = cur[m]; if (!rh2(R)) for (int i = 0; i < 5; i++) hbr[R][i] = 0;
    fprintf(stderr, "region %d built (%.1f s)\n", R, now() - t0);
  }
  int p7 = pos; u32 in0 = cur[0];
  u8 *out = malloc(len);
  // pick paths from the end: register 0 first
  { u8 s[7]; if (plain7(p7, in0, Q[0][0], 1, s, &TAB1) != 1) { fprintf(stderr, "register 0: no solution\n"); return 3; }
    memcpy(out + (p7 - P0), s, 7); for (int m = 0; m < K; m++) for (int i = 6; i >= 0; i--) stepB(&Q[m][0], &Q[m][1], md(m, p7 + i, s[i])); }
  for (int R = 1; R < n; R++) {
    int m = rm(R); u32 tau = rh2(R) ? Q[m][1] : Q[m][0]; int q[1][4];
    if (rh2(R) && Q[m][0] != hbr[R][4]) { fprintf(stderr, "h1 mismatch at region %d\n", R); return 4; }
    int got = mitm4(R, reg[R], rin[R], tau, hbr[R], 1 << 18, 1 << 18, 1, q);
    if (!got) { fprintf(stderr, "region %d: no path\n", R); return 3; }
    for (int i = 3; i >= 0; i--) {
      Block *b = &reg[R][i]; const u8 *s = b->alt + (size_t)q[0][i] * b->len; memcpy(out + (b->pos - P0), s, b->len);
      for (int mm = 0; mm < K; mm++) for (int j = b->len - 1; j >= 0; j--) stepB(&Q[mm][0], &Q[mm][1], md(mm, b->pos + j, s[j]));
    }
    fprintf(stderr, "region %d steered (%.1f s)\n", R, now() - t0);
  }
  for (int m = 0; m < K; m++) if (Q[m][0] != S[m][0] || Q[m][1] != S[m][1]) { fprintf(stderr, "machine %d: start state mismatch\n", m); return 5; }
  // check: run every machine over the whole half
  memcpy(R0 + P0, out, len); int ok = 1;
  for (int m = 0; m < K; m++) { u32 a = 0x811c9dc5u ^ KEYS[m], b = 0x9747b28cu + KEYS[m], x, y; for (int i = 0; i < H; i++) stepF(&a, &b, md(m, i, R0[i])); fin(a, b, &x, &y); if (x != T[m][0] || y != T[m][1]) ok = 0; }
  fprintf(stderr, "check: %s (%.1f s)\n", ok ? "all machines hit" : "FAILED", now() - t0);
  FILE *g = fopen(argv[2], "wb"); fwrite(&len, 4, 1, g); fwrite(out, 1, len, g); fclose(g);
  return ok ? 0 : 6;
}
