// ตาราง O2 (RPM x TPS) — เก็บค่าเฉลี่ยแรงดันเซนเซอร์ O2 เดิมของรถแยกตามจุดทำงาน
//
// เซนเซอร์เดิมเป็นแบบ narrowband: บอกได้แค่ หนา / บาง / ใกล้จุดสมดุล ไม่ใช่ค่า AFR จริง
// จึงแสดงเป็นแรงดัน (V) พร้อมสี ไม่แปลงเป็นตัวเลข AFR
//   > 0.60 V  = หนา (แดง)   0.30-0.60 V = ใกล้สมดุล / ระบบปรับอยู่ (เขียว)   < 0.30 V = บาง (ฟ้า)
//
// ข้อมูลมาจาก app.ecu.o2V เฉพาะเมื่อ app.ecu.hasO2 เป็นจริง (โหมดสาธิตมีค่า
// ส่วนรถจริงต้องยืนยันตำแหน่งค่า O2 ในตารางข้อมูลของ ECU ก่อน)
#include "app.h"
#include "gfx.h"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>

static const uint16_t rpmBins[O2_ROWS] = {1500, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 7000, 8000};
static const uint8_t  tpsBins[O2_COLS] = {0, 5, 10, 20, 30, 40, 60, 80, 100};

// grid geometry (320 x 240, landscape)
static const int GX = 4, GY = 27, LBL_W = 41, CW = 30, HDR_H = 15, RH = 16;

static constexpr uint16_t C_RICH = RGB(170, 46, 40);
static constexpr uint16_t C_MID  = RGB(30, 128, 70);
static constexpr uint16_t C_LEAN = RGB(36, 92, 176);

uint16_t o2mapRpmBin(int r) { return rpmBins[r]; }
uint8_t  o2mapTpsBin(int c) { return tpsBins[c]; }

static int nearestRpm(uint16_t rpm) {
  int best = 0;
  for (int i = 1; i < O2_ROWS; i++)
    if (abs((int)rpm - rpmBins[i]) < abs((int)rpm - rpmBins[best])) best = i;
  return best;
}
static int nearestTps(float tps) {
  int best = 0;
  for (int i = 1; i < O2_COLS; i++)
    if (fabsf(tps - tpsBins[i]) < fabsf(tps - tpsBins[best])) best = i;
  return best;
}

static bool o2Live() { return app.ecu.valid && app.ecu.hasO2; }

// ---------------------------------------------------------------- data (called from main loop)
void o2mapFeed() {
  O2Map &m = app.o2;
  if (!o2Live() || app.ecu.rpm < 600) { m.curR = m.curC = -1; return; }
  m.curR = nearestRpm(app.ecu.rpm);
  m.curC = nearestTps(app.ecu.tpsPct);
  if (!m.rec) return;
  uint32_t mv = (uint32_t)(app.ecu.o2V * 1000.0f + 0.5f);
  int i = m.curR * O2_COLS + m.curC;
  if (m.cnt[i] < 60000) { m.sumMv[i] += mv; m.cnt[i]++; m.total++; }
}

void o2mapClear() {
  O2Map &m = app.o2;
  memset(m.sumMv, 0, sizeof(m.sumMv));
  memset(m.cnt, 0, sizeof(m.cnt));
  m.total = 0;
}

// ---------------------------------------------------------------- drawing
static uint16_t shown[O2_ROWS * O2_COLS];   // last drawn average mV (0xFFFF = empty)
static int shownR = -2, shownC = -2;
static bool shownBanner = false;

static void cellRect(int r, int c, int &x, int &y) { x = GX + LBL_W + c * CW; y = GY + HDR_H + r * RH; }

static void drawCell(int r, int c, bool cursor) {
  int i = r * O2_COLS + c, x, y;
  cellRect(r, c, x, y);
  const O2Map &m = app.o2;
  uint16_t avg = m.cnt[i] ? (uint16_t)(m.sumMv[i] / m.cnt[i]) : 0xFFFF;
  uint16_t bg = avg == 0xFFFF ? C_PANEL : (avg > 600 ? C_RICH : (avg < 300 ? C_LEAN : C_MID));
  tft.fillRect(x, y, CW - 1, RH - 1, bg);
  if (avg == 0xFFFF) {
    tft.drawFastHLine(x + CW / 2 - 3, y + RH / 2 - 1, 6, C_LINE);
  } else {
    char b[8];
    if (avg >= 1000) snprintf(b, sizeof(b), "%u.%02u", avg / 1000, (avg % 1000) / 10);
    else snprintf(b, sizeof(b), ".%02u", avg / 10);
    text(b, x + CW / 2, y + RH / 2, MC_DATUM, C_TEXT, bg, F_S);
  }
  if (cursor) {
    tft.drawRect(x - 1, y - 1, CW + 1, RH + 1, C_TEXT);
    tft.drawRect(x, y, CW - 1, RH - 1, C_TEXT);
  }
  shown[i] = avg;
}

static void drawRecTag() {
  const O2Map &m = app.o2;
  tft.fillRect(110, 3, 70, 19, C_BG);
  if (m.rec) {
    tft.fillCircle(118, 12, 4, C_BAD);
    text("REC", 126, 12, ML_DATUM, C_BAD, C_BG, F_S);
  } else {
    text("หยุด", 112, 12, ML_DATUM, C_DIM, C_BG, F_TH);
  }
}

static void drawButtons() {
  const O2Map &m = app.o2;
  button(4, 208, 74, 30, "< กลับ", C_ACCENT);
  button(82, 208, 74, 30, "ล้างค่า", C_WARN);
  button(160, 208, 74, 30, m.rec ? "หยุดเก็บ" : "เก็บค่า", m.rec ? C_BAD : C_OK);
  button(238, 208, 78, 30, "ตามจุด", C_TEAL, m.follow);
}

static void drawBanner() {
  // shown over an empty grid when the ECU gives no O2 value
  tft.fillRoundRect(30, 86, 260, 72, 6, C_PANEL2);
  tft.drawRoundRect(30, 86, 260, 72, 6, C_WARN);
  text("ECU ยังไม่ส่งค่า O2", 160, 100, MC_DATUM, C_WARN, C_PANEL2, F_TH);
  text("ต้องยืนยันตำแหน่งค่า O2", 160, 124, MC_DATUM, C_TEXT, C_PANEL2, F_TH);
  text("ของกล่องรุ่นนี้ก่อน", 160, 144, MC_DATUM, C_TEXT, C_PANEL2, F_TH);
}

static void drawGrid() {
  // column header: TPS %
  tft.fillRect(GX, GY, LBL_W - 1, HDR_H - 1, C_PANEL2);
  text("R\\T", GX + LBL_W / 2, GY + HDR_H / 2, MC_DATUM, C_DIM, C_PANEL2, F_S);
  for (int c = 0; c < O2_COLS; c++) {
    int x = GX + LBL_W + c * CW;
    tft.fillRect(x, GY, CW - 1, HDR_H - 1, C_PANEL2);
    char b[6]; snprintf(b, sizeof(b), "%u", tpsBins[c]);
    text(b, x + CW / 2, GY + HDR_H / 2, MC_DATUM, C_WARN, C_PANEL2, F_S);
  }
  // row header: RPM
  for (int r = 0; r < O2_ROWS; r++) {
    int y = GY + HDR_H + r * RH;
    tft.fillRect(GX, y, LBL_W - 1, RH - 1, C_PANEL2);
    char b[8]; snprintf(b, sizeof(b), "%u", rpmBins[r]);
    text(b, GX + LBL_W - 2, y + RH / 2, MR_DATUM, C_ACCENT2, C_PANEL2, F_S);
  }
  for (int r = 0; r < O2_ROWS; r++)
    for (int c = 0; c < O2_COLS; c++)
      drawCell(r, c, app.o2.follow && r == app.o2.curR && c == app.o2.curC);
  shownR = app.o2.curR; shownC = app.o2.curC;
}

void o2mapDrawFull() {
  tft.fillScreen(C_BG);
  header("ตาราง O2", C_TEAL);
  drawRecTag();
  drawGrid();
  shownBanner = false;
  if (!o2Live() && app.o2.total == 0) { drawBanner(); shownBanner = true; }
  drawButtons();
  drawStatus();
}

void o2mapUpdate() {
  static uint32_t last = 0;
  if (nowMs() - last < 250) return;
  last = nowMs();
  drawStatus();
  const O2Map &m = app.o2;
  bool wantBanner = !o2Live() && m.total == 0;
  if (wantBanner != shownBanner) { app.needFull = true; return; }
  if (wantBanner) return;
  int cr = m.follow ? m.curR : -1, cc = m.follow ? m.curC : -1;
  for (int r = 0; r < O2_ROWS; r++)
    for (int c = 0; c < O2_COLS; c++) {
      int i = r * O2_COLS + c;
      uint16_t avg = m.cnt[i] ? (uint16_t)(m.sumMv[i] / m.cnt[i]) : 0xFFFF;
      bool isCur = (r == cr && c == cc), wasCur = (r == shownR && c == shownC);
      if (avg != shown[i] || isCur != wasCur) drawCell(r, c, isCur);
    }
  shownR = cr; shownC = cc;
}

void o2mapTouch(int x, int y) {
  O2Map &m = app.o2;
  if (hit(x, y, 4, 208, 74, 30)) { app.screen = SCR_GRAPH; app.needFull = true; return; }
  if (hit(x, y, 82, 208, 74, 30)) { o2mapClear(); app.needFull = true; return; }
  if (hit(x, y, 160, 208, 74, 30)) { m.rec = !m.rec; drawRecTag(); drawButtons(); return; }
  if (hit(x, y, 238, 208, 78, 30)) { m.follow = !m.follow; drawButtons(); return; }
}
