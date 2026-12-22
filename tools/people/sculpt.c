// look at the bare sculpt: ./sculpt out.ppm [head|hand|foot|body]
#include "core.h"
#include "body.h"
static float hY(V p) { return sdHead(p); }
static float bodyAll(V p) { float d = sdBody(p); d = smin(d, sdHead(sub(p, v3(0, NECK_Y, 0))), .01f); d = fminf(d, sdHandArm(toArm(p))); return fminf(d, sdFootLeg(toLeg(p))); }
static void shade(Mesh *m) { Mesh *l[1] = { m }; BVH b = bvhMake(l, 1); m->ao = malloc(m->nv * 4); for (int i = 0; i < m->nv; i++) m->ao[i] = openAt(&b, m->p[i], m->n[i], .12f, .0015f); bvhFree(&b); }
int main(int c, char **a) {
  const char *w = c > 2 ? a[2] : "head"; LID = 1; V skin = v3(.86f, .68f, .56f);
  if (!strcmp(w, "head")) { Img im = imgNew(2400, 1500); for (FEM = 0; FEM < 2; FEM++) { Mesh m = net(hY, v3(-.17f, -.14f, -.14f), v3(.17f, .26f, .13f), .0022f); shade(&m); Mesh e = { 0 }; float yaw[4] = { 0, .75f, 1.5708f, 2.6f }; for (int k = 0; k < 4; k++) draw(&im, &m, v3(0, .10f, 0), yaw[k], k == 1 ? .1f : 0, 2050, 300 + k * 600, 375 + FEM * 750, skin, 0);
      (void)e; printf("head %d: %d tris\n", FEM, m.nt); meshFree(&m); } imgSave(&im, a[1], 2); }
  if (!strcmp(w, "hand")) { FEM = 0; Img im = imgNew(2000, 1000); Mesh m = net(sdHandArm, v3(-.08f, -.76f, -.10f), v3(.07f, -.36f, .08f), .0018f); shade(&m); float yaw[4] = { 1.5708f, -1.5708f, 0, .8f }; for (int k = 0; k < 4; k++) draw(&im, &m, v3(-.01f, -.62f, -.01f), yaw[k], 0, 3200, 250 + k * 500, 440, skin, 0); printf("hand %d tris\n", m.nt); imgSave(&im, a[1], 2); }
  if (!strcmp(w, "foot")) { FEM = 0; Img im = imgNew(2000, 900); Mesh m = net(sdFootLeg, v3(-.08f, -.95f, -.24f), v3(.09f, -.36f, .10f), .0025f); shade(&m); float yaw[4] = { 1.5708f, -1.5708f, 0.6f, 0 }; for (int k = 0; k < 4; k++) draw(&im, &m, v3(0, -.76f, -.05f), yaw[k], k > 1 ? .7f : 0, 1700, 250 + k * 500, 400, skin, 0); printf("foot %d tris\n", m.nt); imgSave(&im, a[1], 2); }
  if (!strcmp(w, "body")) { Img im = imgNew(2400, 2100); for (FEM = 0; FEM < 2; FEM++) { fgSet = 0; Mesh m = net(bodyAll, v3(-.75f, -.95f, -.24f), v3(.75f, .84f, .22f), .006f); shade(&m); float yaw[3] = { 0, .8f, 1.5708f }; for (int k = 0; k < 3; k++) draw(&im, &m, v3(0, -.06f, 0), yaw[k], 0, 1050, 400 + k * 400 + FEM * 1200 - (k == 0 ? 60 : k == 2 ? 80 : 0), 1050, skin, 0); printf("body %d: %d tris\n", FEM, m.nt); meshFree(&m); } imgSave(&im, a[1], 2); }
  return 0;
}
