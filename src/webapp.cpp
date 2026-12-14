// Phone web app: the gauge runs a WiFi access point "HondaGauge" and serves a
// single page (webapp_page.h) plus a small JSON API. Works in Chrome on any
// phone, nothing to install. Menus: live data, logging, ECU backup, ECU files,
// gauge tools (logo, firmware update).
//
// The web server runs in its own task on core 0 (next to the WiFi stack), so
// serving the phone never stalls the ECU polling and screen drawing in loop()
// on core 1. loop() holds appMux for each pass; every handler that touches the
// app state, the K-Line or the SD card takes the same mutex (WebLock), so it
// runs between two loop passes exactly as before. /api/live only holds it while
// copying the values, then sends without it; the page itself needs no lock.
#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Update.h>
#include <LittleFS.h>
#include <SD.h>
#include "app.h"
#include "models.h"
#include "webapp_page.h"
#include <esp_ota_ops.h>

#define AP_SSID "HondaGauge"
#define AP_PASS "12345678"

static WebServer *server = nullptr;

// ---------------------------------------------------------------- locking / task
static SemaphoreHandle_t appMux = nullptr, srvMux = nullptr;
static volatile bool webWaiting = false;
static TaskHandle_t webTaskH = nullptr;
static void ensureMux() {
  if (!appMux) appMux = xSemaphoreCreateMutex();
  if (!srvMux) srvMux = xSemaphoreCreateMutex();
}
void appLock() { ensureMux(); xSemaphoreTake(appMux, portMAX_DELAY); }
void appUnlock() { xSemaphoreGive(appMux); }
bool appWebWaiting() { return webWaiting; }
struct WebLock {
  WebLock() { webWaiting = true; xSemaphoreTake(appMux, portMAX_DELAY); webWaiting = false; }
  ~WebLock() { xSemaphoreGive(appMux); }
};
#define LOCKED(fn) []() { WebLock l; fn(); }
static void webTask(void *) {
  for (;;) {
    xSemaphoreTake(srvMux, portMAX_DELAY);
    if (server) server->handleClient();
    xSemaphoreGive(srvMux);
    vTaskDelay(pdMS_TO_TICKS(2));
  }
}

// ---------------------------------------------------------------- helpers
static void sendText(int code, const char *msg) {
  server->send(code, "text/plain; charset=utf-8", msg);
}

// JSON string with quotes and control characters escaped
static void jstr(String &o, const char *s) {
  o += '"';
  for (; *s; s++) {
    char c = *s;
    if (c == '"' || c == '\\') { o += '\\'; o += c; }
    else if ((uint8_t)c < 0x20) o += ' ';
    else o += c;
  }
  o += '"';
}

static void jnum(String &o, const char *key, float v, int dec) {
  o += '"'; o += key; o += "\":";
  o += String(v, dec);
  o += ',';
}

// Only these folders are reachable from the phone, and names may only use
// letters, digits, '.', '_' and '-'. Blocks "../" and anything outside.
static bool safePath(const String &p) {
  bool logCsv = p.startsWith("/log") && p.endsWith(".csv") && p.indexOf('/', 1) < 0;
  if (!(logCsv || p.startsWith("/backup/") || p.startsWith("/ecu/") || p.startsWith("/rom/"))) return false;
  if (p.indexOf("..") >= 0 || p.length() > 60) return false;
  int slash = p.lastIndexOf('/');
  if (slash == (int)p.length() - 1) return false;
  for (size_t i = 1; i < p.length(); i++) {
    char c = p[i];
    if (!(isalnum((unsigned char)c) || c == '.' || c == '_' || c == '-' || c == '/')) return false;
  }
  return true;
}

static String baseName(const char *n) {
  const char *s = strrchr(n, '/');
  return String(s ? s + 1 : n);
}

// ---------------------------------------------------------------- /api/live
static const char *linkName() {
  switch (app.link) {
    case LINK_DEMO: return "demo";
    case LINK_OK: return "ok";
    case LINK_WAKING: return "waking";
    default: return "none";
  }
}

static void buildLive(String &o) {
  const EcuData &e = app.ecu;
  o += "{\"link\":"; jstr(o, linkName());
  o += ",\"demo\":"; o += app.set.demo ? "true" : "false";
  o += ",\"valid\":"; o += e.valid ? "true" : "false";
  o += ",\"age\":"; o += e.valid ? (millis() - e.updatedMs) : 0;
  o += ",\"hz\":"; o += app.liveHz;
  o += ",\"d\":{";
  o += "\"rpm\":"; o += e.rpm; o += ',';
  jnum(o, "tps", e.tpsPct, 1);
  jnum(o, "tpsV", e.tpsVolt, 2);
  o += "\"ect\":"; o += e.ectC; o += ',';
  o += "\"iat\":"; o += e.iatC; o += ',';
  o += "\"map\":"; o += e.mapKpa; o += ',';
  o += "\"spd\":"; o += e.speedKmh; o += ',';
  jnum(o, "bat", e.battV, 2);
  if (e.hasInj)  jnum(o, "inj", e.injMs, 2);
  if (e.hasIgn)  jnum(o, "ign", e.ignDeg, 1);
  if (e.hasO2)   jnum(o, "o2", e.o2V, 3);
  if (e.hasTrim) { jnum(o, "stft", (e.stft - 1) * 100, 1); jnum(o, "ltft", (e.ltft - 1) * 100, 1); }
  if (o.endsWith(",")) o.remove(o.length() - 1);
  o += "},\"raw\":\"";
  char h[4];
  for (int i = 0; i < app.liveRawLen; i++) { snprintf(h, sizeof(h), "%02X", app.liveRaw[i]); o += h; }
  o += "\",\"id\":"; jstr(o, app.ecmId);
  o += ",\"fw\":"; jstr(o, FW_VERSION " " PANEL_NAME);
  o += ",\"model\":";
  if (app.set.model < BIKE_COUNT) {
    char m[96];
    snprintf(m, sizeof(m), "%s %s (%s)", bikeModels[app.set.model].name,
             bikeModels[app.set.model].variant, bikeModels[app.set.model].code);
    jstr(o, m);
  } else jstr(o, "");
  o += ",\"sd\":"; o += app.sdReady ? "true" : "false";
  o += ",\"sdMB\":"; o += app.sdSizeMB;
  o += ",\"log\":"; o += app.logging ? "true" : "false";
  o += ",\"rows\":"; o += app.logRows;
  o += ",\"logName\":"; jstr(o, app.logName);
  o += ",\"sdMsg\":"; jstr(o, app.sdMsg);
  o += ",\"bk\":{\"on\":"; o += app.bkActive ? "true" : "false";
  o += ",\"pct\":"; o += app.bkPct;
  o += ",\"ok\":"; o += app.bkOk;
  o += ",\"file\":"; jstr(o, app.bkFile);
  o += ",\"msg\":"; jstr(o, app.bkMsg);
  o += "},\"rom\":{\"on\":"; o += app.romActive ? "true" : "false";
  o += ",\"pct\":"; o += app.romPct;
  o += ",\"addr\":"; o += app.romAddr;
  o += ",\"size\":"; o += app.romSize;
  o += ",\"file\":"; jstr(o, app.romFile);
  o += ",\"msg\":"; jstr(o, app.romMsg);
  o += "},\"logo\":"; o += app.hasLogo ? "true" : "false";
  o += ",\"wb\":"; o += app.wbMv;          // IO35 pin voltage in mV (wideband input)
  static uint32_t appSlot = 0, fsSize = 0;          // flash layout, read once
  if (!appSlot) {
    const esp_partition_t *p = esp_ota_get_running_partition();
    appSlot = p ? p->size : 0;
    fsSize = LittleFS.totalBytes();
  }
  {                                                   // GPS, timer, trips
    const GpsData &g = app.gps; const Perf &p = app.perf; const Stats &t = app.stats;
    char gb[260];
    snprintf(gb, sizeof(gb), ",\"gps\":{\"seen\":%s,\"fix\":%s,\"sats\":%u,\"hz\":%u,\"hdop\":%.1f,\"lat\":%.6f,\"lon\":%.6f,\"kmh\":%.1f,\"alt\":%.0f,\"t\":\"%02u:%02u:%02u\"}",
             g.seen ? "true" : "false", g.fix ? "true" : "false", g.sats, g.rateHz, g.hdop, g.lat, g.lon,
             g.fix ? g.speedKmh : 0.0f, g.alt, g.yy ? (g.hh + 7) % 24 : 0, g.mi, g.ss);
    o += gb;
    snprintf(gb, sizeof(gb), ",\"perf\":{\"st\":%d,\"gps\":%s,\"el\":%lu,\"m\":%.0f,\"res\":[%lu,%lu,%lu,%lu],\"trap\":[%u,%u,%u,%u],\"best\":[%lu,%lu,%lu,%lu]}",
             (int)p.state, p.gps ? "true" : "false", (unsigned long)p.elapsed, p.distM,
             (unsigned long)p.res[0], (unsigned long)p.res[1], (unsigned long)p.res[2], (unsigned long)p.res[3],
             p.trap[0], p.trap[1], p.trap[2], p.trap[3],
             (unsigned long)t.best[0], (unsigned long)t.best[1], (unsigned long)t.best[2], (unsigned long)t.best[3]);
    o += gb;
    snprintf(gb, sizeof(gb), ",\"trip\":{\"odo\":%.1f,\"a\":%.1f,\"b\":%.1f},\"spdSrc\":%u,\"spd\":%d",
             t.odoKm, t.tripAKm, t.tripBKm, app.set.spdSrc, speedNow());
    o += gb;
  }
  o += ",\"appKB\":"; o += appSlot / 1024;
  o += ",\"fwKB\":"; o += ESP.getSketchSize() / 1024;
  o += ",\"fsKB\":"; o += fsSize / 1024;
  o += ",\"up\":"; o += millis() / 1000;
  o += '}';
}
static void apiLive() {
  String o;
  o.reserve(900);
  { WebLock l; buildLive(o); }
  server->sendHeader("Cache-Control", "no-store");
  server->send(200, "application/json", o);
}

// ---------------------------------------------------------------- DTC
static void apiDtc() {
  if (app.bkActive) { sendText(409, "กำลังสำรองข้อมูล รอให้เสร็จก่อน"); return; }
  app.dtcPast = server->arg("past") == "1";
  actReadDtc();
  String o = "{\"n\":";
  o += app.dtcCount;
  o += ",\"codes\":[";
  for (int i = 0; i < app.dtcCount; i++) { if (i) o += ','; jstr(o, app.dtc[i]); }
  o += "],\"msg\":"; jstr(o, app.dtcMsg);
  o += '}';
  server->send(200, "application/json", o);
}

static void apiDtcClear() {
  if (app.bkActive) { sendText(409, "กำลังสำรองข้อมูล รอให้เสร็จก่อน"); return; }
  actClearDtc();
  sendText(200, app.dtcMsg[0] ? app.dtcMsg : "ส่งคำสั่งแล้ว");
  app.needFull = true;
}

// ---------------------------------------------------------------- logging
static void apiLog() {
  bool want = server->arg("on") == "1";
  if (want != app.logging) actSdLogToggle();
  if (want && !app.logging) { sendText(400, app.sdMsg); return; }
  if (want && app.set.demo) {
    sendText(200, "เริ่มแล้ว แต่โหมดสาธิตจะไม่บันทึกแถว ปิดโหมดสาธิตก่อน");
    app.needFull = true;
    return;
  }
  sendText(200, app.sdMsg);
  app.needFull = true;
}

// ---------------------------------------------------------------- files
// d = log | backup | ecu
static void apiFiles() {
  if (!app.sdReady) { server->send(200, "application/json", "{\"sd\":false,\"files\":[]}"); return; }
  String d = server->arg("d");
  const char *dir = d == "backup" ? "/backup" : d == "ecu" ? "/ecu" : d == "rom" ? "/rom" : "/";
  bool isRoot = strcmp(dir, "/") == 0;
  String o = "{\"sd\":true";
  uint64_t used = SD.usedBytes(), total = SD.totalBytes();
  o += ",\"freeMB\":"; o += (uint32_t)((total - used) / (1024ULL * 1024ULL));
  o += ",\"files\":[";
  fs::File root = SD.open(dir);
  int n = 0;
  if (root && root.isDirectory()) {
    for (fs::File f = root.openNextFile(); f && n < 100; f = root.openNextFile()) {
      String nm = baseName(f.name());
      bool keep = !f.isDirectory() && !nm.startsWith(".");
      if (keep && d == "log") keep = nm.startsWith("log") && nm.endsWith(".csv");
      if (keep) {
        String path = String(isRoot ? "" : dir) + "/" + nm;
        if (n++) o += ',';
        o += "{\"name\":"; jstr(o, nm.c_str());
        o += ",\"path\":"; jstr(o, path.c_str());
        o += ",\"size\":"; o += (uint32_t)f.size();
        o += '}';
      }
      f.close();
    }
  }
  if (root) root.close();
  o += "]}";
  server->sendHeader("Cache-Control", "no-store");
  server->send(200, "application/json", o);
}

static void apiDownload() {
  String p = server->arg("p");
  if (!app.sdReady || !safePath(p)) { sendText(400, "ชื่อไฟล์ไม่ถูกต้อง"); return; }
  if (app.logging && p == String("/") + app.logName) actSdLogFlush();   // download = rows so far
  fs::File f = SD.open(p, FILE_READ);
  if (!f) { sendText(404, "ไม่พบไฟล์"); return; }
  server->sendHeader("Content-Disposition", "attachment; filename=\"" + baseName(p.c_str()) + "\"");
  server->streamFile(f, p.endsWith(".csv") ? "text/csv" : p.endsWith(".txt") ? "text/plain" : "application/octet-stream");
  f.close();
}

// O2 table shown on the gauge (screens_o2map.cpp) as CSV: average volts, then sample counts
static void apiO2Csv() {
  const O2Map &m = app.o2;
  String o;
  o.reserve(2048);
  for (int part = 0; part < 2; part++) {
    o += part == 0 ? "O2 average (V)\r\n" : "\r\nSamples\r\n";
    o += "RPM\\TPS";
    for (int c = 0; c < O2_COLS; c++) { o += ','; o += o2mapTpsBin(c); }
    o += "\r\n";
    for (int r = 0; r < O2_ROWS; r++) {
      o += o2mapRpmBin(r);
      for (int c = 0; c < O2_COLS; c++) {
        int i = r * O2_COLS + c;
        o += ',';
        if (!m.cnt[i]) continue;
        if (part == 0) { char b[12]; snprintf(b, sizeof(b), "%.2f", m.sumMv[i] / (float)m.cnt[i] / 1000.0f); o += b; }
        else o += m.cnt[i];
      }
      o += "\r\n";
    }
  }
  server->sendHeader("Content-Disposition", "attachment; filename=\"o2-table.csv\"");
  server->sendHeader("Cache-Control", "no-store");
  server->send(200, "text/csv; charset=utf-8", o);
}

// The phone page posts a CSV here, then downloads it with a normal link
// (the Android app saves downloads by URL, it cannot save blob: links).
static String csvBuf, csvName = "table.csv";
static void apiCsvPut() {
  String body = server->arg("plain");
  if (body.length() > 48000) { sendText(413, "ไฟล์ใหญ่เกินไป"); return; }
  String n = server->arg("n");
  csvName = "table.csv";
  if (n.length() > 0 && n.length() < 40 && n.endsWith(".csv") && n.indexOf('/') < 0 && n.indexOf('"') < 0) csvName = n;
  csvBuf = body;
  sendText(200, "ok");
}
static void apiCsvGet() {
  if (!csvBuf.length()) { sendText(404, "ยังไม่มีไฟล์"); return; }
  server->sendHeader("Content-Disposition", "attachment; filename=\"" + csvName + "\"");
  server->sendHeader("Cache-Control", "no-store");
  server->send(200, "text/csv; charset=utf-8", csvBuf);
}

static void apiDelete() {
  String p = server->arg("p");
  if (!app.sdReady || !safePath(p)) { sendText(400, "ชื่อไฟล์ไม่ถูกต้อง"); return; }
  if (app.logging && p == String("/") + app.logName) { sendText(409, "ไฟล์นี้กำลังบันทึกอยู่ หยุดก่อน"); return; }
  if (app.bkActive && p == app.bkFile) { sendText(409, "ไฟล์นี้กำลังสำรองอยู่"); return; }
  bool ok = SD.remove(p);
  sendText(ok ? 200 : 500, ok ? "ลบแล้ว" : "ลบไม่สำเร็จ");
}

// upload a file from the phone into /ecu (prepared for a future ECU write)
static fs::File upFile;
static size_t upBytes = 0;
static bool upOk = false;
static String upName;

static void apiUploadDone() {
  if (!upOk) { sendText(400, "อัปโหลดไม่สำเร็จ (การ์ด/ชื่อไฟล์)"); return; }
  char m[96];
  snprintf(m, sizeof(m), "บันทึก %s แล้ว (%u ไบต์)", upName.c_str(), (unsigned)upBytes);
  sendText(200, m);
}

static void apiUploadChunk() {
  HTTPUpload &up = server->upload();
  if (up.status == UPLOAD_FILE_START) {
    upBytes = 0; upOk = false;
    String nm = baseName(up.filename.c_str());
    String clean;
    for (size_t i = 0; i < nm.length() && clean.length() < 40; i++) {
      char c = nm[i];
      clean += (isalnum((unsigned char)c) || c == '.' || c == '-' || c == '_') ? c : '_';
    }
    if (clean.length() == 0 || clean.startsWith(".")) clean = "ecu" + clean;
    upName = clean;
    if (!app.sdReady) return;
    SD.mkdir("/ecu");
    String p = "/ecu/" + clean;
    if (SD.exists(p)) SD.remove(p);
    upFile = SD.open(p, FILE_WRITE);
    upOk = (bool)upFile;
  } else if (up.status == UPLOAD_FILE_WRITE) {
    if (upFile) {
      size_t w = upFile.write(up.buf, up.currentSize);
      upBytes += w;
      if (w != up.currentSize) upOk = false;
    }
  } else if (up.status == UPLOAD_FILE_END || up.status == UPLOAD_FILE_ABORTED) {
    if (upFile) upFile.close();
    if (up.status == UPLOAD_FILE_ABORTED) upOk = false;
  }
}

// ---------------------------------------------------------------- backup
static void apiBackup() {
  actBackupStart();
  sendText(app.bkActive ? 200 : 400, app.bkMsg);
  app.needFull = true;
}

// ---------------------------------------------------------------- ROM dump (read-only)
static void apiRomStart() {
  if (server->hasArg("size")) {
    long s = server->arg("size").toInt();
    if (s >= 16 * 1024 && s <= 2 * 1024 * 1024) app.romSize = (uint32_t)s;
  }
  actRomStart();
  sendText(app.romActive ? 200 : 400, app.romMsg);
  app.needFull = true;
}
static void apiRomStop() {
  if (app.romActive) { app.romActive = false; strcpy(app.romMsg, "ยกเลิกแล้ว (ไฟล์ที่ได้ไม่สมบูรณ์)"); }
  sendText(200, "สั่งหยุดแล้ว");
}

// ---------------------------------------------------------------- gauge firmware + logo
// The file must carry this build's PANEL_TAG, otherwise an ILI9341 board could
// be flashed with the ST7789 build (white screen / wrong colours).
static const char panelTag[] = PANEL_TAG;
static size_t tagPos = 0;
static bool tagFound = false, updRejected = false;

static void apiUpdateDone() {
  if (updRejected) { sendText(400, "ปฏิเสธไฟล์: เป็นไฟล์ของจอคนละรุ่น ใช้ -" PANEL_NAME " ที่ลงท้าย -ota.bin"); return; }
  bool ok = !Update.hasError();
  sendText(ok ? 200 : 500, ok ? "สำเร็จ เกจกำลังรีสตาร์ต..." : "ไม่สำเร็จ ใช้ไฟล์ -ota.bin");
  if (ok) { delay(600); ESP.restart(); }
}

static void apiUpdateChunk() {
  HTTPUpload &up = server->upload();
  if (up.status == UPLOAD_FILE_START) {
    tagPos = 0; tagFound = false; updRejected = false;
    Update.begin(UPDATE_SIZE_UNKNOWN);
  } else if (up.status == UPLOAD_FILE_WRITE) {
    const size_t L = sizeof(panelTag) - 1;
    for (size_t i = 0; i < up.currentSize && !tagFound; i++) {
      char c = (char)up.buf[i];
      if (c == panelTag[tagPos]) { if (++tagPos == L) tagFound = true; }
      else tagPos = (c == panelTag[0]) ? 1 : 0;
    }
    Update.write(up.buf, up.currentSize);
  } else if (up.status == UPLOAD_FILE_END) {
    if (tagFound) Update.end(true);
    else { updRejected = true; Update.abort(); }
  } else if (up.status == UPLOAD_FILE_ABORTED) Update.abort();
}

static fs::File logoUpload;
static size_t logoBytes = 0;

// Boot logo goes to the SD card (/logo.raw) when a card is in; internal LittleFS
// is only a fallback (it is small with the min_spiffs partition table).
static bool logoToSd = false;

static void apiLogoDone() {
  if (!logoToSd && LittleFS.totalBytes() < LOGO_BYTES + 8192) {   // 128 KB LittleFS: no room
    LittleFS.remove("/logo.tmp");
    sendText(400, "ต้องใส่การ์ด SD ในเกจก่อน (โลโก้เก็บในการ์ด)");
    return;
  }
  bool ok = logoBytes == LOGO_BYTES;
  fs::FS &fs = logoToSd ? (fs::FS &)SD : (fs::FS &)LittleFS;
  const char *dst = logoToSd ? "/logo.raw" : LOGO_FILE;
  if (ok) { fs.remove(dst); fs.rename("/logo.tmp", dst); app.hasLogo = true; }
  else fs.remove("/logo.tmp");
  sendText(ok ? 200 : 400, !ok ? "ไฟล์ไม่ครบ ลองใหม่" : logoToSd ? "บันทึกโลโก้ลงการ์ด SD แล้ว" : "บันทึกโลโก้แล้ว (ในเครื่อง ไม่มีการ์ด)");
}

static void apiLogoChunk() {
  HTTPUpload &up = server->upload();
  if (up.status == UPLOAD_FILE_START) {
    logoBytes = 0;
    logoToSd = app.sdReady;
    logoUpload = logoToSd ? SD.open("/logo.tmp", FILE_WRITE) : LittleFS.open("/logo.tmp", "w");
  }
  else if (up.status == UPLOAD_FILE_WRITE && logoUpload) logoBytes += logoUpload.write(up.buf, up.currentSize);
  else if ((up.status == UPLOAD_FILE_END || up.status == UPLOAD_FILE_ABORTED) && logoUpload) logoUpload.close();
}

static void apiLogoDelete() {
  LittleFS.remove(LOGO_FILE);
  if (app.sdReady) SD.remove("/logo.raw");
  app.hasLogo = false;
  sendText(200, "ลบโลโก้แล้ว");
}

// ---------------------------------------------------------------- start / stop
void webStart() {
  ensureMux();
  if (server) return;
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID, AP_PASS);
  WebServer *sv = new WebServer(80);
  xSemaphoreTake(srvMux, portMAX_DELAY);
  server = sv;
  server->on("/", HTTP_GET, []() {
    server->sendHeader("Cache-Control", "no-cache");
    server->sendHeader("Content-Encoding", "gzip");
    server->send_P(200, "text/html; charset=utf-8", (const char *)webPageGz, webPageGzLen);
  });
  server->on("/api/live", HTTP_GET, apiLive);          // locks itself
  server->on("/api/dtc", HTTP_GET, LOCKED(apiDtc));
  server->on("/api/connect", HTTP_POST, []() { WebLock l;   // wake the ECU and read its ID (read-only)
    if (app.bkActive) { sendText(409, "กำลังสำรองข้อมูล รอให้เสร็จก่อน"); return; }
    actConnectEcu();
    String m = app.ecuMsg;
    if (app.ecmId[0]) { m += " · ECM ID "; m += app.ecmId; }
    sendText(app.link == LINK_OK ? 200 : 400, m.c_str());
    app.needFull = true;
  });
  server->on("/api/dtc/clear", HTTP_POST, LOCKED(apiDtcClear));
  server->on("/api/log", HTTP_POST, LOCKED(apiLog));
  server->on("/api/files", HTTP_GET, LOCKED(apiFiles));
  server->on("/api/dl", HTTP_GET, LOCKED(apiDownload));
  server->on("/api/del", HTTP_POST, LOCKED(apiDelete));
  server->on("/api/o2map.csv", HTTP_GET, LOCKED(apiO2Csv));
  server->on("/api/csv", HTTP_POST, LOCKED(apiCsvPut));
  server->on("/api/csv", HTTP_GET, LOCKED(apiCsvGet));
  server->on("/api/upload", HTTP_POST, LOCKED(apiUploadDone), LOCKED(apiUploadChunk));
  server->on("/api/backup", HTTP_POST, LOCKED(apiBackup));
  server->on("/api/perf/clear", HTTP_POST, []() { WebLock l; perfClear(); sendText(200, "ล้างผลแล้ว"); });
  server->on("/api/trip/reset", HTTP_POST, []() { WebLock l;
    String w = server->arg("w");
    if (w == "a") app.stats.tripAKm = 0; else if (w == "b") app.stats.tripBKm = 0; else { sendText(400, "?"); return; }
    actSaveStats(); sendText(200, "รีเซ็ตแล้ว");
  });
  server->on("/api/spdsrc", HTTP_POST, []() { WebLock l;
    int v = server->arg("v").toInt();
    if (v >= 0 && v <= 2) { app.set.spdSrc = v; actSaveSettings(); }
    sendText(200, "ok"); app.needFull = true;
  });
  server->on("/api/rom", HTTP_POST, LOCKED(apiRomStart));
  server->on("/api/rom/stop", HTTP_POST, LOCKED(apiRomStop));
  server->on("/update", HTTP_POST, LOCKED(apiUpdateDone), LOCKED(apiUpdateChunk));
  server->on("/logo", HTTP_POST, LOCKED(apiLogoDone), LOCKED(apiLogoChunk));
  server->on("/logo/delete", HTTP_POST, LOCKED(apiLogoDelete));
  server->on("/api/calib", HTTP_POST, []() { WebLock l;   // open touch calibration on the gauge
    app.calStep = 0; app.screen = SCR_CALIB; app.needFull = true;
    sendText(200, "เปิดหน้าคาลิเบรตบนเกจแล้ว แตะกากบาท 3 จุดให้แม่น");
  });
  server->onNotFound([]() { server->sendHeader("Location", "/"); server->send(302); });
  server->begin();
  xSemaphoreGive(srvMux);
  app.webOn = true;
  if (!webTaskH) xTaskCreatePinnedToCore(webTask, "web", 10240, nullptr, 1, &webTaskH, 0);
}

// Called from loop() while it holds appMux: let a request in progress finish
// (it may be waiting for appMux) before the server goes away.
void webStop() {
  if (!server) return;
  appUnlock();
  xSemaphoreTake(srvMux, portMAX_DELAY);
  appLock();
  server->stop();
  delete server;
  server = nullptr;
  xSemaphoreGive(srvMux);
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_OFF);
  app.webOn = false;
}

void webLoop() {}   // requests are served by webTask now
