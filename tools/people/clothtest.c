// look at one draped garment: ./clothtest out.ppm <name>
#include "core.h"
#include "body.h"
#include "cloth.h"
#include "garments.h"
static float skinSd(V p) { float d = smin(sdHead(sub(p, v3(0, NECK_Y, 0))), 1e9f, .01f); d = fminf(d, sdHandArm(toArm(p))); return fminf(d, sdFootLeg(toLeg(p))); }
int main(int c, char **a) { LID = 1; const char *w = a[2]; int fine = c > 3 ? atoi(a[3]) : 0; Img im = imgNew(2800, 2100);
  for (int g = 0; g < NG; g++) { if (strcmp(w, GAR[g].name)) continue; CT = &GAR[g]; FEM = CT->fem; Mesh f = garment(g, 1); printf("%s fine %d tris\n", w, f.nt); Mesh m = f; if (!fine) { m = meshNew(f.nv, f.nt); memcpy(m.p, f.p, f.nv * sizeof(V)); memcpy(m.t, f.t, f.nt * 12); reduce(&m, GTRI[g], 0, .02f); fineNormals(&m, &f, .45f); printf("reduced %d tris, %d points\n", m.nt, m.nv); }
    Mesh s = net(skinSd, v3(-.70f, -.95f, -.24f), v3(.70f, .84f, .22f), .007f); Mesh *l[2] = { &f, &s }; BVH b = bvhMake(l, 2); m.ao = malloc(m.nv * 4); for (int i = 0; i < m.nv; i++) m.ao[i] = openAt(&b, m.p[i], m.n[i], .16f, .004f); s.ao = malloc(s.nv * 4); for (int i = 0; i < s.nv; i++) s.ao[i] = openAt(&b, s.p[i], s.n[i], .16f, .004f);
    float yaw[4] = { 0, .8f, 1.5708f, 2.7f }; for (int k = 0; k < 4; k++) { float ox = 330 + k * 710 - (k > 1 ? 60 : 0); draw(&im, &m, v3(0, -.06f, 0), yaw[k], 0, 1080, ox, 1050, v3(.88f, .84f, .74f), 0); draw(&im, &s, v3(0, -.06f, 0), yaw[k], 0, 1080, ox, 1050, v3(.86f, .68f, .56f), 0); } }
  imgSave(&im, a[1], 2); return 0; }
