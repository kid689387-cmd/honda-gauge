// Shared state between the UI (screens.cpp) and the hardware side (main.cpp).
#pragma once
#include <stdint.h>

#define BRAND_NAME "อู่ช่างวัตร ฟรีดอม"
#define FW_VERSION "0.17.0"

#ifndef PANEL_NAME
#define PANEL_NAME "SIM"
#endif
// Marker kept in every build so a WiFi update can check the file is for the
// same display (ILI9341 / ST7789). Older firmware looks for the panel name too.
#define PANEL_TAG "HGPANEL=" PANEL_NAME ";"

// uploaded boot logo: raw RGB565, 320x240, in LittleFS (or /logo.raw on SD)
#define LOGO_FILE  "/logo.raw"
#define LOGO_BYTES (320 * 240 * 2)

struct EcuData {
  bool     valid = false;
  uint16_t rpm = 0;
  float    tpsVolt = 0, tpsPct = 0;
  int      ectC = 0, iatC = 0, mapKpa = 0, speedKmh = 0;
  float    battV = 0;
  // fields not yet confirmed for real bikes (phase 2): shown only when has* is set
  bool     hasInj = false, hasIgn = false, hasO2 = false, hasTrim = false;
  float    injMs = 0, ignDeg = 0, o2V = 0, stft = 1, ltft = 1;
  uint32_t updatedMs = 0;
};

struct Settings {
  bool     demo = true, invTx = false, invColor = false, flipTouch = false, night = false;
  bool     showLogo = true;       // show the uploaded logo at power-on
  bool     phoneApp = false;      // keep WiFi on so the phone web app can connect
  uint8_t  bright = 100;          // percent
  uint16_t maxRpm = 10000;
  uint8_t  model = 255;          // index into bikeModels (models.h), 255 = not chosen
  uint8_t  gaugeStyle = 0;       // 0 = racing (screens_gauge2.cpp), 1 = classic
  uint8_t  spdSrc = 2;           // gauge speed: 0 = ECU, 1 = GPS, 2 = auto (GPS when it has a fix)
};

struct Stats {
  uint16_t peakRpm = 0;
  uint16_t peakSpeed = 0;
  int16_t  maxEct = -40;
  float    minBatt = 99, maxBatt = 0;
  uint32_t engineSec = 0, oilSec = 0, starts = 0;
  float    odoKm = 0, tripAKm = 0, tripBKm = 0;   // from GPS distance
  uint32_t best[4] = {0, 0, 0, 0};                // best 0-60, 0-100, 201 m, 402 m in ms (0 = none)
};

// GPS (NEO-6M on the P1 serial port, UART0). Filled by gps_nmea.cpp.
struct GpsData {
  bool     seen = false;          // any valid NMEA sentence received
  bool     fix = false;           // RMC status A
  uint8_t  sats = 0;
  float    hdop = 99;
  double   lat = 0, lon = 0;
  float    alt = 0, speedKmh = 0, course = 0;
  uint8_t  hh = 0, mi = 0, ss = 0, dd = 0, mo = 0;  // UTC
  uint16_t yy = 0;
  uint32_t todMs = 0;             // UTC time of day of the last fix, ms
  uint32_t lastMs = 0;            // millis() when the last RMC arrived
  uint8_t  rateHz = 0;            // RMC sentences per second
  uint32_t baud = 0;              // UART speed in use
};

// Performance timer (perf.cpp): one standing start records all four targets.
enum PerfState { PERF_WAIT, PERF_ARMED, PERF_RUN, PERF_DONE };
struct Perf {
  PerfState state = PERF_WAIT;
  bool     gps = false;           // run timed from GPS (else ECU speed)
  uint32_t elapsed = 0;           // ms since start (live)
  float    distM = 0;             // metres since start (live)
  uint32_t res[4] = {0, 0, 0, 0}; // this run: 0-60, 0-100, 201 m, 402 m (ms, 0 = not reached)
  uint16_t trap[4] = {0, 0, 0, 0};// speed at the 201/402 m mark (km/h)
  uint8_t  runs = 0;              // completed runs since power-on
};

enum Screen { SCR_GAUGE, SCR_MENU, SCR_ALL, SCR_CHECK, SCR_DTC, SCR_STATS, SCR_GRAPH, SCR_RAW, SCR_SET, SCR_OTA, SCR_MODEL,
              SCR_ECU, SCR_ECU_INFO, SCR_ECU_PAGE, SCR_ECU_OP,   // SCR_ECU* = ECU TOOL (screens_ecu.cpp)
              SCR_SDFW,                                          // firmware picker (SD card)
              SCR_CALIB,                                         // touch calibration
              SCR_TIMER,                                         // GPS timer / trips (screens_gauge2.cpp)
              SCR_O2MAP };                                       // RPM x TPS O2 table (screens_o2map.cpp)
enum Link { LINK_DEMO, LINK_OK, LINK_WAKING, LINK_NONE };

#define HIST_LEN 150

// RPM x TPS table of the stock (narrowband) O2 sensor voltage, screens_o2map.cpp
#define O2_ROWS 10
#define O2_COLS 9
struct O2Map {
  uint32_t sumMv[O2_ROWS * O2_COLS] = {};
  uint16_t cnt[O2_ROWS * O2_COLS] = {};
  uint32_t total = 0;
  bool     rec = true, follow = true;
  int8_t   curR = -1, curC = -1;   // cell the engine is in now (-1 = none)
};

struct App {
  Screen   screen = SCR_GAUGE;
  bool     needFull = true;
  EcuData  ecu;
  O2Map    o2;
  Settings set;
  Stats    stats;
  GpsData  gps;
  Perf     perf;
  uint8_t  gpsTab = 0;             // timer screen: 0 = timer, 1 = GPS / trips
  Link     link = LINK_DEMO;
  // DTC
  char     dtc[24][8];
  int      dtcCount = -2;          // -2 never read, -1 error
  bool     dtcPast = false;
  uint32_t clearArmedMs = 0;
  char     dtcMsg[192] = "";
  // RAW
  uint8_t  rawTable = 0x11;
  char     rawMsg[192] = "";
  uint8_t  rawFrame[64];
  uint8_t  rawLen = 0;
  // settings tab, stats confirm
  int      setTab = 0;
  int      modelGroup = 0, modelPage = 0;
  uint32_t resetArmedMs = 0;
  int      resetArmedWhat = 0;
  // history for the graph
  uint16_t histRpm[HIST_LEN];
  int8_t   histEct[HIST_LEN];
  int      histLen = 0;
  int      touchX = -1, touchY = -1;
  char     lastError[128] = "";
  uint32_t holdUntil = 0;     // keep a test screen up until this time
  bool     hasLogo = false;   // a logo has been uploaded (LittleFS or SD)
  char     ecmId[24] = "";    // read from the ECU when it connects
  // ECU TOOL (screens_ecu.cpp)
  int      ecuPage = 0;       // which locked page SCR_ECU_PAGE shows
  char     ecuMsg[128] = "";
  // operation screen (read / backup / verify) -- also used by the UI test
  int      opState = 0;       // 0 running, 1 success, 2 failed
  int      opPct = 0;
  int      opTest = 0;        // 0 none, 1 UI test to success, 2 UI test to failure
  uint32_t opT0 = 0, opT1 = 0;
  char     opTitle[16] = "", opLabel[64] = "", opSub[160] = "", opSize[16] = "--";
  // SD card
  bool     sdReady = false;           // card mounted
  uint16_t sdSizeMB = 0;              // capacity
  bool     logging = false;           // recording live values to CSV
  uint32_t logRows = 0;               // rows written this session
  char     logName[24] = "";          // current CSV file name
  char     sdFiles[8][40];            // .bin files found in the card root
  int      sdFileCount = -2;          // -2 not listed yet, -1 none found, else count
  int      flashArmed = -1;           // index armed for flashing (double-tap confirm)
  uint32_t flashArmedMs = 0;
  int      flashPct = -1;             // -1 idle, 0..100 while writing
  char     sdMsg[96] = "";
  // touch calibration (persisted). calHoriz: is channel-a (0x91) the horizontal axis?
  bool     calDone = false;
  bool     calHoriz = true;
  int      calHx0 = 200, calHx1 = 3700;   // horizontal-channel raw at screen x=16 and x=303
  int      calVy0 = 240, calVy1 = 3800;   // vertical-channel raw at screen y=16 and y=223
  int      calStep = 0;                    // which corner we're collecting (0..2), transient
  int      calA[3] = {0, 0, 0};            // raw a-channel per corner, transient
  int      calB[3] = {0, 0, 0};            // raw b-channel per corner, transient
  // phone web app (webapp.cpp)
  bool     webOn = false;           // WiFi AP + web server running
  uint8_t  liveRaw[64];             // last good table-0x11 frame, for the detailed view
  uint8_t  liveRawLen = 0;
  uint16_t liveHz = 0;              // good live-data reads per second
  uint16_t wbMv = 0;                // IO35 analog input (wideband AFR), mV at the pin
  // ECU table backup (read-only scan of tables 0x00..0xFF to the SD card)
  bool     bkActive = false;
  int      bkTable = 0;             // next table to read
  int      bkOk = 0;                // tables that answered
  int      bkPct = 0;
  char     bkFile[40] = "";         // e.g. /backup/bk000.txt
  char     bkMsg[128] = "";
  // ROM dump (read-only): stream the ECU program memory to the SD card
  bool     romActive = false;
  bool     romProbed = false;       // read command answered at address 0
  uint32_t romAddr = 0;             // next address to read
  uint32_t romSize = 262144;        // bytes to read (set before start)
  uint8_t  romStep = 12;            // bytes per request frame
  int      romPct = 0;
  char     romFile[40] = "";        // e.g. /rom/dump000.bin
  char     romMsg[128] = "";
};
// ROM dump (main.cpp)
void actRomStart();
void actRomStep();

extern App app;

// UI entry points (screens.cpp)
void uiDrawFull();          // redraw the whole current screen
void uiUpdate();            // refresh live values on the current screen
void uiTouch(int x, int y); // handle a tap
void uiColorTest();

// O2 table (screens_o2map.cpp)
void o2mapFeed();        // call after every live-data read
void o2mapClear();
void o2mapDrawFull();
void o2mapUpdate();
void o2mapTouch(int x, int y);
uint16_t o2mapRpmBin(int r);
uint8_t  o2mapTpsBin(int c);

// ECU TOOL screens (screens_ecu.cpp)
void ecuDrawFull();
void ecuUpdate();
void ecuTouch(int x, int y);

// Hardware actions (main.cpp, stubbed in the simulator)
void actReadDtc();
void actClearDtc();
void actReadRaw();
void actStartOta();
void actApplyBrightness();
void actApplyInvert();
void actApplyInvTx();
void actSaveSettings();
void actSaveStats();
void actSaveCal();           // persist the touch calibration
void actShowLogo();          // draw the uploaded logo full screen
void actConnectEcu();        // ECU TOOL: wake the ECU and read its ID (read-only)
// SD card actions (main.cpp, stubbed in the simulator)
void actSdInit();            // (re)mount the card, fill app.sdReady/sdSizeMB
void actSdLogToggle();       // start/stop CSV logging
void actSdLogFlush();        // write buffered log rows to the card
void actSdListFw();          // scan the card for .bin files into app.sdFiles
void actSdFlash(int idx);    // flash app.sdFiles[idx] into the ESP32 (blocking)
// Phone web app (webapp.cpp, stubbed in the simulator)
void webStart();             // WiFi AP "HondaGauge" + web server (idempotent)
void webStop();
void webLoop();              // no-op: requests are served by a task on core 0
void appLock();              // loop() holds this for each pass; web handlers take it too
void appUnlock();
bool appWebWaiting();        // a web request is waiting for the lock
// ECU backup (main.cpp)
void actBackupStart();       // begin scanning tables into /backup/bkNNN.txt
void actBackupStep();        // read one table; main loop calls it while bkActive
// GPS + timer
void gpsBegin();             // gps.cpp: UART0 on P1, sets the module to 5 Hz
void gpsLoop();              // read and parse NMEA; call every loop
bool gpsParseLine(const char *line, uint32_t now);   // gps_nmea.cpp (pure, host-testable)
int  speedNow();             // perf.cpp: gauge speed from the chosen source
bool speedIsGps();
void perfFeed(bool fromGps, uint32_t tMs, float kmh);   // one speed sample
void perfClear();
void tripAdd(float km);
uint32_t nowMs();
