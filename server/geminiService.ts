import crypto from 'node:crypto';
import process from 'node:process';
import { GoogleGenAI, Type, type Content } from '@google/genai';
import type { AppRoute, ChatMessage, QuizQuestion, QuizTopic } from '../src/types/app.ts';

export type AiMode = 'gemini' | 'offline';
export type AiStatusMode = 'gemini' | 'local-ai';

export interface AiStatus {
  aiConfigured: boolean;
  aiMode: AiStatusMode;
  aiModel: string;
}

export interface CatReplyParams {
  query: string;
  route?: AppRoute | string;
  lessonTitle?: string;
  selectedPin?: string;
  history?: Array<Pick<ChatMessage, 'text' | 'isUser'>>;
  apiKey?: string;
  model?: string;
}

export interface GenerateQuizParams {
  topic?: string;
  count?: number;
  apiKey?: string;
  model?: string;
}

export interface ExplainCodeParams {
  code: string;
  question?: string;
  apiKey?: string;
  model?: string;
}

interface PinKnowledgeEntry {
  pinNumber: number;
  name: string;
  aliases: string[];
  side: 'trái' | 'phải';
  role: string;
  volt: string;
  safety: 'an toàn' | 'lưu ý' | 'tuyệt đối tránh' | 'nguồn';
  summary: string;
  warning: string;
  code: string;
}

const VALID_QUIZ_TOPICS: QuizTopic[] = [
  'GPIO & Điện áp',
  'ADC & DAC',
  'PWM & Servo',
  'I2C / SPI / UART',
  'Wi-Fi & MQTT',
  'Strapping & Flash',
];

const DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 12_000;
const MIN_API_KEY_LENGTH = 16;

const PLACEHOLDER_API_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'GEMINI_API_KEY',
  'YOUR_API_KEY',
  'MY_API_KEY',
  'API_KEY_HERE',
  'INSERT_API_KEY',
  'REPLACE_ME',
  'CHANGE_ME',
  'PLACEHOLDER',
  'DUMMY_KEY',
  'TEST_KEY',
  'NONE',
  'NULL',
  'UNDEFINED',
]);

export function sanitizeApiKey(raw?: string): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const trimmed = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (trimmed.length < MIN_API_KEY_LENGTH) {
    return '';
  }
  if (/\s/.test(trimmed)) {
    return '';
  }
  if (/^<.*>$/.test(trimmed) || (trimmed.includes('<') && trimmed.includes('>'))) {
    return '';
  }
  const upper = trimmed.toUpperCase();
  if (
    PLACEHOLDER_API_KEYS.has(upper) ||
    upper.startsWith('MY_GEMINI') ||
    upper.startsWith('YOUR_GEMINI') ||
    upper.startsWith('YOUR_API') ||
    upper.includes('PLACEHOLDER') ||
    upper.includes('REPLACE_WITH')
  ) {
    return '';
  }
  return trimmed;
}

function resolveApiKey(overrideKey?: string): string {
  const override = sanitizeApiKey(overrideKey);
  if (override) {
    return override;
  }
  return sanitizeApiKey(process.env.GEMINI_API_KEY);
}

export function getConfiguredGeminiBaseUrl(): string | undefined {
  const raw = (process.env.GEMINI_BASE_URL || process.env.GEMINI_API_URL || '').trim();
  if (!raw) {
    return undefined;
  }
  const cleaned = raw.replace(/^["']|["']$/g, '').trim();
  if (
    !cleaned ||
    /^<.*>$/.test(cleaned) ||
    !/^https?:\/\//i.test(cleaned) ||
    /\s/.test(cleaned)
  ) {
    return undefined;
  }
  return cleaned.replace(/\/+$/, '');
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  const configuredUrl = getConfiguredGeminiBaseUrl();
  if (!configuredUrl) {
    return new GoogleGenAI({ apiKey });
  }
  const versionMatch = configuredUrl.match(/\/(v1beta|v1)$/i);
  if (versionMatch) {
    const baseUrl = configuredUrl.slice(0, -versionMatch[0].length);
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        baseUrl,
        apiVersion: versionMatch[1],
      },
    });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { baseUrl: configuredUrl },
  });
}

export function getConfiguredGeminiModel(overrideModel?: string): string {
  if (typeof overrideModel === 'string' && overrideModel.trim().length > 0) {
    return overrideModel.trim();
  }
  const envModel =
    typeof process.env.GEMINI_MODEL === 'string'
      ? process.env.GEMINI_MODEL.trim().replace(/^["']|["']$/g, '').trim()
      : '';
  return envModel || DEFAULT_MODEL;
}

export function isGeminiConfigured(overrideKey?: string): boolean {
  return resolveApiKey(overrideKey).length > 0;
}

export function getAiStatus(overrideKey?: string, overrideModel?: string): AiStatus {
  const aiConfigured = isGeminiConfigured(overrideKey);
  return {
    aiConfigured,
    aiMode: aiConfigured ? 'gemini' : 'local-ai',
    aiModel: getConfiguredGeminiModel(overrideModel),
  };
}

function normalizeQuizTopic(input?: string): QuizTopic {
  if (!input || typeof input !== 'string') {
    return 'GPIO & Điện áp';
  }
  const lower = input.toLowerCase();
  const exact = VALID_QUIZ_TOPICS.find((topic) => topic.toLowerCase() === lower.trim());
  if (exact) {
    return exact;
  }
  if (lower.includes('adc') || lower.includes('dac') || lower.includes('analog')) {
    return 'ADC & DAC';
  }
  if (lower.includes('pwm') || lower.includes('servo') || lower.includes('ledc')) {
    return 'PWM & Servo';
  }
  if (lower.includes('i2c') || lower.includes('spi') || lower.includes('uart')) {
    return 'I2C / SPI / UART';
  }
  if (lower.includes('wifi') || lower.includes('wi-fi') || lower.includes('mqtt') || lower.includes('iot')) {
    return 'Wi-Fi & MQTT';
  }
  if (lower.includes('strap') || lower.includes('flash') || lower.includes('boot')) {
    return 'Strapping & Flash';
  }
  return 'GPIO & Điện áp';
}

// Complete 38-pin ESP32-DevKitC V1 reference knowledge base for Mèo AI Nội bộ
const ESP32_38_PINS: PinKnowledgeEntry[] = [
  {
    pinNumber: 1,
    name: '3V3',
    aliases: ['3.3v', '3v3', 'vcc 3.3', 'nguồn 3.3v'],
    side: 'trái',
    role: 'Nguồn ra 3.3V ổn áp (AMS1117)',
    volt: '3.3V · Tối đa ~500mA',
    safety: 'nguồn',
    summary: 'Cấp nguồn 3.3V ổn định cho cảm biến (DHT22, OLED SSD1306, BME280).',
    warning: 'Không nối 5V vào chân 3V3 và không dùng 3V3 kéo tải nặng như Servo hay Relay 5V để tránh sụt áp Brownout.',
    code: '// Nối VCC cảm biến 3.3V vào chân 3V3',
  },
  {
    pinNumber: 2,
    name: 'EN',
    aliases: ['en', 'reset', 'rst', 'chip_pu'],
    side: 'trái',
    role: 'Chip Enable / Reset phần cứng',
    volt: '3.3V (Active HIGH)',
    safety: 'nguồn',
    summary: 'Cho phép ESP32 chạy (CHIP_PU). Kéo xuống GND sẽ reset phần cứng vi điều khiển.',
    warning: 'Không dùng làm GPIO thường. Nếu mạch ngoài giữ EN ở mức LOW, ESP32 sẽ không khởi động được.',
    code: '// Nút bấm EN nối xuống GND để Reset bo mạch',
  },
  {
    pinNumber: 3,
    name: 'GPIO36',
    aliases: ['gpio36', 'vp', 'sensor_vp', 'adc1_ch0'],
    side: 'trái',
    role: 'ADC1_CH0 · Input-Only',
    volt: '0–3.3V · Chỉ đọc',
    safety: 'an toàn',
    summary: 'Kênh ADC1 đầu tiên (SENSOR_VP), đọc cảm biến analog ít nhiễu và chạy ổn định ngay cả khi bật Wi-Fi.',
    warning: 'Input-Only: không xuất OUTPUT/PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int raw = analogRead(36); // ADC1_CH0 ổn định cùng Wi-Fi',
  },
  {
    pinNumber: 4,
    name: 'GPIO39',
    aliases: ['gpio39', 'vn', 'sensor_vn', 'adc1_ch3'],
    side: 'trái',
    role: 'ADC1_CH3 · Input-Only',
    volt: '0–3.3V · Chỉ đọc',
    safety: 'an toàn',
    summary: 'Kênh ADC1_CH3 (SENSOR_VN), chỉ đọc đầu vào, không xung đột với Wi-Fi.',
    warning: 'Input-Only: không xuất OUTPUT/PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int raw = analogRead(39); // ADC1_CH3 ổn định cùng Wi-Fi',
  },
  {
    pinNumber: 5,
    name: 'GPIO34',
    aliases: ['gpio34', 'adc1_ch6'],
    side: 'trái',
    role: 'ADC1_CH6 · Input-Only',
    volt: '0–3.3V · Chỉ đọc',
    safety: 'an toàn',
    summary: 'Chân chỉ đọc ngõ vào rất phổ biến cho biến trở, quang trở hoặc đo áp pin qua cầu chia áp khi bật Wi-Fi.',
    warning: 'Input-Only: không xuất OUTPUT/PWM và KHÔNG có trở kéo nội (nếu gắn nút bấm phải mắc trở ngoài 10kΩ).',
    code: 'int raw = analogRead(34); // Đọc biến trở trên ADC1_CH6',
  },
  {
    pinNumber: 6,
    name: 'GPIO35',
    aliases: ['gpio35', 'adc1_ch7'],
    side: 'trái',
    role: 'ADC1_CH7 · Input-Only',
    volt: '0–3.3V · Chỉ đọc',
    safety: 'an toàn',
    summary: 'Kênh ADC1_CH7 chỉ đọc ngõ vào, ổn định song song với Wi-Fi/MQTT.',
    warning: 'Input-Only: không xuất OUTPUT/PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int raw = analogRead(35); // Đọc cảm biến analog ADC1_CH7',
  },
  {
    pinNumber: 7,
    name: 'GPIO32',
    aliases: ['gpio32', 't9', 'touch9', 'adc1_ch4'],
    side: 'trái',
    role: 'ADC1_CH4 · Touch9 · PWM · GPIO đa năng',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân cực kỳ đa năng: vừa đọc ADC1 khi bật Wi-Fi, vừa có INPUT_PULLUP, OUTPUT, PWM LEDC và Touch9.',
    warning: 'An toàn lúc khởi động; luôn giữ điện áp tín hiệu ≤ 3.3V.',
    code: 'int raw = analogRead(32); // hoặc touchRead(32)',
  },
  {
    pinNumber: 8,
    name: 'GPIO33',
    aliases: ['gpio33', 't8', 'touch8', 'adc1_ch5'],
    side: 'trái',
    role: 'ADC1_CH5 · Touch8 · PWM · GPIO đa năng',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Thuộc bộ ADC1 ổn định cùng Wi-Fi, đồng thời hỗ trợ đầy đủ OUTPUT, INPUT_PULLUP, PWM và Touch8.',
    warning: 'An toàn lúc boot; giữ tín hiệu tối đa 3.3V.',
    code: 'int raw = analogRead(33); // hoặc ledcAttach(33, 5000, 8);',
  },
  {
    pinNumber: 9,
    name: 'GPIO25',
    aliases: ['gpio25', 'dac1', 'adc2_ch8'],
    side: 'trái',
    role: 'DAC1 8-bit · PWM · ADC2_CH8',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Tích hợp kênh DAC1 8-bit thực thụ xuất áp tương tự 0–3.3V (0–255), đồng thời hỗ trợ GPIO số và PWM.',
    warning: 'Thuộc ADC2_CH8 nên không dùng analogRead(25) khi đang bật Wi-Fi; dacWrite(25, val) và GPIO số vẫn chạy tốt.',
    code: 'dacWrite(25, 128); // Xuất điện áp analog ~1.65V',
  },
  {
    pinNumber: 10,
    name: 'GPIO26',
    aliases: ['gpio26', 'dac2', 'adc2_ch9'],
    side: 'trái',
    role: 'DAC2 8-bit · PWM · ADC2_CH9',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Kênh DAC2 8-bit thực thụ thứ hai trên ESP32, lý tưởng để tạo sóng sin/âm thanh analog hoặc I/O số.',
    warning: 'Thuộc ADC2_CH9 nên không gọi analogRead(26) khi bật Wi-Fi; hãy dùng ADC1 (GPIO32–39) để đọc analog.',
    code: 'dacWrite(26, 200); // Xuất điện áp DAC2 ~2.58V',
  },
  {
    pinNumber: 11,
    name: 'GPIO27',
    aliases: ['gpio27', 't7', 'touch7', 'adc2_ch7'],
    side: 'trái',
    role: 'GPIO sạch · Touch7 · PWM · ADC2_CH7',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân GPIO sạch, an toàn lúc khởi động, dùng tốt cho nút bấm INPUT_PULLUP, LED PWM và Touch7.',
    warning: 'Thuộc ADC2_CH7 nên tránh dùng analogRead(27) khi đang chạy Wi-Fi.',
    code: 'pinMode(27, INPUT_PULLUP); // Đọc nút bấm kéo nội',
  },
  {
    pinNumber: 12,
    name: 'GPIO14',
    aliases: ['gpio14', 't6', 'touch6', 'hspi_sck', 'adc2_ch6'],
    side: 'trái',
    role: 'HSPI_SCK · Touch6 · PWM · ADC2_CH6',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Hỗ trợ xung nhịp HSPI_SCK, nút bấm INPUT_PULLUP, PWM và cảm ứng điện dung Touch6.',
    warning: 'Có thể phát xung PWM ngắn lúc khởi động và thuộc ADC2_CH6 (tránh analogRead khi bật Wi-Fi).',
    code: 'pinMode(14, INPUT_PULLUP); // Nút bấm kéo nội',
  },
  {
    pinNumber: 13,
    name: 'GPIO12',
    aliases: ['gpio12', 'mtdi', 't5', 'touch5', 'hspi_miso', 'adc2_ch5'],
    side: 'trái',
    role: 'Strapping (MTDI) · HSPI_MISO · Touch5 · ADC2_CH5',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Strapping Pin quyết định điện áp bộ nhớ Flash nội lúc cấp nguồn (LOW = 3.3V chuẩn, HIGH = 1.8V).',
    warning: 'CỰC KỲ LƯU Ý BOOT: Nếu ngoại vi kéo GPIO12 lên HIGH lúc khởi động, ESP32 sẽ lỗi đọc Flash và không boot được! Đồng thời thuộc ADC2 xung đột Wi-Fi.',
    code: '// Tránh để cảm biến kéo GPIO12 lên HIGH lúc Reset/Cấp nguồn',
  },
  {
    pinNumber: 14,
    name: 'GND-14',
    aliases: ['gnd-14', 'gnd', 'ground', 'mass'],
    side: 'trái',
    role: 'Mass chung (0V)',
    volt: '0V',
    safety: 'nguồn',
    summary: 'Chân nối đất dãy trái (thông mạch với GND-20 và GND-26 trên bo DevKitC V1).',
    warning: 'Luôn nối chung GND giữa ESP32, cảm biến, màn hình và nguồn ngoài 5V (Servo/Relay).',
    code: '// Nối chung Mass (GND) cho toàn mạch',
  },
  {
    pinNumber: 15,
    name: 'GPIO13',
    aliases: ['gpio13', 't4', 'touch4', 'hspi_mosi', 'adc2_ch4'],
    side: 'trái',
    role: 'HSPI_MOSI · Touch4 · PWM · ADC2_CH4',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân GPIO ổn định cho xuất/nhập số, PWM LEDC, Touch4 và đường HSPI_MOSI.',
    warning: 'Thuộc ADC2_CH4 nên không đọc analogRead(13) khi bật Wi-Fi.',
    code: 'ledcAttach(13, 5000, 8); ledcWrite(13, 128);',
  },
  {
    pinNumber: 16,
    name: 'GPIO9',
    aliases: ['gpio9', 'sd2', 'd2'],
    side: 'trái',
    role: 'Flash nội (SD2 / D2)',
    volt: '3.3V · Cấm dùng GPIO',
    safety: 'tuyệt đối tránh',
    summary: 'Nối thẳng đường dữ liệu D2 của chip SPI Flash bên trong ESP32-WROOM-32.',
    warning: 'TUYỆT ĐỐI TRÁNH (Flash Pin GPIO6–11): Dùng GPIO9 sẽ làm treo hoặc crash chip ngay lập tức!',
    code: '// KHÔNG DÙNG GPIO9 (nối trực tiếp Flash nội SD2)',
  },
  {
    pinNumber: 17,
    name: 'GPIO10',
    aliases: ['gpio10', 'sd3', 'd3'],
    side: 'trái',
    role: 'Flash nội (SD3 / D3)',
    volt: '3.3V · Cấm dùng GPIO',
    safety: 'tuyệt đối tránh',
    summary: 'Nối thẳng đường dữ liệu D3 của bộ nhớ SPI Flash nội.',
    warning: 'TUYỆT ĐỐI TRÁNH (Flash Pin GPIO6–11): Không nối dây hay gọi pinMode() trên GPIO10.',
    code: '// KHÔNG DÙNG GPIO10 (nối trực tiếp Flash nội SD3)',
  },
  {
    pinNumber: 18,
    name: 'GPIO11',
    aliases: ['gpio11', 'cmd'],
    side: 'trái',
    role: 'Flash nội (CMD / CS)',
    volt: '3.3V · Cấm dùng GPIO',
    safety: 'tuyệt đối tránh',
    summary: 'Đường điều khiển lệnh CMD nối thẳng vào chip SPI Flash nội chứa firmware.',
    warning: 'TUYỆT ĐỐI TRÁNH (Flash Pin GPIO6–11): Tác động vào GPIO11 làm lỗi đọc Flash và reset liên tục.',
    code: '// KHÔNG DÙNG GPIO11 (nối trực tiếp Flash nội CMD)',
  },
  {
    pinNumber: 19,
    name: 'VIN',
    aliases: ['vin', '5v', 'vbus'],
    side: 'trái',
    role: 'Nguồn vào/ra 5V',
    volt: '5V · Từ cổng USB hoặc nguồn ngoài',
    safety: 'nguồn',
    summary: 'Cấp nguồn 5V cho Servo SG90/Relay khi cắm USB, hoặc cấp nguồn 5V ổn định từ ngoài vào bo mạch.',
    warning: 'Mức điện áp là 5V! Tuyệt đối KHÔNG nối trực tiếp VIN sang các chân GPIO 3.3V kẻo cháy chip.',
    code: '// Cấp dây đỏ Servo SG90 từ chân VIN (5V) và nối chung GND',
  },
  {
    pinNumber: 20,
    name: 'GND-20',
    aliases: ['gnd-20'],
    side: 'phải',
    role: 'Mass chung (0V)',
    volt: '0V',
    safety: 'nguồn',
    summary: 'Chân nối đất đầu trên dãy phải, thông mạch với GND-14 và GND-26.',
    warning: 'Luôn nối chung Mass (GND) với mọi cảm biến và nguồn ngoài.',
    code: '// Nối chung GND với ngoại vi',
  },
  {
    pinNumber: 21,
    name: 'GPIO23',
    aliases: ['gpio23', 'mosi', 'vspi_mosi'],
    side: 'phải',
    role: 'VSPI_MOSI · PWM · GPIO an toàn',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân truyền dữ liệu MOSI mặc định của bus VSPI tốc độ cao, cũng rất sạch cho LED/PWM.',
    warning: 'An toàn hoàn toàn khi boot, không vướng ADC2 hay Flash.',
    code: 'SPI.begin(18, 19, 23, 5); // MOSI = GPIO23',
  },
  {
    pinNumber: 22,
    name: 'GPIO22',
    aliases: ['gpio22', 'scl', 'i2c_scl'],
    side: 'phải',
    role: 'I2C_SCL mặc định · PWM',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân xung nhịp SCL mặc định của bus I2C (đi cặp với GPIO21 SDA) cho OLED SSD1306, BME280, DS3231.',
    warning: 'Đảm bảo có trở kéo lên 4.7kΩ lên 3.3V (đa số module OLED/BME280 đã gắn sẵn).',
    code: 'Wire.begin(21, 22); // SDA = 21, SCL = 22',
  },
  {
    pinNumber: 23,
    name: 'GPIO1',
    aliases: ['gpio1', 'tx0', 'uart0_tx'],
    side: 'phải',
    role: 'UART0_TX · Debug & Nạp code USB',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Nối sẵn với chip USB-UART trên bo để in Serial Monitor và nạp firmware.',
    warning: 'Xuất log lúc boot và phục vụ nạp code USB. Tránh gắn cảm biến ngoài vào GPIO1; hãy dùng UART2 (GPIO16/17).',
    code: 'Serial.begin(115200); // Dùng TX0/RX0 qua cổng USB',
  },
  {
    pinNumber: 24,
    name: 'GPIO3',
    aliases: ['gpio3', 'rx0', 'uart0_rx'],
    side: 'phải',
    role: 'UART0_RX · Debug & Nạp code USB',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Chân nhận UART0 nối với chip USB-UART phục vụ nạp code và nhận lệnh từ máy tính.',
    warning: 'Mạch ngoài kéo mức trên GPIO3 có thể làm lỗi nạp code USB. Hãy dùng Serial2 (GPIO16/17) cho GPS/SIM/RS485.',
    code: 'Serial2.begin(9600, SERIAL_8N1, 16, 17); // Khuyên dùng UART2',
  },
  {
    pinNumber: 25,
    name: 'GPIO21',
    aliases: ['gpio21', 'sda', 'i2c_sda'],
    side: 'phải',
    role: 'I2C_SDA mặc định · PWM',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân dữ liệu SDA mặc định của bus I2C (cặp với GPIO22 SCL), cực kỳ ổn định cho OLED và cảm biến I2C.',
    warning: 'Chỉ dùng tín hiệu mức 3.3V; nếu cảm biến I2C dùng 5V cần mạch chuyển mức logic.',
    code: 'Wire.begin(21, 22); // SDA = GPIO21, SCL = GPIO22',
  },
  {
    pinNumber: 26,
    name: 'GND-26',
    aliases: ['gnd-26'],
    side: 'phải',
    role: 'Mass chung (0V)',
    volt: '0V',
    safety: 'nguồn',
    summary: 'Chân nối đất ở giữa dãy phải, tiện đấu mass gần các chân SPI và UART2.',
    warning: 'Luôn nối chung GND với toàn bộ module ngoại vi.',
    code: '// Nối chung GND cho SPI / I2C / UART',
  },
  {
    pinNumber: 27,
    name: 'GPIO19',
    aliases: ['gpio19', 'miso', 'vspi_miso'],
    side: 'phải',
    role: 'VSPI_MISO · PWM · GPIO an toàn',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân nhận dữ liệu MISO mặc định của bus VSPI, dùng tốt cho thẻ SD, màn hình TFT hoặc PWM.',
    warning: 'An toàn lúc khởi động, không dính Strapping hay ADC2.',
    code: 'SPI.begin(18, 19, 23, 5); // MISO = GPIO19',
  },
  {
    pinNumber: 28,
    name: 'GPIO18',
    aliases: ['gpio18', 'sck', 'vspi_sck'],
    side: 'phải',
    role: 'VSPI_SCK · PWM / Servo SG90',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân xung nhịp SCK của bus VSPI và rất hay được chọn để phát xung PWM 50Hz (16-bit) cho Servo SG90.',
    warning: 'An toàn lúc boot. Nếu đang dùng VSPI cho thẻ SD/TFT thì đổi Servo sang GPIO13 hoặc GPIO27.',
    code: 'ledcAttach(18, 50, 16); ledcWrite(18, 4915); // Servo ~90°',
  },
  {
    pinNumber: 29,
    name: 'GPIO5',
    aliases: ['gpio5', 'cs', 'ss', 'vspi_cs'],
    side: 'phải',
    role: 'VSPI_CS · Strapping · PWM',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Chân chọn chip CS/SS mặc định cho VSPI và là Strapping Pin điều khiển timing SDIO lúc boot.',
    warning: 'Strapping Pin: có thể xuất xung PWM ngắn lúc boot. Rất hợp làm chân CS của module SPI (cần HIGH khi nghỉ).',
    code: 'SPI.begin(18, 19, 23, 5); // CS = GPIO5',
  },
  {
    pinNumber: 30,
    name: 'GPIO17',
    aliases: ['gpio17', 'tx2', 'uart2_tx'],
    side: 'phải',
    role: 'UART2_TX (Serial2) · PWM',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân truyền TX2 phần cứng của Serial2, tách khỏi cổng USB nạp code nên debug rất khỏe.',
    warning: 'An toàn trên ESP32-WROOM-32 DevKitC (chỉ lưu ý tránh trên các bo WROVER có PSRAM gắn GPIO16/17).',
    code: 'Serial2.begin(9600, SERIAL_8N1, 16, 17); // RX2=16, TX2=17',
  },
  {
    pinNumber: 31,
    name: 'GPIO16',
    aliases: ['gpio16', 'rx2', 'uart2_rx'],
    side: 'phải',
    role: 'UART2_RX (Serial2) · PWM',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân nhận RX2 phần cứng của Serial2, phù hợp nối GPS NEO-6M, module SIM hoặc RS485.',
    warning: 'Nếu thiết bị ngoài xuất TX mức 5V, bắt buộc dùng cầu chia áp xuống 3.3V trước khi đưa vào GPIO16.',
    code: 'Serial2.begin(9600, SERIAL_8N1, 16, 17); // RX2=16, TX2=17',
  },
  {
    pinNumber: 32,
    name: 'GPIO4',
    aliases: ['gpio4', 't0', 'touch0', 'adc2_ch0'],
    side: 'phải',
    role: 'GPIO đa năng · DHT22 · Touch0 · PWM · ADC2_CH0',
    volt: '3.3V · Tối đa 40mA',
    safety: 'an toàn',
    summary: 'Chân rất phổ biến cho cảm biến nhiệt/ẩm DHT22, nút bấm INPUT_PULLUP, PWM và Touch0.',
    warning: 'Thuộc ADC2_CH0 nên không dùng analogRead(4) khi bật Wi-Fi; dùng digital (DHT22/nút bấm) và PWM bình thường.',
    code: '#define DHTPIN 4 // Nhớ kèm trở kéo lên 10kΩ lên 3.3V',
  },
  {
    pinNumber: 33,
    name: 'GPIO0',
    aliases: ['gpio0', 'boot', 't1', 'touch1', 'adc2_ch1'],
    side: 'phải',
    role: 'Strapping BOOT · Touch1 · ADC2_CH1',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Chân chọn chế độ khởi động, nối sẵn nút nhấn BOOT trên bo ESP32-DevKitC V1.',
    warning: 'Strapping Pin: nếu kéo xuống LOW lúc cấp nguồn/Reset, ESP32 sẽ vào chế độ nạp firmware UART thay vì chạy code! Đồng thời thuộc ADC2.',
    code: '// Giữ HIGH/thả nổi khi boot; nhấn BOOT kéo LOW khi cần nạp firmware',
  },
  {
    pinNumber: 34,
    name: 'GPIO2',
    aliases: ['gpio2', 'led onboard', 't2', 'touch2', 'adc2_ch2'],
    side: 'phải',
    role: 'LED Onboard · Strapping · PWM · ADC2_CH2',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Nối sẵn đèn LED xanh trên bo DevKitC V1, rất tiện để học bài Blink và thử PWM LEDC.',
    warning: 'Strapping Pin: phải ở mức LOW hoặc thả nổi khi nạp firmware qua UART (không kéo cứng lên 3.3V). Thuộc ADC2 nên tránh analogRead(2) khi bật Wi-Fi.',
    code: 'ledcAttach(2, 5000, 8); ledcWrite(2, 128);',
  },
  {
    pinNumber: 35,
    name: 'GPIO15',
    aliases: ['gpio15', 'mtdo', 't3', 'touch3', 'hspi_cs', 'adc2_ch3'],
    side: 'phải',
    role: 'Strapping (MTDO) · HSPI_CS · Touch3 · ADC2_CH3',
    volt: '3.3V · Tối đa 40mA',
    safety: 'lưu ý',
    summary: 'Strapping Pin điều khiển việc in log ROM UART0 lúc boot, đồng thời hỗ trợ HSPI_CS, PWM và Touch3.',
    warning: 'Strapping Pin: phát xung PWM ngắn khi boot và thuộc ADC2_CH3 (xung đột analogRead khi bật Wi-Fi).',
    code: 'int val = touchRead(15); // Đọc cảm ứng chạm Touch3',
  },
  {
    pinNumber: 36,
    name: 'GPIO8',
    aliases: ['gpio8', 'sd1', 'd1'],
    side: 'phải',
    role: 'Flash nội (SD1 / D1)',
    volt: '3.3V · Cấm dùng GPIO',
    safety: 'tuyệt đối tránh',
    summary: 'Đường dữ liệu D1 kết nối trực tiếp tới chip SPI Flash nội bộ của module ESP32-WROOM-32.',
    warning: 'TUYỆT ĐỐI TRÁNH (Flash Pin GPIO6–11): Can thiệp vào GPIO8 sẽ làm chip crash hoặc boot loop!',
    code: '// KHÔNG DÙNG GPIO8 (nối trực tiếp Flash nội SD1)',
  },
  {
    pinNumber: 37,
    name: 'GPIO7',
    aliases: ['gpio7', 'sd0', 'd0'],
    side: 'phải',
    role: 'Flash nội (SD0 / D0)',
    volt: '3.3V · Cấm dùng GPIO',
    safety: 'tuyệt đối tránh',
    summary: 'Đường dữ liệu D0 kết nối trực tiếp tới chip SPI Flash nội bộ.',
    warning: 'TUYỆT ĐỐI TRÁNH (Flash Pin GPIO6–11): Không gắn ngoại vi hay gọi pinMode() trên GPIO7.',
    code: '// KHÔNG DÙNG GPIO7 (nối trực tiếp Flash nội SD0)',
  },
  {
    pinNumber: 38,
    name: 'GPIO6',
    aliases: ['gpio6', 'clk', 'flash_clk'],
    side: 'phải',
    role: 'Flash nội (CLK / SCK)',
    volt: '3.3V · Cấm dùng GPIO',
    safety: 'tuyệt đối tránh',
    summary: 'Chân xung nhịp SCK nối trực tiếp với chip bộ nhớ SPI Flash nội trên ESP32-WROOM-32.',
    warning: 'TUYỆT ĐỐI TRÁNH (Flash Pin GPIO6–11): Chạm tín hiệu vào GPIO6 làm ESP32 dừng chạy ngay lập tức.',
    code: '// KHÔNG DÙNG GPIO6 (chân xung nhịp Flash nội CLK)',
  },
];

const ADC2_GPIO_NUMBERS = new Set([0, 2, 4, 12, 13, 14, 15, 25, 26, 27]);

function formatPinDetailReply(pin: PinKnowledgeEntry): string {
  return [
    `Meow! Thông tin chân **${pin.name}** (chân số ${pin.pinNumber}, dãy ${pin.side} · ${pin.safety}):`,
    `• **Vai trò:** ${pin.role} (${pin.volt}).`,
    `• **Chi tiết:** ${pin.summary}`,
    `• **Lưu ý an toàn:** ${pin.warning}`,
    `• **Ví dụ:** \`${pin.code}\``,
  ].join('\n');
}

function findPinByIdentifier(raw: string): PinKnowledgeEntry | undefined {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }

  // Exact name match (e.g. GPIO34, 3V3, EN, VIN, GND-14)
  const byName = ESP32_38_PINS.find((pin) => pin.name.toLowerCase() === normalized);
  if (byName) {
    return byName;
  }

  // Explicit GPIO number match (e.g. "gpio 18", "gpio18", "chân 27", "pin 32")
  const gpioMatch = normalized.match(/\b(?:gpio|io)\s*(\d{1,2})\b/);
  if (gpioMatch) {
    const targetName = `gpio${gpioMatch[1]}`;
    const found = ESP32_38_PINS.find((pin) => pin.name.toLowerCase() === targetName);
    if (found) {
      return found;
    }
  }

  const pinNumMatch = normalized.match(/\b(?:chân|chan|pin)\s*(?:số\s*)?(\d{1,2})\b/);
  if (pinNumMatch) {
    const num = Number(pinNumMatch[1]);
    // Prefer GPIO<num> when user says "chân 34" or "chân 18", else fall back to physical pin number
    const byGpio = ESP32_38_PINS.find((pin) => pin.name.toLowerCase() === `gpio${num}`);
    if (byGpio) {
      return byGpio;
    }
    const byPhysical = ESP32_38_PINS.find((pin) => pin.pinNumber === num);
    if (byPhysical) {
      return byPhysical;
    }
  }

  // Alias token match (e.g. VP, VN, DAC1, TX2, RX2, MTDI, VIN, 3V3, EN)
  for (const pin of ESP32_38_PINS) {
    for (const alias of pin.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
      if (pattern.test(normalized)) {
        return pin;
      }
    }
  }

  return undefined;
}

const OFFLINE_QUIZ_BANK: QuizQuestion[] = [
  {
    id: 'offline-q1',
    topic: 'GPIO & Điện áp',
    question: 'Mức điện áp logic chuẩn trên tất cả các chân GPIO của ESP32-DevKitC V1 là bao nhiêu?',
    options: ['5.0V tương thích Arduino Uno', '3.3V tối đa cho tín hiệu vào/ra', '12V cấp trực tiếp', '1.2V cố định'],
    correctIndex: 1,
    explanation: 'ESP32 dùng logic 3.3V. Cấp trực tiếp 5V vào chân GPIO có thể làm hỏng chip.',
  },
  {
    id: 'offline-q2',
    topic: 'GPIO & Điện áp',
    question: 'Nhóm chân GPIO34, GPIO35, GPIO36, GPIO39 có giới hạn phần cứng nào quan trọng?',
    options: [
      'Chỉ hỗ trợ ngõ vào (Input-only) và không có trở kéo nội',
      'Chỉ dùng được cho xung PWM tần số cao',
      'Xuất được tín hiệu DAC 8-bit',
      'Nối sẵn với đèn LED onboard',
    ],
    correctIndex: 0,
    explanation: 'Bốn chân 34, 35, 36 (VP), 39 (VN) chỉ đọc đầu vào (Input-only) và thiếu mạch INPUT_PULLUP/INPUT_PULLDOWN nội.',
  },
  {
    id: 'offline-q3',
    topic: 'GPIO & Điện áp',
    question: 'Khi đọc cảm biến DHT22 trên GPIO4 và liên tục nhận giá trị NaN, nguyên nhân phổ biến nhất là gì?',
    options: [
      'Thiếu trở kéo lên 10kΩ (nếu cảm biến trần) hoặc chu kỳ đọc nhanh hơn 2000ms',
      'Chưa cấp nguồn 12V cho DHT22',
      'Vì GPIO4 là chân Flash nội',
      'Vì DHT22 bắt buộc chạy ở 115200 baud UART',
    ],
    correctIndex: 0,
    explanation: 'DHT22 cần mức 3.3V, trở kéo lên 10kΩ từ DATA lên 3.3V và khoảng cách tối thiểu 2000ms giữa 2 lần đọc.',
  },
  {
    id: 'offline-q4',
    topic: 'ADC & DAC',
    question: 'Khi ESP32 đang bật Wi-Fi, nên chọn bộ ADC nào để đọc cảm biến tương tự ổn định?',
    options: ['ADC2 (GPIO4, GPIO12–15)', 'ADC1 (GPIO32 – GPIO39)', 'Chỉ dùng GPIO1 và GPIO3', 'Dùng chân EN'],
    correctIndex: 1,
    explanation: 'ADC2 dùng chung phần cứng RF với Wi-Fi nên sẽ xung đột khi bật mạng. Hãy dùng ADC1 (GPIO32–39).',
  },
  {
    id: 'offline-q5',
    topic: 'ADC & DAC',
    question: 'Hai chân nào trên ESP32 hỗ trợ xuất điện áp tương tự thực (DAC 8-bit)?',
    options: ['GPIO21 và GPIO22', 'GPIO25 và GPIO26', 'GPIO34 và GPIO35', 'GPIO16 và GPIO17'],
    correctIndex: 1,
    explanation: 'ESP32 tích hợp 2 kênh DAC 8-bit thực tại GPIO25 (DAC1) và GPIO26 (DAC2) thông qua hàm dacWrite().',
  },
  {
    id: 'offline-q6',
    topic: 'ADC & DAC',
    question: 'Độ phân giải ADC mặc định của ESP32 khi gọi analogRead() trả về dải giá trị nào?',
    options: ['0 – 1023 (10-bit)', '0 – 4095 (12-bit)', '0 – 255 (8-bit)', '0 – 65535 (16-bit)'],
    correctIndex: 1,
    explanation: 'ESP32 có bộ ADC 12-bit nên analogRead() trả về dải 0 đến 4095 tương ứng ~0V đến 3.3V.',
  },
  {
    id: 'offline-q7',
    topic: 'PWM & Servo',
    question: 'Trong ESP32 Arduino Core 3.x, cặp hàm nào thay thế cho ledcSetup() và ledcAttachPin() cũ?',
    options: [
      'ledcSetup() và digitalWrite()',
      'ledcAttach(pin, freq, res) và ledcWrite(pin, duty)',
      'analogWriteFrequency() và pwmStart()',
      'Wire.begin() và Wire.write()',
    ],
    correctIndex: 1,
    explanation: 'Core 3.x bỏ ledcSetup/ledcAttachPin và thay bằng ledcAttach(pin, freq, resolution), sau đó gọi ledcWrite(pin, duty) theo số chân.',
  },
  {
    id: 'offline-q8',
    topic: 'PWM & Servo',
    question: 'Tần số xung PWM chuẩn để điều khiển động cơ Servo SG90 là bao nhiêu?',
    options: ['50 Hz (chu kỳ 20 ms)', '5000 Hz', '100 kHz', '1 Hz'],
    correctIndex: 0,
    explanation: 'Servo SG90 dùng xung điều khiển 50 Hz (chu kỳ 20 ms) với độ rộng xung từ ~0.5 ms (0°) đến ~2.4 ms (180°).',
  },
  {
    id: 'offline-q9',
    topic: 'PWM & Servo',
    question: 'Nguồn điện cho dây đỏ của Servo SG90 trên ESP32-DevKitC V1 nên lấy từ đâu để tránh reset mạch?',
    options: ['Từ chân GPIO18', 'Từ chân VIN (5V) hoặc nguồn 5V ngoài chung GND', 'Từ chân GPIO34', 'Từ chân EN'],
    correctIndex: 1,
    explanation: 'Servo SG90 chạy ở 5V và dòng khởi động cao; hãy cấp từ VIN (5V) hoặc nguồn ngoài 5V nối chung GND, tránh kéo từ chân 3V3 hay GPIO.',
  },
  {
    id: 'offline-q10',
    topic: 'I2C / SPI / UART',
    question: 'Hai chân I2C mặc định (SDA, SCL) khi gọi Wire.begin() trên ESP32-DevKitC là gì?',
    options: ['GPIO18 (SDA) và GPIO19 (SCL)', 'GPIO21 (SDA) và GPIO22 (SCL)', 'GPIO16 (SDA) và GPIO17 (SCL)', 'GPIO4 (SDA) và GPIO5 (SCL)'],
    correctIndex: 1,
    explanation: 'Theo mặc định của ESP32 Arduino Wire, GPIO21 là SDA và GPIO22 là SCL.',
  },
  {
    id: 'offline-q11',
    topic: 'I2C / SPI / UART',
    question: 'Nhóm chân VSPI mặc định (SCK, MISO, MOSI, CS) trên ESP32 là bộ chân nào?',
    options: ['GPIO18, 19, 23, 5', 'GPIO21, 22, 1, 3', 'GPIO6, 7, 8, 11', 'GPIO34, 35, 36, 39'],
    correctIndex: 0,
    explanation: 'Bus VSPI mặc định gồm GPIO18 (SCK), GPIO19 (MISO), GPIO23 (MOSI) và GPIO5 (CS).',
  },
  {
    id: 'offline-q12',
    topic: 'I2C / SPI / UART',
    question: 'Để nối module GPS hoặc SIM qua UART mà không làm ảnh hưởng cổng nạp code USB, nên dùng cặp chân nào?',
    options: ['UART0 (GPIO1 TX0, GPIO3 RX0)', 'UART2 (GPIO16 RX2, GPIO17 TX2)', 'GPIO6 và GPIO7', 'GPIO36 và GPIO39'],
    correctIndex: 1,
    explanation: 'UART2 ở GPIO16 (RX2) và GPIO17 (TX2) qua Serial2 tách hoàn toàn khỏi cổng USB-UART0 (GPIO1/GPIO3).',
  },
  {
    id: 'offline-q13',
    topic: 'Wi-Fi & MQTT',
    question: 'ESP32 chuẩn Wi-Fi tích hợp hỗ trợ băng tần nào?',
    options: ['Chỉ băng tần 5 GHz', 'Băng tần 2.4 GHz (802.11 b/g/n)', 'Cả 2.4 GHz và 6 GHz Wi-Fi 6E', 'Chỉ hỗ trợ Ethernet có dây'],
    correctIndex: 1,
    explanation: 'ESP32 chỉ hỗ trợ Wi-Fi 2.4 GHz 802.11 b/g/n; nếu router phát riêng SSID 5 GHz thì ESP32 không thấy được.',
  },
  {
    id: 'offline-q14',
    topic: 'Wi-Fi & MQTT',
    question: 'Vì sao nên tránh dùng delay(5000) kéo dài khi chạy MQTT client trên ESP32?',
    options: [
      'Vì delay() làm tăng điện áp lên 5V',
      'Vì block vòng lặp khiến client.loop() không xử lý kịp heartbeat/tin nhắn đến',
      'Vì delay() xóa sạch bộ nhớ Flash',
      'Vì ESP32 không hỗ trợ hàm delay()',
    ],
    correctIndex: 1,
    explanation: 'Dùng millis() không chặn (non-blocking) giúp client.loop() duy trì kết nối MQTT ổn định và nhận callback kịp thời.',
  },
  {
    id: 'offline-q15',
    topic: 'Wi-Fi & MQTT',
    question: 'Thông báo "Brownout detector was triggered" trên Serial Monitor khi bật Wi-Fi có nghĩa là gì?',
    options: [
      'Bộ nhớ Flash đã đầy 100%',
      'Điện áp nguồn cấp bị sụt dưới ngưỡng an toàn do cáp USB kém hoặc nguồn yếu',
      'Mật khẩu Wi-Fi nhập sai quá 3 lần',
      'Chưa gọi Serial.begin(115200)',
    ],
    correctIndex: 1,
    explanation: 'Wi-Fi ESP32 tiêu thụ dòng đỉnh ~300–500mA; cáp USB mảnh hoặc nguồn yếu gây sụt áp làm mạch Brownout tự reset chip.',
  },
  {
    id: 'offline-q16',
    topic: 'Strapping & Flash',
    question: 'Vì sao tuyệt đối tránh sử dụng các chân GPIO6 đến GPIO11 trên module ESP32-WROOM-32?',
    options: [
      'Chúng được nối trực tiếp với chip bộ nhớ SPI Flash nội bộ',
      'Chúng chỉ chạy ở điện áp 12V',
      'Chúng chỉ dành riêng cho Bluetooth Audio',
      'Chúng không tồn tại trong thư viện Arduino',
    ],
    correctIndex: 0,
    explanation: 'GPIO6–GPIO11 (CLK, SD0, SD1, SD2, SD3, CMD) kết nối trực tiếp với bộ nhớ Flash nội bộ; chạm vào sẽ làm treo hoặc crash chip.',
  },
  {
    id: 'offline-q17',
    topic: 'Strapping & Flash',
    question: 'Chân Strapping nào dễ gây lỗi không boot được Flash nếu bị cảm biến kéo lên HIGH lúc cấp nguồn?',
    options: ['GPIO32', 'GPIO21', 'GPIO12', 'GPIO23'],
    correctIndex: 2,
    explanation: 'GPIO12 (MTDI) quyết định điện áp Flash (1.8V nếu HIGH, 3.3V nếu LOW). Nếu bị kéo HIGH lúc khởi động, chip có thể lỗi đọc Flash.',
  },
  {
    id: 'offline-q18',
    topic: 'Strapping & Flash',
    question: 'Chân Strapping nào được nối với nút BOOT để đưa ESP32 vào chế độ nạp firmware UART khi kéo xuống LOW?',
    options: ['GPIO0', 'GPIO21', 'GPIO25', 'GPIO34'],
    correctIndex: 0,
    explanation: 'GPIO0 là chân Strapping BOOT: kéo xuống LOW trong lúc reset sẽ đưa ESP32 vào UART Download Mode để nạp code.',
  },
];

function getOfflineCatReply(params: CatReplyParams): string {
  const rawQuery = params.query.trim();
  const q = rawQuery.toLowerCase();
  const pinHint = params.selectedPin ? ` (Chân đang chọn: ${params.selectedPin})` : '';
  const lessonHint = params.lessonTitle ? ` (Bài: ${params.lessonTitle})` : '';

  // 1. Arduino Core 3.x migration (ledcSetup / ledcAttachPin -> ledcAttach)
  if (
    q.includes('ledcsetup') ||
    q.includes('ledcattachpin') ||
    q.includes('core 3') ||
    q.includes('core 2') ||
    q.includes('arduino core') ||
    q.includes('migration') ||
    (q.includes('ledc') && (q.includes('lỗi') || q.includes('not declared') || q.includes('cũ') || q.includes('mới') || q.includes('chuyển')))
  ) {
    return [
      'Meow! Từ **ESP32 Arduino Core 3.x**, hai hàm cũ `ledcSetup(channel, freq, bits)` và `ledcAttachPin(pin, channel)` đã bị loại bỏ!',
      '• **Cách viết mới chuẩn Core 3.x:** gọi 1 dòng `ledcAttach(pin, freq, resolution)` trong `setup()` (hoặc `ledcAttachChannel(pin, freq, resolution, ch)` nếu cần cố định kênh).',
      '• **Xuất xung PWM:** gọi `ledcWrite(pin, duty)` truyền **số chân GPIO** thay vì số channel như Core 2.x.',
      '• **Ví dụ LED / Servo:** `ledcAttach(2, 5000, 8); ledcWrite(2, 128);` (LED) hoặc `ledcAttach(18, 50, 16); ledcWrite(18, 4915);` (Servo SG90).',
    ].join('\n');
  }

  // 2. Common Error: Brownout detector
  if (
    q.includes('brownout') ||
    q.includes('sụt áp') ||
    q.includes('nguồn yếu') ||
    (q.includes('reset') && (q.includes('wifi') || q.includes('wi-fi') || q.includes('servo') || q.includes('liên tục')))
  ) {
    return [
      'Meow! Lỗi **`Brownout detector was triggered`** xảy ra khi điện áp nuôi ESP32 bị sụt đột ngột (thường lúc bật Wi-Fi ăn dòng đỉnh ~300–500mA hoặc Servo quay):',
      '1. Đổi sang **cáp USB truyền dữ liệu ngắn, lõi dày** và cắm thẳng cổng USB trên máy tính/adapter 5V ≥ 1A.',
      '2. Không cấp nguồn Servo SG90/Relay từ chân **3V3** — hãy cấp từ **VIN (5V)** hoặc nguồn 5V ngoài (nhớ nối chung GND).',
      '3. Gắn thêm tụ điện lọc nguồn **100µF–470µF** giữa 5V và GND gần bo mạch để chống sụt áp tức thời.',
    ].join('\n');
  }

  // 3. Common Error: DHT NaN
  if (
    (q.includes('dht') || q.includes('nhiệt độ') || q.includes('độ ẩm')) &&
    (q.includes('nan') || q.includes('lỗi') || q.includes('failed') || q.includes('không đọc') || q.includes('0.0'))
  ) {
    return [
      'Meow! Khi cảm biến **DHT22/DHT11 trả về `NaN`**, hãy kiểm tra nhanh 4 điểm sau:',
      '1. **Trở kéo lên 10kΩ:** Nếu dùng DHT22 4 chân trần, bắt buộc mắc điện trở `10kΩ` từ chân DATA lên `3V3`.',
      '2. **Chu kỳ đọc ≥ 2000ms:** DHT22 tối đa 0.5Hz; đọc quá nhanh sẽ trả `NaN`, luôn kiểm tra `if (isnan(t) || isnan(h))`.',
      '3. **Chọn đúng chân GPIO:** Dùng chân 2 chiều như **GPIO4** (KHÔNG dùng nhóm Input-only GPIO34–39 vì không phát xung start 1-Wire được).',
      '4. **Đúng loại cảm biến:** Kiểm tra `#define DHTTYPE DHT22` (hay `DHT11`) và nguồn 3.3V + GND chung chắc chắn.',
    ].join('\n');
  }

  // 4. Common Error: OLED blank / not turning on
  if (
    (q.includes('oled') || q.includes('ssd1306')) &&
    (q.includes('đen') || q.includes('blank') || q.includes('không sáng') || q.includes('không hiện') || q.includes('lỗi') || q.includes('trắng'))
  ) {
    return [
      'Meow! Nếu màn hình **OLED SSD1306 không sáng / đen màn hình**, kiểm tra theo checklist 4 bước:',
      '1. **Nguồn & Mass:** Nối `VCC -> 3V3`, `GND -> GND` chắc chắn (tránh lỏng chân breadboard).',
      '2. **Đúng chân I2C mặc định:** `SDA -> GPIO21`, `SCL -> GPIO22` và gọi `Wire.begin(21, 22);` trước `display.begin(...)`.',
      '3. **Địa chỉ I2C:** Thử đổi giữa **`0x3C`** (phổ biến nhất) và **`0x3D`**, hoặc chạy sketch I2C Scanner để kiểm tra.',
      '4. **Đẩy bộ đệm ra màn hình:** Sau các lệnh `display.println(...)`, bắt buộc gọi **`display.display();`** để hiển thị!',
    ].join('\n');
  }

  // 5. Common Error: ADC2 + Wi-Fi conflict
  if (
    q.includes('adc2') ||
    ((q.includes('adc') || q.includes('analog')) && (q.includes('wifi') || q.includes('wi-fi') || q.includes('xung đột')))
  ) {
    return [
      'Meow! Khi ESP32 bật Wi-Fi, bộ **ADC2** (GPIO0, 2, 4, 12, 13, 14, 15, 25, 26, 27) bị khối RF Wi-Fi chiếm dụng nên `analogRead()` sẽ lỗi hoặc trả giá trị sai!',
      '• **Cách xử lý:** Luôn chuyển cảm biến analog sang bộ **ADC1**: **GPIO32, GPIO33, GPIO34, GPIO35, GPIO36 (VP), GPIO39 (VN)**.',
      '• Nhớ rằng ADC ESP32 là 12-bit (`0–4095` cho `0–3.3V`), tuyệt đối không đưa áp > 3.3V vào chân ADC.',
    ].join('\n');
  }

  // 6. Common Error: GPIO12 boot fail
  if (
    q.includes('flash read err') ||
    ((q.includes('gpio12') || q.includes('gpio 12') || q.includes('mtdi')) &&
      (q.includes('boot') || q.includes('lỗi') || q.includes('flash') || q.includes('khởi động') || q.includes('không chạy')))
  ) {
    return [
      'Meow! **GPIO12 (MTDI)** là Strapping Pin quyết định điện áp Flash nội lúc khởi động:',
      '• `GPIO12 = LOW` (mặc định) → chọn Flash **3.3V** (chuẩn ESP32-WROOM-32).',
      '• `GPIO12 = HIGH` lúc cấp nguồn → chip chọn nhầm Flash **1.8V** gây lỗi `flash read err, 1000` / boot loop!',
      '• **Khắc phục:** Tháo điện trở kéo lên hoặc cảm biến đang xuất HIGH khỏi GPIO12, chuyển sang chân an toàn như **GPIO13, GPIO14, GPIO27, GPIO32**.',
    ].join('\n');
  }

  // 7. Common Error: GPIO6-11 Flash pins
  if (
    q.includes('gpio6') ||
    q.includes('gpio 6') ||
    q.includes('gpio7') ||
    q.includes('gpio 7') ||
    q.includes('gpio8') ||
    q.includes('gpio 8') ||
    q.includes('gpio9') ||
    q.includes('gpio 9') ||
    q.includes('gpio10') ||
    q.includes('gpio 10') ||
    q.includes('gpio11') ||
    q.includes('gpio 11') ||
    q.includes('6-11') ||
    q.includes('6–11') ||
    q.includes('flash') ||
    q.includes('sd0') ||
    q.includes('sd1') ||
    q.includes('sd2') ||
    q.includes('sd3') ||
    q.includes('cmd') ||
    q.includes('guru meditation')
  ) {
    return 'Meow! Tuyệt đối tránh dùng **GPIO6–GPIO11** (`CLK`, `SD0`, `SD1`, `SD2`, `SD3`, `CMD`) nhé! Nhóm 6 chân này nối thẳng vào chip bộ nhớ **SPI Flash nội bộ** của ESP32-WROOM-32 — gọi `pinMode()` hoặc đấu ngoại vi vào sẽ làm treo, crash `Guru Meditation` hoặc reset chip liên tục. Hãy dùng các chân an toàn như GPIO4, 13, 16–19, 21–23, 25–27, 32–33!';
  }

  // 8. Common Error: Flashing / Upload timeout
  if (
    q.includes('failed to connect') ||
    q.includes('timed out waiting for packet') ||
    q.includes('không nạp được') ||
    q.includes('lỗi nạp') ||
    q.includes('nạp code')
  ) {
    return [
      'Meow! Khi gặp lỗi nạp code (`Failed to connect to ESP32 / Timed out waiting for packet header`):',
      '1. Nhấn giữ nút **BOOT (GPIO0)** ngay khi IDE báo `Connecting...`, thả tay khi thấy `%` đang nạp.',
      '2. Kiểm tra cáp USB có truyền dữ liệu (không dùng cáp chỉ sạc) và đã cài driver **CP2102 / CH340** đúng cổng COM.',
      '3. Rút tạm dây nối vào **GPIO0, GPIO2, GPIO1 (TX0), GPIO3 (RX0)** để tránh xung đột với mạch nạp UART0.',
    ].join('\n');
  }

  // 9. Duolingo practice hints, EXP, Level, Daily Goal, Streak & Streak Freeze
  if (
    q.includes('duolingo') ||
    q.includes('ải') ||
    q.includes('màn chơi') ||
    q.includes('stage') ||
    q.includes('boss') ||
    q.includes('exp') ||
    /\bxp\b/.test(q) ||
    q.includes('level') ||
    q.includes('cấp độ') ||
    q.includes('streak') ||
    q.includes('chuỗi ngày') ||
    q.includes('đóng băng') ||
    q.includes('freeze') ||
    q.includes('khiên') ||
    q.includes('trái tim') ||
    q.includes('mục tiêu ngày') ||
    q.includes('mẹo luyện')
  ) {
    return [
      'Meow! Mẹo cày **Ải Luyện Tập, EXP & Streak** cực nhanh cùng Mèo Kỹ Sư:',
      '• **12 Ải / 4 Chương:** Mở khóa tuần tự từ Ải 1 → Ải 12 (Ải 3, 6, 9, 12 là **Ải Boss** thưởng EXP lớn). Hoàn thành 6 ải mở huy hiệu **Chinh phục Ải**, đạt 500 EXP mở **Kỹ sư 500 EXP**!',
      '• **Săn 3 sao:** Đạt độ chính xác ≥ 95% hoặc giữ nguyên toàn bộ trái tim. Với bài **Điền code**, nhớ ưu tiên cú pháp Core 3.x (`ledcAttach`, `ledcWrite`, `Wire.begin(21, 22)`, `analogRead`).',
      '• **Streak & Khiên đóng băng:** Hoàn thành ải, làm quiz (+5 EXP/câu đúng +10 EXP bonus điểm tuyệt đối) hoặc chạy Lab (+10 EXP) mỗi ngày để nối dài Streak. Nếu lỡ nghỉ 1 ngày, **Khiên đóng băng Streak** (mua bằng **100 EXP**, tối đa 5 khiên) sẽ tự động giữ nguyên chuỗi của bạn!',
    ].join('\n');
  }

  // 10. Specific pin lookup across all 38 ESP32-DevKitC V1 pins
  const explicitPinMention =
    /\b(?:gpio\s*\d{1,2}|chân\s*(?:số\s*)?\d{1,2}|pin\s*(?:số\s*)?\d{1,2}|3v3|3\.3v|vin|chip_pu|sensor_vp|sensor_vn|dac1|dac2|tx0|rx0|tx2|rx2|mtdi|mtdo|vspi|hspi)\b/i.test(
      rawQuery,
    );
  if (explicitPinMention) {
    const matchedPin = findPinByIdentifier(rawQuery);
    if (matchedPin) {
      return formatPinDetailReply(matchedPin);
    }
  }

  // 11. Broad ESP32 technical topics
  if (
    q.includes('strapping') ||
    q.includes('boot') ||
    q.includes('khởi động')
  ) {
    return 'Cẩn thận 5 **Strapping Pin** trên ESP32 nhé: **GPIO0** (BOOT, kéo LOW vào chế độ nạp), **GPIO2** (LED onboard, không kéo HIGH khi nạp), **GPIO5** (VSPI_CS), **GPIO12** (MTDI — kéo HIGH lúc boot gây lỗi Flash 1.8V!) và **GPIO15** (MTDO, log ROM UART0). Nếu cần chân cực sạch, hãy ưu tiên GPIO4, 13, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33!';
  }

  if (
    q.includes('34') ||
    q.includes('35') ||
    q.includes('36') ||
    q.includes('39') ||
    q.includes('vp') ||
    q.includes('vn') ||
    q.includes('input-only') ||
    q.includes('input only') ||
    q.includes('pullup') ||
    q.includes('pull-up')
  ) {
    return 'Nhóm **GPIO34, GPIO35, GPIO36 (VP) và GPIO39 (VN)** là 4 chân **chỉ đọc (Input-only)**: không xuất `OUTPUT`/`PWM` được và không có trở kéo nội `INPUT_PULLUP`/`INPUT_PULLDOWN`. Nếu gắn nút bấm dùng trở kéo nội, hãy chọn GPIO4, GPIO13, GPIO14, GPIO27 hoặc GPIO32 nhé!';
  }

  if (q.includes('adc') || q.includes('analog') || q.includes('biến trở')) {
    return 'ESP32 có bộ ADC **12-bit** (`0–4095` cho `0–3.3V`). Khi đọc cảm biến analog có bật Wi-Fi, luôn ưu tiên **ADC1 (GPIO32–GPIO39)** nhé! Bộ **ADC2** (GPIO0, 2, 4, 12–15, 25–27) dùng chung phần cứng với khối RF Wi-Fi nên sẽ xung đột khi phát sóng.';
  }

  if (q.includes('dac') || q.includes('gpio25') || q.includes('gpio26')) {
    return 'ESP32 có 2 chân xuất tín hiệu tương tự thực (**DAC 8-bit**, giá trị `0–255` ứng với `0–3.3V`) là **GPIO25 (DAC1)** và **GPIO26 (DAC2)**. Bạn gọi trực tiếp `dacWrite(25, 128);` là xuất được ~1.65V ngay!';
  }

  if (q.includes('touch') || q.includes('chạm') || q.includes('cảm ứng')) {
    return 'ESP32 tích hợp 10 chân cảm ứng điện dung qua `touchRead(pin)`: T0 (GPIO4), T1 (GPIO0), T2 (GPIO2), T3 (GPIO15), T4 (GPIO13), T5 (GPIO12), T6 (GPIO14), T7 (GPIO27), T8 (GPIO33), T9 (GPIO32). Giá trị sẽ giảm rõ rệt khi bạn chạm tay vào dây đồng!';
  }

  if (q.includes('pwm') || q.includes('ledc') || q.includes('servo') || q.includes('sg90')) {
    return 'Với ESP32 Arduino Core 3.x, dùng bộ LEDC phần cứng rất gọn: gọi `ledcAttach(pin, freq, resolution)` trong `setup()` rồi `ledcWrite(pin, duty)`. Đèn LED thường dùng `5000 Hz` (8-bit, `0–255`), còn **Servo SG90** dùng `50 Hz` (16-bit, cấp nguồn 5V từ `VIN` + chung `GND`)!';
  }

  if (q.includes('i2c') || q.includes('oled') || q.includes('ssd1306') || q.includes('0x3c') || q.includes('0x3d')) {
    return 'Bus **I2C** mặc định trên ESP32 là **GPIO21 (SDA)** và **GPIO22 (SCL)**, khởi tạo bằng `Wire.begin(21, 22);`. Nếu màn hình OLED SSD1306 chưa lên hình, kiểm tra nguồn `3V3`, mass chung `GND`, địa chỉ `0x3C`/`0x3D` và đừng quên gọi `display.display();` nhé!';
  }

  if (q.includes('spi') || q.includes('vspi') || q.includes('hspi') || q.includes('tft') || q.includes('thẻ sd')) {
    return 'ESP32 có 2 bus SPI người dùng: **VSPI** mặc định gồm `GPIO18 (SCK)`, `GPIO19 (MISO)`, `GPIO23 (MOSI)`, `GPIO5 (CS)` và **HSPI** gồm `GPIO14 (SCK)`, `GPIO12 (MISO)`, `GPIO13 (MOSI)`, `GPIO15 (CS)`. Nên ưu tiên VSPI để tránh strapping pin GPIO12!';
  }

  if (q.includes('uart') || q.includes('serial2') || q.includes('gps') || q.includes('rs485')) {
    return '**UART0** (`GPIO1/TX0`, `GPIO3/RX0`) dành cho nạp code và Serial Monitor. Để nối module GPS, SIM hoặc RS485 không bị xung đột nạp code, hãy dùng **UART2** ở **GPIO16 (RX2)** và **GPIO17 (TX2)** với `Serial2.begin(9600, SERIAL_8N1, 16, 17);`.';
  }

  if (q.includes('dht') || q.includes('nhiệt') || q.includes('độ ẩm')) {
    return 'Khi nối **DHT22** vào **GPIO4**: cấp `VCC` từ `3V3`, nối chung `GND`, và mắc điện trở kéo lên **10kΩ** từ `DATA` lên `3.3V` (với cảm biến 4 chân trần). Nhớ giữ chu kỳ đọc tối thiểu `2000ms` và kiểm tra `isnan()` để tránh lỗi `NaN`!';
  }

  if (q.includes('wifi') || q.includes('wi-fi') || q.includes('mqtt') || q.includes('webserver') || q.includes('iot')) {
    return 'ESP32 chỉ hỗ trợ **Wi-Fi 2.4 GHz (802.11 b/g/n)** và tiêu thụ dòng đỉnh ~300–500mA. Dùng cáp USB tốt để tránh **Brownout**, chọn **ADC1 (GPIO32–39)** nếu đọc analog khi bật Wi-Fi, và thay `delay()` dài bằng **`millis()`** để `client.loop()` (MQTT) / `server.handleClient()` (WebServer) luôn phản hồi mượt!';
  }

  if (q.includes('led') || q.includes('điện trở') || q.includes('220') || q.includes('3.3v') || q.includes('5v')) {
    return 'Toàn bộ GPIO của ESP32 chạy mức logic **3.3V** (dòng khuyến nghị ≤ 20mA, tối đa 40mA). Khi mắc LED thường, hãy nối tiếp điện trở **220Ω–330Ω** để bảo vệ LED & chân vi điều khiển, và tuyệt đối không đưa tín hiệu 5V trực tiếp vào GPIO!';
  }

  // Fallback pin lookup for any alias mentioned anywhere in query
  const loosePin = findPinByIdentifier(rawQuery);
  if (loosePin) {
    return formatPinDetailReply(loosePin);
  }

  // 12. Selected pin context
  if (params.selectedPin) {
    const selectedPinEntry = findPinByIdentifier(params.selectedPin);
    if (selectedPinEntry) {
      return formatPinDetailReply(selectedPinEntry);
    }
    return `Meow! Với chân **${params.selectedPin}**, bạn nhớ giữ mức logic **3.3V**, kiểm tra xem chân có thuộc nhóm Input-only (34–39), Strapping (0, 2, 5, 12, 15) hay Flash nội (6–11) không nhé. Hỏi mình cụ thể hơn (ví dụ: nối LED, đọc ADC hay PWM trên ${params.selectedPin}) là mình hướng dẫn ngay!`;
  }

  // 13. Route-aware guidance
  if (params.route === 'pinout') {
    return `Meow! Đang xem **Sơ đồ 38 chân ESP32-DevKitC V1**${pinHint}: bạn có thể hỏi trực tiếp bất kỳ chân nào (vd: \`GPIO12\`, \`GPIO34\`, \`GPIO21\`, \`VIN\`, \`EN\`), hoặc hỏi về ADC1 vs ADC2, I2C/SPI/UART và nhóm chân Flash/Strapping nhé!`;
  }
  if (params.route === 'lab') {
    return `Meow! Trong **Phòng Thực Hành Mạch**${lessonHint}: luôn nối chung \`GND\`, kiểm tra nguồn \`3V3\` (và dùng \`VIN 5V\` cho Servo), đặt Serial Monitor ở \`115200 baud\`. Bạn có thể hỏi mình cách sửa lỗi \`Brownout\`, \`DHT NaN\` hay \`OLED không sáng\`!`;
  }
  if (params.route === 'quiz') {
    return `Meow! Trong khu vực **Luyện Tập & Thử Thách**${lessonHint}: bạn có thể hỏi mẹo vượt Ải Duolingo, quy tắc 3 sao, Khiên đóng băng Streak, hoặc hỏi nhanh kiến thức về GPIO 3.3V, LEDC Core 3.x và ADC1/ADC2 nhé!`;
  }
  if (params.route === 'lesson') {
    return `Meow! Ở bài học này${lessonHint}, bạn có thể hỏi mình giải thích từng dòng code ESP32 Core 3.x (\`ledcAttach\`, \`Wire.begin\`, \`analogRead\`), cách chọn điện trở 3.3V, hoặc kiểm tra sơ đồ đấu dây an toàn nhé!`;
  }

  return `Meow! Mèo Kỹ Sư AI đã sẵn sàng hỗ trợ câu hỏi "${rawQuery}"${pinHint}${lessonHint}. Bạn có thể hỏi cụ thể về bất kỳ chân nào trong 38 chân ESP32 (vd: \`GPIO12\`, \`GPIO34\`, \`GPIO18\`), chuyển đổi \`ledcSetup\` → \`ledcAttach\` (Core 3.x), sửa lỗi \`Brownout\` / \`DHT NaN\` / \`OLED đen\`, hoặc mẹo săn EXP & Streak nhé!`;
}

function getOfflineQuizQuestions(topic?: string, count = 3): QuizQuestion[] {
  const safeCount = Math.min(Math.max(Math.floor(Number(count) || 3), 1), 10);
  const normalizedTopic = topic ? normalizeQuizTopic(topic) : undefined;

  const primary = normalizedTopic
    ? OFFLINE_QUIZ_BANK.filter((q) => q.topic === normalizedTopic)
    : OFFLINE_QUIZ_BANK;
  const fallback = normalizedTopic
    ? OFFLINE_QUIZ_BANK.filter((q) => q.topic !== normalizedTopic)
    : [];

  const pool = [...primary, ...fallback];
  const selected: QuizQuestion[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const item = pool[i % pool.length];
    selected.push({
      ...item,
      id: `${item.id}-${i + 1}`,
      options: [...item.options],
    });
  }
  return selected;
}

function getOfflineCodeExplanation(code: string, question?: string): string {
  const highlights: string[] = [];
  const warnings: string[] = [];

  const usesOldLedc = /ledcSetup|ledcAttachPin/i.test(code);
  if (/ledcAttach\b|ledcWrite\b|ledcSetup|ledcAttachPin/i.test(code)) {
    highlights.push(
      '• **PWM phần cứng (LEDC)**: Code sử dụng bộ LEDC của ESP32. Trong Arduino Core 3.x, `ledcAttach(pin, freq, resolution)` gắn trực tiếp chân GPIO với tần số & độ phân giải, sau đó `ledcWrite(pin, duty)` thay đổi độ rộng xung mượt mà.',
    );
  }
  if (usesOldLedc) {
    warnings.push(
      '⚠️ **Cần nâng cấp lên Arduino Core 3.x**: Phát hiện hàm cũ `ledcSetup()` / `ledcAttachPin()`. Trên ESP32 Core 3.x hãy thay bằng `ledcAttach(pin, freq, resolution)` và gọi `ledcWrite(pin, duty)` theo số chân GPIO.',
    );
  }

  if (/analogRead/i.test(code)) {
    highlights.push(
      '• **Đọc ADC 12-bit**: `analogRead()` trả về giá trị 0–4095 tương ứng 0V–3.3V. Hãy đảm bảo chân đọc nằm trong nhóm ADC1 (GPIO32–GPIO39) nếu mạch có dùng Wi-Fi.',
    );
  }
  if (/dacWrite/i.test(code)) {
    highlights.push(
      '• **Xuất DAC 8-bit**: `dacWrite()` chỉ hỗ trợ trên GPIO25 và GPIO26 để xuất điện áp tương tự 0–3.3V (giá trị 0–255).',
    );
  }
  if (/touchRead/i.test(code)) {
    highlights.push(
      '• **Cảm ứng điện dung**: `touchRead()` đo điện dung trên chân Touch; giá trị giảm xuống khi có tay chạm vào điện cực.',
    );
  }
  if (/Wire\.begin|SSD1306|0x3C|0x3D/i.test(code)) {
    highlights.push(
      '• **Giao tiếp I2C**: `Wire.begin(21, 22)` khởi tạo bus hai dây với SDA = GPIO21 và SCL = GPIO22. Địa chỉ OLED SSD1306 phổ biến là `0x3C` (hoặc `0x3D`).',
    );
    if (/SSD1306/i.test(code) && !/\.display\s*\(\s*\)/.test(code)) {
      warnings.push(
        '⚠️ **OLED có thể không hiện hình**: Chưa thấy lệnh `display.display()` để đẩy bộ đệm ra màn hình SSD1306.',
      );
    }
  }
  if (/SPI\.begin/i.test(code)) {
    highlights.push(
      '• **Giao tiếp SPI**: `SPI.begin(18, 19, 23, 5)` dùng bus VSPI chuẩn (SCK=18, MISO=19, MOSI=23, CS=5).',
    );
  }
  if (/Serial2|HardwareSerial/i.test(code)) {
    highlights.push(
      '• **Giao tiếp UART2**: Sử dụng `Serial2` (thường ở GPIO16 RX2 / GPIO17 TX2) để tách riêng khỏi cổng nạp code & Serial Monitor `Serial` (UART0).',
    );
  }
  if (/DHT/i.test(code)) {
    highlights.push(
      '• **Cảm biến DHT22**: Đọc nhiệt độ/độ ẩm qua giao thức 1-Wire; cần trở kéo lên 10kΩ (cảm biến trần), kiểm tra `isnan()` và giữ chu kỳ đọc tối thiểu 2000ms.',
    );
    if (!/isnan/i.test(code)) {
      warnings.push(
        '⚠️ **Chống lỗi DHT NaN**: Nên thêm kiểm tra `if (isnan(t) || isnan(h))` trước khi in hoặc gửi dữ liệu cảm biến.',
      );
    }
  }

  const usesWifi = /WiFi\.begin|WebServer|PubSubClient|client\.publish/i.test(code);
  if (usesWifi) {
    highlights.push(
      '• **Kết nối Wi-Fi / IoT**: ESP32 kết nối Wi-Fi 2.4 GHz. Đảm bảo nguồn USB ổn định để tránh Brownout và ưu tiên `millis()` thay cho `delay()` dài chặn vòng lặp mạng.',
    );
    const delayMatch = code.match(/delay\s*\(\s*(\d+)\s*\)/);
    if (delayMatch && Number(delayMatch[1]) >= 2000) {
      warnings.push(
        `⚠️ **Blocking delay trong vòng lặp mạng**: \`delay(${delayMatch[1]})\` có thể làm gián đoạn heartbeat MQTT/HTTP. Hãy cân nhắc dùng \`millis()\` không chặn.`,
      );
    }
  }

  if (/INPUT_PULLUP/i.test(code)) {
    highlights.push(
      '• **Trở kéo nội INPUT_PULLUP**: Chân ở mức `HIGH` khi thả nút và xuống `LOW` khi nhấn nối GND.',
    );
  }
  if (/pinMode|digitalWrite|digitalRead/i.test(code)) {
    highlights.push(
      '• **GPIO Digital**: `pinMode()` thiết lập hướng tín hiệu ở mức logic 3.3V; `digitalWrite()`/`digitalRead()` xuất hoặc đọc mức `HIGH`/`LOW`.',
    );
  }
  if (/Serial\.begin/i.test(code)) {
    highlights.push(
      '• **Serial Monitor**: Khởi tạo cổng UART0 để in thông số debug (thường ở tốc độ `115200` baud trên ESP32).',
    );
  }

  // Hardware safety static checks
  if (/\b(6|7|8|9|10|11)\b/.test(code) && /GPIO(6|7|8|9|10|11)|pinMode\(\s*(6|7|8|9|10|11)\b|digitalWrite\(\s*(6|7|8|9|10|11)\b/i.test(code)) {
    warnings.push(
      '⚠️ **Cảnh báo Flash Pin**: Phát hiện tham chiếu tới GPIO6–GPIO11. Các chân này nối với SPI Flash nội bộ — tuyệt đối không dùng cho ngoại vi!',
    );
  }
  if (/pinMode\(\s*(34|35|36|39)\s*,\s*(OUTPUT|INPUT_PULLUP|INPUT_PULLDOWN)/i.test(code)) {
    warnings.push(
      '⚠️ **Cảnh báo Input-Only**: GPIO34, 35, 36, 39 chỉ hỗ trợ `INPUT` thuần, không xuất `OUTPUT` và không có `INPUT_PULLUP`/`INPUT_PULLDOWN` nội.',
    );
  }
  if (/GPIO12|\b(?:pinMode|digitalWrite|ledcAttach)\s*\(\s*12\s*,/i.test(code)) {
    warnings.push(
      '⚠️ **Lưu ý Strapping Pin**: GPIO12 ảnh hưởng điện áp Flash khi boot; tránh để mạch ngoài kéo chân này lên HIGH khi cấp nguồn.',
    );
  }
  if (usesWifi) {
    const analogMatches = code.matchAll(/analogRead\s*\(\s*(\d{1,2})\s*\)/g);
    for (const match of analogMatches) {
      const pinNum = Number(match[1]);
      if (ADC2_GPIO_NUMBERS.has(pinNum)) {
        warnings.push(
          `⚠️ **Xung đột ADC2 & Wi-Fi**: \`analogRead(${pinNum})\` dùng bộ ADC2 nên sẽ xung đột khi Wi-Fi bật. Hãy đổi sang ADC1 (GPIO32–GPIO39)!`,
        );
        break;
      }
    }
  }

  if (highlights.length === 0) {
    highlights.push(
      '• Đoạn mã thực hiện logic điều khiển cho ESP32 ở mức điện áp chuẩn 3.3V. Hãy kiểm tra phần `setup()` để xem cấu hình chân/ngoại vi và `loop()` để theo dõi chu kỳ thực thi.',
    );
  }

  const parts = ['**Giải thích nhanh từ Mèo Kỹ Sư AI:**', ...highlights];
  if (warnings.length > 0) {
    parts.push('', ...warnings);
  }
  if (question && question.trim().length > 0) {
    const qAnswer = getOfflineCatReply({ query: question.trim() });
    parts.push('', `**Trả lời câu hỏi "${question.trim()}":**`, qAnswer);
  }
  return parts.join('\n');
}

export async function generateCatReply(
  params: CatReplyParams,
): Promise<{ reply: string; mode: AiMode }> {
  const apiKey = resolveApiKey(params.apiKey);
  if (!apiKey) {
    return { reply: getOfflineCatReply(params), mode: 'offline' };
  }

  try {
    const ai = createGeminiClient(apiKey);
    const model = getConfiguredGeminiModel(params.model);

    const systemInstruction = [
      'Bạn là Mèo Kỹ Sư AI — trợ lý học phần cứng ESP32-DevKitC V1 (ESP32-WROOM-32, Arduino Core 3.x) nói tiếng Việt thân thiện, chính xác và ngắn gọn.',
      'Quy tắc kỹ thuật cốt lõi:',
      '- Toàn bộ GPIO ESP32 dùng logic 3.3V (tuyệt đối không cấp 5V vào GPIO).',
      '- GPIO6–GPIO11 nối với SPI Flash nội bộ: tuyệt đối tránh dùng.',
      '- GPIO0, GPIO2, GPIO5, GPIO12, GPIO15 là Strapping Pin khi khởi động/nạp code (đặc biệt tránh kéo GPIO12 HIGH khi boot).',
      '- GPIO34, 35, 36 (VP), 39 (VN) chỉ đọc (Input-only) và không có INPUT_PULLUP/INPUT_PULLDOWN nội.',
      '- Dùng ADC1 (GPIO32–39) khi bật Wi-Fi vì ADC2 xung đột với RF Wi-Fi.',
      '- PWM trong ESP32 Arduino Core 3.x dùng ledcAttach(pin, freq, bits) và ledcWrite(pin, duty) (đã bỏ ledcSetup/ledcAttachPin).',
      '- I2C mặc định: GPIO21 (SDA), GPIO22 (SCL). VSPI mặc định: GPIO18 (SCK), 19 (MISO), 23 (MOSI), 5 (CS). UART2: GPIO16 (RX2), 17 (TX2).',
      '- Không bao giờ yêu cầu người dùng nhập API key.',
      params.route ? `Ngữ cảnh trang hiện tại: ${params.route}.` : '',
      params.lessonTitle ? `Bài học hiện tại: ${params.lessonTitle}.` : '',
      params.selectedPin ? `Chân đang được chọn: ${params.selectedPin}.` : '',
      'Trả lời tối đa 3-5 câu rõ ràng, dễ hiểu cho người mới học nhúng.',
    ]
      .filter(Boolean)
      .join('\n');

    const contents: Content[] = [];
    if (Array.isArray(params.history)) {
      for (const msg of params.history.slice(-8)) {
        if (msg && typeof msg.text === 'string' && msg.text.trim().length > 0) {
          contents.push({
            role: msg.isUser ? 'user' : 'model',
            parts: [{ text: msg.text.trim() }],
          });
        }
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: params.query.trim() }],
    });

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.4,
        maxOutputTokens: 512,
        abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      },
    });

    const text = response.text?.trim();
    if (text && text.length > 0) {
      return { reply: text, mode: 'gemini' };
    }
  } catch {
    // Graceful fallback to deterministic built-in local AI (never log API key)
  }

  return { reply: getOfflineCatReply(params), mode: 'offline' };
}

export async function generateQuizQuestions(
  params: GenerateQuizParams = {},
): Promise<{ questions: QuizQuestion[]; mode: AiMode }> {
  const safeCount = Math.min(Math.max(Math.floor(Number(params.count) || 3), 1), 10);
  const topic = normalizeQuizTopic(params.topic);
  const apiKey = resolveApiKey(params.apiKey);

  if (!apiKey) {
    return {
      questions: getOfflineQuizQuestions(params.topic, safeCount),
      mode: 'offline',
    };
  }

  try {
    const ai = createGeminiClient(apiKey);
    const model = getConfiguredGeminiModel(params.model);

    const response = await ai.models.generateContent({
      model,
      contents: `Hãy tạo đúng ${safeCount} câu hỏi trắc nghiệm tiếng Việt về ESP32-DevKitC V1 (Arduino Core 3.x), ưu tiên chủ đề "${topic}". Mỗi câu phải có chính xác 4 lựa chọn, 1 đáp án đúng (correctIndex từ 0 đến 3) và giải thích ngắn gọn chính xác phần cứng.`,
      config: {
        systemInstruction:
          'Bạn là chuyên gia giảng dạy vi điều khiển ESP32 bằng tiếng Việt. Chỉ trả về JSON hợp lệ theo schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ['topic', 'question', 'options', 'correctIndex', 'explanation'],
          },
        },
        temperature: 0.5,
        abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      },
    });

    const rawText = response.text?.trim();
    if (rawText) {
      const parsed = JSON.parse(rawText) as unknown;
      if (Array.isArray(parsed)) {
        const validated: QuizQuestion[] = [];
        for (const item of parsed) {
          if (!item || typeof item !== 'object') continue;
          const record = item as Record<string, unknown>;
          const question = typeof record.question === 'string' ? record.question.trim() : '';
          const explanation =
            typeof record.explanation === 'string' ? record.explanation.trim() : '';
          const options = Array.isArray(record.options)
            ? record.options
                .filter((opt): opt is string => typeof opt === 'string' && opt.trim().length > 0)
                .map((opt) => opt.trim())
            : [];
          const correctIndex =
            typeof record.correctIndex === 'number' ? Math.floor(record.correctIndex) : -1;

          if (
            question.length > 0 &&
            explanation.length > 0 &&
            options.length === 4 &&
            correctIndex >= 0 &&
            correctIndex <= 3
          ) {
            validated.push({
              id: `ai-q-${crypto.randomUUID()}`,
              topic: normalizeQuizTopic(
                typeof record.topic === 'string' ? record.topic : topic,
              ),
              question,
              options,
              correctIndex,
              explanation,
            });
          }
        }

        if (validated.length > 0) {
          if (validated.length >= safeCount) {
            return { questions: validated.slice(0, safeCount), mode: 'gemini' };
          }
          const filler = getOfflineQuizQuestions(topic, safeCount - validated.length);
          return { questions: [...validated, ...filler].slice(0, safeCount), mode: 'gemini' };
        }
      }
    }
  } catch {
    // Graceful fallback to built-in local quiz bank
  }

  return {
    questions: getOfflineQuizQuestions(params.topic, safeCount),
    mode: 'offline',
  };
}

export async function explainCode(
  params: ExplainCodeParams,
): Promise<{ explanation: string; mode: AiMode }> {
  const code = params.code.trim();
  const apiKey = resolveApiKey(params.apiKey);

  if (!apiKey) {
    return {
      explanation: getOfflineCodeExplanation(code, params.question),
      mode: 'offline',
    };
  }

  try {
    const ai = createGeminiClient(apiKey);
    const model = getConfiguredGeminiModel(params.model);

    const promptParts = [
      'Hãy giải thích đoạn code ESP32 Arduino (Core 3.x) dưới đây bằng tiếng Việt rõ ràng, súc tích cho người học. Nêu rõ chức năng chính, chân GPIO sử dụng và lưu ý an toàn phần cứng (3.3V, ADC1/ADC2, Strapping/Flash nếu có).',
      '',
      '```cpp',
      code,
      '```',
    ];
    if (params.question && params.question.trim().length > 0) {
      promptParts.push('', `Câu hỏi thêm của người học: ${params.question.trim()}`);
    }

    const response = await ai.models.generateContent({
      model,
      contents: promptParts.join('\n'),
      config: {
        systemInstruction:
          'Bạn là Mèo Kỹ Sư AI, chuyên gia ESP32-DevKitC V1. Giải thích code mạch nhúng chính xác, thân thiện bằng tiếng Việt. Không bao giờ nhắc người dùng nhập API key.',
        temperature: 0.3,
        maxOutputTokens: 700,
        abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      },
    });

    const text = response.text?.trim();
    if (text && text.length > 0) {
      return { explanation: text, mode: 'gemini' };
    }
  } catch {
    // Graceful fallback to built-in local code explanation
  }

  return {
    explanation: getOfflineCodeExplanation(code, params.question),
    mode: 'offline',
  };
}
