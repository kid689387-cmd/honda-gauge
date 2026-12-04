// GPS module (u-blox NEO-6M) on the board's P1 serial connector = UART0
// (RX = IO3, TX = IO1). At power-on the module talks NMEA at 9600 baud, 1 Hz.
// We send UBX commands to drop the sentences we do not use, switch to 38400
// baud and 5 Hz. The module may remember that from last time (backup battery),
// so if nothing arrives the other baud rate is tried and the setup repeated.
// Firmware never prints debug text on UART0, so the GPS has the port to itself.
#include <Arduino.h>
#include "app.h"

static const uint32_t BAUDS[2] = {38400, 9600};
static uint8_t baudIdx = 0;
static uint32_t lastTry = 0;
static char line[100];
static uint8_t len = 0;

static void ubx(uint8_t cls, uint8_t id, const uint8_t *pl, uint16_t n) {
  uint8_t hdr[6] = {0xB5, 0x62, cls, id, (uint8_t)(n & 0xFF), (uint8_t)(n >> 8)};
  uint8_t a = 0, b = 0;
  for (int i = 2; i < 6; i++) { a += hdr[i]; b += a; }
  for (int i = 0; i < n; i++) { a += pl[i]; b += a; }
  Serial.write(hdr, 6);
  Serial.write(pl, n);
  Serial.write(a);
  Serial.write(b);
  Serial.flush();
  delay(30);
}

static void msgRate(uint8_t nmeaId, uint8_t rate) {     // CFG-MSG for NMEA class F0
  uint8_t p[3] = {0xF0, nmeaId, rate};
  ubx(0x06, 0x01, p, 3);
}

// Everything the module needs; harmless to repeat.
static void configure() {
  msgRate(0x01, 0);   // GLL off
  msgRate(0x02, 0);   // GSA off
  msgRate(0x03, 0);   // GSV off (long, many per second)
  msgRate(0x05, 0);   // VTG off (speed comes from RMC)
  msgRate(0x00, 1);   // GGA on (satellites, altitude)
  msgRate(0x04, 1);   // RMC on
  // CFG-PRT: UART1 of the module, 8N1, 38400, UBX+NMEA in, NMEA out
  uint8_t prt[20] = {0x01, 0x00, 0x00, 0x00, 0xD0, 0x08, 0x00, 0x00,
                     0x00, 0x96, 0x00, 0x00, 0x07, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00};
  ubx(0x06, 0x00, prt, 20);
  delay(60);
  Serial.updateBaudRate(38400);
  delay(60);
  uint8_t rate[6] = {200, 0x00, 0x01, 0x00, 0x01, 0x00};   // CFG-RATE: 200 ms = 5 Hz, GPS time
  ubx(0x06, 0x08, rate, 6);
  app.gps.baud = 38400;
}

void gpsBegin() {
  Serial.end();
  Serial.setRxBufferSize(1024);
  Serial.begin(9600, SERIAL_8N1, 3, 1);
  configure();                       // module at factory 9600: this moves it to 38400 / 5 Hz
  lastTry = millis();
}

void gpsLoop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '$') len = 0;
    if (c == '\r' || c == '\n') {
      if (len > 6) { line[len] = 0; gpsParseLine(line, millis()); }
      len = 0;
    } else if (len < sizeof(line) - 1) line[len++] = c;
  }
  // nothing valid for 3 s: try the other baud rate and configure again
  uint32_t quiet = millis() - (app.gps.lastMs ? app.gps.lastMs : 0);
  if (millis() - lastTry > 3000 && (!app.gps.seen || quiet > 3000)) {
    lastTry = millis();
    app.gps.seen = false;
    app.gps.fix = false;
    baudIdx ^= 1;
    Serial.updateBaudRate(BAUDS[baudIdx]);
    configure();                     // ends at 38400 again
  }
}
