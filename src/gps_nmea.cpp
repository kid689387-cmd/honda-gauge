// NMEA parser for the GPS: RMC (position, speed, time, date) and GGA
// (satellites, HDOP, altitude). Pure code with no hardware access, so it also
// builds in the host simulator and tests.
#include "app.h"
#include <stdlib.h>
#include <string.h>
#include <math.h>

static int hexv(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  return -1;
}

// split "a,b,,c" in place; returns the number of fields
static int split(char *s, char **f, int max) {
  int n = 0;
  f[n++] = s;
  for (char *p = s; *p && n < max; p++)
    if (*p == ',') { *p = 0; f[n++] = p + 1; }
  return n;
}

// "ddmm.mmmm" + hemisphere -> signed degrees
static double coord(const char *v, const char *h, int degDigits) {
  if (!*v) return 0;
  char d[4] = {0};
  memcpy(d, v, degDigits);
  double deg = atof(d) + atof(v + degDigits) / 60.0;
  return (*h == 'S' || *h == 'W') ? -deg : deg;
}

// Distance between two points in km (equirectangular; fine for 0.2 s steps).
static float stepKm(double la1, double lo1, double la2, double lo2) {
  const double R = 6371.0, k = M_PI / 180.0;
  double x = (lo2 - lo1) * k * cos((la1 + la2) * 0.5 * k);
  double y = (la2 - la1) * k;
  return (float)(R * sqrt(x * x + y * y));
}

bool gpsParseLine(const char *line, uint32_t now) {
  // checksum: $....*HH
  if (line[0] != '$') return false;
  const char *star = strchr(line, '*');
  if (!star || hexv(star[1]) < 0 || hexv(star[2]) < 0) return false;
  uint8_t cs = 0;
  for (const char *p = line + 1; p < star; p++) cs ^= (uint8_t)*p;
  if (cs != (hexv(star[1]) << 4 | hexv(star[2]))) return false;

  char buf[100];
  size_t len = star - line - 1;
  if (len >= sizeof(buf)) return false;
  memcpy(buf, line + 1, len);
  buf[len] = 0;
  char *f[20];
  int n = split(buf, f, 20);
  if (strlen(f[0]) != 5) return false;
  const char *type = f[0] + 2;                       // GPRMC / GNRMC -> RMC
  GpsData &g = app.gps;

  if (!strcmp(type, "RMC") && n >= 10) {
    g.seen = true;
    bool fix = f[2][0] == 'A';
    if (strlen(f[1]) >= 6) {
      g.hh = (f[1][0] - '0') * 10 + (f[1][1] - '0');
      g.mi = (f[1][2] - '0') * 10 + (f[1][3] - '0');
      g.ss = (f[1][4] - '0') * 10 + (f[1][5] - '0');
      g.todMs = ((uint32_t)g.hh * 3600 + g.mi * 60 + g.ss) * 1000 + (uint32_t)lroundf(atof(f[1] + 6) * 1000);
    }
    if (strlen(f[9]) == 6) {
      g.dd = (f[9][0] - '0') * 10 + (f[9][1] - '0');
      g.mo = (f[9][2] - '0') * 10 + (f[9][3] - '0');
      g.yy = 2000 + (f[9][4] - '0') * 10 + (f[9][5] - '0');
    }
    // sentences per second (for the "5 Hz" readout)
    static uint32_t winMs = 0; static uint8_t cnt = 0;
    cnt++;
    if (now - winMs >= 1000) { g.rateHz = cnt; cnt = 0; winMs = now; }
    g.lastMs = now;
    if (!fix) { g.fix = false; g.speedKmh = 0; return true; }
    double lat = coord(f[3], f[4], 2), lon = coord(f[5], f[6], 3);
    float kmh = atof(f[7]) * 1.852f;
    if (g.fix && kmh > 3.0f) {                       // trip: only while moving (no drift when parked)
      float d = stepKm(g.lat, g.lon, lat, lon);
      if (d < 0.2f) tripAdd(d);                      // ignore jumps after a lost fix
    }
    g.fix = true;
    g.lat = lat; g.lon = lon;
    g.speedKmh = kmh;
    if (f[8][0]) g.course = atof(f[8]);
    perfFeed(true, g.todMs, kmh);                    // time from the fix itself, not arrival
    return true;
  }
  if (!strcmp(type, "GGA") && n >= 10) {
    g.seen = true;
    g.sats = atoi(f[7]);
    if (f[8][0]) g.hdop = atof(f[8]);
    if (f[9][0]) g.alt = atof(f[9]);
    return true;
  }
  return false;
}
