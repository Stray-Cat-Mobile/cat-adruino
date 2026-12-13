import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ASSETS, LESSONS, type Lesson } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

export interface LessonDetailViewProps {
  lessonId: string;
  isCompleted: boolean;
  isBookmarked: boolean;
  checkedWires: string[];
  isCheckpointPassed: boolean;
  onBack: () => void;
  onSelectLesson: (lessonId: string) => void;
  onToggleComplete: (lessonId: string) => void;
  onToggleBookmark: (lessonId: string) => void;
  onToggleWire: (lessonId: string, pin: string) => void;
  onPassCheckpoint: (lessonId: string) => void;
}

type LessonTab = 'theory' | 'sim' | 'code' | 'circuit';

const TABS: { id: LessonTab; label: string; icon: string }[] = [
  { id: 'theory', label: 'Nguyên lý', icon: 'menu_book' },
  { id: 'sim', label: 'Mô phỏng', icon: 'tune' },
  { id: 'code', label: 'Code mẫu', icon: 'code' },
  { id: 'circuit', label: 'Đấu dây', icon: 'cable' },
];

const CPP_TOKEN_RE =
  /(\/\/.*$|#include\b|#define\b|"(?:\\.|[^"\\])*"|<[A-Za-z0-9_./]+>|\b(?:void|const|int|float|bool|byte|char|unsigned|long|for|if|else|while|return|true|false|HIGH|LOW|OUTPUT|INPUT|INPUT_PULLUP|SERIAL_8N1|WIFI_STA|WL_CONNECTED|DHT22|SSD1306_SWITCHCAPVCC|SSD1306_WHITE)\b|\b(?:Serial2|Serial|Wire|SPI|WiFi|WebServer|PubSubClient|WiFiClient|ESP|DHT|Adafruit_SSD1306|pinMode|digitalWrite|digitalRead|analogRead|analogReadResolution|ledcAttach|ledcWrite|delay|millis|printf|println|print|begin|connect|publish|loop|connected|handleClient|send|on|transfer|read|available|readTemperature|readHumidity|isnan|clearDisplay|setTextSize|setTextColor|setCursor|display|getChipModel|localIP|status|mode|setAutoReconnect)\b|\b0x[0-9A-Fa-f]+\b|\b\d+(?:\.\d+)?f?\b)/g;

const KEYWORDS = new Set([
  'void',
  'const',
  'int',
  'float',
  'bool',
  'byte',
  'char',
  'unsigned',
  'long',
  'for',
  'if',
  'else',
  'while',
  'return',
  'true',
  'false',
  'HIGH',
  'LOW',
  'OUTPUT',
  'INPUT',
  'INPUT_PULLUP',
  'SERIAL_8N1',
  'WIFI_STA',
  'WL_CONNECTED',
  'DHT22',
  'SSD1306_SWITCHCAPVCC',
  'SSD1306_WHITE',
]);

function renderHighlightedLine(line: string) {
  if (line === '') return ' ';
  const parts = line.split(CPP_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (idx % 2 === 0) {
      return (
        <span key={idx} className="text-[#E2E8F0]">
          {part}
        </span>
      );
    }
    if (part.startsWith('//')) {
      return (
        <span key={idx} className="text-[#94A3B8] italic">
          {part}
        </span>
      );
    }
    if (part.startsWith('#')) {
      return (
        <span key={idx} className="text-[#F472B6] font-semibold">
          {part}
        </span>
      );
    }
    if (part.startsWith('"') || (part.startsWith('<') && part.endsWith('>'))) {
      return (
        <span key={idx} className="text-[#86EFAC]">
          {part}
        </span>
      );
    }
    if (/^(0x[0-9A-Fa-f]+|\d+(?:\.\d+)?f?)$/.test(part)) {
      return (
        <span key={idx} className="text-[#FCD34D]">
          {part}
        </span>
      );
    }
    if (KEYWORDS.has(part)) {
      return (
        <span key={idx} className="text-[#93C5FD] font-semibold">
          {part}
        </span>
      );
    }
    return (
      <span key={idx} className="text-[#67E8F9]">
        {part}
      </span>
    );
  });
}

function getInoFilename(codeFile: string, lessonId: string): string {
  const match = codeFile.match(/([A-Za-z0-9_-]+\.ino)/);
  return match ? match[1] : `${lessonId}.ino`;
}

function LessonSimulator({ lesson }: { lesson: Lesson }) {
  // 1. blink
  const [blinkRunning, setBlinkRunning] = useState(true);
  const [blinkIntervalMs, setBlinkIntervalMs] = useState<250 | 500 | 1000>(500);
  const [blinkLedOn, setBlinkLedOn] = useState(true);
  const [blinkCycles, setBlinkCycles] = useState(0);

  // 2. button
  const [btnPressed, setBtnPressed] = useState(false);
  const [btnPullup, setBtnPullup] = useState(true);
  const [floatingNoise, setFloatingNoise] = useState(0);

  // 3. pwm
  const [pwmDuty, setPwmDuty] = useState(128);
  const [pwmFreq, setPwmFreq] = useState<1000 | 5000 | 20000>(5000);
  const [pwmFade, setPwmFade] = useState(false);

  // 4. adc
  const [adcRaw, setAdcRaw] = useState(2048);
  const [adcPin, setAdcPin] = useState<'GPIO34' | 'GPIO4'>('GPIO34');
  const [adcWifiOn, setAdcWifiOn] = useState(false);

  // 5. dht22
  const [dhtTemp, setDhtTemp] = useState(28.5);
  const [dhtHum, setDhtHum] = useState(64);
  const [dhtPullupOk, setDhtPullupOk] = useState(true);
  const [dhtFastPoll, setDhtFastPoll] = useState(false);

  // 6. i2c
  const [oledLine1, setOledLine1] = useState('ESP32 Lab Ready!');
  const [oledLine2, setOledLine2] = useState('Temp: 28.5C  64%');
  const [oledAddr, setOledAddr] = useState<'0x3C' | '0x3D'>('0x3C');
  const [oledInverted, setOledInverted] = useState(false);
  const [i2cScanned, setI2cScanned] = useState(false);

  // 7. spi
  const [spiCmd, setSpiCmd] = useState<'0x9F' | '0x05' | '0x03' | '0xAA'>('0x9F');
  const [spiCs, setSpiCs] = useState<'GPIO5' | 'GPIO15'>('GPIO5');
  const [spiClockMhz, setSpiClockMhz] = useState<4 | 20 | 40>(20);
  const [spiLogs, setSpiLogs] = useState<string[]>([
    '[VSPI] CS=GPIO5 LOW -> TX: 0x9F | RX: 0xEF (Winbond Flash)',
  ]);

  // 8. uart
  const [uartBaud, setUartBaud] = useState<9600 | 115200>(9600);
  const [uartCrossed, setUartCrossed] = useState(true);
  const [uartInput, setUartInput] = useState('$GPGGA,123519,1046.2,N*47');
  const [uartLogs, setUartLogs] = useState<string[]>([
    '[UART0] UART2 san sang nhan du lieu! (RX2=16, TX2=17)',
  ]);

  // 9. wifi
  const [wifiBand, setWifiBand] = useState<'2.4GHz' | '5GHz'>('2.4GHz');
  const [wifiRssi, setWifiRssi] = useState(-54);
  const [wifiPowerOk, setWifiPowerOk] = useState(true);
  const [wifiConnected, setWifiConnected] = useState(true);
  const [wifiDropCount, setWifiDropCount] = useState(0);

  // 10. webserver
  const [webLedOn, setWebLedOn] = useState(true);
  const [webBlockingDelay, setWebBlockingDelay] = useState(false);
  const [webLastPath, setWebLastPath] = useState('/on');
  const [webLastResponse, setWebLastResponse] = useState('200 OK · LED ON');
  const [webLogs, setWebLogs] = useState<string[]>([
    '[HTTP] WebServer listening on http://192.168.1.42:80',
    '[HTTP] GET /on -> 200 OK (12ms) -> GPIO2 HIGH',
  ]);

  // 11. servo
  const [servoAngle, setServoAngle] = useState(90);
  const [servoSweep, setServoSweep] = useState(false);
  const [servoPowerVin, setServoPowerVin] = useState(true);

  // 12. mqtt
  const [mqttConnected, setMqttConnected] = useState(true);
  const [mqttTopic, setMqttTopic] = useState<'esp32/temp' | 'esp32/humidity' | 'esp32/status'>('esp32/temp');
  const [mqttTemp, setMqttTemp] = useState(28.5);
  const [mqttHum, setMqttHum] = useState(64);
  const [mqttNonBlocking, setMqttNonBlocking] = useState(true);
  const [mqttAutoPub, setMqttAutoPub] = useState(false);
  const [mqttTxPulse, setMqttTxPulse] = useState(false);
  const [mqttLogs, setMqttLogs] = useState<string[]>([
    '[MQTT] Connected to broker:1883 as ESP32_Lab_Node',
    '[PUB] esp32/temp -> {"t":28.5,"h":64}',
  ]);

  const wifiTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (wifiTimerRef.current !== null) {
        window.clearTimeout(wifiTimerRef.current);
      }
    };
  }, []);
  useEffect(() => {
    if (lesson.simulatorType !== 'blink' || !blinkRunning) return;
    const id = window.setInterval(() => {
      setBlinkLedOn((v) => !v);
      setBlinkCycles((c) => c + 1);
    }, blinkIntervalMs);
    return () => window.clearInterval(id);
  }, [lesson.simulatorType, blinkRunning, blinkIntervalMs]);

  // Floating noise loop for button simulator
  useEffect(() => {
    if (lesson.simulatorType !== 'button' || btnPullup || btnPressed) return;
    const id = window.setInterval(() => {
      setFloatingNoise((n) => (n === 0 ? 1 : 0));
    }, 320);
    return () => window.clearInterval(id);
  }, [lesson.simulatorType, btnPullup, btnPressed]);

  // PWM breathing fade loop
  useEffect(() => {
    if (lesson.simulatorType !== 'pwm' || !pwmFade) return;
    let dir = 1;
    const id = window.setInterval(() => {
      setPwmDuty((d) => {
        const next = d + dir * 10;
        if (next >= 255) {
          dir = -1;
          return 255;
        }
        if (next <= 0) {
          dir = 1;
          return 0;
        }
        return next;
      });
    }, 50);
    return () => window.clearInterval(id);
  }, [lesson.simulatorType, pwmFade]);

  // Servo auto-sweep loop
  useEffect(() => {
    if (lesson.simulatorType !== 'servo' || !servoSweep) return;
    let step = 0;
    const angles = [0, 90, 180, 90];
    const id = window.setInterval(() => {
      step = (step + 1) % angles.length;
      setServoAngle(angles[step]);
    }, 900);
    return () => window.clearInterval(id);
  }, [lesson.simulatorType, servoSweep]);

  // MQTT auto publish loop
  useEffect(() => {
    if (lesson.simulatorType !== 'mqtt' || !mqttAutoPub || !mqttConnected) return;
    const id = window.setInterval(() => {
      const payload =
        mqttTopic === 'esp32/temp'
          ? `{"t":${mqttTemp.toFixed(1)},"h":${mqttHum}}`
          : mqttTopic === 'esp32/humidity'
            ? `{"h":${mqttHum}}`
            : `{"node":"ESP32_Lab_Node","rssi":-54,"ok":true}`;
      setMqttTxPulse(true);
      window.setTimeout(() => setMqttTxPulse(false), 260);
      setMqttLogs((prev) => [`[PUB] ${mqttTopic} -> ${payload}`, ...prev].slice(0, 6));
    }, 2000);
    return () => window.clearInterval(id);
  }, [lesson.simulatorType, mqttAutoPub, mqttConnected, mqttTopic, mqttTemp, mqttHum]);

  // Shared Simulator Header
  const renderHeader = (subtitle: string, badge: string) => (
    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex-wrap">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse shrink-0" />
        <div className="min-w-0">
          <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
            {lesson.simulatorTitle}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {subtitle}
          </p>
        </div>
      </div>
      <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container shrink-0">
        {badge}
      </span>
    </div>
  );

  switch (lesson.simulatorType) {
    case 'blink': {
      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Điều khiển chân số OUTPUT 3.3V trên LED onboard', 'GPIO2 · 3.3V')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="bg-light-inverse-surface dark:bg-dark-surface-container text-light-inverse-on-surface dark:text-dark-on-surface rounded-lg p-4 flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="font-code text-code-sm opacity-75">ESP32-WROOM-32</span>
                <span className="font-code text-code-md tabular-nums">
                  GPIO2 = {blinkLedOn ? 'HIGH (3.3V)' : 'LOW (0.0V)'}
                </span>
                <span className="font-code text-code-sm opacity-80 tabular-nums">
                  Chu kỳ: {blinkIntervalMs} ms · Lần #{blinkCycles}
                </span>
              </div>
              <div
                className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-all duration-150 ${
                  blinkLedOn
                    ? 'bg-[#38BDF8] border-[#E0F2FE] text-[#082F49] shadow-[0_0_20px_rgba(56,189,248,0.85)]'
                    : 'bg-[#1E293B] border-[#475569] text-[#64748B]'
                }`}
              >
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  lightbulb
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBlinkRunning((r) => !r)}
                  className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {blinkRunning ? 'pause' : 'play_arrow'}
                  </span>
                  <span>{blinkRunning ? 'Tạm dừng' : 'Chạy nháy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBlinkRunning(false);
                    setBlinkLedOn((v) => !v);
                    setBlinkCycles((c) => c + 1);
                  }}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:border-light-primary"
                >
                  Đảo mức
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {([250, 500, 1000] as const).map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    aria-pressed={blinkIntervalMs === ms}
                    onClick={() => setBlinkIntervalMs(ms)}
                    className={`flex-1 min-h-[34px] rounded-sm border font-code text-code-sm tabular-nums ${
                      blinkIntervalMs === ms
                        ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                  >
                    {ms}ms
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#0B1218] text-[#BAE6FD] rounded-lg p-3 font-code text-code-sm flex flex-col gap-1">
            <div>[115200] Chip model: ESP32-D0WDQ6 (Dual-Core 240 MHz)</div>
            <div>
              [GPIO2] digitalWrite(2, {blinkLedOn ? 'HIGH' : 'LOW'}) · Điện áp logic: {blinkLedOn ? '3.30V' : '0.00V'}
            </div>
          </div>
        </article>
      );
    }

    case 'button': {
      const readLevel = btnPressed ? 0 : btnPullup ? 1 : floatingNoise;
      const ledActive = readLevel === 0;
      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Thử nhấn nút nối GND và bật/tắt trở kéo lên nội', 'INPUT_PULLUP')}

          <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Chế độ chân GPIO4
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {btnPullup
                  ? 'Bật trở kéo nội ~45kΩ lên 3.3V (chống trôi)'
                  : 'Tắt trở kéo (INPUT) — chân bị nhiễu trôi khi thả nút!'}
              </span>
            </div>
            <button
              type="button"
              aria-pressed={btnPullup}
              onClick={() => setBtnPullup((v) => !v)}
              className={`min-h-[36px] px-3 py-1.5 rounded-full border font-code text-code-sm ${
                btnPullup
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-warning-container text-on-warning-container border-warning'
              }`}
            >
              {btnPullup ? 'INPUT_PULLUP' : 'INPUT (Thả nổi)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col items-center justify-center gap-3">
              <button
                type="button"
                onPointerDown={() => setBtnPressed(true)}
                onPointerUp={() => setBtnPressed(false)}
                onPointerLeave={() => setBtnPressed(false)}
                onClick={() => setBtnPressed((p) => !p)}
                aria-pressed={btnPressed}
                className={`w-28 h-28 rounded-full border-4 flex flex-col items-center justify-center gap-1 transition-all duration-100 select-none ${
                  btnPressed
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary-container scale-95'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border-light-outline dark:border-dark-outline hover:border-light-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                  touch_app
                </span>
                <span className="font-label text-label-sm">
                  {btnPressed ? 'ĐANG NHẤN' : 'CHẠM / GIỮ'}
                </span>
              </button>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                GPIO4 ──[Nút]── GND
              </span>
            </div>

            <div className="bg-light-inverse-surface dark:bg-dark-surface-container text-light-inverse-on-surface dark:text-dark-on-surface rounded-lg p-3 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="font-code text-code-sm opacity-80">digitalRead(4)</span>
                <span
                  className={`font-code text-code-md px-2 py-0.5 rounded-sm ${
                    readLevel === 0
                      ? 'bg-[#DCFCE7] text-[#14532D]'
                      : btnPullup
                        ? 'bg-[#DCEEFF] text-[#003351]'
                        : 'bg-[#FEF3C7] text-[#78350F]'
                  }`}
                >
                  {readLevel === 0 ? 'LOW (0)' : 'HIGH (1)'}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-white/15 pt-2.5">
                <span className="font-code text-code-sm">LED GPIO2</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-4 h-4 rounded-full ${
                      ledActive
                        ? 'bg-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.9)]'
                        : 'bg-white/20'
                    }`}
                  />
                  <span className="font-code text-code-sm tabular-nums">
                    {ledActive ? 'SÁNG (LOW trigger)' : 'TẮT'}
                  </span>
                </div>
              </div>

              {!btnPullup && !btnPressed && (
                <p className="font-body text-body-sm text-[#FCD34D]">
                  Cảnh báo: Không có trở kéo nội nên giá trị nhảy 0/1 ngẫu nhiên!
                </p>
              )}
            </div>
          </div>
        </article>
      );
    }

    case 'pwm': {
      const dutyPct = Math.round((pwmDuty / 255) * 100);
      const avgVolt = ((pwmDuty / 255) * 3.3).toFixed(2);
      const ledOpacity = 0.14 + (pwmDuty / 255) * 0.86;
      const periodWidth = 80;
      const highWidth = Math.max(2, Math.round((pwmDuty / 255) * periodWidth));
      const buildWavePath = () => {
        let d = 'M 0 38';
        for (let i = 0; i < 3; i += 1) {
          const x0 = i * periodWidth;
          if (pwmDuty === 0) {
            d += ` L ${x0 + periodWidth} 38`;
          } else if (pwmDuty === 255) {
            d += ` L ${x0} 8 L ${x0 + periodWidth} 8`;
          } else {
            d += ` L ${x0} 8 L ${x0 + highWidth} 8 L ${x0 + highWidth} 38 L ${x0 + periodWidth} 38`;
          }
        }
        return d;
      };

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Điều chỉnh Duty Cycle 8-bit & xem dạng sóng PWM', `${pwmFreq} Hz · 8-bit`)}

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-full bg-light-primary dark:bg-dark-primary border border-light-outline-variant dark:border-dark-outline-variant shrink-0 flex items-center justify-center text-light-on-primary dark:text-dark-on-primary transition-all duration-150"
                style={{
                  opacity: ledOpacity,
                  boxShadow:
                    pwmDuty > 20
                      ? `0 0 ${Math.round((pwmDuty / 255) * 24)}px rgba(0, 99, 152, 0.7)`
                      : 'none',
                }}
              >
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  lightbulb
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-code text-code-md text-light-primary dark:text-dark-primary tabular-nums">
                  Duty: {pwmDuty} / 255 ({dutyPct}%)
                </span>
                <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  Áp trung bình ~ {avgVolt}V · ledcWrite(2, {pwmDuty})
                </span>
              </div>
            </div>

            <button
              type="button"
              aria-pressed={pwmFade}
              onClick={() => setPwmFade((f) => !f)}
              className={`min-h-[36px] px-3 py-1.5 rounded-full border font-label text-label-sm shrink-0 ${
                pwmFade
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              {pwmFade ? 'Đang thở' : 'Auto Fade'}
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={255}
            value={pwmDuty}
            onChange={(e) => {
              setPwmFade(false);
              setPwmDuty(Number(e.target.value));
            }}
            aria-label="Điều chỉnh giá trị Duty Cycle PWM"
            className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
          />

          <div className="flex items-center gap-2 flex-wrap">
            {([1000, 5000, 20000] as const).map((hz) => (
              <button
                key={hz}
                type="button"
                aria-pressed={pwmFreq === hz}
                onClick={() => setPwmFreq(hz)}
                className={`min-h-[32px] px-2.5 py-1 rounded-sm border font-code text-code-sm tabular-nums ${
                  pwmFreq === hz
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {hz} Hz
              </button>
            ))}
          </div>

          {/* Square-wave SVG Oscilloscope */}
          <div className="bg-[#0B1218] rounded-lg p-3 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[#94A3B8] font-code text-code-sm">
              <span>Dạng sóng PWM (GPIO2)</span>
              <span className="tabular-nums">T = {(1000 / pwmFreq).toFixed(2)} ms</span>
            </div>
            <svg viewBox="0 0 240 46" className="w-full h-12 text-[#38BDF8]" aria-hidden="true">
              <line x1="0" y1="8" x2="240" y2="8" stroke="#1E293B" strokeDasharray="3 3" />
              <line x1="0" y1="38" x2="240" y2="38" stroke="#1E293B" strokeDasharray="3 3" />
              <path d={buildWavePath()} fill="none" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </div>
        </article>
      );
    }

    case 'adc': {
      const volt = (adcRaw / 4095) * 3.3;
      const pct = Math.round((adcRaw / 4095) * 100);
      const hasAdc2Conflict = adcPin === 'GPIO4' && adcWifiOn;

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Xoay biến trở 12-bit & kiểm tra xung đột ADC2 với Wi-Fi', '12-bit · 0–4095')}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={adcPin === 'GPIO34'}
              onClick={() => setAdcPin('GPIO34')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border font-code text-code-sm ${
                adcPin === 'GPIO34'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              GPIO34 (ADC1_CH6)
            </button>
            <button
              type="button"
              aria-pressed={adcPin === 'GPIO4'}
              onClick={() => setAdcPin('GPIO4')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border font-code text-code-sm ${
                adcPin === 'GPIO4'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              GPIO4 (ADC2_CH0)
            </button>
            <button
              type="button"
              aria-pressed={adcWifiOn}
              onClick={() => setAdcWifiOn((w) => !w)}
              className={`min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-label text-label-sm ml-auto ${
                adcWifiOn
                  ? 'bg-warning-container text-on-warning-container border-warning'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {adcWifiOn ? 'wifi' : 'wifi_off'}
              </span>
              <span>Wi-Fi: {adcWifiOn ? 'BẬT' : 'TẮT'}</span>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                Raw: {hasAdc2Conflict ? 'ERR' : adcRaw} ({pct}%)
              </span>
              <span className="font-code text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                {hasAdc2Conflict ? '--- V' : `${volt.toFixed(2)} V`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={4095}
              value={adcRaw}
              onChange={(e) => setAdcRaw(Number(e.target.value))}
              aria-label="Giá trị biến trở Analog 12-bit"
              className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
            />
            <div className="h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  hasAdc2Conflict ? 'bg-light-error' : 'bg-light-primary dark:bg-dark-primary'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {hasAdc2Conflict ? (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error dark:border-dark-error">
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <p className="font-body text-body-sm">
                <strong>Xung đột phần cứng:</strong> ADC2 trên GPIO4 dùng chung khối RF nên không đọc được{' '}
                <code className="font-code">analogRead(4)</code> khi Wi-Fi đang bật. Hãy chuyển sang{' '}
                <strong>GPIO34 (ADC1)</strong>!
              </p>
            </div>
          ) : (
            <div className="bg-[#0B1218] text-[#86EFAC] rounded-lg p-3 font-code text-code-sm tabular-nums">
              [115200] analogRead({adcPin.replace('GPIO', '')}) =&gt; ADC: {adcRaw} | Volt: {volt.toFixed(2)}V
            </div>
          )}
        </article>
      );
    }

    case 'dht22': {
      const isError = !dhtPullupOk || dhtFastPoll;
      const heatIndex = (dhtTemp + 0.05 * (dhtHum - 50)).toFixed(1);

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Giả lập môi trường cảm biến DHT22 trên GPIO4', '1-Wire · 3.3V')}

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nhiệt độ
              </span>
              <span className="font-display text-headline-lg text-light-primary dark:text-dark-primary tabular-nums">
                {isError ? 'NaN °C' : `${dhtTemp.toFixed(1)} °C`}
              </span>
              <input
                type="range"
                min={0}
                max={50}
                step={0.5}
                value={dhtTemp}
                onChange={(e) => setDhtTemp(Number(e.target.value))}
                aria-label="Điều chỉnh nhiệt độ DHT22"
                className="w-full accent-light-primary dark:accent-dark-primary mt-1"
              />
            </div>

            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Độ ẩm
              </span>
              <span className="font-display text-headline-lg text-light-secondary dark:text-dark-secondary tabular-nums">
                {isError ? 'NaN %' : `${dhtHum.toFixed(1)} %`}
              </span>
              <input
                type="range"
                min={20}
                max={95}
                step={1}
                value={dhtHum}
                onChange={(e) => setDhtHum(Number(e.target.value))}
                aria-label="Điều chỉnh độ ẩm DHT22"
                className="w-full accent-light-secondary dark:accent-dark-secondary mt-1"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={dhtPullupOk}
              onClick={() => setDhtPullupOk((v) => !v)}
              className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm ${
                dhtPullupOk
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-light-error-container text-light-on-error-container border-light-error'
              }`}
            >
              Trở kéo 10kΩ: {dhtPullupOk ? 'ĐÃ GẮN' : 'THIẾU'}
            </button>
            <button
              type="button"
              aria-pressed={!dhtFastPoll}
              onClick={() => setDhtFastPoll((v) => !v)}
              className={`min-h-[34px] px-3 py-1 rounded-full border font-code text-code-sm ${
                !dhtFastPoll
                  ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary'
                  : 'bg-warning-container text-on-warning-container border-warning'
              }`}
            >
              delay({dhtFastPoll ? '500' : '2000'})
            </button>
          </div>

          <div
            className={`rounded-lg p-3 font-code text-code-sm ${
              isError ? 'bg-[#3B0D0C] text-[#FCA5A5]' : 'bg-[#0B1218] text-[#86EFAC]'
            }`}
          >
            {isError ? (
              <div>
                [ERROR] isnan(t) == true!{' '}
                {!dhtPullupOk
                  ? 'Thiếu trở kéo lên 10kΩ trên DATA (GPIO4).'
                  : 'Chu kỳ đọc < 2000ms làm cảm biến chưa kịp hồi đáp.'}
              </div>
            ) : (
              <div>
                [115200] Nhiet do: {dhtTemp.toFixed(1)} C | Do am: {dhtHum.toFixed(1)}% · Cảm nhận: {heatIndex} C
              </div>
            )}
          </div>
        </article>
      );
    }

    case 'i2c': {
      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Hiển thị OLED SSD1306 128×64 & quét bus I2C', `I2C · ${oledAddr}`)}

          {/* Simulated 128x64 OLED Display */}
          <div className="mx-auto w-full max-w-[300px] rounded-lg p-3 bg-[#1E293B] border-2 border-[#475569] flex flex-col gap-2">
            <div className="flex items-center justify-between text-[10px] font-code text-[#94A3B8]">
              <span>SSD1306 128x64</span>
              <span>SDA:21 · SCL:22 · {oledAddr}</span>
            </div>
            <div
              className={`rounded border px-3 py-4 font-code min-h-[104px] flex flex-col justify-center gap-1.5 transition-colors ${
                oledInverted
                  ? 'bg-[#38BDF8] text-[#041421] border-[#BAE6FD]'
                  : 'bg-[#041421] text-[#38BDF8] border-[#0C4A6E]'
              }`}
            >
              <div className="text-[11px] opacity-75">ADDR {oledAddr} · 400kHz</div>
              <div className="text-[14px] font-semibold truncate">{oledLine1 || ' '}</div>
              <div className="text-[12px] truncate">{oledLine2 || ' '}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={oledLine1}
              maxLength={22}
              onChange={(e) => setOledLine1(e.target.value)}
              aria-label="Dòng chữ 1 trên OLED"
              placeholder="Dòng 1 trên OLED..."
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface"
            />
            <input
              type="text"
              value={oledLine2}
              maxLength={22}
              onChange={(e) => setOledLine2(e.target.value)}
              aria-label="Dòng chữ 2 trên OLED"
              placeholder="Dòng 2 trên OLED..."
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['0x3C', '0x3D'] as const).map((addr) => (
              <button
                key={addr}
                type="button"
                aria-pressed={oledAddr === addr}
                onClick={() => setOledAddr(addr)}
                className={`min-h-[34px] px-3 py-1 rounded-sm border font-code text-code-sm ${
                  oledAddr === addr
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {addr}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={oledInverted}
              onClick={() => setOledInverted((v) => !v)}
              className="min-h-[34px] px-3 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Đảo màu OLED
            </button>
            <button
              type="button"
              onClick={() => setI2cScanned(true)}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm ml-auto"
            >
              Quét I2C Scanner
            </button>
          </div>

          {i2cScanned && (
            <div className="bg-[#0B1218] text-[#BAE6FD] rounded-lg p-3 font-code text-code-sm flex flex-col gap-0.5">
              <div>[I2C] Scanning 0x01..0x7F on SDA=GPIO21, SCL=GPIO22...</div>
              <div className="text-[#86EFAC]">
                [ACK] Found device at {oledAddr} (OLED SSD1306) &amp; 0x76 (BME280)
              </div>
            </div>
          )}
        </article>
      );
    }

    case 'spi': {
      const rxMap: Record<string, string> = {
        '0x9F': '0xEF (Winbond W25Q128)',
        '0x05': '0x00 (Ready / Not Busy)',
        '0x03': '0x4A (Data Byte)',
        '0xAA': '0x55 (Echo Pattern)',
      };
      const cmdNum = parseInt(spiCmd, 16);
      const bits = cmdNum.toString(2).padStart(8, '0').split('');

      const triggerSpiTransfer = () => {
        const line = `[VSPI ${spiClockMhz}MHz] CS=${spiCs} LOW -> SPI.transfer(${spiCmd}) -> MISO=${rxMap[spiCmd]}`;
        setSpiLogs((prev) => [line, ...prev].slice(0, 5));
      };

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Truyền song công 4 dây VSPI tốc độ cao', `VSPI · ${spiClockMhz} MHz`)}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { name: 'SCK', pin: 'GPIO18', val: `${spiClockMhz} MHz` },
              { name: 'MOSI', pin: 'GPIO23', val: spiCmd },
              { name: 'MISO', pin: 'GPIO19', val: rxMap[spiCmd].slice(0, 4) },
              { name: 'CS', pin: spiCs, val: 'Active LOW' },
            ].map((sig) => (
              <div
                key={sig.name}
                className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-2 flex flex-col gap-0.5"
              >
                <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
                  {sig.name} ({sig.pin})
                </span>
                <span className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {sig.val}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Khung 8-bit MOSI ({spiCmd})
            </span>
            <div className="grid grid-cols-8 gap-1">
              {bits.map((b, idx) => (
                <div
                  key={idx}
                  className={`py-1.5 rounded-sm text-center font-code text-code-sm border ${
                    b === '1'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  {b}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['0x9F', '0x05', '0x03', '0xAA'] as const).map((cmd) => (
              <button
                key={cmd}
                type="button"
                aria-pressed={spiCmd === cmd}
                onClick={() => setSpiCmd(cmd)}
                className={`min-h-[34px] px-2.5 py-1 rounded-sm border font-code text-code-sm ${
                  spiCmd === cmd
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {cmd}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSpiCs((c) => (c === 'GPIO5' ? 'GPIO15' : 'GPIO5'))}
              className="min-h-[34px] px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm"
            >
              CS: {spiCs}
            </button>
            <button
              type="button"
              onClick={() => setSpiClockMhz((m) => (m === 4 ? 20 : m === 20 ? 40 : 4))}
              className="min-h-[34px] px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm"
            >
              {spiClockMhz}MHz
            </button>
            <button
              type="button"
              onClick={triggerSpiTransfer}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm ml-auto"
            >
              Gửi SPI.transfer()
            </button>
          </div>

          <div className="bg-[#0B1218] text-[#BAE6FD] rounded-lg p-3 font-code text-code-sm flex flex-col gap-1">
            {spiLogs.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        </article>
      );
    }

    case 'uart': {
      const sendUartPacket = (msg: string) => {
        const clean = msg.trim();
        if (!clean) return;
        if (!uartCrossed) {
          setUartLogs((prev) =>
            [
              `[WARN] Nối nhầm TX-TX! Serial2.available() == 0 (không nhận được "${clean}")`,
              ...prev,
            ].slice(0, 5),
          );
          return;
        }
        setUartLogs((prev) =>
          [`[UART2 @ ${uartBaud}] RX2(GPIO16) <- "${clean}"`, ...prev].slice(0, 5),
        );
      };

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Cầu nối Serial2 (GPIO16 / GPIO17) sang UART0 Debug', `Serial2 · ${uartBaud}`)}

          <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3">
            <div className="font-code text-code-sm text-light-on-surface dark:text-dark-on-surface">
              {uartCrossed
                ? 'GPIO16 (RX2) ◀── TX ngoài · GPIO17 (TX2) ──▶ RX ngoài'
                : 'Lỗi đấu dây: TX2 nối TX ngoài, RX2 nối RX ngoài!'}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={uartCrossed}
                onClick={() => setUartCrossed((v) => !v)}
                className={`min-h-[32px] px-2.5 py-1 rounded-full border font-label text-label-sm ${
                  uartCrossed
                    ? 'bg-success-container text-on-success-container border-success'
                    : 'bg-light-error-container text-light-on-error-container border-light-error'
                }`}
              >
                {uartCrossed ? 'Đấu chéo đúng' : 'Nối sai TX-TX'}
              </button>
              <button
                type="button"
                onClick={() => setUartBaud((b) => (b === 9600 ? 115200 : 9600))}
                className="min-h-[32px] px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm"
              >
                {uartBaud} bps
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['$GPGGA,123519,1046.2,N*47', 'AT+OK', 'TEMP:28.5,HUM:64'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setUartInput(preset);
                  sendUartPacket(preset);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-code text-code-sm text-light-on-surface dark:text-dark-on-surface hover:border-light-primary"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={uartInput}
              onChange={(e) => setUartInput(e.target.value)}
              aria-label="Gói tin gửi qua Serial2"
              className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface"
            />
            <button
              type="button"
              onClick={() => sendUartPacket(uartInput)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm shrink-0"
            >
              Gửi Serial2
            </button>
          </div>

          <div className="bg-[#0B1218] text-[#86EFAC] rounded-lg p-3 font-code text-code-sm flex flex-col gap-1">
            {uartLogs.map((l, i) => (
              <div key={i} className={l.includes('[WARN]') ? 'text-[#FCA5A5]' : ''}>
                {l}
              </div>
            ))}
          </div>
        </article>
      );
    }

    case 'wifi': {
      const bars = wifiRssi >= -55 ? 4 : wifiRssi >= -67 ? 3 : wifiRssi >= -78 ? 2 : 1;
      const quality =
        wifiRssi >= -55 ? 'Rất mạnh' : wifiRssi >= -67 ? 'Ổn định' : wifiRssi >= -78 ? 'Trung bình' : 'Yếu';
      const brownout = !wifiPowerOk;
      const incompatible5g = wifiBand === '5GHz';
      const online = wifiConnected && !brownout && !incompatible5g;

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Kiểm tra băng tần 2.4 GHz, RSSI & Brownout Detector', 'WIFI_STA')}

          <div className="flex flex-wrap items-center gap-2">
            {(['2.4GHz', '5GHz'] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={wifiBand === b}
                onClick={() => setWifiBand(b)}
                className={`min-h-[34px] px-3 py-1 rounded-sm border font-code text-code-sm ${
                  wifiBand === b
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                Router {b}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={wifiPowerOk}
              onClick={() => setWifiPowerOk((p) => !p)}
              className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm ${
                wifiPowerOk
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-light-error-container text-light-on-error-container border-light-error'
              }`}
            >
              {wifiPowerOk ? 'Nguồn USB ≥ 500mA' : 'Cáp yếu < 350mA'}
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-code text-code-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                RSSI: {wifiRssi} dBm ({quality})
              </span>
              <div className="flex items-end gap-1 h-5" aria-label={`Cường độ sóng ${bars}/4 vạch`}>
                {[1, 2, 3, 4].map((b) => (
                  <span
                    key={b}
                    className={`w-1.5 rounded-t-sm ${
                      b <= bars && online
                        ? 'bg-success'
                        : 'bg-light-outline-variant dark:bg-dark-outline-variant'
                    }`}
                    style={{ height: `${b * 4 + 4}px` }}
                  />
                ))}
              </div>
            </div>
            <input
              type="range"
              min={-92}
              max={-35}
              value={wifiRssi}
              onChange={(e) => setWifiRssi(Number(e.target.value))}
              aria-label="Điều chỉnh cường độ tín hiệu Wi-Fi RSSI"
              className="w-full accent-light-primary dark:accent-dark-primary"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setWifiConnected(true)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              WiFi.begin()
            </button>
            <button
              type="button"
              onClick={() => {
                setWifiConnected(false);
                setWifiDropCount((c) => c + 1);
                if (wifiTimerRef.current !== null) {
                  window.clearTimeout(wifiTimerRef.current);
                }
                wifiTimerRef.current = window.setTimeout(() => {
                  setWifiConnected(true);
                  wifiTimerRef.current = null;
                }, 1200);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Giả lập rớt mạng (Auto Reconnect)
            </button>
          </div>

          <div
            className={`rounded-lg p-3 font-code text-code-sm flex flex-col gap-1 ${
              brownout || incompatible5g
                ? 'bg-[#3B0D0C] text-[#FCA5A5]'
                : 'bg-[#0B1218] text-[#86EFAC]'
            }`}
          >
            {brownout ? (
              <div>[RESET] Brownout detector was triggered! Nguồn sụt áp khi bật RF Wi-Fi.</div>
            ) : incompatible5g ? (
              <div>[WARN] ESP32-WROOM-32 chỉ hỗ trợ 2.4 GHz, không thấy SSID băng tần 5 GHz!</div>
            ) : !wifiConnected ? (
              <div className="text-[#FCD34D]">
                [WiFi] Mất kết nối (#{wifiDropCount}) -&gt; WiFi.setAutoReconnect(true) đang kết nối lại...
              </div>
            ) : (
              <div>
                [WiFi] WL_CONNECTED · IP: 192.168.1.42 · RSSI: {wifiRssi} dBm · AutoReconnect: ON
              </div>
            )}
          </div>
        </article>
      );
    }

    case 'webserver': {
      const sendHttp = (path: '/' | '/on' | '/off' | '/status') => {
        const nextLed = path === '/on' ? true : path === '/off' ? false : webLedOn;
        if (path === '/on') setWebLedOn(true);
        if (path === '/off') setWebLedOn(false);
        const latency = webBlockingDelay ? 2015 : 14;
        const body =
          path === '/on'
            ? 'LED ON'
            : path === '/off'
              ? 'LED OFF'
              : path === '/status'
                ? `{"gpio2":${nextLed ? 1 : 0},"ip":"192.168.1.42"}`
                : `ESP32 WebServer · LED đang ${nextLed ? 'BẬT' : 'TẮT'}`;
        setWebLastPath(path);
        setWebLastResponse(`200 OK (${latency}ms) · ${body}`);
        setWebLogs((prev) =>
          [`[HTTP] GET ${path} -> 200 OK (${latency}ms) · GPIO2 ${nextLed ? 'HIGH' : 'LOW'}`, ...prev].slice(0, 5),
        );
      };

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Điều khiển GPIO2 qua HTTP GET trong mạng LAN', 'HTTP · Port 80')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
            {/* Simulated Phone Browser */}
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-2.5">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface">
                <span className="material-symbols-outlined text-[14px] text-success" aria-hidden="true">
                  public
                </span>
                <span className="truncate">http://192.168.1.42{webLastPath}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => sendHttp('/on')}
                  className="min-h-[38px] rounded-sm bg-success text-on-success font-code text-code-sm hover:opacity-90"
                >
                  GET /on
                </button>
                <button
                  type="button"
                  onClick={() => sendHttp('/off')}
                  className="min-h-[38px] rounded-sm bg-light-inverse-surface text-light-inverse-on-surface font-code text-code-sm hover:opacity-90"
                >
                  GET /off
                </button>
                <button
                  type="button"
                  onClick={() => sendHttp('/status')}
                  className="min-h-[36px] rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-code text-code-sm"
                >
                  GET /status
                </button>
                <button
                  type="button"
                  onClick={() => sendHttp('/')}
                  className="min-h-[36px] rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-code text-code-sm"
                >
                  GET /
                </button>
              </div>
              <div className="font-code text-code-sm text-light-primary dark:text-dark-primary bg-light-secondary-container/60 dark:bg-dark-secondary-container/40 p-2 rounded-sm">
                {webLastResponse}
              </div>
            </div>

            {/* Hardware LED + Loop check */}
            <div className="bg-light-inverse-surface dark:bg-dark-surface-container text-light-inverse-on-surface dark:text-dark-on-surface rounded-lg p-3 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="font-code text-code-sm">Trạng thái GPIO2</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-5 h-5 rounded-full ${
                      webLedOn
                        ? 'bg-[#38BDF8] shadow-[0_0_16px_rgba(56,189,248,0.9)]'
                        : 'bg-white/20'
                    }`}
                  />
                  <span className="font-code text-code-md">{webLedOn ? 'HIGH (ON)' : 'LOW (OFF)'}</span>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={webBlockingDelay}
                onClick={() => setWebBlockingDelay((v) => !v)}
                className={`min-h-[36px] px-3 py-1.5 rounded-sm border font-code text-code-sm text-left ${
                  webBlockingDelay
                    ? 'bg-[#FEF3C7] text-[#78350F] border-[#B45309]'
                    : 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]'
                }`}
              >
                {webBlockingDelay
                  ? 'Đang có delay(2000) -> WebServer bị lag > 2s!'
                  : 'server.handleClient() mượt (< 20ms)'}
              </button>
            </div>
          </div>

          <div className="bg-[#0B1218] text-[#BAE6FD] rounded-lg p-3 font-code text-code-sm flex flex-col gap-1">
            {webLogs.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        </article>
      );
    }

    case 'servo': {
      // Matches lesson-11 code: 0 deg = 1638 (0.50ms), 90 deg = 4915 (1.50ms), 180 deg = 8192 (2.50ms)
      const pulseMs = 0.5 + (servoAngle / 180) * 2.0;
      const duty16 = Math.round(1638 + (servoAngle / 180) * (8192 - 1638));

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Điều khiển góc xoay Servo SG90 (50 Hz · 16-bit)', 'GPIO18 · 50 Hz')}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            {/* Rotating SVG Servo Horn */}
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col items-center">
              <svg viewBox="0 0 200 135" className="w-full max-w-[220px] h-auto" aria-hidden="true">
                {/* Protractor arc */}
                <path
                  d="M 30 95 A 70 70 0 0 1 170 95"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.25"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <text x="20" y="98" fontSize="10" fontFamily="Fira Code, monospace" fill="currentColor">0°</text>
                <text x="92" y="18" fontSize="10" fontFamily="Fira Code, monospace" fill="currentColor">90°</text>
                <text x="172" y="98" fontSize="10" fontFamily="Fira Code, monospace" fill="currentColor">180°</text>

                {/* Servo body */}
                <rect x="64" y="88" width="72" height="36" rx="5" fill="#006398" />
                <rect x="52" y="96" width="12" height="12" rx="2" fill="#004B71" />
                <rect x="136" y="96" width="12" height="12" rx="2" fill="#004B71" />
                <text x="100" y="111" textAnchor="middle" fontSize="10" fontFamily="Fira Code, monospace" fill="#FFFFFF">
                  SG90
                </text>

                {/* Rotating horn pivoted at (100, 95) */}
                <g transform={`rotate(${servoAngle - 90} 100 95)`}>
                  <path
                    d="M 93 95 L 96 34 A 4 4 0 0 1 104 34 L 107 95 Z"
                    fill="#F8FAFC"
                    stroke="#004B71"
                    strokeWidth="2"
                  />
                  <circle cx="100" cy="40" r="2.2" fill="#004B71" />
                </g>
                <circle cx="100" cy="95" r="9" fill="#E2E8F0" stroke="#004B71" strokeWidth="2.5" />
                <circle cx="100" cy="95" r="3" fill="#004B71" />
              </svg>
            </div>

            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-2">
                  <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Góc quay
                  </div>
                  <div className="font-code text-code-md text-light-primary dark:text-dark-primary tabular-nums">
                    {servoAngle}°
                  </div>
                </div>
                <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-2">
                  <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Độ rộng xung
                  </div>
                  <div className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {pulseMs.toFixed(2)} ms
                  </div>
                </div>
                <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-2">
                  <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Duty 16-bit
                  </div>
                  <div className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {duty16}
                  </div>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={180}
                value={servoAngle}
                onChange={(e) => {
                  setServoSweep(false);
                  setServoAngle(Number(e.target.value));
                }}
                aria-label="Điều chỉnh góc quay Servo SG90"
                className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
              />

              <div className="flex flex-wrap gap-1.5">
                {[0, 45, 90, 135, 180].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    aria-pressed={servoAngle === deg}
                    onClick={() => {
                      setServoSweep(false);
                      setServoAngle(deg);
                    }}
                    className={`min-h-[32px] px-2.5 py-1 rounded-sm border font-code text-code-sm tabular-nums ${
                      servoAngle === deg
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={servoSweep}
                  onClick={() => setServoSweep((s) => !s)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-full border font-label text-label-sm ml-auto ${
                    servoSweep
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  {servoSweep ? 'Đang quét' : 'Auto Sweep'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              aria-pressed={servoPowerVin}
              onClick={() => setServoPowerVin((v) => !v)}
              className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm ${
                servoPowerVin
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-light-error-container text-light-on-error-container border-light-error'
              }`}
            >
              Nguồn đỏ Servo: {servoPowerVin ? 'VIN (5V) — Chuẩn' : '3V3 — Cảnh báo sụt áp!'}
            </button>
            <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              ledcWrite(18, {duty16});
            </span>
          </div>
        </article>
      );
    }

    case 'mqtt': {
      const payloadJson =
        mqttTopic === 'esp32/temp'
          ? `{"device":"ESP32_Lab_Node","t":${mqttTemp.toFixed(1)},"h":${mqttHum}}`
          : mqttTopic === 'esp32/humidity'
            ? `{"device":"ESP32_Lab_Node","h":${mqttHum}}`
            : `{"device":"ESP32_Lab_Node","online":true,"rssi":-54}`;

      const publishOnce = () => {
        if (!mqttConnected) {
          setMqttLogs((prev) => ['[ERR] Chưa kết nối MQTT Broker (:1883)!', ...prev].slice(0, 6));
          return;
        }
        setMqttTxPulse(true);
        window.setTimeout(() => setMqttTxPulse(false), 260);
        setMqttLogs((prev) => [`[PUB] ${mqttTopic} -> ${payloadJson}`, ...prev].slice(0, 6));
      };

      return (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
          {renderHeader('Publish JSON Telemetry tới MQTT Broker (Port 1883)', 'MQTT 3.1.1')}

          <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3">
            <div className="flex items-center gap-2 font-code text-code-sm">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  mqttConnected ? 'bg-success' : 'bg-light-error'
                }`}
              />
              <span>ESP32_Lab_Node ──▶ Broker :1883</span>
              <span
                className={`px-1.5 py-0.5 rounded-sm text-[10px] transition-colors ${
                  mqttTxPulse
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant'
                }`}
              >
                GPIO2 TX
              </span>
            </div>

            <button
              type="button"
              aria-pressed={mqttConnected}
              onClick={() => setMqttConnected((c) => !c)}
              className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm ${
                mqttConnected
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-light-error-container text-light-on-error-container border-light-error'
              }`}
            >
              {mqttConnected ? 'Đang kết nối' : 'Đã ngắt kết nối'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Nhiệt độ: {mqttTemp.toFixed(1)} °C
              </span>
              <input
                type="range"
                min={15}
                max={45}
                step={0.5}
                value={mqttTemp}
                onChange={(e) => setMqttTemp(Number(e.target.value))}
                className="accent-light-primary dark:accent-dark-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Độ ẩm: {mqttHum}%
              </span>
              <input
                type="range"
                min={25}
                max={95}
                step={1}
                value={mqttHum}
                onChange={(e) => setMqttHum(Number(e.target.value))}
                className="accent-light-secondary dark:accent-dark-secondary"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['esp32/temp', 'esp32/humidity', 'esp32/status'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={mqttTopic === t}
                onClick={() => setMqttTopic(t)}
                className={`min-h-[32px] px-2.5 py-1 rounded-sm border font-code text-code-sm ${
                  mqttTopic === t
                    ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={mqttNonBlocking}
              onClick={() => setMqttNonBlocking((v) => !v)}
              className={`min-h-[32px] px-2.5 py-1 rounded-sm border font-code text-code-sm ${
                mqttNonBlocking
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-warning-container text-on-warning-container border-warning'
              }`}
            >
              {mqttNonBlocking ? 'millis() OK' : 'delay(5000) Chặn loop!'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={publishOnce}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              Publish JSON ngay
            </button>
            <button
              type="button"
              aria-pressed={mqttAutoPub}
              onClick={() => setMqttAutoPub((a) => !a)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg border font-label text-label-sm ${
                mqttAutoPub
                  ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              {mqttAutoPub ? 'Tự động gửi (Đang bật)' : 'Tự động gửi mỗi 2s'}
            </button>
          </div>

          <div className="bg-[#0B1218] text-[#86EFAC] rounded-lg p-3 font-code text-code-sm flex flex-col gap-1">
            {mqttLogs.map((l, i) => (
              <div key={i} className={l.includes('[ERR]') ? 'text-[#FCA5A5]' : ''}>
                {l}
              </div>
            ))}
          </div>
        </article>
      );
    }
  }
}

export function LessonDetailView({
  lessonId,
  isCompleted,
  isBookmarked,
  checkedWires,
  isCheckpointPassed,
  onBack,
  onSelectLesson,
  onToggleComplete,
  onToggleBookmark,
  onToggleWire,
  onPassCheckpoint,
}: LessonDetailViewProps) {
  const [activeTab, setActiveTab] = useState<LessonTab>('theory');
  const [copied, setCopied] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const lessonIndex = Math.max(
    0,
    LESSONS.findIndex((l) => l.id === lessonId),
  );
  const lesson = LESSONS[lessonIndex] || LESSONS[0];
  const prevLesson = lessonIndex > 0 ? LESSONS[lessonIndex - 1] : null;
  const nextLesson = lessonIndex < LESSONS.length - 1 ? LESSONS[lessonIndex + 1] : null;

  const safeCheckedWires = Array.isArray(checkedWires) ? checkedWires : [];
  const checkedWireCount = lesson.wiringRows.filter((row) =>
    safeCheckedWires.includes(row.pin),
  ).length;
  const totalWires = lesson.wiringRows.length;
  const allWiresChecked = totalWires > 0 && checkedWireCount === totalWires;

  useEffect(() => {
    setActiveTab('theory');
    setSelectedOption(null);
    setCopied(false);
  }, [lesson.id]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(lesson.code);
    } catch {
      // Clipboard fallback ignored cleanly in restricted iframes
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadIno = () => {
    const filename = getInoFilename(lesson.codeFile, lesson.id);
    const blob = new Blob([lesson.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % TABS.length;
    if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + TABS.length) % TABS.length;
    if (e.key === 'Home') nextIdx = 0;
    if (e.key === 'End') nextIdx = TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setActiveTab(TABS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const handlePickCheckpointOption = (idx: number) => {
    setSelectedOption(idx);
    if (idx === lesson.checkpoint.correctIndex && !isCheckpointPassed) {
      onPassCheckpoint(lesson.id);
    }
  };

  const showCheckpointSuccess =
    isCheckpointPassed || selectedOption === lesson.checkpoint.correctIndex;
  const showCheckpointError =
    !showCheckpointSuccess &&
    selectedOption !== null &&
    selectedOption !== lesson.checkpoint.correctIndex;

  const codeLines = lesson.code.split('\n');

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl lg:mx-auto w-full">
      {/* Lesson Top Context Bar */}
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại lộ trình"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="flex flex-col min-w-0">
            <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              BÀI {lesson.lessonNumber} · CHƯƠNG {lesson.chapterNumber} ({lessonIndex + 1}/{LESSONS.length})
            </span>
            <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
              {lesson.shortTitle}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(lesson.id)}
          aria-label={isBookmarked ? 'Bỏ lưu bài học' : 'Lưu bài học'}
          aria-pressed={isBookmarked}
          className={`inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            isBookmarked
              ? 'text-light-primary dark:text-dark-primary border-light-primary dark:border-dark-primary'
              : 'text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
          }`}
        >
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ fontVariationSettings: isBookmarked ? "'FILL' 1" : "'FILL' 0" }}
            aria-hidden="true"
          >
            bookmark
          </span>
        </button>
      </div>

      {/* Lesson Title & Specs */}
      <section className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
          {lesson.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {lesson.specs.map((spec, idx) =>
            idx === 0 ? (
              <span
                key={spec}
                className="font-code text-code-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
              >
                {spec}
              </span>
            ) : idx === 1 ? (
              <span
                key={spec}
                className="font-code text-code-sm px-2 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant tabular-nums"
              >
                {spec}
              </span>
            ) : (
              <span
                key={spec}
                className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
              >
                {spec}
              </span>
            ),
          )}
          {isCheckpointPassed && (
            <span className="inline-flex items-center gap-1 font-label text-label-sm px-2 py-1 rounded-sm bg-success-container text-on-success-container">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                verified
              </span>
              <span>Đã qua Checkpoint</span>
            </span>
          )}
        </div>
      </section>

      {/* 4-Tab Bar */}
      <div className="flex flex-col gap-3">
        <div
          role="tablist"
          aria-label="Phần bài học"
          className="grid grid-cols-4 bg-light-surface-container-low dark:bg-dark-surface-container-low p-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant gap-1"
        >
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`min-h-[42px] py-1.5 px-1.5 sm:px-3 rounded-sm flex items-center justify-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                  selected
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px] hidden sm:inline-block" aria-hidden="true">
                  {tab.icon}
                </span>
                <span className="font-label text-label-sm whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Theory + Checkpoint Mini-Quiz */}
        {activeTab === 'theory' && (
          <section
            id="panel-theory"
            role="tabpanel"
            aria-labelledby="tab-theory"
            tabIndex={0}
            className="flex flex-col gap-3 focus:outline-none"
          >
            <div className="bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex items-center gap-3">
              <ResilientImage
                src={ASSETS.mascot2d}
                alt="Mèo Kỹ Sư gợi ý"
                className="w-11 h-11 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
              />
              <p className="font-body text-body-sm text-pretty">
                <strong>Mèo Kỹ Sư:</strong> {lesson.catTip}
              </p>
            </div>

            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {lesson.theoryHeading}
              </h2>
              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
                {lesson.theoryBody}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {lesson.statBoxes.map((box) => (
                  <div
                    key={box.label}
                    className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-2 flex flex-col gap-1"
                  >
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {box.label}
                    </span>
                    <span className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {box.value}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            {/* Quick CTA to Simulator Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('sim')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                  tune
                </span>
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Mở {lesson.simulatorTitle}
                </span>
              </span>
              <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                arrow_forward
              </span>
            </button>

            {/* Checkpoint Mini-Quiz */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-primary dark:text-dark-primary">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    fact_check
                  </span>
                  <span>CHECKPOINT KIỂM TRA NHANH</span>
                </span>
                <span
                  className={`font-label text-label-sm px-2 py-0.5 rounded-sm ${
                    showCheckpointSuccess
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {showCheckpointSuccess ? 'Đã vượt qua' : 'Chưa hoàn thành'}
                </span>
              </div>

              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface text-pretty">
                {lesson.checkpoint.question}
              </h3>

              <div className="flex flex-col gap-2">
                {lesson.checkpoint.options.map((opt, idx) => {
                  const isCorrectOpt = idx === lesson.checkpoint.correctIndex;
                  const isPicked = selectedOption === idx;
                  const highlightedSuccess =
                    showCheckpointSuccess && isCorrectOpt;
                  const highlightedWrong = isPicked && !isCorrectOpt;

                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePickCheckpointOption(idx)}
                      className={`w-full min-h-[44px] px-3 py-2.5 rounded-lg border text-left flex items-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                        highlightedSuccess
                          ? 'bg-success-container/70 border-success text-on-success-container'
                          : highlightedWrong
                            ? 'bg-light-error-container/60 dark:bg-dark-error-container/40 border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
                      }`}
                    >
                      <span className="font-code text-code-sm w-6 h-6 rounded-full border border-current/30 flex items-center justify-center shrink-0">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="font-body text-body-sm text-pretty flex-1">{opt}</span>
                      {highlightedSuccess && (
                        <span className="material-symbols-outlined text-[18px] text-success shrink-0" aria-hidden="true">
                          check_circle
                        </span>
                      )}
                      {highlightedWrong && (
                        <span className="material-symbols-outlined text-[18px] text-light-error dark:text-dark-error shrink-0" aria-hidden="true">
                          cancel
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {showCheckpointError && (
                <div className="p-3 rounded-sm bg-warning-container text-on-warning-container border border-warning font-body text-body-sm">
                  Chưa chính xác rồi! Bạn hãy đọc lại phần Nguyên lý phía trên rồi chọn lại nhé.
                </div>
              )}

              {showCheckpointSuccess && (
                <div className="p-3 rounded-sm bg-success-container text-on-success-container border border-success flex items-start gap-2">
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                    verified
                  </span>
                  <p className="font-body text-body-sm text-pretty">
                    <strong>Chính xác!</strong> {lesson.checkpoint.explanation}
                  </p>
                </div>
              )}
            </article>
          </section>
        )}

        {/* Tab 2: Interactive Simulator */}
        {activeTab === 'sim' && (
          <section
            id="panel-sim"
            role="tabpanel"
            aria-labelledby="tab-sim"
            tabIndex={0}
            className="flex flex-col gap-3 focus:outline-none"
          >
            <LessonSimulator key={lesson.id} lesson={lesson} />
          </section>
        )}

        {/* Tab 3: Sample Code + Copy + Download .ino */}
        {activeTab === 'code' && (
          <section
            id="panel-code"
            role="tabpanel"
            aria-labelledby="tab-code"
            tabIndex={0}
            className="flex flex-col gap-3 focus:outline-none"
          >
            <article className="bg-[#0F172A] text-[#E2E8F0] border border-light-outline dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-code text-code-sm text-[#94A3B8]">
                  {lesson.codeFile}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadIno}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#1E293B] text-[#E2E8F0] border border-[#334155] hover:border-[#60A5FA] transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      download
                    </span>
                    <span className="font-label text-label-sm whitespace-nowrap">
                      Tải file .ino
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {copied ? 'check' : 'content_copy'}
                    </span>
                    <span className="font-label text-label-sm whitespace-nowrap">
                      {copied ? 'Đã sao chép' : 'Sao chép code'}
                    </span>
                  </button>
                </div>
              </div>

              <pre className="font-code text-code-md overflow-x-auto leading-relaxed">
                <code>
                  {codeLines.map((line, i) => (
                    <div key={i} className="flex gap-3">
                      <span className="select-none text-[#475569] w-6 text-right shrink-0 tabular-nums">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre">{renderHighlightedLine(line)}</span>
                    </div>
                  ))}
                </code>
              </pre>
            </article>
          </section>
        )}

        {/* Tab 4: Interactive Wiring Checklist */}
        {activeTab === 'circuit' && (
          <section
            id="panel-circuit"
            role="tabpanel"
            aria-labelledby="tab-circuit"
            tabIndex={0}
            className="flex flex-col gap-3 focus:outline-none"
          >
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Checklist đấu dây thực tế
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Chạm vào từng dây sau khi cắm chắc chắn trên breadboard
                  </p>
                </div>
                <span
                  className={`font-code text-code-sm px-2.5 py-1 rounded-full tabular-nums ${
                    allWiresChecked
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  }`}
                >
                  {checkedWireCount}/{totalWires} dây đã nối
                </span>
              </div>

              {/* Checklist progress bar */}
              <div className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    allWiresChecked ? 'bg-success' : 'bg-light-primary dark:bg-dark-primary'
                  }`}
                  style={{
                    width: `${totalWires > 0 ? Math.round((checkedWireCount / totalWires) * 100) : 0}%`,
                  }}
                />
              </div>

              <ul className="flex flex-col gap-2">
                {lesson.wiringRows.map((row) => {
                  const isChecked = safeCheckedWires.includes(row.pin);
                  return (
                    <li key={row.pin}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        onClick={() => onToggleWire(lesson.id, row.pin)}
                        className={`w-full min-h-[48px] px-3 py-2.5 rounded-lg border text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                          isChecked
                            ? 'bg-success-container/35 border-success text-light-on-surface dark:text-dark-on-surface'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`material-symbols-outlined text-[20px] shrink-0 ${
                              isChecked
                                ? 'text-success'
                                : 'text-light-outline dark:text-dark-outline'
                            }`}
                            style={{ fontVariationSettings: isChecked ? "'FILL' 1" : "'FILL' 0" }}
                            aria-hidden="true"
                          >
                            {isChecked ? 'check_box' : 'check_box_outline_blank'}
                          </span>
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                            style={{ backgroundColor: row.wireColor || '#0284C7' }}
                            aria-hidden="true"
                          />
                          <span
                            className={`font-code text-code-md shrink-0 ${
                              row.isPrimary
                                ? 'text-light-primary dark:text-dark-primary font-semibold'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {row.pin}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-right text-pretty">
                          {row.target}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {allWiresChecked && (
                <div className="flex items-center gap-2 p-3 rounded-sm bg-success-container text-on-success-container border border-success">
                  <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                    verified
                  </span>
                  <span className="font-body text-body-sm">
                    Mèo Kỹ Sư: Đủ {totalWires} dây nối và Mass chung rồi! Bạn có thể cắm cáp USB kiểm thử an toàn.
                  </span>
                </div>
              )}

              <div className="flex items-start gap-2 bg-warning-container/60 text-on-warning-container p-3 rounded-sm border border-warning/50">
                <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                  info
                </span>
                <p className="font-body text-body-sm text-pretty">{lesson.wiringNote}</p>
              </div>
            </article>
          </section>
        )}
      </div>

      {/* Primary Completion CTA */}
      <button
        type="button"
        onClick={() => onToggleComplete(lesson.id)}
        className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
          isCompleted
            ? 'bg-success border-success text-on-success'
            : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary hover:bg-light-primary-container'
        }`}
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          check_circle
        </span>
        <span className="font-label text-label-lg whitespace-nowrap">
          {isCompleted
            ? `Đã hoàn thành bài ${lesson.lessonNumber}`
            : `Hoàn thành bài ${lesson.lessonNumber}`}
        </span>
      </button>

      {/* Bottom Prev / Next Lesson Navigation */}
      <nav aria-label="Chuyển bài học" className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          disabled={!prevLesson}
          onClick={() => prevLesson && onSelectLesson(prevLesson.id)}
          className={`min-h-[48px] px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            prevLesson
              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
              : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant/50 dark:border-dark-outline-variant/50 text-light-on-surface-variant/45 dark:text-dark-on-surface-variant/45 cursor-not-allowed'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            arrow_back
          </span>
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-sm">Bài trước</span>
            <span className="font-body text-body-sm opacity-80 truncate">
              {prevLesson ? prevLesson.shortTitle : 'Đầu lộ trình'}
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={!nextLesson}
          onClick={() => nextLesson && onSelectLesson(nextLesson.id)}
          className={`min-h-[48px] px-3 py-2 rounded-lg border text-right flex items-center justify-end gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            nextLesson
              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
              : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant/50 dark:border-dark-outline-variant/50 text-light-on-surface-variant/45 dark:text-dark-on-surface-variant/45 cursor-not-allowed'
          }`}
        >
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-sm">Bài tiếp theo</span>
            <span className="font-body text-body-sm opacity-80 truncate">
              {nextLesson ? nextLesson.shortTitle : 'Cuối lộ trình'}
            </span>
          </div>
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </nav>
    </div>
  );
}
