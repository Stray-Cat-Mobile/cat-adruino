import crypto from 'node:crypto';
import process from 'node:process';
import { GoogleGenAI, Type, type Content } from '@google/genai';
import type { AppRoute, ChatMessage, QuizQuestion, QuizTopic } from '../src/types/app.ts';

export type AiMode = 'gemini' | 'offline';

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

function sanitizeApiKey(raw?: string): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_GEMINI_API_KEY') {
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

export function getConfiguredGeminiModel(overrideModel?: string): string {
  if (typeof overrideModel === 'string' && overrideModel.trim().length > 0) {
    return overrideModel.trim();
  }
  const envModel = typeof process.env.GEMINI_MODEL === 'string' ? process.env.GEMINI_MODEL.trim() : '';
  return envModel || DEFAULT_MODEL;
}

export function isGeminiConfigured(overrideKey?: string): boolean {
  return resolveApiKey(overrideKey).length > 0;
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
    topic: 'ADC & DAC',
    question: 'Khi ESP32 đang bật Wi-Fi, nên chọn bộ ADC nào để đọc cảm biến tương tự ổn định?',
    options: ['ADC2 (GPIO4, GPIO12–15)', 'ADC1 (GPIO32 – GPIO39)', 'Chỉ dùng GPIO1 và GPIO3', 'Dùng chân EN'],
    correctIndex: 1,
    explanation: 'ADC2 dùng chung phần cứng RF với Wi-Fi nên sẽ xung đột khi bật mạng. Hãy dùng ADC1 (GPIO32–39).',
  },
  {
    id: 'offline-q4',
    topic: 'ADC & DAC',
    question: 'Hai chân nào trên ESP32 hỗ trợ xuất điện áp tương tự thực (DAC 8-bit)?',
    options: ['GPIO21 và GPIO22', 'GPIO25 và GPIO26', 'GPIO34 và GPIO35', 'GPIO16 và GPIO17'],
    correctIndex: 1,
    explanation: 'ESP32 tích hợp 2 kênh DAC 8-bit thực tại GPIO25 (DAC1) và GPIO26 (DAC2) thông qua hàm dacWrite().',
  },
  {
    id: 'offline-q5',
    topic: 'PWM & Servo',
    question: 'Trong ESP32 Arduino Core 3.x, cặp hàm nào dùng để cấu hình và xuất xung PWM bằng LEDC?',
    options: [
      'ledcSetup() và digitalWrite()',
      'ledcAttach(pin, freq, res) và ledcWrite(pin, duty)',
      'analogWriteFrequency() và pwmStart()',
      'Wire.begin() và Wire.write()',
    ],
    correctIndex: 1,
    explanation: 'Core 3.x dùng ledcAttach(pin, freq, resolution) để gắn chân vào bộ LEDC rồi gọi ledcWrite(pin, duty).',
  },
  {
    id: 'offline-q6',
    topic: 'PWM & Servo',
    question: 'Tần số xung PWM chuẩn để điều khiển động cơ Servo SG90 là bao nhiêu?',
    options: ['50 Hz (chu kỳ 20 ms)', '5000 Hz', '100 kHz', '1 Hz'],
    correctIndex: 0,
    explanation: 'Servo SG90 dùng xung điều khiển 50 Hz (chu kỳ 20 ms) với độ rộng xung từ ~0.5 ms (0°) đến ~2.4 ms (180°).',
  },
  {
    id: 'offline-q7',
    topic: 'I2C / SPI / UART',
    question: 'Hai chân I2C mặc định (SDA, SCL) khi gọi Wire.begin() trên ESP32-DevKitC là gì?',
    options: ['GPIO18 (SDA) và GPIO19 (SCL)', 'GPIO21 (SDA) và GPIO22 (SCL)', 'GPIO16 (SDA) và GPIO17 (SCL)', 'GPIO4 (SDA) và GPIO5 (SCL)'],
    correctIndex: 1,
    explanation: 'Theo mặc định của ESP32 Arduino Wire, GPIO21 là SDA và GPIO22 là SCL.',
  },
  {
    id: 'offline-q8',
    topic: 'I2C / SPI / UART',
    question: 'Nhóm chân VSPI mặc định (SCK, MISO, MOSI, CS) trên ESP32 là bộ chân nào?',
    options: ['GPIO18, 19, 23, 5', 'GPIO21, 22, 1, 3', 'GPIO6, 7, 8, 11', 'GPIO34, 35, 36, 39'],
    correctIndex: 0,
    explanation: 'Bus VSPI mặc định gồm GPIO18 (SCK), GPIO19 (MISO), GPIO23 (MOSI) và GPIO5 (CS).',
  },
  {
    id: 'offline-q9',
    topic: 'Wi-Fi & MQTT',
    question: 'ESP32 chuẩn Wi-Fi tích hợp hỗ trợ băng tần nào?',
    options: ['Chỉ băng tần 5 GHz', 'Băng tần 2.4 GHz (802.11 b/g/n)', 'Cả 2.4 GHz và 6 GHz Wi-Fi 6E', 'Chỉ hỗ trợ Ethernet có dây'],
    correctIndex: 1,
    explanation: 'ESP32 chỉ hỗ trợ Wi-Fi 2.4 GHz 802.11 b/g/n; nếu router phát riêng SSID 5 GHz thì ESP32 không thấy được.',
  },
  {
    id: 'offline-q10',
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
    id: 'offline-q11',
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
    id: 'offline-q12',
    topic: 'Strapping & Flash',
    question: 'Chân Strapping nào dễ gây lỗi không boot được Flash nếu bị cảm biến kéo lên HIGH lúc cấp nguồn?',
    options: ['GPIO32', 'GPIO21', 'GPIO12', 'GPIO23'],
    correctIndex: 2,
    explanation: 'GPIO12 (MTDI) quyết định điện áp Flash (1.8V nếu HIGH, 3.3V nếu LOW). Nếu bị kéo HIGH lúc khởi động, chip có thể lỗi đọc Flash.',
  },
];

function getOfflineCatReply(params: CatReplyParams): string {
  const q = params.query.toLowerCase();
  const pinHint = params.selectedPin ? ` (Chân đang chọn: ${params.selectedPin})` : '';
  const lessonHint = params.lessonTitle ? ` (Bài: ${params.lessonTitle})` : '';

  if (
    q.includes('gpio6') ||
    q.includes('gpio7') ||
    q.includes('gpio8') ||
    q.includes('gpio9') ||
    q.includes('gpio10') ||
    q.includes('gpio11') ||
    q.includes('flash') ||
    q.includes('sd2') ||
    q.includes('sd3') ||
    q.includes('cmd')
  ) {
    return 'Meow! Tuyệt đối tránh dùng GPIO6–GPIO11 (CLK, SD0–SD3, CMD) nhé! Nhóm chân này nối thẳng vào bộ nhớ SPI Flash nội bộ của ESP32, gán nhầm sẽ làm treo hoặc reset chip liên tục.';
  }

  if (
    q.includes('gpio12') ||
    q.includes('gpio15') ||
    q.includes('gpio0') ||
    q.includes('strapping') ||
    q.includes('boot') ||
    q.includes('nạp code')
  ) {
    return 'Cẩn thận Strapping Pin nhé! GPIO0, GPIO2, GPIO5, GPIO12 và GPIO15 quyết định chế độ boot và điện áp Flash lúc khởi động. Đặc biệt tránh kéo GPIO12 lên HIGH khi cấp nguồn kẻo lỗi boot Flash!';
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
    return 'Nhóm GPIO34, GPIO35, GPIO36 (VP) và GPIO39 (VN) là các chân chỉ đọc (Input-only): không xuất OUTPUT được và không có trở kéo nội INPUT_PULLUP. Nếu cần nút bấm kéo nội, hãy chọn GPIO4, GPIO13, GPIO14 hoặc GPIO32!';
  }

  if (q.includes('adc') || q.includes('analog') || q.includes('biến trở')) {
    return 'Khi đọc cảm biến analog có bật Wi-Fi, luôn ưu tiên ADC1 (GPIO32–GPIO39) nhé! Bộ ADC2 (GPIO0, 2, 4, 12–15, 25–27) dùng chung phần cứng với khối RF Wi-Fi nên sẽ báo lỗi xung đột.';
  }

  if (q.includes('dac') || q.includes('gpio25') || q.includes('gpio26')) {
    return 'ESP32 có 2 chân xuất tín hiệu tương tự thực (DAC 8-bit, 0–255 ứng với 0–3.3V) là GPIO25 (DAC1) và GPIO26 (DAC2). Bạn gọi hàm dacWrite(25, giá_trị) là xuất được ngay!';
  }

  if (q.includes('touch') || q.includes('chạm') || q.includes('cảm ứng')) {
    return 'ESP32 hỗ trợ 10 chân cảm ứng điện dung qua touchRead(pin), phổ biến nhất là GPIO4 (T0), GPIO27 (T7), GPIO32 (T9), GPIO33 (T8). Giá trị sẽ giảm rõ rệt khi bạn chạm tay vào dây đồng nối với chân đó!';
  }

  if (q.includes('pwm') || q.includes('ledc') || q.includes('servo') || q.includes('sg90')) {
    return 'Với ESP32 Arduino Core 3.x, dùng bộ LEDC phần cứng rất gọn: gọi ledcAttach(pin, freq, resolution) trong setup() rồi ledcWrite(pin, duty). Đèn LED thường dùng 5000 Hz (8-bit, 0–255), còn Servo SG90 dùng 50 Hz (16-bit)!';
  }

  if (q.includes('i2c') || q.includes('oled') || q.includes('ssd1306') || q.includes('21') || q.includes('22') || q.includes('0x3c')) {
    return 'Bus I2C mặc định trên ESP32 là GPIO21 (SDA) và GPIO22 (SCL), gọi bằng Wire.begin(21, 22). Nếu màn hình OLED chưa sáng, kiểm tra nguồn 3.3V, mass chung GND và chạy I2C Scanner để xác nhận địa chỉ 0x3C hoặc 0x3D nhé!';
  }

  if (q.includes('spi') || q.includes('vspi') || q.includes('18') || q.includes('19') || q.includes('23')) {
    return 'Bus VSPI tốc độ cao mặc định gồm GPIO18 (SCK), GPIO19 (MISO), GPIO23 (MOSI) và GPIO5 (CS). Rất thích hợp cho màn hình TFT hoặc thẻ nhớ SD!';
  }

  if (q.includes('uart') || q.includes('serial2') || q.includes('16') || q.includes('17')) {
    return 'UART0 (GPIO1/TX0, GPIO3/RX0) dành cho nạp code và Serial Monitor. Để nối module GPS hoặc SIM/RS485, hãy dùng UART2 ở GPIO16 (RX2) và GPIO17 (TX2) với Serial2.begin(9600, SERIAL_8N1, 16, 17).';
  }

  if (q.includes('dht') || q.includes('nhiệt') || q.includes('độ ẩm')) {
    return 'Khi nối DHT22 vào GPIO4: cấp VCC từ chân 3V3, nối GND chung, và mắc điện trở kéo lên 10kΩ từ DATA lên 3.3V (nếu dùng cảm biến 4 chân trần). Nhớ đọc cách nhau ít nhất 2000ms để không bị NaN!';
  }

  if (q.includes('wifi') || q.includes('wi-fi') || q.includes('mqtt') || q.includes('webserver') || q.includes('brownout')) {
    return 'ESP32 chỉ hỗ trợ Wi-Fi 2.4 GHz và tiêu thụ dòng đỉnh ~300–500mA khi phát sóng. Hãy dùng cáp USB tốt (hoặc nguồn ngoài 5V ổn định vào VIN) để tránh lỗi Brownout detector, và dùng millis() thay cho delay() dài khi chạy WebServer/MQTT!';
  }

  if (q.includes('led') || q.includes('điện trở') || q.includes('220') || q.includes('3.3v') || q.includes('5v')) {
    return 'Toàn bộ GPIO của ESP32 chạy mức 3.3V (dòng khuyến nghị ≤ 20mA, tối đa 40mA). Khi nối LED thường, hãy mắc nối tiếp điện trở 220Ω–330Ω để bảo vệ cả LED lẫn chân vi điều khiển, và không bao giờ đưa 5V trực tiếp vào GPIO!';
  }

  if (params.selectedPin) {
    return `Meow! Với chân ${params.selectedPin}, bạn hãy kiểm tra kỹ bảng thông số: logic 3.3V, xem có thuộc nhóm Input-only (34–39), Strapping (0, 2, 5, 12, 15) hay Flash (6–11) không nhé. Nếu hỏi cụ thể hơn về ${params.selectedPin}, mình sẽ giải thích chi tiết!`;
  }

  if (params.route === 'pinout') {
    return `Meow! Đang xem Sơ đồ 38 chân ESP32-DevKitC V1${pinHint}: bạn có thể hỏi mình về ADC1 vs ADC2, chân I2C/SPI/UART, hoặc nhóm chân Flash/Strapping cần tránh nhé!`;
  }
  if (params.route === 'lab') {
    return `Meow! Trong phòng Thực hành mạch${lessonHint}: luôn nối chung GND, kiểm tra nguồn 3.3V trước khi cấp điện, và xem log ở Serial Monitor tốc độ 115200 baud nhé!`;
  }
  if (params.route === 'lesson') {
    return `Meow! Ở bài học này${lessonHint}, bạn có thể hỏi mình giải thích từng dòng code C++/Arduino, công thức điện trở 3.3V, hoặc cách đấu dây an toàn nhé!`;
  }

  return `Meow! Mình đang chạy ở chế độ Trợ lý Offline cho câu hỏi "${params.query.trim()}"${pinHint}${lessonHint}. Bạn có thể hỏi cụ thể về GPIO, ADC1/ADC2, PWM LEDC, I2C (21/22), DHT22, Strapping Pin hoặc Wi-Fi/MQTT để mình giải thích ngay!`;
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

  if (/ledcAttach|ledcWrite|ledcSetup/i.test(code)) {
    highlights.push(
      '• **PWM phần cứng (LEDC)**: Code sử dụng bộ LEDC của ESP32. Trong Arduino Core 3.x, `ledcAttach(pin, freq, resolution)` gắn trực tiếp chân GPIO với tần số & độ phân giải, sau đó `ledcWrite(pin, duty)` thay đổi độ rộng xung mượt mà.',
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
  if (/Wire\.begin|SSD1306|0x3C/i.test(code)) {
    highlights.push(
      '• **Giao tiếp I2C**: `Wire.begin(21, 22)` khởi tạo bus hai dây với SDA = GPIO21 và SCL = GPIO22. Địa chỉ OLED SSD1306 phổ biến là `0x3C`.',
    );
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
      '• **Cảm biến DHT22**: Đọc nhiệt độ/độ ẩm qua giao thức 1-Wire; cần kiểm tra `isnan()` và giữ chu kỳ đọc tối thiểu 2000ms.',
    );
  }
  if (/WiFi\.begin|WebServer|PubSubClient|client\.publish/i.test(code)) {
    highlights.push(
      '• **Kết nối Wi-Fi / IoT**: ESP32 kết nối Wi-Fi 2.4 GHz. Đảm bảo nguồn USB ổn định và tránh `delay()` dài chặn vòng lặp mạng.',
    );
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

  if (/\b(6|7|8|9|10|11)\b/.test(code) && /GPIO(6|7|8|9|10|11)|pinMode\(\s*(6|7|8|9|10|11)\b/i.test(code)) {
    warnings.push(
      '⚠️ **Cảnh báo Flash Pin**: Phát hiện tham chiếu tới GPIO6–GPIO11. Các chân này nối với SPI Flash nội bộ — không nên dùng cho ngoại vi!',
    );
  }
  if (/pinMode\(\s*(34|35|36|39)\s*,\s*(OUTPUT|INPUT_PULLUP)/i.test(code)) {
    warnings.push(
      '⚠️ **Cảnh báo Input-Only**: GPIO34–39 chỉ hỗ trợ `INPUT` thuần, không xuất `OUTPUT` và không có `INPUT_PULLUP` nội.',
    );
  }
  if (/GPIO12|\(\s*12\s*,/i.test(code)) {
    warnings.push(
      '⚠️ **Lưu ý Strapping Pin**: GPIO12 ảnh hưởng điện áp Flash khi boot; tránh để mạch ngoài kéo chân này lên HIGH khi cấp nguồn.',
    );
  }

  if (highlights.length === 0) {
    highlights.push(
      '• Đoạn mã thực hiện logic điều khiển cho ESP32 ở mức điện áp chuẩn 3.3V. Hãy kiểm tra phần `setup()` để xem cấu hình chân/ngoại vi và `loop()` để theo dõi chu kỳ thực thi.',
    );
  }

  const parts = ['**Giải thích nhanh từ Mèo Kỹ Sư (Offline):**', ...highlights];
  if (warnings.length > 0) {
    parts.push('', ...warnings);
  }
  if (question && question.trim().length > 0) {
    parts.push(
      '',
      `**Trả lời câu hỏi "${question.trim()}":** Kiểm tra kỹ chân GPIO đang gán trong code so với bảng sơ đồ 38 chân ESP32-DevKitC V1 (3.3V, tránh GPIO6–11, ưu tiên ADC1 nếu dùng Wi-Fi).`,
    );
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
    const ai = new GoogleGenAI({ apiKey });
    const model = getConfiguredGeminiModel(params.model);

    const systemInstruction = [
      'Bạn là Mèo Kỹ Sư AI — trợ lý học phần cứng ESP32-DevKitC V1 (ESP32-WROOM-32, Arduino Core 3.x) nói tiếng Việt thân thiện, chính xác và ngắn gọn.',
      'Quy tắc kỹ thuật cốt lõi:',
      '- Toàn bộ GPIO ESP32 dùng logic 3.3V (tuyệt đối không cấp 5V vào GPIO).',
      '- GPIO6–GPIO11 nối với SPI Flash nội bộ: tuyệt đối tránh dùng.',
      '- GPIO0, GPIO2, GPIO5, GPIO12, GPIO15 là Strapping Pin khi khởi động/nạp code.',
      '- GPIO34, 35, 36 (VP), 39 (VN) chỉ đọc (Input-only) và không có INPUT_PULLUP/INPUT_PULLDOWN nội.',
      '- Dùng ADC1 (GPIO32–39) khi bật Wi-Fi vì ADC2 xung đột với RF Wi-Fi.',
      '- PWM trong ESP32 Arduino Core 3.x dùng ledcAttach(pin, freq, bits) và ledcWrite(pin, duty).',
      '- I2C mặc định: GPIO21 (SDA), GPIO22 (SCL). VSPI mặc định: GPIO18 (SCK), 19 (MISO), 23 (MOSI), 5 (CS). UART2: GPIO16 (RX2), 17 (TX2).',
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
    // Graceful fallback to deterministic offline response (never log API key)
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
    const ai = new GoogleGenAI({ apiKey });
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
    // Graceful fallback to offline quiz bank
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
    const ai = new GoogleGenAI({ apiKey });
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
          'Bạn là Mèo Kỹ Sư AI, chuyên gia ESP32-DevKitC V1. Giải thích code mạch nhúng chính xác, thân thiện bằng tiếng Việt.',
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
    // Graceful fallback to offline code explanation
  }

  return {
    explanation: getOfflineCodeExplanation(code, params.question),
    mode: 'offline',
  };
}
