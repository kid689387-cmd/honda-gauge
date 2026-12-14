// อู่ช่างวัตร ฟรีดอม - Honda K-Line smart gauge for ESP32-2432S028 (CYD 2.8")
// Hardware side: display, touch, backlight, K-Line polling, demo data,
// statistics storage and WiFi update. Screens live in screens.cpp.
#include <Arduino.h>
#include <SPI.h>
#include <strings.h>   // strcasecmp
#include <TFT_eSPI.h>
#include <Preferences.h>
#include <WiFi.h>
#include <Update.h>
#include <LittleFS.h>
#include <FS.h>
#include <SD.h>
#include "app.h"
#include "gfx.h"
#include "kline.h"
#include "models.h"
#include "touch.h"

#define BL_CH      0

// microSD on the CYD: hardware VSPI, default pins. The touch panel used to
// own VSPI, so it was moved to software SPI (touch.cpp) to free the bus.
#define SD_SCK   18
#define SD_MISO  19
#define SD_MOSI  23
#define SD_CS     5

TFT_eSPI tft;
App app;
static SPIClass sdSpi(VSPI);
static Preferences prefs;
static HondaKLine kline;

uint32_t nowMs() { return millis(); }

// ---------------------------------------------------------------- storage
static void loadAll() {
  prefs.begin("gauge", true);
  Settings &s = app.set;
  s.demo      = prefs.getBool("demo", true);
  s.invTx     = prefs.getBool("invTx", false);
  s.invColor  = prefs.getBool("invCol", false);
  s.flipTouch = prefs.getBool("flipT", false);
  s.night     = prefs.getBool("night", false);
  s.showLogo  = prefs.getBool("logo", true);
  s.phoneApp  = prefs.getBool("app", false);
  s.spdSrc    = prefs.getUChar("spd", 2);
  s.gaugeStyle = prefs.getUChar("gst", 0);
  s.model     = prefs.getUChar("model", 255);
  s.bright    = prefs.getUChar("bright", 100);
  s.maxRpm    = prefs.getUShort("maxRpm", 10000);
  Stats &t = app.stats;
  t.peakRpm   = prefs.getUShort("pkRpm", 0);
  t.peakSpeed = prefs.getUShort("pkSpd", 0);
  t.maxEct    = prefs.getShort("pkEct", -40);
  t.minBatt   = prefs.getFloat("minBat", 99);
  t.maxBatt   = prefs.getFloat("maxBat", 0);
  t.engineSec = prefs.getULong("engSec", 0);
  t.oilSec    = prefs.getULong("oilSec", 0);
  t.starts    = prefs.getULong("starts", 0);
  t.odoKm     = prefs.getFloat("odo", 0);
  t.tripAKm   = prefs.getFloat("trA", 0);
  t.tripBKm   = prefs.getFloat("trB", 0);
  prefs.getBytes("best", t.best, sizeof(t.best));
  app.calDone  = prefs.getBool("calDone", false);
  app.calHoriz = prefs.getBool("calHor", true);
  app.calHx0   = prefs.getInt("calHx0", 200);
  app.calHx1   = prefs.getInt("calHx1", 3700);
  app.calVy0   = prefs.getInt("calVy0", 240);
  app.calVy1   = prefs.getInt("calVy1", 3800);
  prefs.end();
}

void actSaveCal() {
  prefs.begin("gauge", false);
  prefs.putBool("calDone", app.calDone);
  prefs.putBool("calHor", app.calHoriz);
  prefs.putInt("calHx0", app.calHx0);
  prefs.putInt("calHx1", app.calHx1);
  prefs.putInt("calVy0", app.calVy0);
  prefs.putInt("calVy1", app.calVy1);
  prefs.end();
}

void actSaveSettings() {
  prefs.begin("gauge", false);
  const Settings &s = app.set;
  prefs.putBool("demo", s.demo);
  prefs.putBool("invTx", s.invTx);
  prefs.putBool("invCol", s.invColor);
  prefs.putBool("flipT", s.flipTouch);
  prefs.putBool("night", s.night);
  prefs.putBool("logo", s.showLogo);
  prefs.putBool("app", s.phoneApp);
  prefs.putUChar("spd", s.spdSrc);
  prefs.putUChar("gst", s.gaugeStyle);
  prefs.putUChar("model", s.model);
  prefs.putUChar("bright", s.bright);
  prefs.putUShort("maxRpm", s.maxRpm);
  prefs.end();
}

void actSaveStats() {
  prefs.begin("gauge", false);
  const Stats &t = app.stats;
  prefs.putUShort("pkRpm", t.peakRpm);
  prefs.putUShort("pkSpd", t.peakSpeed);
  prefs.putShort("pkEct", t.maxEct);
  prefs.putFloat("minBat", t.minBatt);
  prefs.putFloat("maxBat", t.maxBatt);
  prefs.putULong("engSec", t.engineSec);
  prefs.putULong("oilSec", t.oilSec);
  prefs.putULong("starts", t.starts);
  prefs.putFloat("odo", t.odoKm);
  prefs.putFloat("trA", t.tripAKm);
  prefs.putFloat("trB", t.tripBKm);
  prefs.putBytes("best", t.best, sizeof(t.best));
  prefs.end();
}

// ---------------------------------------------------------------- display helpers
void actApplyBrightness() { ledcWrite(BL_CH, map(app.set.bright, 0, 100, 0, 255)); }
void actApplyInvert()     { tft.invertDisplay(app.set.invColor); }
void actApplyInvTx()      { kline.setInvertTx(app.set.invTx); }

// ---------------------------------------------------------------- K-Line actions
static bool ensureLink() {
  if (app.set.demo) return false;
  if (kline.state() == K_CONNECTED) return true;
  app.link = LINK_WAKING;
  drawStatus();
  bool ok = kline.connect();
  app.link = ok ? LINK_OK : LINK_NONE;
  if (ok && !kline.readEcmId(app.ecmId, sizeof(app.ecmId))) app.ecmId[0] = 0;
  return ok;
}

void actReadDtc() {
  if (app.set.demo) {
    app.dtcCount = 2;
    strcpy(app.dtc[0], "07-01");
    strcpy(app.dtc[1], "11-01");
    strcpy(app.dtcMsg, "รหัสตัวอย่าง (ไม่ใช่ของจริง)");
    return;
  }
  if (!ensureLink()) { app.dtcCount = -1; strlcpy(app.dtcMsg, kline.lastError(), sizeof(app.dtcMsg)); return; }
  app.dtcCount = kline.readDtc(app.dtc, 24, app.dtcPast);
  if (app.dtcCount < 0) strlcpy(app.dtcMsg, kline.lastError(), sizeof(app.dtcMsg));
  else app.dtcMsg[0] = 0;
}

void actClearDtc() {
  if (app.set.demo) { app.dtcCount = 0; strcpy(app.dtcMsg, "สาธิต: ล้างแล้ว"); return; }
  if (!ensureLink()) { strlcpy(app.dtcMsg, kline.lastError(), sizeof(app.dtcMsg)); return; }
  if (kline.clearDtc()) { app.dtcCount = -2; strcpy(app.dtcMsg, "ล้างแล้ว ปิด-เปิดกุญแจ แล้วอ่านใหม่"); }
  else snprintf(app.dtcMsg, sizeof(app.dtcMsg), "ล้างไม่สำเร็จ: %s", kline.lastError());
}

// ECU TOOL > CONNECT: wake the ECU and read its ID. Read-only, nothing is written.
void actConnectEcu() {
  if (app.set.demo) { strcpy(app.ecuMsg, "ปิดโหมดสาธิต (ตั้งค่า > ECU) ก่อน"); return; }
  kline.connect();   // fresh wake-up even if a link already exists
  app.link = kline.state() == K_CONNECTED ? LINK_OK : LINK_NONE;
  if (app.link == LINK_OK) {
    if (!kline.readEcmId(app.ecmId, sizeof(app.ecmId))) app.ecmId[0] = 0;
    strcpy(app.ecuMsg, app.ecmId[0] ? "เชื่อมต่อสำเร็จ" : "เชื่อมต่อแล้ว แต่อ่านรหัสกล่องไม่ได้");
  } else {
    snprintf(app.ecuMsg, sizeof(app.ecuMsg), "ไม่สำเร็จ: %s", kline.lastError());
  }
}

void actReadRaw() {
  if (app.set.demo) { strcpy(app.rawMsg, "ปิดโหมดสาธิตในหน้าตั้งค่าก่อน"); return; }
  if (!ensureLink()) { strlcpy(app.rawMsg, kline.lastError(), sizeof(app.rawMsg)); return; }
  uint8_t b[64], n = 0;
  if (kline.readTable(app.rawTable, b, n)) snprintf(app.rawMsg, sizeof(app.rawMsg), "สำเร็จ %d ไบต์", n);
  else strlcpy(app.rawMsg, kline.lastError(), sizeof(app.rawMsg));
  memcpy(app.rawFrame, kline.lastFrame, kline.lastFrameLen);
  app.rawLen = kline.lastFrameLen;
}

// ---------------------------------------------------------------- WiFi update + logo
// The logo is converted in the phone's browser (resize to 320x240, RGB565),
// so the board only stores raw pixels: no JPG/PNG decoder needed here.

// ---------------------------------------------------------------- SD card
// Card lives on VSPI (18/19/23/5). Touch was moved to software SPI so the two
// no longer fight over the bus.
static fs::File logFile;

static void streamLogo(fs::File &f) {
  static uint16_t row[320];
  tft.setSwapBytes(true);
  for (int y = 0; y < 240; y++) {
    f.read((uint8_t *)row, sizeof(row));
    tft.pushImage(0, y, 320, 1, row);
  }
  tft.setSwapBytes(false);
}

static bool sdHasLogo() {
  if (!app.sdReady) return false;
  fs::File f = SD.open("/logo.raw", FILE_READ);
  bool ok = f && f.size() == LOGO_BYTES;
  if (f) f.close();
  return ok;
}

static bool sdShowLogo() {         // draw /logo.raw from the card, if valid
  if (!app.sdReady) return false;
  fs::File f = SD.open("/logo.raw", FILE_READ);
  if (!f || f.size() != LOGO_BYTES) { if (f) f.close(); return false; }
  streamLogo(f);
  f.close();
  return true;
}

void actSdInit() {
  if (app.sdReady) SD.end();          // allow a clean re-mount
  app.sdReady = false;
  app.sdSizeMB = 0;
  sdSpi.begin(SD_SCK, SD_MISO, SD_MOSI, SD_CS);
  if (!SD.begin(SD_CS, sdSpi, 20000000)) { strcpy(app.sdMsg, "ไม่พบการ์ด"); return; }
  if (SD.cardType() == CARD_NONE) { SD.end(); strcpy(app.sdMsg, "ไม่พบการ์ด"); return; }
  app.sdReady = true;
  app.sdSizeMB = (uint16_t)(SD.cardSize() / (1024ULL * 1024ULL));
  snprintf(app.sdMsg, sizeof(app.sdMsg), "พร้อม %u MB", app.sdSizeMB);
}

void actSdListFw() {
  app.sdFileCount = -1;
  if (!app.sdReady) { strcpy(app.sdMsg, "ไม่พบการ์ด"); return; }
  fs::File dir = SD.open("/");
  if (!dir) return;
  int n = 0;
  for (fs::File e = dir.openNextFile(); e && n < 8; e = dir.openNextFile()) {
    if (!e.isDirectory()) {
      const char *nm = e.name();
      const char *slash = strrchr(nm, '/');
      if (slash) nm = slash + 1;
      size_t L = strlen(nm);
      if (L > 4 && strcasecmp(nm + L - 4, ".bin") == 0 && nm[0] != '.') {
        strlcpy(app.sdFiles[n], nm, sizeof(app.sdFiles[n]));
        n++;
      }
    }
    e.close();
  }
  dir.close();
  app.sdFileCount = n ? n : -1;
}

static const char *logHeader =
  "ms,rpm,tps_pct,ect_c,iat_c,map_kpa,speed,batt_v,inj_ms,ign_deg,o2_v,stft,ltft,gps_kmh,lat,lon,sats\n";

void actSdLogToggle() {
  if (app.logging) {                 // stop
    if (logFile) logFile.close();
    app.logging = false;
    snprintf(app.sdMsg, sizeof(app.sdMsg), "หยุด log แล้ว (%lu แถว)", (unsigned long)app.logRows);
    return;
  }
  if (!app.sdReady) { strcpy(app.sdMsg, "ใส่การ์ดก่อน"); return; }
  // pick a non-clashing name log000.csv..log999.csv
  char path[24];
  int i = 0;
  for (; i < 1000; i++) { snprintf(path, sizeof(path), "/log%03d.csv", i); if (!SD.exists(path)) break; }
  logFile = SD.open(path, FILE_WRITE);
  if (!logFile) { strcpy(app.sdMsg, "เปิดไฟล์ไม่ได้"); return; }
  logFile.print(logHeader);
  app.logRows = 0;
  app.logging = true;
  strlcpy(app.logName, path + 1, sizeof(app.logName));   // drop leading '/'
  snprintf(app.sdMsg, sizeof(app.sdMsg), "บันทึกลง %s", app.logName);
}

void actSdLogFlush() { if (app.logging && logFile) logFile.flush(); }

static void sdLogRow() {
  if (!app.logging || !logFile) return;
  const EcuData &e = app.ecu;
  const GpsData &g = app.gps;
  char line[220];
  int n = snprintf(line, sizeof(line),
    "%lu,%u,%.0f,%d,%d,%d,%d,%.2f,%.2f,%.1f,%.2f,%.3f,%.3f,%.1f,%.6f,%.6f,%u\n",
    (unsigned long)millis(), e.rpm, e.tpsPct, e.ectC, e.iatC, e.mapKpa, e.speedKmh,
    e.battV, e.injMs, e.ignDeg, e.o2V, e.stft, e.ltft,
    g.fix ? g.speedKmh : 0.0f, g.fix ? g.lat : 0.0, g.fix ? g.lon : 0.0, g.sats);
  logFile.write((const uint8_t *)line, n);
  app.logRows++;
  if ((app.logRows & 0x1F) == 0) logFile.flush();        // persist every 32 rows
}

// Blocking firmware write from a .bin on the card, with a progress screen.
void actSdFlash(int idx) {
  if (!app.sdReady || idx < 0 || idx >= 8) return;
  char path[48]; snprintf(path, sizeof(path), "/%s", app.sdFiles[idx]);
  if (strstr(app.sdFiles[idx], "full")) {   // merged USB image: would break the boot
    strcpy(app.sdMsg, "ไฟล์ -full.bin ใช้กับ USB เท่านั้น ใช้ -ota.bin"); app.flashPct = -1; return;
  }
  fs::File f = SD.open(path, FILE_READ);
  if (!f) { strcpy(app.sdMsg, "เปิดไฟล์ไม่ได้"); app.flashPct = -1; return; }
  size_t total = f.size();
  if (total < 0x10000 || !Update.begin(total)) {
    f.close(); strcpy(app.sdMsg, "ไฟล์เล็กเกินไป/พื้นที่ไม่พอ"); app.flashPct = -1; return;
  }
  tft.fillScreen(C_BG);
  text("กำลังเขียนเฟิร์มแวร์", 160, 70, MC_DATUM, C_TEXT, C_BG, F_TH);
  text("ห้ามดับไฟ / ถอดการ์ด", 160, 96, MC_DATUM, C_WARN, C_BG, F_TH);
  uint8_t buf[2048];
  size_t done = 0;
  int lastPct = -1;
  while (done < total) {
    size_t got = f.read(buf, sizeof(buf));
    if (got == 0) break;
    if (Update.write(buf, got) != got) break;
    done += got;
    int pct = (int)(done * 100 / total);
    if (pct != lastPct) {
      lastPct = pct; app.flashPct = pct;
      tft.fillRect(40, 130, 240, 16, C_PANEL2);
      tft.fillRect(40, 130, 240 * pct / 100, 16, C_OK);
      char b[8]; snprintf(b, sizeof(b), "%d%%", pct);
      text(b, 160, 162, MC_DATUM, C_TEXT, C_BG, F_S, 80);
    }
  }
  f.close();
  bool ok = (done == total) && Update.end(true) && !Update.hasError();
  app.flashPct = -1;
  if (ok) {
    text("สำเร็จ กำลังรีสตาร์ต...", 160, 196, MC_DATUM, C_OK, C_BG, F_TH);
    delay(1200); ESP.restart();
  } else {
    Update.abort();
    strcpy(app.sdMsg, "เขียนไม่สำเร็จ ใช้ไฟล์ -ota.bin");
    text("ไม่สำเร็จ แตะเพื่อกลับ", 160, 196, MC_DATUM, C_BAD, C_BG, F_TH);
    app.needFull = true;
  }
}

void actShowLogo() {
  if (sdShowLogo()) return;           // card takes priority
  fs::File f = LittleFS.open(LOGO_FILE, "r");
  if (!f || f.size() != LOGO_BYTES) { if (f) f.close(); return; }
  streamLogo(f);
  f.close();
}

// SET > WiFi > update/logo: the phone web app now holds the update and logo
// tools too, so this just makes sure WiFi is up and shows the help screen.
void actStartOta() { webStart(); }

// ---------------------------------------------------------------- ECU table backup
// Read-only. Asks the ECU for every diagnostic table 0x00..0xFF and writes each
// reply frame as hex into /backup/bkNNN.txt. This is NOT a flash/EEPROM dump:
// that needs the ECU's programming protocol, which is not verified yet.
static fs::File bkOut;
static int bkMiss = 0;            // tables in a row with no reply at all

static void bkFinish(bool ok, const char *msg) {
  if (bkOut) {
    bkOut.printf("# end: %d of 256 tables answered%s\n", app.bkOk, ok ? "" : " (stopped early)");
    bkOut.close();
  }
  app.bkActive = false;
  app.bkPct = ok ? 100 : app.bkPct;
  strlcpy(app.bkMsg, msg, sizeof(app.bkMsg));
  app.link = kline.state() == K_CONNECTED ? LINK_OK : LINK_NONE;
}

void actBackupStart() {
  if (app.bkActive) return;
  app.bkPct = 0;
  if (app.set.demo) { strcpy(app.bkMsg, "ปิดโหมดสาธิตก่อน (ตั้งค่า > ECU)"); return; }
  if (!app.sdReady) { strcpy(app.bkMsg, "ไม่พบการ์ด SD"); return; }
  if (!ensureLink()) { snprintf(app.bkMsg, sizeof(app.bkMsg), "ต่อ ECU ไม่ได้: %s", kline.lastError()); return; }
  SD.mkdir("/backup");
  int i = 0;
  for (; i < 1000; i++) { snprintf(app.bkFile, sizeof(app.bkFile), "/backup/bk%03d.txt", i); if (!SD.exists(app.bkFile)) break; }
  bkOut = SD.open(app.bkFile, FILE_WRITE);
  if (!bkOut) { strcpy(app.bkMsg, "สร้างไฟล์ไม่ได้"); app.bkFile[0] = 0; return; }
  bkOut.printf("# Honda K-Line table backup, gauge fw %s\n", FW_VERSION);
  bkOut.printf("# ecm_id: %s\n", app.ecmId[0] ? app.ecmId : "?");
  if (app.set.model < BIKE_COUNT)
    bkOut.printf("# model: %s %s (%s)\n", bikeModels[app.set.model].name, bikeModels[app.set.model].variant, bikeModels[app.set.model].code);
  bkOut.print("# table,status,reply frame (hex)\n");
  app.bkTable = 0; app.bkOk = 0; bkMiss = 0;
  app.ecu.valid = false;
  app.bkActive = true;
  strcpy(app.bkMsg, "กำลังอ่านตาราง...");
}

void actBackupStep() {
  if (!app.bkActive) return;
  if (!bkOut) { bkFinish(false, "ไฟล์ถูกปิด หยุดสำรอง"); return; }
  uint8_t fr[64], n = 0;
  int t = app.bkTable;
  bool ok = kline.probeTable((uint8_t)t, fr, n);
  bkOut.printf("%02X,%s,", t, ok ? "OK" : (n ? "BAD" : "NONE"));
  for (int i = 0; i < n; i++) bkOut.printf("%02X", fr[i]);
  bkOut.print("\n");
  if (ok) { app.bkOk++; bkMiss = 0; }
  else if (n == 0 && ++bkMiss >= 8) {           // silent for a while: link may have dropped
    bkMiss = 0;
    if (!kline.connect()) { bkFinish(false, "ECU หยุดตอบ หยุดสำรอง (ไฟล์ที่ได้ยังใช้ได้)"); return; }
  }
  app.bkTable++;
  app.bkPct = app.bkTable * 100 / 256;
  if ((app.bkTable & 0x0F) == 0) bkOut.flush();
  if (app.bkTable > 255) {
    char m[96];
    snprintf(m, sizeof(m), "สำเร็จ อ่านได้ %d ตาราง", app.bkOk);
    bkFinish(true, m);
  }
}

// ---------------------------------------------------------------- ROM dump (read-only)
// Streams the ECU program memory to the SD card using the Honda PGM-FI read
// command (message type 82 82 00, data = addr[hi,lo,mid] + count). This NEVER
// writes to the ECU. Not every ECU answers this command from the normal
// diagnostic state; romProbed records whether address 0 replied.
static fs::File romOut;
static int romMiss = 0;

// address is sent as three bytes: high(23..16), low(7..0), mid(15..8)
static bool romReadChunk(uint32_t addr, uint8_t count, uint8_t *out, uint8_t &n) {
  const uint8_t mtype[] = {0x82, 0x82, 0x00};
  uint8_t data[] = {(uint8_t)(addr >> 16), (uint8_t)(addr & 0xFF), (uint8_t)((addr >> 8) & 0xFF), count};
  uint8_t resp[96], rlen = 0, off = 0;
  if (!kline.xfer(mtype, 3, data, sizeof(data), resp, rlen, off, 350)) return false;
  if (rlen < off + count + 1) { n = 0; return false; }   // short reply
  memcpy(out, resp + off, count);
  n = count;
  return true;
}

static void romFinish(bool ok, const char *msg) {
  if (romOut) romOut.close();
  app.romActive = false;
  if (ok) app.romPct = 100;
  strlcpy(app.romMsg, msg, sizeof(app.romMsg));
  app.link = kline.state() == K_CONNECTED ? LINK_OK : LINK_NONE;
}

void actRomStart() {
  if (app.romActive) return;
  app.romPct = 0; app.romProbed = false;
  if (app.set.demo) { strcpy(app.romMsg, "ปิดโหมดสาธิตก่อน (ตั้งค่า > ECU)"); return; }
  if (!app.sdReady) { strcpy(app.romMsg, "ไม่พบการ์ด SD"); return; }
  if (!ensureLink()) { snprintf(app.romMsg, sizeof(app.romMsg), "ต่อ ECU ไม่ได้: %s", kline.lastError()); return; }
  // probe: does this ECU answer the read command at address 0?
  uint8_t buf[16], n = 0;
  if (!romReadChunk(0, app.romStep, buf, n)) {
    snprintf(app.romMsg, sizeof(app.romMsg), "กล่องนี้ไม่ตอบคำสั่งอ่านรอม (%s) — รุ่นนี้อาจต้องปลดล็อกก่อน", kline.lastError());
    return;
  }
  app.romProbed = true;
  SD.mkdir("/rom");
  int i = 0;
  for (; i < 1000; i++) { snprintf(app.romFile, sizeof(app.romFile), "/rom/dump%03d.bin", i); if (!SD.exists(app.romFile)) break; }
  romOut = SD.open(app.romFile, FILE_WRITE);
  if (!romOut) { strcpy(app.romMsg, "สร้างไฟล์ไม่ได้"); app.romFile[0] = 0; return; }
  app.romAddr = 0; romMiss = 0;
  app.ecu.valid = false;
  app.romActive = true;
  strcpy(app.romMsg, "กำลังดูดไฟล์รอม...");
}

void actRomStep() {
  if (!app.romActive) return;
  if (!romOut) { romFinish(false, "ไฟล์ถูกปิด หยุดดูดรอม"); return; }
  uint8_t buf[16], n = 0;
  uint8_t want = app.romStep;
  if (app.romAddr + want > app.romSize) want = app.romSize - app.romAddr;
  if (romReadChunk(app.romAddr, want, buf, n) && n == want) {
    romOut.write(buf, n);
    app.romAddr += n;
    romMiss = 0;
  } else if (++romMiss >= 6) {
    romMiss = 0;
    if (!kline.wakePing()) { romFinish(false, "ECU หยุดตอบ หยุดดูดรอม (ไฟล์ที่ได้ไม่สมบูรณ์)"); return; }
  }
  app.romPct = app.romSize ? (int)(app.romAddr * 100ULL / app.romSize) : 0;
  if ((app.romAddr & 0x3FF) < want) romOut.flush();   // flush about every 1 KB
  if (app.romAddr >= app.romSize) {
    char mm[96];
    snprintf(mm, sizeof(mm), "สำเร็จ ได้ไฟล์ %u KB", (unsigned)(app.romSize / 1024));
    romFinish(true, mm);
  }
}

// ---------------------------------------------------------------- data
static void makeDemo() {
  float t = millis() / 1000.0f;
  float ph = fmodf(t, 14.0f);
  EcuData &e = app.ecu;
  float rev;                                   // 0 = idle, 1 = full rev
  if (ph < 6) rev = 0;
  else if (ph < 10) rev = sinf((ph - 6) / 4 * 3.14159f / 2);
  else rev = 1 - (ph - 10) / 4;
  e.rpm = 1450 + (uint16_t)(rev * 7200) + (uint16_t)(30 + 30 * sinf(t * 7));
  e.tpsPct = (rev > 0.02f && ph < 10) ? 20 + rev * 75 : 0;
  e.tpsVolt = 0.45f + e.tpsPct * 0.04f;
  e.mapKpa = 32 + (int)(rev * 60);
  e.speedKmh = (int)(rev * 110);
  e.ectC = 86 + (int)(3 * sinf(t / 20));
  e.iatC = 34;
  e.battV = 13.9f + 0.15f * sinf(t / 3);
  e.hasInj = e.hasIgn = e.hasO2 = e.hasTrim = true;
  e.injMs = 2.4f + rev * 6.5f;
  e.ignDeg = 12.5f + rev * 22;
  e.o2V = 0.45f + 0.35f * sinf(t * 3);
  e.stft = 0.99f + 0.02f * sinf(t);
  e.ltft = 0.996f;
  e.valid = true;
  e.updatedMs = millis();
}

// Wideband AFR controller output (0-5 V through a divider) on IO35, the free
// input-only pin on the CYD's P3 connector. Smoothed; the phone app scales it.
#define WB_PIN 35
static void readWideband() {
  static float f = -1;
  float mv = analogReadMilliVolts(WB_PIN);
  f = f < 0 ? mv : f * 0.7f + mv * 0.3f;
  app.wbMv = (uint16_t)f;
}

static void pollEcu() {
  readWideband();
  if (app.set.demo) {
    app.link = LINK_DEMO; makeDemo(); app.liveHz = 12; app.liveRawLen = 0;
    perfFeed(false, millis(), app.ecu.speedKmh);   // timer works in demo too (ignored while GPS has a fix)
    return;
  }
  static uint32_t lastTry = 0;
  static int fails = 0;
  if (kline.state() != K_CONNECTED) {
    app.ecu.valid = false;
    app.ecu.hasInj = app.ecu.hasIgn = app.ecu.hasO2 = app.ecu.hasTrim = false;
    if (millis() - lastTry > 3000) { lastTry = millis(); ensureLink(); }
    else app.link = LINK_NONE;
    return;
  }
  static uint32_t hzT0 = 0;
  static uint16_t hzCount = 0;
  if (millis() - hzT0 >= 1000) { hzT0 = millis(); app.liveHz = hzCount; hzCount = 0; }
  if (kline.readLiveData(app.ecu)) {
    fails = 0; app.link = LINK_OK; hzCount++;
    perfFeed(false, millis(), app.ecu.speedKmh);   // used only when the GPS has no fix
    app.liveRawLen = kline.lastFrameLen;
    memcpy(app.liveRaw, kline.lastFrame, kline.lastFrameLen);
  }
  else if (++fails > 3) { fails = 0; kline.setInvertTx(app.set.invTx); app.link = LINK_NONE; app.ecu.valid = false; }
}

static void trackStats() {
  static uint32_t lastMs = 0, lastSave = 0, acc = 0;
  static bool running = false;
  uint32_t now = millis();
  uint32_t dt = now - lastMs;
  lastMs = now;
  static float savedOdo = -1;                     // GPS trips: save every 0.5 km, ECU or not
  if (savedOdo < 0) savedOdo = app.stats.odoKm;
  if (app.stats.odoKm - savedOdo > 0.5f) { actSaveStats(); savedOdo = app.stats.odoKm; }
  const EcuData &e = app.ecu;
  if (!e.valid) return;
  Stats &s = app.stats;
  if (e.rpm > s.peakRpm) s.peakRpm = e.rpm;
  if (speedNow() > s.peakSpeed) s.peakSpeed = speedNow();
  if (e.ectC > s.maxEct) s.maxEct = e.ectC;
  if (e.rpm > 600) {
    if (e.battV < s.minBatt) s.minBatt = e.battV;
    if (e.battV > s.maxBatt) s.maxBatt = e.battV;
  }
  if (app.set.demo) return;            // demo values are never saved
  bool nowRunning = e.rpm > 400;
  if (nowRunning) {
    acc += dt;
    while (acc >= 1000) { acc -= 1000; s.engineSec++; s.oilSec++; }
  }
  if (nowRunning && !running) s.starts++;
  if ((running && !nowRunning) || (nowRunning && now - lastSave > 60000)) { actSaveStats(); lastSave = now; }
  running = nowRunning;
}

static void sampleHistory() {
  static uint32_t last = 0;
  if (millis() - last < 200) return;
  last = millis();
  if (app.histLen == HIST_LEN) {
    memmove(app.histRpm, app.histRpm + 1, (HIST_LEN - 1) * sizeof(app.histRpm[0]));
    memmove(app.histEct, app.histEct + 1, (HIST_LEN - 1) * sizeof(app.histEct[0]));
    app.histLen--;
  }
  app.histRpm[app.histLen] = app.ecu.valid ? app.ecu.rpm : 0;
  app.histEct[app.histLen] = app.ecu.valid ? (int8_t)constrain(app.ecu.ectC, -40, 127) : 0;
  app.histLen++;
}

// ---------------------------------------------------------------- touch
static bool getTouch(int &x, int &y) {
  static uint32_t lastMs = 0;
  int ra, rb;                         // ra = 0x91 channel, rb = 0xD1 channel
  if (!touchGetRaw(ra, rb)) return false;
  if (millis() - lastMs < 250) return false;
  lastMs = millis();
  if (app.calDone) {
    int h = app.calHoriz ? ra : rb;   // horizontal-axis channel
    int v = app.calHoriz ? rb : ra;   // vertical-axis channel
    x = map(h, app.calHx0, app.calHx1, 16, 303);
    y = map(v, app.calVy0, app.calVy1, 16, 223);
  } else {
    x = map(ra, 200, 3700, 0, 320);   // rough default until calibrated
    y = map(rb, 240, 3800, 0, 240);
    if (app.set.flipTouch) { x = 320 - x; y = 240 - y; }
  }
  x = constrain(x, 0, 319);
  y = constrain(y, 0, 239);
  return true;
}

// ---- touch calibration: tap 3 corners, derive axis order + scale ----------
static void computeCal() {
  int dA = abs(app.calA[1] - app.calA[0]);   // a-channel change TL->TR (horizontal)
  int dB = abs(app.calB[1] - app.calB[0]);   // b-channel change TL->TR
  app.calHoriz = (dA >= dB);                 // whichever moves more is horizontal
  if (app.calHoriz) {
    app.calHx0 = app.calA[0]; app.calHx1 = app.calA[1];   // a at x=16, x=303
    app.calVy0 = app.calB[0]; app.calVy1 = app.calB[2];   // b at y=16, y=223
  } else {
    app.calHx0 = app.calB[0]; app.calHx1 = app.calB[1];
    app.calVy0 = app.calA[0]; app.calVy1 = app.calA[2];
  }
  if (app.calHx1 == app.calHx0) app.calHx1 += 1;          // guard map() divide-by-zero
  if (app.calVy1 == app.calVy0) app.calVy1 += 1;
}

// A calibration is only usable if both axes span a good part of the raw range.
// A bad one (e.g. two corners recorded from one long press) maps every tap to
// the screen edge and makes touch look dead.
static bool calValid() {
  return abs(app.calHx1 - app.calHx0) > 800 && abs(app.calVy1 - app.calVy0) > 800;
}

static void handleCalib() {
  static uint32_t releasedMs = 0;
  static bool needRelease = true;              // finger must lift between corners
  int ra, rb;
  if (!touchGetRaw(ra, rb)) {
    if (needRelease) { needRelease = false; releasedMs = millis(); }
    return;
  }
  if (needRelease || millis() - releasedMs < 250) return;
  delay(60);                                   // let the reading settle, then sample again
  if (!touchGetRaw(ra, rb)) return;
  needRelease = true;
  app.calA[app.calStep] = ra;
  app.calB[app.calStep] = rb;
  app.calStep++;
  if (app.calStep >= 3) {
    computeCal();
    app.calStep = 0;
    if (!calValid()) { app.needFull = true; return; }   // bad taps: start again
    app.calDone = true;
    actSaveCal();
    app.screen = SCR_SET; app.setTab = 0;
  }
  app.needFull = true;                         // draw next crosshair, or the settings page
}

// ---------------------------------------------------------------- main
static void splash() {
  tft.fillScreen(C_BG);
  tft.drawArc(160, 96, 46, 40, 40, 320, C_ACCENT, C_BG, true);
  tft.drawArc(160, 96, 36, 34, 40, 320, C_LINE, C_BG, true);
  tft.drawWideLine(160, 96, 182, 74, 4, C_TEXT, C_BG);
  tft.fillCircle(160, 96, 5, C_TEXT);
  text(BRAND_NAME, 160, 166, MC_DATUM, C_TEXT, C_BG, F_THB);
  tft.drawFastHLine(70, 186, 180, C_ACCENT);
  if (app.set.model < BIKE_COUNT) {
    char m[64];
    snprintf(m, sizeof(m), "%s  (%s)", bikeModels[app.set.model].name, bikeModels[app.set.model].code);
    text(m, 160, 200, MC_DATUM, C_TEAL, C_BG, F_TH);
  } else text("HONDA K-LINE SMART GAUGE", 160, 200, MC_DATUM, C_DIM, C_BG, F_S);
  text("v" FW_VERSION "  " PANEL_NAME, 160, 222, MC_DATUM, C_LINE, C_BG, F_S);
}

void setup() {
  gpsBegin();                        // UART0 (P1 connector) belongs to the GPS
  loadAll();
  tft.init();
  tft.setRotation(1);
  tft.invertDisplay(app.set.invColor);
  ledcSetup(BL_CH, 5000, 8);
  ledcAttachPin(TFT_BL, BL_CH);
  actApplyBrightness();
  touchBegin();
  pinMode(WB_PIN, INPUT);
  pinMode(0, INPUT_PULLUP);          // BOOT button: hold 1.5 s = WiFi app + touch calibration
  kline.begin(app.set.invTx);
  actSdInit();                       // mount the card (VSPI) if present
  bool liteLogo = false;
  if (LittleFS.begin(true)) {
    fs::File f = LittleFS.open(LOGO_FILE, "r");
    liteLogo = f && f.size() == LOGO_BYTES;
    if (f) f.close();
  }
  app.hasLogo = liteLogo || sdHasLogo();
  if (app.hasLogo && app.set.showLogo) { actShowLogo(); delay(2500); }
  else { splash(); delay(1500); }
  app.link = app.set.demo ? LINK_DEMO : LINK_NONE;
  if (app.set.phoneApp) webStart();  // phone app: WiFi up from power-on
  if (app.calDone && !calValid()) app.calDone = false;              // saved calibration is broken
  if (!app.calDone) { app.screen = SCR_CALIB; app.calStep = 0; }   // first run: calibrate touch
  app.needFull = true;
}

// BOOT button (GPIO0) held 1.5 s: rescue without touch. Turns the phone app
// WiFi on and opens touch calibration (tap the 3 crosshairs).
static void checkBootButton() {
  static uint32_t downMs = 0;
  static bool done = false;
  if (digitalRead(0) == LOW) {
    if (!downMs) downMs = millis();
    if (!done && millis() - downMs > 1500) {
      done = true;
      app.set.phoneApp = true; actSaveSettings(); webStart();
      app.calStep = 0; app.screen = SCR_CALIB; app.needFull = true;
    }
  } else { downMs = 0; done = false; }
}

static void loopBody();
// One pass of the gauge holds appMux, so web requests (served on core 0) run
// between passes and never while the K-Line or the screen is busy.
void loop() {
  appLock();
  loopBody();
  appUnlock();
  if (appWebWaiting()) vTaskDelay(1);   // give a waiting request its turn
}

static void loopBody() {
  int x, y;
  webLoop();                           // phone web app (no-op when WiFi is off)
  gpsLoop();
  checkBootButton();
  if (app.romActive) {                 // ROM dump runs flat-out, not on the poll timer
    for (int i = 0; i < 6 && app.romActive; i++) actRomStep();  // keep web UI responsive
    webLoop();
    if (app.needFull) { app.needFull = false; uiDrawFull(); }
    return;
  }
  if (app.screen == SCR_OTA) {
    if (app.needFull) { app.needFull = false; uiDrawFull(); }
    webLoop();
    if (app.bkActive) actBackupStep();
    if (getTouch(x, y) && x > 90 && x < 230 && y > 190) ESP.restart();
    return;
  }
  if (app.screen == SCR_CALIB) {
    if (app.needFull) { app.needFull = false; uiDrawFull(); }
    handleCalib();                     // reads raw touch, advances corners
    return;
  }

  static uint32_t lastPoll = 0;
  if (millis() - lastPoll > (app.set.demo ? 80 : 100)) {
    lastPoll = millis();
    if (app.bkActive) actBackupStep();  // backup owns the K-Line until it ends
    else { pollEcu(); o2mapFeed(); }
    trackStats();
    sampleHistory();
    if (app.logging && app.ecu.valid && !app.set.demo) {
      static uint32_t lastLog = 0;
      if (millis() - lastLog >= 200) { lastLog = millis(); sdLogRow(); }  // ~5 Hz
    }
    if (!app.needFull && millis() > app.holdUntil) uiUpdate();
  }

  if (getTouch(x, y)) {
    if (millis() < app.holdUntil) { app.holdUntil = 0; app.needFull = true; }
    else uiTouch(x, y);
  }

  if (app.needFull && millis() > app.holdUntil) {
    app.needFull = false;
    uiDrawFull();
  }
}
