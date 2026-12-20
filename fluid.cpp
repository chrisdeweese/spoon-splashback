// 2D staggered-grid FLIP/PIC free surface solver. Length in mm; time in ms.
// Signed cut faces for the spoon, atmospheric pressure at air, open outflow.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <random>
#include <vector>
using namespace std;
struct V {
  float x = 0, y = 0;
  V operator+(V b) const { return {x + b.x, y + b.y}; }
  V operator-(V b) const { return {x - b.x, y - b.y}; }
  V operator*(float s) const { return {x * s, y * s}; }
  float dot(V b) const { return x * b.x + y * b.y; }
};
struct Particle {
  V p, v;
  bool counted = false;
};
struct Spoon {
  float c, s;
  const float A = 32, D = 12;
  Spoon(float tilt) : c(cos(tilt * M_PI / 180)), s(sin(tilt * M_PI / 180)) {}
  V local(V p) const { return {c * p.x + s * p.y, -s * p.x + c * p.y}; }
  V world(V p) const { return {c * p.x - s * p.y, s * p.x + c * p.y}; }
  float sdf(V p, V *normal = nullptr) const {
    auto q = local(p);
    float x = clamp(q.x, -A, A);
    const float k = D / (A * A);
    // Nearest point on the bowl's curved mid-surface, then handle and radiused
    // tip.
    for (int j = 0; j < 3; j++) {
      float a = 2 * k * x, b = k * x * x - 1.1f - q.y;
      x = clamp(x - (x - q.x + a * b) / max(.6f, 1 + a * a + 2 * k * b), -A, A);
    }
    V d = q - V{x, k * x * x - 1.1f};
    float l2 = d.dot(d);
    float rad = 1.1f;
    for (int i = 0; i < 2; i++) {
      V b = i ? V{46, 15} : V{32, 10.9f}, e = i ? V{134, 18} : V{46, 15};
      V v = e - b;
      V w = q - b;
      V r = w - v * clamp(w.dot(v) / v.dot(v), 0.f, 1.f);
      if (r.dot(r) < l2) {
        l2 = r.dot(r);
        d = r;
      }
    }
    float l = sqrtf(l2);
    if (normal)
      *normal = world(d * (1.f / max(l, .0001f)));
    return l - rad;
  }
};
// Face velocities, transfer weights, pre-projection velocities, open
// fractions, signed distance, deposited mass and an active-set marker.
struct Cell {
  float u = 0, v = 0, su = 0, sv = 0, ou = 0, ov = 0, wu = 1, wv = 1, phi = 10,
        m = 0;
  int mark = 0;
};
struct Stencil {
  int i;
  float a, b, c, d, k, src;
};
struct Solver {
  float h, inv, dt, Wjet, vin, offset;
  int w, H, frame = 0, emit = 0, hits = 0, left = 0;
  float phase = 0, time = 0;
  Spoon spoon;
  vector<Particle> ps;
  vector<Cell> g;
  vector<float> pressure;
  vector<Stencil> cells[2];
  vector<int> active, wet;
  mt19937 rng;
  FILE *out = nullptr;
  float x0 = -187, y0 = -104;
  float minClear = 100, peak = 0;
  Solver(float angle, float width, float speed, float xoff, float dx, int seed)
      : h(dx), inv(1 / h), dt(.31f * h), Wjet(width), vin(speed), offset(xoff),
        spoon(angle), rng(seed) {
    w = ceilf(374 / h);
    H = ceilf(950 / h);
    g.resize(w * H);
    pressure.resize(w * H);
    ps.reserve(32000);
    for (int j = 1; j < H - 1; j++)
      for (int i = 1; i < w - 1; i++) {
        V p{x0 + i * h, y0 + j * h};
        auto &z = g[i + j * w];
        z.phi = spoon.sdf(p + V{.5f * h, .5f * h});
        if (z.phi > 2 * h)
          continue;
        float a = spoon.sdf(p), b = spoon.sdf(p + V{0, h}),
              c = spoon.sdf(p + V{h, 0});
        auto frac = [](float x, float y) {
          if (x < 0 && y < 0)
            return 0.f;
          if (x >= 0 && y >= 0)
            return 1.f;
          return clamp(max(x, y) / fabs(x - y), 0.f, 1.f);
        };
        z.wu = frac(a, b);
        z.wv = frac(a, c);
      }
  }
  int idx(V p) { return int((p.x - x0) * inv) + w * int((p.y - y0) * inv); }
  void inject() {
    float sep = .5f * h;
    int nx = max(2, int(roundf(Wjet / sep)));
    phase += vin * dt;
    while (phase >= sep) {
      phase -= sep;
      float wob = .32f * sinf(time * .076f) + .13f * cosf(time * .134f);
      for (int j = 0; j < nx; j++) {
        auto rn = [&]() { return (float(rng()) / 4294967296.f - .5f); };
        float x = (j + .5f - nx * .5f) * sep + offset + wob + rn() * .09f * h;
        ps.push_back({{x, 94 - phase + rn() * .08f * h},
                      {.012f * rn(), -vin * (1 + .012f * rn())}});
        emit++;
      }
    }
  }
  template <class F> inline void kernel(float X, float Y, F fn) {
    int i = int(X), j = int(Y), k = i + j * w;
    float fx = X - i, fy = Y - j;
    fn(k, (1 - fx) * (1 - fy));
    fn(k + 1, fx * (1 - fy));
    fn(k + w, (1 - fx) * fy);
    fn(k + w + 1, fx * fy);
  }
  void step() {
    time += dt;
    frame++;
    if (time <= 180)
      inject();
    for (int k : active) {
      auto &z = g[k];
      z.su = z.sv = z.u = z.v = z.m = 0;
      pressure[k] = 0;
    }
    active.clear();
    wet.clear();
    for (auto &r : ps) {
      float x = (r.p.x - x0) * inv, y = (r.p.y - y0) * inv;
      int k = int(x) + w * int(y);
      if (g[k].mark != frame) {
        g[k].mark = frame;
        wet.push_back(k);
      }
      kernel(x - .5f, y - .5f, [&](int i, float wt) { g[i].m += wt; });
      kernel(x, y - .5f, [&](int i, float wt) {
        auto &z = g[i];
        z.u += wt * r.v.x;
        z.su += wt;
      });
      kernel(x - .5f, y, [&](int i, float wt) {
        auto &z = g[i];
        z.v += wt * r.v.y;
        z.sv += wt;
      });
    }
    // Visit precisely the wet cells and one halo, including all deposited
    // faces.
    for (int k : wet)
      for (int j : {-w, 0, w})
        for (int l : {-1, 0, 1}) {
          int i = k + j + l;
          auto &z = g[i];
          if (z.mark == -frame)
            continue;
          active.push_back(i);
          z.mark = -frame;
        }
    for (int i : wet)
      g[i].mark = frame;
    for (int i : active) {
      auto &z = g[i];
      if (z.su > 0)
        z.u /= z.su;
      if (z.sv > 0)
        z.v /= z.sv;
      z.ou = z.u;
      z.ov = z.v;
      if (z.sv > 0)
        z.v -= .00981f * dt;
    }
    cells[0].clear();
    cells[1].clear();
    for (int i : wet) {
      auto &z = g[i];
      auto &R = g[i + 1];
      auto &T = g[i + w];
      float a = z.wu, b = R.wu, c = z.wv, d = T.wv, den = a + b + c + d;
      if (den < .05f)
        continue;
      float div = b * R.u - a * z.u + d * T.v - c * z.v;
      float bias = .035f * max(0.f, z.m - 4.1f);
      cells[(i % w + i / w) & 1].push_back(
          {i, a, b, c, d, 1 / den, bias - div});
    }
    // Red-black SOR for pressure impulse. Empty cells are zero pressure.
    auto *P = pressure.data();
    for (int it = 0; it < 19; it++)
      for (auto &list : cells)
        for (auto &r : list) {
          int i = r.i;
          float p = r.k * (r.src + r.a * P[i - 1] + r.b * P[i + 1] +
                           r.c * P[i - w] + r.d * P[i + w]);
          P[i] += 1.64f * (p - P[i]);
        }
    for (int i : active) {
      auto &z = g[i];
      if (z.wu > 0)
        z.u += P[i - 1] - P[i];
      if (z.wv > 0)
        z.v += P[i - w] - P[i];
    }
    int n = 0;
    for (auto &r : ps) {
      float x = (r.p.x - x0) * inv, y = (r.p.y - y0) * inv;
      V pic{}, old{}, weight{};
      kernel(x, y - .5f, [&](int i, float b) {
        auto &z = g[i];
        if (z.su > 0) {
          pic.x += b * z.u;
          old.x += b * z.ou;
          weight.x += b;
        }
      });
      kernel(x - .5f, y, [&](int i, float b) {
        auto &z = g[i];
        if (z.sv > 0) {
          pic.y += b * z.v;
          old.y += b * z.ov;
          weight.y += b;
        }
      });
      r.v = pic + (r.v - old) * .968f;
      float speed2 = r.v.dot(r.v);
      if (speed2 > 36)
        r.v = r.v * (6 / sqrtf(speed2));
      r.p = r.p + r.v * dt;
      if (g[idx(r.p)].phi < 2 * h) {
        V normal;
        float gap = spoon.sdf(r.p, &normal);
        if (gap < .20f * h) {
          r.p = r.p + normal * (.20f * h - gap);
          r.v = r.v - normal * min(0.f, r.v.dot(normal));
        }
      }
      // First crossing only: the handle is on the positive x side.
      if (!r.counted && fabs(r.p.x) >= 150) {
        if (r.p.y >= -25) {
          if (r.p.x > 0)
            hits++;
          else
            left++;
        }
        r.counted = true;
      }
      if (r.p.x > 42)
        peak = max(peak, r.p.x);
      if (fabs(r.p.x) < 174 && r.p.y > -88 && r.p.y < 825)
        ps[n++] = r;
    }
    ps.resize(n);
  }
  void save() {
    int n = ps.size();
    float head[] = {time,        float(n),    float(emit),
                    float(hits), float(left), peak};
    fwrite(head, sizeof(float), 6, out);
    for (auto &r : ps)
      fwrite(&r, sizeof(float), 4, out);
  }
};
int main(int argc, char **argv) {
  if (argc != 9) {
    fprintf(stderr, "Usage: fluid degrees width_mm speed_m_s offset_mm cell_mm "
                    "seed duration_ms output.bin|-\n");
    return 1;
  }
  float angle = atof(argv[1]), width = atof(argv[2]), speed = atof(argv[3]),
        offset = atof(argv[4]), dx = atof(argv[5]);
  int seed = atoi(argv[6]), ms = atoi(argv[7]);
  if (!(angle >= 0 && angle <= 60 && width >= 2 && width <= 25 && speed >= .1 &&
        speed <= 4 && offset >= -20 && offset <= 20 && dx >= .5 && dx <= 1.5 &&
        ms >= 2 && ms <= 2000)) {
    fprintf(stderr, "Input outside supported range.\n");
    return 2;
  }
  Solver s(angle, width, speed, offset, dx, seed);
  if (*argv[8] != '-') {
    s.out = fopen(argv[8], "wb");
    if (!s.out) {
      perror("open replay");
      return 3;
    }
  }
  for (int f = 0; f <= ms; f += 2) {
    while (s.time + .5f * s.dt < f)
      s.step();
    if (s.out)
      s.save();
  }
  if (s.out && fclose(s.out)) {
    perror("close replay");
    return 4;
  }
  printf("%g,%g,%g,%g,%g,%d,%d,%d,%d,%zu\n", angle, width, speed, offset, dx,
         seed, s.emit, s.hits, s.left, s.ps.size());
}
