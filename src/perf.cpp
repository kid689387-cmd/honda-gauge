// Speed source for the gauge, trip meters, and the standing-start timer
// (0-60, 0-100 km/h, 201 m, 402 m). Pure logic: also builds in the simulator.
//
// Timing: samples come from the GPS (5 Hz, stamped with the fix time) or, with
// no GPS fix, from the ECU speed (about 10 Hz, stamped with millis()). Crossings
// are interpolated between samples, so 5 Hz still gives about +/-0.1 s.
#include "app.h"
#include <string.h>

static const float TARGET_KMH[2] = {60, 100};
static const float TARGET_M[2] = {201.168f, 402.336f};   // 1/8 and 1/4 mile

bool speedIsGps() {
  bool gpsOk = app.gps.fix && nowMs() - app.gps.lastMs < 1500;
  if (app.set.spdSrc == 1) return true;
  if (app.set.spdSrc == 0) return false;
  return gpsOk;
}

int speedNow() {
  if (speedIsGps()) return app.gps.fix ? (int)(app.gps.speedKmh + 0.5f) : 0;
  return app.ecu.valid ? app.ecu.speedKmh : 0;
}

void tripAdd(float km) {
  app.stats.odoKm += km;
  app.stats.tripAKm += km;
  app.stats.tripBKm += km;
}

void perfClear() {
  Perf &p = app.perf;
  p.state = PERF_WAIT;
  p.elapsed = 0; p.distM = 0;
  memset(p.res, 0, sizeof(p.res));
  memset(p.trap, 0, sizeof(p.trap));
}

// ---------------------------------------------------------------- timer
static uint32_t tPrev = 0, t0 = 0, stillSince = 0;
static float vPrev = 0, dPrev = 0;
static bool havePrev = false, lastFromGps = false;

void perfFeed(bool fromGps, uint32_t t, float v) {
  // use one source at a time: GPS whenever it has a fix, else the ECU
  bool gpsOk = app.gps.fix && nowMs() - app.gps.lastMs < 1500;
  if (!fromGps && gpsOk) return;
  if (fromGps != lastFromGps) { havePrev = false; if (app.perf.state == PERF_RUN) app.perf.state = PERF_WAIT; }
  lastFromGps = fromGps;
  Perf &p = app.perf;
  p.gps = fromGps;
  if (havePrev && t <= tPrev) {                     // GPS midnight wrap or duplicate
    if (tPrev - t > 3600000UL) t += 86400000UL; else return;
  }
  uint32_t dt = havePrev ? t - tPrev : 0;
  if (havePrev && dt > 2000) { havePrev = false; dt = 0; if (p.state == PERF_RUN) p.state = PERF_WAIT; }

  switch (p.state) {
    case PERF_WAIT:
    case PERF_DONE:
      // stand still for 1 s to arm
      if (v < 2.0f) { if (!stillSince) stillSince = t; if (t - stillSince >= 1000) { p.state = PERF_ARMED; p.elapsed = 0; p.distM = 0; } }
      else stillSince = 0;
      break;
    case PERF_ARMED:
      if (v >= 3.0f && havePrev) {
        // start = where the speed line through the last two samples reaches 0
        float a = (v - vPrev) / (dt ? dt : 1);       // km/h per ms
        uint32_t back = a > 0 ? (uint32_t)(v / a) : dt;
        if (back > dt + 1000) back = dt + 1000;
        t0 = t - back;
        memset(p.res, 0, sizeof(p.res));
        memset(p.trap, 0, sizeof(p.trap));
        dPrev = (v / 3.6f) * back / 2000.0f;         // distance covered since t0 (triangle)
        p.distM = dPrev;
        p.elapsed = t - t0;
        p.state = PERF_RUN;
        stillSince = 0;
      }
      break;
    case PERF_RUN: {
      float d = dPrev + (vPrev + v) / 2.0f / 3.6f * dt / 1000.0f;
      for (int i = 0; i < 2; i++)                    // speed targets
        if (!p.res[i] && vPrev < TARGET_KMH[i] && v >= TARGET_KMH[i]) {
          float tc = tPrev + (TARGET_KMH[i] - vPrev) / (v - vPrev) * dt;
          p.res[i] = (uint32_t)(tc - t0);
        }
      for (int i = 0; i < 2; i++)                    // distance targets
        if (!p.res[2 + i] && dPrev < TARGET_M[i] && d >= TARGET_M[i]) {
          float k = (TARGET_M[i] - dPrev) / (d - dPrev);
          p.res[2 + i] = (uint32_t)(tPrev + k * dt - t0);
          p.trap[2 + i] = (uint16_t)(vPrev + k * (v - vPrev) + 0.5f);
        }
      dPrev = d;
      p.distM = d;
      p.elapsed = t - t0;
      bool all = p.res[0] && p.res[1] && p.res[2] && p.res[3];
      if (all || v < 2.0f || p.elapsed > 90000) {
        p.state = PERF_DONE;
        if (p.res[0] || p.res[1] || p.res[2] || p.res[3]) {
          p.runs++;
          for (int i = 0; i < 4; i++)
            if (p.res[i] && (!app.stats.best[i] || p.res[i] < app.stats.best[i])) app.stats.best[i] = p.res[i];
        }
      }
      break;
    }
  }
  tPrev = t; vPrev = v; havePrev = true;
}
