#include "core.h"
#include "body.h"
#include "hair.h"
static float hd(V p) { return sdHead(p); }
int main(int c, char **a) { Img im = imgNew(4 * 440 * 2, 4 * 440 * 2); LID = 1; for (HS_ = 0; HS_ < H_N; HS_++) { FEM = HS_ == H_BUN || HS_ == H_LONG || HS_ == H_BOB || HS_ == H_CURLY; Mesh h = net(hd, v3(-.17f, -.12f, -.14f), v3(.17f, .26f, .13f), .0032f), f = net(sdHair, v3(-.135f, -.19f, -.15f), v3(.135f, .29f, .17f), .0032f); bigParts(&f, 200); normals(&f); Mesh m = meshNew(f.nv, f.nt); memcpy(m.p, f.p, f.nv * sizeof(V)); memcpy(m.t, f.t, f.nt * 12); reduce(&m, HTRI[HS_], 0, .02f); fineNormals(&m, &f, .40f); Mesh b = net(sdBrow, v3(-.06f, .13f, -.12f), v3(.06f, .16f, -.03f), .0015f);
    Mesh *l[2] = { &h, &f }; BVH B = bvhMake(l, 2); Mesh *q[3] = { &h, &m, &b }; for (int k = 0; k < 3; k++) { q[k]->ao = malloc(q[k]->nv * 4); for (int i = 0; i < q[k]->nv; i++) q[k]->ao[i] = openAt(&B, q[k]->p[i], q[k]->n[i], .08f, .002f); } printf("%s fine %d -> %d, brow %d\n", HNAME[HS_], f.nt, m.nt, b.nt);
    float yw[2] = { .55f, 2.35f }; for (int k = 0; k < 2; k++) { float ox = 220 + (HS_ % 4) * 880 / 1 + k * 440 - 0, oy = 460 + (HS_ / 4) * 880; ox = 230 + ((HS_ % 4) * 2 + k) * 440; for (int z = 0; z < 3; z++) draw(&im, q[z], v3(0, .06f, 0), yw[k], .05f, 1450, ox, oy, z == 0 ? v3(.86f, .68f, .56f) : v3(.36f, .25f, .18f), 0); } }
  im.h = 1760; imgSave(&im, a[1], 2); return 0; }
