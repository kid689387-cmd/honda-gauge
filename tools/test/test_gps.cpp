// Host test: NMEA parser + standing-start timer.
//   g++ -std=c++17 -Itools/test -Isrc tools/test/test_gps.cpp src/gps_nmea.cpp src/perf.cpp -o /tmp/tg && /tmp/tg
#include "app.h"
#include <stdio.h>
#include <math.h>
#include <string>
App app;
static uint32_t fakeNow = 0;
uint32_t nowMs() { return fakeNow; }

static std::string nmea(const char *body) {
  unsigned cs = 0; for (const char *p = body; *p; p++) cs ^= (unsigned char)*p;
  char b[160]; snprintf(b, sizeof(b), "$%s*%02X", body, cs); return b;
}
static int fails = 0;
static void near(const char *what, double got, double want, double tol) {
  bool ok = fabs(got - want) <= tol;
  printf("%-18s got %8.3f want %8.3f %s\n", what, got, want, ok ? "OK" : "FAIL");
  if (!ok) fails++;
}

int main() {
  // GGA
  gpsParseLine(nmea("GPGGA,051200.00,1345.1234,N,10030.5678,E,1,08,1.10,12.5,M,-27.0,M,,").c_str(), 0);
  near("sats", app.gps.sats, 8, 0); near("hdop", app.gps.hdop, 1.1, 1e-3); near("alt", app.gps.alt, 12.5, 1e-3);
  // bad checksum is rejected
  if (gpsParseLine("$GPRMC,051200.00,A,1345.1234,N,10030.5678,E,0.0,,041226,,,A*00", 0)) { puts("bad checksum accepted FAIL"); fails++; }

  // standing still 2 s then accelerate at 10 km/h per s, 5 Hz
  const double a = 10.0;                    // km/h per second
  double lat = 13.75, lon = 100.5;
  double t0 = 2.0;                          // launch time (s)
  for (int k = 0; k <= 5 * 25; k++) {
    double t = k * 0.2;
    double v = t < t0 ? 0 : a * (t - t0);
    double s = t < t0 ? 0 : 0.5 * (a / 3.6) * (t - t0) * (t - t0);   // metres
    double la = lat + s / 111320.0;
    int tod = 5 * 3600 + 12 * 60;           // 05:12:00
    double ts = tod + t;
    int hh = (int)ts / 3600, mm = ((int)ts % 3600) / 60; double ss = fmod(ts, 60);
    char body[140];
    int ld = (int)la; double lm = (la - ld) * 60;
    int od = (int)lon; double om = (lon - od) * 60;
    snprintf(body, sizeof(body), "GNRMC,%02d%02d%05.2f,A,%02d%08.5f,N,%03d%08.5f,E,%.3f,0.0,041226,,,A",
             hh, mm, ss, ld, lm, od, om, v / 1.852);
    fakeNow = (uint32_t)(t * 1000) + 37;    // arrival jitter does not matter: fix time is used
    gpsParseLine(nmea(body).c_str(), fakeNow);
  }
  Perf &p = app.perf;
  printf("state %d gps %d runs %d\n", p.state, p.gps, p.runs);
  near("0-60 s", p.res[0] / 1000.0, 6.0, 0.05);
  near("0-100 s", p.res[1] / 1000.0, 10.0, 0.05);
  near("201 m s", p.res[2] / 1000.0, sqrt(2 * 201.168 / (a / 3.6)), 0.10);
  near("201 m trap", p.trap[2], a * sqrt(2 * 201.168 / (a / 3.6)), 1.0);
  near("402 m s", p.res[3] / 1000.0, sqrt(2 * 402.336 / (a / 3.6)), 0.10);
  near("402 m trap", p.trap[3], a * sqrt(2 * 402.336 / (a / 3.6)), 1.0);
  near("trip km", app.stats.tripAKm, 0.5 * (a / 3.6) * 23 * 23 / 1000.0, 0.02);
  near("best 0-100", app.stats.best[1] / 1000.0, 10.0, 0.05);
  printf(fails ? "\n%d FAILED\n" : "\nALL OK\n", fails);
  return fails != 0;
}
