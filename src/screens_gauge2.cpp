// Main gauge, "racing" style: neon-blue panels, thick RPM arc with a red zone,
// speed box (left), engine-temp box (right), four tiles with icons, logo sticker.
// Drawn with TFT_eSPI primitives only (no full-screen bitmap: no flash room).
#include "app.h"
#include "gfx.h"
#include "brand_logo.h"
#include <stdio.h>
#include <string.h>
#include <math.h>

// ---------------------------------------------------------------- palette
static constexpr uint16_t K_BG     = C_BG;                // same as the logo background
static constexpr uint16_t K_PANEL  = RGB(10, 20, 36);
static constexpr uint16_t K_GLOW   = RGB(24, 150, 255);   // neon blue
static constexpr uint16_t K_GLOW2  = RGB(14, 60, 120);    // outer glow
static constexpr uint16_t K_CYAN   = RGB(70, 220, 255);
static constexpr uint16_t K_RED    = RGB(255, 40, 40);
static constexpr uint16_t K_RED2   = RGB(120, 18, 22);
static constexpr uint16_t K_OFF    = RGB(22, 34, 52);     // unlit arc segment
static constexpr uint16_t K_WHITE  = RGB(240, 245, 250);
static constexpr uint16_t K_DIM    = RGB(120, 140, 165);
static constexpr uint16_t K_YEL    = RGB(255, 214, 0);

// ---------------------------------------------------------------- geometry
static const int CX = 160, CY = 120, R_OUT = 84, R_IN = 69;
static const int GA0 = 60, GA1 = 300;            // 0 deg = 6 o'clock, clockwise
static const int NSEG = 48;
static const float RED_FROM = 0.75f;           // red zone starts at 75 % of max rpm
static int lit2 = -1;

static const int TILE_Y = 178, TILE_H = 52, TILE_W = 76;

static void polar(float ang, float r, int &x, int &y) {
  float a = ang * 0.0174533f;
  x = CX - (int)lroundf(r * sinf(a));
  y = CY + (int)lroundf(r * cosf(a));
}

// ---------------------------------------------------------------- shapes
static void cutPanelEdge(int x, int y, int w, int h, int cut, uint16_t edge, uint16_t glow);

// Panel with cut corners (top-left and bottom-right) and a two-tone neon edge.
static void cutPanel(int x, int y, int w, int h, int cut, uint16_t edge, uint16_t glow, uint16_t fill) {
  // fill: rectangle minus two triangles
  tft.fillRect(x + cut, y, w - cut, h - cut, fill);
  tft.fillRect(x, y + cut, w - cut, h - cut, fill);
  tft.fillTriangle(x, y + cut, x + cut, y, x + cut, y + cut, fill);
  tft.fillTriangle(x + w - cut, y + h, x + w, y + h - cut, x + w - cut, y + h - cut, fill);
  cutPanelEdge(x, y, w, h, cut, edge, glow);
}

static void cutPanelEdge(int x, int y, int w, int h, int cut, uint16_t edge, uint16_t glow) {
  for (int g = 1; g >= 0; g--) {              // outer glow first, then the bright edge
    uint16_t c = g ? glow : edge;
    int o = g;
    int x0 = x - o, y0 = y - o, x1 = x + w - 1 + o, y1 = y + h - 1 + o;
    tft.drawLine(x0 + cut, y0, x1, y0, c);
    tft.drawLine(x1, y0, x1, y1 - cut, c);
    tft.drawLine(x1, y1 - cut, x1 - cut, y1, c);
    tft.drawLine(x1 - cut, y1, x0, y1, c);
    tft.drawLine(x0, y1, x0, y0 + cut, c);
    tft.drawLine(x0, y0 + cut, x0 + cut, y0, c);
  }
}

static void pill(int x, int y, int w, int h, uint16_t edge) {
  tft.fillRoundRect(x, y, w, h, h / 2, K_BG);
  tft.drawRoundRect(x - 1, y - 1, w + 2, h + 2, h / 2 + 1, K_GLOW2);
  tft.drawRoundRect(x, y, w, h, h / 2, edge);
}

// ---------------------------------------------------------------- small icons (about 18x12)
static void icBattery(int x, int y, uint16_t c) {
  tft.drawRect(x, y + 2, 18, 11, c);
  tft.fillRect(x + 3, y, 3, 2, c); tft.fillRect(x + 12, y, 3, 2, c);
  tft.drawFastHLine(x + 3, y + 7, 4, c);
  tft.drawFastHLine(x + 11, y + 7, 4, c); tft.drawFastVLine(x + 13, y + 5, 5, c);
}
static void icThrottle(int x, int y, uint16_t c) {
  tft.drawArc(x + 9, y + 11, 9, 8, 90, 270, c, K_PANEL, false);
  tft.drawLine(x + 9, y + 11, x + 15, y + 4, c);
  tft.fillCircle(x + 9, y + 11, 2, c);
}
static void icEngine(int x, int y, uint16_t c) {
  tft.drawRect(x + 4, y + 3, 11, 9, c);
  tft.drawFastHLine(x + 6, y + 1, 7, c); tft.drawFastVLine(x + 9, y + 1, 2, c);
  tft.drawFastHLine(x, y + 7, 4, c); tft.drawFastVLine(x, y + 5, 5, c);
  tft.drawLine(x + 15, y + 5, x + 18, y + 3, c); tft.drawLine(x + 15, y + 10, x + 18, y + 12, c);
  tft.drawFastVLine(x + 18, y + 3, 10, c);
}
static void icTherm(int x, int y, uint16_t c, uint16_t bg) {
  tft.drawRoundRect(x + 6, y, 5, 10, 2, c);
  tft.fillCircle(x + 8, y + 11, 3, c);
  tft.drawFastHLine(x + 12, y + 3, 3, c); tft.drawFastHLine(x + 12, y + 6, 3, c);
  for (int i = 0; i < 2; i++) {             // waves
    int wy = y + 15 + i * 3;
    for (int k = 0; k < 18; k += 6) { tft.drawLine(x + k, wy, x + k + 3, wy - 1, c); tft.drawLine(x + k + 3, wy - 1, x + k + 6, wy, c); }
  }
  (void)bg;
}
static void icBolt(int x, int y, uint16_t c) {
  tft.fillTriangle(x + 6, y, x + 1, y + 7, x + 5, y + 7, c);
  tft.fillTriangle(x + 4, y + 6, x + 8, y + 6, x + 3, y + 13, c);
}

// ---------------------------------------------------------------- RPM arc
static uint16_t segCol(int i) {
  float t = (float)i / (NSEG - 1);
  if (t >= RED_FROM) return K_RED;
  // dark blue -> neon cyan
  float k = t / RED_FROM;
  uint8_t r = (uint8_t)(20 + 50 * k), g = (uint8_t)(90 + 130 * k), b = 255;
  return RGB(r, g, b);
}

static void drawSeg2(int i, bool on) {
  float span = (float)(GA1 - GA0) / NSEG;
  int a = GA0 + (int)(i * span) + 1;
  int b = GA0 + (int)((i + 1) * span);
  uint16_t off = ((float)i / (NSEG - 1) >= RED_FROM) ? K_RED2 : K_OFF;
  tft.drawArc(CX, CY, R_OUT, R_IN, a, b, on ? segCol(i) : off, K_BG, false);
}

static int topK() { int t = app.set.maxRpm / 1000; return t < 4 ? 4 : t; }

static void dialLabel(int k) {
  int top = topK();
  if (top > 12 && k % 2) return;
  float ang = GA0 + (float)(GA1 - GA0) * k / top;
  int x, y; polar(ang, R_IN - 14, x, y);
  char s[4]; snprintf(s, sizeof(s), "%d", k);
  bool red = (float)k / top >= RED_FROM - 0.001f;
  text(s, x, y, MC_DATUM, red ? K_RED : K_WHITE, K_BG, F_S);
}

static void drawDial() {
  int top = topK();
  // outer neon rim: blue, then red over the red zone
  int aRed = GA0 + (int)((GA1 - GA0) * RED_FROM);
  tft.drawArc(CX, CY, R_OUT + 6, R_OUT + 4, GA0, aRed, K_GLOW, K_BG, true);
  tft.drawArc(CX, CY, R_OUT + 6, R_OUT + 4, aRed, GA1, K_RED, K_BG, true);
  tft.drawArc(CX, CY, R_OUT + 8, R_OUT + 7, GA0, GA1, K_GLOW2, K_BG, true);
  // segments
  lit2 = -1;
  for (int i = 0; i < NSEG; i++) drawSeg2(i, false);
  // ticks: long white at every 1000, short at 500, both just inside the band
  for (int k = 0; k <= top * 2; k++) {
    float ang = GA0 + (float)(GA1 - GA0) * k / (top * 2);
    int x0, y0, x1, y1;
    bool major = (k % 2) == 0;
    polar(ang, R_IN - 1, x0, y0);
    polar(ang, R_IN - (major ? 8 : 4), x1, y1);
    bool red = (float)k / (top * 2) >= RED_FROM - 0.001f;
    uint16_t c = red ? K_RED : (major ? K_WHITE : K_DIM);
    tft.drawLine(x0, y0, x1, y1, c);
    if (major) { tft.drawLine(x0 + 1, y0, x1 + 1, y1, c); }
  }
  for (int k = 0; k <= top; k++) dialLabel(k);
  // red stripes + unit under the number
  for (int i = 0; i < 3; i++) tft.fillTriangle(CX - 46 + i * 6, CY + 44, CX - 42 + i * 6, CY + 36, CX - 39 + i * 6, CY + 36, K_RED);
  for (int i = 0; i < 3; i++) tft.fillTriangle(CX - 42 + i * 6, CY + 44, CX - 39 + i * 6, CY + 36, CX - 38 + i * 6, CY + 44, K_RED);
  text("x1000 RPM", CX + 10, CY + 41, MC_DATUM, K_WHITE, K_BG, F_S);
}

// ---------------------------------------------------------------- static parts
static void drawHeader2() {
  tft.setSwapBytes(true);
  tft.pushImage(2, 0, BRAND_LOGO_W, BRAND_LOGO_H, brandLogo);
  tft.setSwapBytes(false);
}

void gauge2Status() {
  const char *s; uint16_t c;
  switch (app.link) {
    case LINK_DEMO:  s = "DEMO";   c = K_YEL; break;
    case LINK_OK:    s = "ECU";    c = C_OK;  break;
    case LINK_WAKING:s = "WAIT";   c = K_CYAN; break;
    default:         s = "NO ECU"; c = K_RED; break;
  }
  pill(152, 5, 86, 20, c);
  tft.fillTriangle(160, 10, 160, 20, 168, 15, c);
  text(s, 204, 15, MC_DATUM, c, K_BG, F_S);
  pill(244, 5, 72, 20, K_GLOW);
  icBolt(253, 8, K_GLOW);
  char v[12];
  if (app.ecu.valid) snprintf(v, sizeof(v), "%.1fV", app.ecu.battV); else strcpy(v, "--.-V");
  text(v, 287, 15, MC_DATUM, K_WHITE, K_BG, F_S);
}

static const char *tName[4] = {"BAT", "TPS", "MAP", "IAT"};
static const char *tUnit[4] = {"V", "%", "kPa", "°C"};

static void drawTile(int i) {
  int x = 4 + i * 79;
  cutPanel(x, TILE_Y, TILE_W, TILE_H, 6, K_GLOW, K_GLOW2, K_PANEL);
  tft.drawFastHLine(x + 4, TILE_Y + 19, TILE_W - 8, K_GLOW2);
  uint16_t ic = K_WHITE;
  if (i == 0) icBattery(x + 6, TILE_Y + 4, ic);
  else if (i == 1) icThrottle(x + 6, TILE_Y + 3, ic);
  else if (i == 2) icEngine(x + 5, TILE_Y + 4, ic);
  else icTherm(x + 5, TILE_Y + 1, ic, K_PANEL);
  text(tName[i], x + 30, TILE_Y + 10, ML_DATUM, K_WHITE, K_PANEL, F_S);
  text(tUnit[i], x + TILE_W - 5, TILE_Y + 40, MR_DATUM, K_DIM, K_PANEL, F_S);
}

static bool g2Fresh = true;                    // first update after a full redraw

void gauge2Full() {
  g2Fresh = true;
  tft.fillScreen(K_BG);
  // racing stripes along the bottom edge
  for (int i = 0; i < 5; i++) tft.fillTriangle(6 + i * 9, 239, 12 + i * 9, 233, 16 + i * 9, 233, K_RED);
  for (int i = 0; i < 5; i++) tft.fillTriangle(6 + i * 9, 239, 16 + i * 9, 233, 10 + i * 9, 239, K_RED);
  tft.fillRect(60, 235, 120, 2, K_GLOW);
  tft.fillTriangle(180, 235, 186, 235, 184, 237, K_GLOW);
  tft.fillRect(190, 235, 126, 2, K_RED);
  // checker flag strip right of the dial
  for (int r = 0; r < 3; r++)
    for (int c = 0; c < 9; c++)
      if ((r + c) & 1) tft.fillRect(262 + c * 6 - r * 3, 152 + r * 6, 5, 5, RGB(200, 205, 215));
  tft.drawLine(244, 172, 316, 146, K_GLOW2);

  drawDial();
  drawHeader2();
  gauge2Status();

  // speed box (left)
  cutPanel(6, 46, 70, 58, 14, K_GLOW, K_GLOW2, K_PANEL);
  text("km/h", 38, 94, MC_DATUM, K_WHITE, K_PANEL, F_S);
  // engine temperature box (right)
  // starts at x 258 so it clears the dial's outer ring (CX + R_OUT + 8 = 252)
  cutPanel(258, 46, 58, 92, 10, K_RED, K_RED2, K_PANEL);
  text("เครื่อง", 287, 60, MC_DATUM, K_WHITE, K_PANEL, F_TH);
  tft.drawFastHLine(263, 72, 48, K_RED2);
  text("°C", 308, 90, MC_DATUM, K_WHITE, K_PANEL, F_S);
  icTherm(279, 110, K_WHITE, K_PANEL);
  // peak speed under the speed box
  text("MAX", 8, 110, TL_DATUM, K_DIM, K_BG, F_S);
  text("km/h", 8, 152, TL_DATUM, K_DIM, K_BG, F_S);
  for (int i = 0; i < 4; i++) drawTile(i);
}

void gauge2Update() {
  const EcuData &e = app.ecu;
  bool ok = e.valid;
  int lit = ok ? (int)((float)e.rpm * NSEG / (topK() * 1000) + 0.5f) : 0;
  if (lit > NSEG) lit = NSEG;
  if (lit2 < 0) lit2 = 0;
  for (int i = lit; i < lit2; i++) drawSeg2(i, false);
  for (int i = lit2; i < lit; i++) drawSeg2(i, true);
  lit2 = lit;

  char b[16];
  bool fresh = g2Fresh; g2Fresh = false;
  if (ok) snprintf(b, sizeof(b), "%u", e.rpm); else strcpy(b, "----");
  text(b, CX, CY + 6, MC_DATUM, ok ? K_WHITE : K_DIM, K_BG, F_TITLE, 96);
  int top = topK();                                  // labels beside the number
  for (int k = 0; k <= top; k++) {
    float ang = GA0 + (float)(GA1 - GA0) * k / top;
    if (ang < 120 || ang > 240) dialLabel(k);
  }

  // speed: clear the whole inside of the box (not just a text-width strip) so a
  // wide 3-digit number never leaves marks; 3 digits use a smaller font to fit
  static int lastSpd = -2;
  static int lastSrc = -1;
  bool sg = speedIsGps();
  bool have = sg ? app.gps.fix : ok;
  int spd = have ? speedNow() : -1;
  if (spd != lastSpd || fresh || (int)sg != lastSrc) {
    lastSpd = spd;
    if ((int)sg != lastSrc || fresh) {               // label shows where the speed comes from
      lastSrc = sg;
      tft.fillRect(10, 87, 58, 15, K_PANEL);
      text(sg ? "GPS km/h" : "km/h", 38, 94, MC_DATUM, sg ? K_CYAN : K_WHITE, K_PANEL, F_S);
    }
    if (have) snprintf(b, sizeof(b), "%d", spd); else strcpy(b, "--");
    tft.fillRect(21, 49, 53, 36, K_PANEL);            // inside of the box, following
    tft.fillRect(8, 61, 13, 24, K_PANEL);             // its cut top-left corner
    tft.fillTriangle(8, 61, 21, 48, 21, 61, K_PANEL);
    cutPanelEdge(6, 46, 70, 58, 14, K_GLOW, K_GLOW2);   // the clear clips the cut corner
    text(b, 39, 69, MC_DATUM, K_WHITE, K_PANEL, strlen(b) >= 3 ? F_TITLE : F_XL);
  }
  if (ok) snprintf(b, sizeof(b), "%d", e.ectC); else strcpy(b, "--");
  text(b, 283, 90, MC_DATUM, ok && e.ectC > 105 ? K_RED : RGB(255, 70, 60), K_PANEL, F_MD, 38);
  snprintf(b, sizeof(b), "%u", app.stats.peakSpeed);
  text(b, 8, 138, ML_DATUM, K_CYAN, K_BG, F_MD, 52);

  for (int i = 0; i < 4; i++) {
    int x = 4 + i * 79;
    if (!ok) strcpy(b, "--");
    else if (i == 0) snprintf(b, sizeof(b), "%.1f", e.battV);
    else if (i == 1) snprintf(b, sizeof(b), "%d", (int)e.tpsPct);
    else if (i == 2) snprintf(b, sizeof(b), "%d", e.mapKpa);
    else snprintf(b, sizeof(b), "%d", e.iatC);
    uint16_t c = K_WHITE;
    if (ok && i == 0 && (e.battV < 12.0f || e.battV > 15.0f)) c = K_RED;
    int uw = textWidth(tUnit[i], F_S);
    text(b, x + TILE_W - 8 - uw, TILE_Y + 36, MR_DATUM, c, K_PANEL, F_MD, TILE_W - 14 - uw);
  }
}

// ================================================================ racing menu
// Tiles with four cut corners and a neon edge in the tile's colour; bottom row
// has a "back" parallelogram and a green ECU TOOL button. Positions come from
// menu2TileRect() so drawing and touch always agree.
static uint16_t dimOf(uint16_t c) {               // same hue at about 40 % brightness
  uint8_t r = ((c >> 11) & 0x1F) << 3, g = ((c >> 5) & 0x3F) << 2, b = (c & 0x1F) << 3;
  return RGB(r * 2 / 5, g * 2 / 5, b * 2 / 5);
}

static void octPanel(int x, int y, int w, int h, int cut, uint16_t edge, uint16_t fill) {
  // fill: centre band plus the four corner triangles
  tft.fillRect(x + cut, y, w - 2 * cut, h, fill);
  tft.fillRect(x, y + cut, w, h - 2 * cut, fill);
  tft.fillTriangle(x, y + cut, x + cut, y, x + cut, y + cut, fill);
  tft.fillTriangle(x + w - 1 - cut, y, x + w - 1, y + cut, x + w - 1 - cut, y + cut, fill);
  tft.fillTriangle(x, y + h - 1 - cut, x + cut, y + h - 1, x + cut, y + h - 1 - cut, fill);
  tft.fillTriangle(x + w - 1 - cut, y + h - 1, x + w - 1, y + h - 1 - cut, x + w - 1 - cut, y + h - 1 - cut, fill);
  uint16_t glow = dimOf(edge);
  for (int g = 2; g >= 0; g--) {                 // two glow rings, then the bright edge
    uint16_t c = g == 2 ? dimOf(glow) : g == 1 ? glow : edge;
    int x0 = x - g, y0 = y - g, x1 = x + w - 1 + g, y1 = y + h - 1 + g, k = cut;
    tft.drawLine(x0 + k, y0, x1 - k, y0, c);
    tft.drawLine(x1 - k, y0, x1, y0 + k, c);
    tft.drawLine(x1, y0 + k, x1, y1 - k, c);
    tft.drawLine(x1, y1 - k, x1 - k, y1, c);
    tft.drawLine(x1 - k, y1, x0 + k, y1, c);
    tft.drawLine(x0 + k, y1, x0, y1 - k, c);
    tft.drawLine(x0, y1 - k, x0, y0 + k, c);
    tft.drawLine(x0, y0 + k, x0 + k, y0, c);
  }
  tft.drawLine(x + 2, y + cut + 1, x + cut + 1, y + 2, edge);     // inner highlight on the top-left cut
}

// parallelogram button leaning right
static void slantButton(int x, int y, int w, int h, uint16_t edge, uint16_t fill) {
  int s = h / 2;
  tft.fillRect(x + s, y, w - 2 * s, h, fill);
  tft.fillTriangle(x, y + h - 1, x + s, y, x + s, y + h - 1, fill);
  tft.fillTriangle(x + w - s - 1, y, x + w - 1, y, x + w - s - 1, y + h - 1, fill);
  uint16_t glow = dimOf(edge);
  for (int g = 1; g >= 0; g--) {
    uint16_t c = g ? glow : edge;
    int x0 = x - g, y0 = y - g, x1 = x + w - 1 + g, y1 = y + h - 1 + g;
    tft.drawLine(x0 + s, y0, x1, y0, c);
    tft.drawLine(x1, y0, x1 - s, y1, c);
    tft.drawLine(x1 - s, y1, x0, y1, c);
    tft.drawLine(x0, y1, x0 + s, y0, c);
  }
}

static void icChip(int cx, int cy, uint16_t c, uint16_t bg) {
  tft.drawRect(cx - 7, cy - 7, 15, 15, c);
  tft.drawRect(cx - 6, cy - 6, 13, 13, c);
  tft.fillRect(cx - 3, cy - 3, 7, 7, c);
  for (int i = -4; i <= 4; i += 4) {
    tft.drawFastHLine(cx - 11, cy + i, 4, c); tft.drawFastHLine(cx + 8, cy + i, 4, c);
    tft.drawFastVLine(cx + i, cy - 11, 4, c); tft.drawFastVLine(cx + i, cy + 8, 4, c);
  }
  (void)bg;
}

void menu2TileRect(int i, int &x, int &y, int &w, int &h) {
  w = 76; h = 74;
  x = 3 + (i % 4) * 79;
  y = 42 + (i / 4) * 82;
}

void menu2Frame() {
  tft.fillScreen(K_BG);
  // header: logo and status pills
  drawHeader2();
  gauge2Status();
  // bottom row
  slantButton(8, 206, 148, 28, K_GLOW, K_PANEL);
  tft.fillTriangle(26, 220, 33, 214, 33, 226, K_WHITE);       // arrow
  tft.fillRect(32, 218, 9, 4, K_WHITE);
  text("กลับหน้าเกจ", 94, 219, MC_DATUM, K_WHITE, K_PANEL, F_TH);
  uint16_t G = RGB(70, 255, 60);
  slantButton(164, 206, 150, 28, G, RGB(8, 26, 12));
  icChip(196, 220, G, RGB(8, 26, 12));
  text("ECU TOOL", 254, 220, MC_DATUM, G, RGB(8, 26, 12), F_S);
  // little checker + stripes in the corners
  for (int r = 0; r < 2; r++)
    for (int c = 0; c < 8; c++)
      if ((r + c) & 1) tft.fillRect(270 + c * 6 - r * 2, 236 + r * 2, 5, 2, RGB(200, 205, 215));
  for (int i = 0; i < 3; i++) tft.fillTriangle(10 + i * 8, 239, 15 + i * 8, 236, 19 + i * 8, 236, K_RED);
}

void menu2Tile(int i, const char *name, Icon ic, uint16_t themeCol) {
  // theme colour -> neon colour: green check, red warning, yellow stats, the rest blue
  uint16_t edge = themeCol == C_OK ? RGB(60, 255, 90) : themeCol == C_BAD ? K_RED
                : themeCol == C_WARN ? RGB(255, 196, 0) : K_GLOW;
  int x, y, w, h; menu2TileRect(i, x, y, w, h);
  octPanel(x, y, w, h, 9, edge, C_PANEL);
  uint16_t icCol = edge == K_GLOW ? K_CYAN : edge;
  icon(ic, x + w / 2, y + 27, icCol);
  text(name, x + w / 2, y + 58, MC_DATUM, K_WHITE, C_PANEL, F_TH);
}

// ================================================================ GPS timer / trips
// Tab 0: standing-start timer (0-60, 0-100, 201 m, 402 m) from perf.cpp.
// Tab 1: GPS status, trip meters, and which speed the gauge shows.
static int t2Armed = 0;                 // 1 = clear PB, 2 = trip A, 3 = trip B (second tap confirms)
static uint32_t t2ArmedMs = 0;
static const char *perfName[4] = {"0-60", "0-100", "201 m", "402 m"};

static bool armed(int what) { return t2Armed == what && nowMs() - t2ArmedMs < 3000; }

static void fmtSec(char *b, size_t n, uint32_t ms) {
  if (!ms) { strcpy(b, "--.--"); return; }
  snprintf(b, n, "%lu.%02lu", (unsigned long)(ms / 1000), (unsigned long)(ms % 1000 / 10));
}

static void t2Tab(int x, int w, const char *label, bool on) {
  slantButton(x, 42, w, 24, on ? K_CYAN : K_GLOW2, on ? RGB(12, 40, 70) : K_PANEL);
  text(label, x + w / 2, 53, MC_DATUM, on ? K_WHITE : K_DIM, on ? RGB(12, 40, 70) : K_PANEL, F_TH);
}

static const char *srcName() {
  return app.set.spdSrc == 0 ? "ECU" : app.set.spdSrc == 1 ? "GPS" : "อัตโนมัติ";
}

void timer2Full() {
  tft.fillScreen(K_BG);
  drawHeader2();
  gauge2Status();
  t2Tab(8, 150, "จับเวลา", app.gpsTab == 0);
  t2Tab(164, 150, "GPS / ทริป", app.gpsTab == 1);
  if (app.gpsTab == 0) {
    cutPanel(6, 74, 164, 122, 10, K_GLOW, K_GLOW2, K_PANEL);
    cutPanel(176, 74, 140, 122, 10, K_GLOW, K_GLOW2, K_PANEL);
    for (int i = 1; i < 4; i++) tft.drawFastHLine(182, 74 + i * 30, 128, K_GLOW2);
    for (int i = 0; i < 4; i++) text(perfName[i], 184, 77 + i * 30, TL_DATUM, K_DIM, K_PANEL, F_S);
    text("s", 156, 128, MC_DATUM, K_DIM, K_PANEL, F_S);
    slantButton(120, 206, 92, 28, K_GLOW, K_PANEL);
    text("ล้างผล", 166, 219, MC_DATUM, K_WHITE, K_PANEL, F_TH);
    bool a = armed(1);
    slantButton(220, 206, 94, 28, a ? K_RED : K_GLOW, a ? K_RED2 : K_PANEL);
    text(a ? "ยืนยัน?" : "ล้าง PB", 267, 219, MC_DATUM, K_WHITE, a ? K_RED2 : K_PANEL, F_TH);
  } else {
    cutPanel(6, 74, 150, 122, 10, K_GLOW, K_GLOW2, K_PANEL);
    cutPanel(164, 74, 152, 122, 10, K_GLOW, K_GLOW2, K_PANEL);
    const char *lab[3] = {"ODO", "TRIP A", "TRIP B"};
    for (int i = 0; i < 3; i++) {
      text(lab[i], 172, 82 + i * 28, TL_DATUM, K_DIM, K_PANEL, F_S);
      if (i) tft.drawFastHLine(170, 76 + i * 28, 140, K_GLOW2);
    }
    tft.drawFastHLine(170, 160, 140, K_GLOW2);
  }
  slantButton(8, 206, 104, 28, K_GLOW, K_PANEL);
  tft.fillTriangle(22, 220, 29, 214, 29, 226, K_WHITE);
  tft.fillRect(28, 218, 8, 4, K_WHITE);
  text("เมนู", 70, 219, MC_DATUM, K_WHITE, K_PANEL, F_TH);
}

void timer2Update() {
  char b[40];
  const Perf &p = app.perf;
  const GpsData &g = app.gps;
  if (app.gpsTab == 0) {
    // status line
    const char *st; uint16_t c;
    switch (p.state) {
      case PERF_ARMED: st = "พร้อม ออกตัวได้"; c = C_OK; break;
      case PERF_RUN:   st = "กำลังจับเวลา";    c = K_CYAN; break;
      case PERF_DONE:  st = "เสร็จแล้ว";        c = K_YEL; break;
      default:         st = "หยุดรถให้นิ่ง";    c = K_DIM; break;
    }
    static const char *lastSt = nullptr;
    if (st != lastSt) { lastSt = st; tft.fillRect(12, 80, 154, 20, K_PANEL); text(st, 14, 82, TL_DATUM, c, K_PANEL, F_TH); }
    // big time: live while running, else the 0-100 result (or the latest reached)
    uint32_t show = p.state == PERF_RUN ? p.elapsed : (p.res[1] ? p.res[1] : p.res[0]);
    fmtSec(b, sizeof(b), show);
    text(b, 80, 128, MC_DATUM, p.state == PERF_RUN ? K_CYAN : K_WHITE, K_PANEL, F_TITLE, 128);
    snprintf(b, sizeof(b), "%d km/h   %.0f m", speedNow(), p.state == PERF_RUN || p.state == PERF_DONE ? p.distM : 0.0f);
    text(b, 88, 158, MC_DATUM, K_WHITE, K_PANEL, F_S, 150);
    if (p.gps) snprintf(b, sizeof(b), "GPS  %u SAT  %u Hz", g.sats, g.rateHz);
    else snprintf(b, sizeof(b), "ECU speed (no GPS fix)");
    text(b, 88, 180, MC_DATUM, p.gps ? K_CYAN : K_DIM, K_PANEL, F_S, 150);
    // results
    for (int i = 0; i < 4; i++) {
      int y = 74 + i * 30;
      fmtSec(b, sizeof(b), p.res[i]);
      text(b, 310, y + 10, MR_DATUM, p.res[i] && p.res[i] == app.stats.best[i] ? K_YEL : K_WHITE, K_PANEL, F_S, 62);
      char pb[12]; fmtSec(pb, sizeof(pb), app.stats.best[i]);
      snprintf(b, sizeof(b), "PB %s", pb);
      text(b, 310, y + 23, MR_DATUM, K_DIM, K_PANEL, F_S, 66);
      if (i >= 2) {                                    // speed at the line, under the name
        if (p.trap[i]) snprintf(b, sizeof(b), "@%u", p.trap[i]); else b[0] = 0;
        text(b, 184, y + 23, ML_DATUM, K_CYAN, K_PANEL, F_S, 40);
      }
    }
  } else {
    // GPS status
    const char *st; uint16_t c;
    if (!g.seen) { st = "ไม่พบโมดูล GPS"; c = K_RED; }
    else if (!g.fix) { st = "กำลังหาดาวเทียม"; c = K_YEL; }
    else { st = "จับสัญญาณได้"; c = C_OK; }
    static const char *lastSt = nullptr;
    if (st != lastSt) { lastSt = st; tft.fillRect(12, 80, 140, 20, K_PANEL); text(st, 14, 82, TL_DATUM, c, K_PANEL, F_TH); }
    snprintf(b, sizeof(b), "SAT %u  HDOP %.1f", g.sats, g.hdop);
    text(b, 14, 108, TL_DATUM, K_WHITE, K_PANEL, F_S, 138);
    snprintf(b, sizeof(b), "%u Hz  ALT %.0f m", g.rateHz, g.alt);
    text(b, 14, 126, TL_DATUM, K_WHITE, K_PANEL, F_S, 138);
    if (g.fix) snprintf(b, sizeof(b), "%.6f", g.lat); else strcpy(b, "--");
    text(b, 14, 144, TL_DATUM, K_DIM, K_PANEL, F_S, 138);
    if (g.fix) snprintf(b, sizeof(b), "%.6f", g.lon); else strcpy(b, "--");
    text(b, 14, 160, TL_DATUM, K_DIM, K_PANEL, F_S, 138);
    if (g.yy) snprintf(b, sizeof(b), "%02u:%02u:%02u", (g.hh + 7) % 24, g.mi, g.ss);   // Thailand UTC+7
    else strcpy(b, "--:--:--");
    text(b, 14, 178, TL_DATUM, K_CYAN, K_PANEL, F_S, 138);
    // trips
    float v[3] = {app.stats.odoKm, app.stats.tripAKm, app.stats.tripBKm};
    for (int i = 0; i < 3; i++) {
      if (i && armed(i + 1)) strcpy(b, "แตะอีกครั้ง");
      else snprintf(b, sizeof(b), i ? "%.1f km" : "%.0f km", v[i]);
      text(b, 310, 88 + i * 28, MR_DATUM, i && armed(i + 1) ? K_RED : K_WHITE, K_PANEL, i && armed(i + 1) ? F_TH : F_S, 82);
    }
    snprintf(b, sizeof(b), "เกจ: %s", srcName());          // gauge speed source; tap: auto / GPS / ECU
    text(b, 240, 177, MC_DATUM, K_CYAN, K_PANEL, F_TH, 140);
  }
}

bool timer2Touch(int x, int y) {
  if (y >= 202 && x < 116) return true;                       // back to the menu
  if (y >= 40 && y < 70) {                                    // tabs
    int t = x < 160 ? 0 : 1;
    if (t != app.gpsTab) { app.gpsTab = t; app.needFull = true; }
    return false;
  }
  if (app.gpsTab == 0) {
    if (y >= 202 && x >= 116 && x < 216) perfClear();
    else if (y >= 202 && x >= 216) {
      if (armed(1)) { memset(app.stats.best, 0, sizeof(app.stats.best)); actSaveStats(); t2Armed = 0; }
      else { t2Armed = 1; t2ArmedMs = nowMs(); }
      app.needFull = true;
    }
  } else if (x >= 164) {
    if (y >= 102 && y < 130) {                                // trip A
      if (armed(2)) { app.stats.tripAKm = 0; actSaveStats(); t2Armed = 0; } else { t2Armed = 2; t2ArmedMs = nowMs(); }
    } else if (y >= 130 && y < 158) {                         // trip B
      if (armed(3)) { app.stats.tripBKm = 0; actSaveStats(); t2Armed = 0; } else { t2Armed = 3; t2ArmedMs = nowMs(); }
    } else if (y >= 158 && y < 200) {                         // speed source: auto -> GPS -> ECU
      app.set.spdSrc = app.set.spdSrc == 2 ? 1 : app.set.spdSrc == 1 ? 0 : 2;
      actSaveSettings();
    }
  }
  return false;
}
