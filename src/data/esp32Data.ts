import type {
  AchievementDef,
  AppRoute,
  Chapter,
  CheckpointQuestion,
  LabProject,
  Lesson,
  PinInfo,
  QuizQuestion,
  QuizTopic,
  SimulatorType,
  WiringRow,
} from '../types/app';

export type {
  AchievementDef,
  AppRoute,
  Chapter,
  ChatMessage,
  CheckpointQuestion,
  CodeFillExercise,
  DailyXpGoalOption,
  LabProject,
  LabRunRecord,
  LearningGoal,
  Lesson,
  MatchPairItem,
  MatchPairsExercise,
  McqExercise,
  PersistedProgress,
  PinInfo,
  PinPickExercise,
  PinSafety,
  PinTag,
  PracticeExercise,
  PracticeExerciseType,
  PracticeStage,
  QuizAttempt,
  QuizQuestion,
  QuizTopic,
  ServerHealth,
  SimulatorType,
  StageProgressRecord,
  TrueFalseExercise,
  UserSettings,
  WiringRow,
} from '../types/app';

export { PRACTICE_STAGES } from './practiceStages';


export const ASSETS = {
  mascot2d: '/src/assets/images/engineer_cat_mascot.jpg',
  mascot3d: '/src/assets/images/engineer_cat_3d.jpg',
  dht22Diagram: '/src/assets/images/dht22_wiring_diagram.jpg',
};

export const LESSONS: Lesson[] = [
  {
    id: 'lesson-1',
    chapterNumber: 1,
    lessonNumber: 1,
    shortTitle: 'Kiến trúc ESP32 & 3.3V',
    title: 'Tổng quan lõi kép Xtensa LX6 & 3.3V',
    duration: '8 phút',
    specs: ['Dual-Core 240MHz', 'Logic 3.3V', '8 phút'],
    catTip:
      'ESP32 dùng điện áp logic 3.3V cho mọi chân GPIO. Không bao giờ cấp trực tiếp 5V vào chân tín hiệu nhé!',
    theoryHeading: 'Kiến trúc phần cứng ESP32-WROOM-32',
    theoryBody:
      'ESP32 sở hữu 2 nhân xử lý Xtensa LX6 chạy tới 240 MHz, tích hợp sẵn Wi-Fi 802.11 b/g/n và Bluetooth Low Energy. Khác với Arduino Uno (5V), toàn bộ chân I/O của ESP32 hoạt động ở mức 3.3V với dòng tối đa khuyến nghị 40mA mỗi chân.',
    statBoxes: [
      { label: 'Xung nhịp', value: '240 MHz' },
      { label: 'Logic I/O', value: '3.3V' },
      { label: 'SRAM', value: '520 KB' },
    ],
    simulatorType: 'blink',
    simulatorTitle: 'Mô phỏng nháy LED Onboard (GPIO2)',
    codeFile: 'blink_info.ino · ESP32 Core 3.x',
    code: `void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  Serial.printf("Chip model: %s\\n", ESP.getChipModel());
}

void loop() {
  digitalWrite(2, !digitalRead(2));
  delay(500);
}`,
    wiringRows: [
      { pin: 'VIN / USB', target: 'Nguồn 5V từ cáp USB máy tính', wireColor: '#DC2626', isPrimary: true },
      { pin: 'GPIO2', target: 'LED tích hợp sẵn trên bo DevKitC', wireColor: '#0284C7' },
      { pin: 'GND', target: 'Mass chung toàn mạch (0V)', wireColor: '#374151' },
    ],
    wiringNote:
      'Lưu ý: Cấp nguồn qua cổng Micro-USB/Type-C đã có mạch hạ áp AMS1117 xuống 3.3V an toàn cho chip.',
    checkpoint: {
      question: 'Mức điện áp logic chuẩn của các chân GPIO trên ESP32-DevKitC V1 là bao nhiêu?',
      options: ['5.0V giống Arduino Uno', '3.3V (tuyệt đối không cấp 5V vào GPIO)', '1.8V cố định cho mọi chân', '12V để kéo trực tiếp rơ-le'],
      correctIndex: 1,
      explanation:
        'Tất cả chân GPIO của ESP32 hoạt động ở mức logic 3.3V. Cấp 5V trực tiếp vào chân GPIO có thể làm hỏng chip.',
    },
  },
  {
    id: 'lesson-2',
    chapterNumber: 1,
    lessonNumber: 2,
    shortTitle: 'Nút bấm INPUT_PULLUP',
    title: 'Đọc nút bấm với INPUT_PULLUP',
    duration: '10 phút',
    specs: ['GPIO4 / GPIO14', 'Trở kéo nội', '10 phút'],
    catTip:
      'Chế độ INPUT_PULLUP bật điện trở kéo lên nội ~45kΩ giúp tránh nhiễu trôi trạng thái mà không cần điện trở ngoài.',
    theoryHeading: 'Ngõ vào số & Chống trôi (Floating)',
    theoryBody:
      'Khi đọc nút bấm nối về GND, chân GPIO nếu để lơ lửng sẽ đọc sai giá trị do nhiễu điện từ. Kích hoạt INPUT_PULLUP giữ chân ở mức HIGH (1) khi thả nút và xuống LOW (0) khi nhấn. Lưu ý các chân chỉ đọc (GPIO34–GPIO39) không có trở kéo nội.',
    statBoxes: [
      { label: 'Mức nhả', value: 'HIGH (1)' },
      { label: 'Mức nhấn', value: 'LOW (0)' },
      { label: 'Trở nội', value: '~45 kΩ' },
    ],
    simulatorType: 'button',
    simulatorTitle: 'Mô phỏng nút nhấn INPUT_PULLUP (GPIO4)',
    codeFile: 'button_pullup.ino · ESP32 Core 3.x',
    code: `const int BTN_PIN = 4;
const int LED_PIN = 2;

void setup() {
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  bool pressed = (digitalRead(BTN_PIN) == LOW);
  digitalWrite(LED_PIN, pressed ? HIGH : LOW);
}`,
    wiringRows: [
      { pin: 'GPIO4', target: 'Một chân của nút nhấn 4 chân', wireColor: '#0284C7', isPrimary: true },
      { pin: 'GND', target: 'Chân đối diện của nút nhấn', wireColor: '#374151' },
    ],
    wiringNote:
      'Không dùng GPIO34, 35, 36, 39 cho INPUT_PULLUP vì 4 chân này chỉ hỗ trợ ngõ vào thuần và thiếu mạch pull-up nội.',
    checkpoint: {
      question: 'Khi khai báo pinMode(4, INPUT_PULLUP) và nối nút nhấn giữa GPIO4 với GND, giá trị digitalRead(4) lúc NHẤN nút là gì?',
      options: ['LOW (0)', 'HIGH (1)', 'Ngẫu nhiên do nhiễu trôi', '255 theo chuẩn PWM'],
      correctIndex: 0,
      explanation:
        'Trở kéo lên nội giữ chân ở HIGH lúc nhả nút; khi nhấn nút, chân nối thẳng xuống GND nên đọc về mức LOW (0).',
    },
  },
  {
    id: 'lesson-3',
    chapterNumber: 2,
    lessonNumber: 3,
    shortTitle: 'Điều chế xung PWM',
    title: 'Điều chế xung PWM với LEDC',
    duration: '10 phút',
    specs: ['16 Kênh PWM', '5000 Hz · 8-bit', '10 phút'],
    catTip: 'Dùng bộ LEDC phần cứng giúp xung PWM mượt hơn hẳn analogWrite()!',
    theoryHeading: 'Bộ điều khiển LEDC trên ESP32',
    theoryBody:
      'Khác với Arduino Uno dùng analogWrite() cố định, ESP32 dùng ngoại vi phần cứng LEDC với 16 kênh độc lập. Bạn có thể gán PWM lên hầu hết các chân GPIO hỗ trợ Output.',
    statBoxes: [
      { label: 'Tần số', value: '5000 Hz' },
      { label: 'Phân giải', value: '8-bit' },
      { label: 'Giá trị', value: '0 – 255' },
    ],
    simulatorType: 'pwm',
    simulatorTitle: 'Mô phỏng độ sáng LED PWM (GPIO2)',
    hasPwmSimulator: true,
    codeFile: 'pwm_led.ino · ESP32 Core 3.x',
    code: `const int LED_PIN = 2;

void setup() {
  // Gắn chân GPIO2 vào PWM 5kHz, 8-bit
  ledcAttach(LED_PIN, 5000, 8);
}

void loop() {
  for (int duty = 0; duty <= 255; duty += 5) {
    ledcWrite(LED_PIN, duty);
    delay(20);
  }
}`,
    wiringRows: [
      { pin: 'GPIO2', target: 'Điện trở 220 Ω → Chân dài LED (+)', wireColor: '#0284C7', isPrimary: true },
      { pin: 'GND', target: 'Chân ngắn LED (−)', wireColor: '#374151' },
    ],
    wiringNote:
      'Lưu ý: Điện áp ra trên GPIO2 là 3.3V. Luôn mắc nối tiếp điện trở hạn dòng 220 Ω để bảo vệ chân vi điều khiển.',
    checkpoint: {
      question: 'Với ledcAttach(2, 5000, 8), giá trị duty truyền vào ledcWrite(2, duty) để LED sáng 50% là khoảng bao nhiêu?',
      options: ['50', '128', '512', '4095'],
      correctIndex: 1,
      explanation:
        'Độ phân giải 8-bit có miền giá trị từ 0 đến 255 (2^8 - 1), nên mức 50% tương ứng xấp xỉ 128.',
    },
  },
  {
    id: 'lesson-4',
    chapterNumber: 2,
    lessonNumber: 4,
    shortTitle: 'Đọc ADC1 & Cảm biến tương tự',
    title: 'Đọc cảm biến Analog bằng ADC1',
    duration: '12 phút',
    specs: ['ADC 12-bit', '0 – 4095', '12 phút'],
    catTip: 'Luôn ưu tiên dùng ADC1 (GPIO32–GPIO39) cho cảm biến analog vì ADC2 bị khóa khi bật Wi-Fi!',
    theoryHeading: 'Chuyển đổi tương tự sang số 12-bit',
    theoryBody:
      'ESP32 có hai bộ ADC 12-bit (giá trị từ 0 đến 4095 tương ứng 0V đến ~3.3V). Bộ ADC2 chia sẻ phần cứng với khối RF Wi-Fi nên sẽ báo lỗi khi đọc lúc kết nối mạng. Hãy chọn GPIO32, GPIO33, GPIO34 hoặc GPIO36 thuộc ADC1.',
    statBoxes: [
      { label: 'Độ phân giải', value: '12-bit' },
      { label: 'Miền đọc', value: '0 – 4095' },
      { label: 'Ưu tiên', value: 'ADC1' },
    ],
    simulatorType: 'adc',
    simulatorTitle: 'Mô phỏng biến trở Analog ADC1 (GPIO34)',
    codeFile: 'adc_sensor.ino · ESP32 Core 3.x',
    code: `const int POT_PIN = 34;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  int raw = analogRead(POT_PIN);
  float volt = (raw / 4095.0) * 3.3;
  Serial.printf("ADC: %d | Volt: %.2fV\\n", raw, volt);
  delay(250);
}`,
    wiringRows: [
      { pin: '3V3', target: 'Chân VCC biến trở / cảm biến', wireColor: '#DC2626', isPrimary: true },
      { pin: 'GPIO34', target: 'Chân tín hiệu giữa (SIG / OUT)', wireColor: '#D97706' },
      { pin: 'GND', target: 'Chân GND biến trở', wireColor: '#374151' },
    ],
    wiringNote:
      'Không đưa điện áp vượt quá 3.3V vào chân ADC để tránh sai lệch giá trị hoặc hỏng mạch đầu vào.',
    checkpoint: {
      question: 'Vì sao nên nối biến trở vào GPIO34 (ADC1) thay vì GPIO4 (ADC2) trong dự án IoT có dùng Wi-Fi?',
      options: [
        'GPIO34 hỗ trợ xuất áp 5V mạnh hơn',
        'ADC2 dùng chung phần cứng RF nên bị khóa khi bật Wi-Fi, còn ADC1 luôn hoạt động',
        'GPIO34 có trở kéo lên nội mạnh hơn GPIO4',
        'GPIO4 không hỗ trợ đọc analog trên ESP32',
      ],
      correctIndex: 1,
      explanation:
        'Khối Wi-Fi chiếm quyền điều khiển bộ ADC2 khi hoạt động. Bộ ADC1 (GPIO32–GPIO39) độc lập hoàn toàn nên đọc analog ổn định cả khi bật Wi-Fi.',
    },
  },
  {
    id: 'lesson-5',
    chapterNumber: 2,
    lessonNumber: 5,
    shortTitle: 'Đọc nhiệt ẩm DHT22',
    title: 'Đọc nhiệt độ & độ ẩm DHT22 qua GPIO4',
    duration: '15 phút',
    specs: ['GPIO4 · 1-Wire', 'DHT22 / AM2302', '15 phút'],
    catTip:
      'Cảm biến DHT22 cần điện trở kéo lên 10kΩ từ chân DATA lên 3.3V nếu dùng loại cảm biến trần 4 chân.',
    theoryHeading: 'Giao thức 1-Wire đơn dây với DHT22',
    theoryBody:
      'DHT22 giao tiếp qua một đường dữ liệu duy nhất với chu kỳ lấy mẫu tối thiểu 2 giây/lần. Trên ESP32, chân GPIO4 ổn định cho giao thức định thời vi giây và không vướng xung đột khởi động.',
    statBoxes: [
      { label: 'Nguồn cấp', value: '3.3V' },
      { label: 'Chân DATA', value: 'GPIO4' },
      { label: 'Chu kỳ', value: '2000 ms' },
    ],
    simulatorType: 'dht22',
    simulatorTitle: 'Mô phỏng cảm biến nhiệt ẩm DHT22 (GPIO4)',
    codeFile: 'dht22_reader.ino · DHT sensor library',
    code: `#include <DHT.h>
#define DHTPIN 4
#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    Serial.printf("Nhiet do: %.1f C | Do am: %.1f%%\\n", t, h);
  }
  delay(2000);
}`,
    wiringRows: [
      { pin: '3V3', target: 'Chân VCC (+) của cảm biến DHT22', wireColor: '#DC2626', isPrimary: true },
      { pin: 'GPIO4', target: 'Chân DATA (kèm trở kéo 10kΩ lên 3.3V)', wireColor: '#15803D' },
      { pin: 'GND', target: 'Chân GND (−) của cảm biến', wireColor: '#374151' },
    ],
    wiringNote:
      'Khoảng thời gian giữa hai lần đọc DHT22 tối thiểu là 2 giây để tránh trả về giá trị NaN.',
    checkpoint: {
      question: 'Nếu cảm biến DHT22 liên tục trả về NaN khi đọc mỗi 200ms, nguyên nhân phổ biến nhất là gì?',
      options: [
        'Tốc độ đọc quá nhanh (DHT22 cần tối thiểu 2 giây giữa mỗi lần đo) hoặc thiếu trở kéo lên DATA',
        'Chân GPIO4 không hỗ trợ giao tiếp số',
        'Cần cấp nguồn 12V cho cảm biến DHT22',
        'Phải gọi Wire.begin() trước khi đọc DHT22',
      ],
      correctIndex: 0,
      explanation:
        'DHT22 có chu kỳ lấy mẫu tối thiểu 2 giây (2000ms) và cần điện trở kéo lên (4.7kΩ–10kΩ) từ chân DATA lên 3.3V để đường truyền ổn định.',
    },
  },
  {
    id: 'lesson-6',
    chapterNumber: 3,
    lessonNumber: 1,
    shortTitle: 'Quét địa chỉ I2C & OLED',
    title: 'Quét địa chỉ I2C trên GPIO21 & GPIO22',
    duration: '15 phút',
    specs: ['I2C · GPIO21 / 22', 'Địa chỉ 0x3C', '15 phút'],
    catTip:
      'Nếu màn hình OLED không lên hình, hãy chạy đoạn code I2C Scanner trước để kiểm tra đúng địa chỉ 0x3C hay 0x3D nhé!',
    theoryHeading: 'Bus giao tiếp hai dây I2C mặc định',
    theoryBody:
      'ESP32 mặc định gán SDA vào GPIO21 và SCL vào GPIO22. Giao thức I2C cho phép nhiều thiết bị như OLED SSD1306, cảm biến BME280 cùng nối chung 2 dây nhờ mỗi thiết bị có một địa chỉ 7-bit riêng biệt.',
    statBoxes: [
      { label: 'SDA', value: 'GPIO21' },
      { label: 'SCL', value: 'GPIO22' },
      { label: 'Tốc độ', value: '400 kHz' },
    ],
    simulatorType: 'i2c',
    simulatorTitle: 'Mô phỏng I2C Bus & Màn hình OLED 0x3C',
    codeFile: 'oled_i2c.ino · Adafruit SSD1306',
    code: `#include <Wire.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Wire.begin(21, 22);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 10);
  display.println("ESP32 Lab Ready!");
  display.display();
}

void loop() {}`,
    wiringRows: [
      { pin: 'GPIO21 (SDA)', target: 'Chân SDA trên màn hình OLED / BME280', wireColor: '#0284C7', isPrimary: true },
      { pin: 'GPIO22 (SCL)', target: 'Chân SCL trên màn hình OLED / BME280', wireColor: '#D97706' },
      { pin: '3V3 / GND', target: 'Cấp nguồn 3.3V và nối chung Mass', wireColor: '#DC2626' },
    ],
    wiringNote:
      'Đa số module OLED 0.96 inch đã hàn sẵn trở kéo lên 4.7kΩ trên mạch, không cần lắp thêm trở ngoài.',
    checkpoint: {
      question: 'Cặp chân mặc định cho SDA và SCL khi gọi Wire.begin() trên ESP32-DevKitC V1 là gì?',
      options: ['GPIO18 (SDA) & GPIO19 (SCL)', 'GPIO21 (SDA) & GPIO22 (SCL)', 'GPIO16 (SDA) & GPIO17 (SCL)', 'GPIO34 (SDA) & GPIO35 (SCL)'],
      correctIndex: 1,
      explanation:
        'Thư viện Wire trên ESP32 mặc định dùng GPIO21 cho SDA và GPIO22 cho SCL. Đa số màn hình OLED SSD1306 dùng địa chỉ 0x3C.',
    },
  },
  {
    id: 'lesson-7',
    chapterNumber: 3,
    lessonNumber: 2,
    shortTitle: 'Giao tiếp SPI với VSPI',
    title: 'Giao tiếp SPI tốc độ cao với VSPI',
    duration: '14 phút',
    specs: ['VSPI · 4 dây', 'GPIO18 / 19 / 23', '14 phút'],
    catTip:
      'VSPI dùng bộ chân 18 (SCK), 19 (MISO), 23 (MOSI) và 5 (CS) — rất lý tưởng cho màn hình TFT màu và thẻ nhớ microSD.',
    theoryHeading: 'Chuẩn truyền dữ liệu đồng bộ VSPI',
    theoryBody:
      'Khác với I2C, SPI sử dụng 4 đường truyền tách biệt để gửi và nhận dữ liệu song công ở tốc độ hàng chục MHz. Trên ESP32-WROOM, bus VSPI được khuyến nghị thay vì HSPI để tránh chạm chân Flash hoặc Strapping.',
    statBoxes: [
      { label: 'SCK', value: 'GPIO18' },
      { label: 'MISO / MOSI', value: '19 / 23' },
      { label: 'CS', value: 'GPIO5' },
    ],
    simulatorType: 'spi',
    simulatorTitle: 'Mô phỏng truyền khung VSPI (SCK / MOSI / MISO)',
    codeFile: 'vspi_init.ino · SPI.h',
    code: `#include <SPI.h>

const int CS_PIN = 5;

void setup() {
  Serial.begin(115200);
  SPI.begin(18, 19, 23, CS_PIN);
  pinMode(CS_PIN, OUTPUT);
  digitalWrite(CS_PIN, HIGH);
}

void loop() {
  digitalWrite(CS_PIN, LOW);
  byte res = SPI.transfer(0x9F);
  digitalWrite(CS_PIN, HIGH);
  delay(1000);
}`,
    wiringRows: [
      { pin: 'GPIO18', target: 'Chân SCK / CLK của module SPI', wireColor: '#D97706', isPrimary: true },
      { pin: 'GPIO23', target: 'Chân MOSI / DIN', wireColor: '#0284C7' },
      { pin: 'GPIO19', target: 'Chân MISO / DOUT', wireColor: '#15803D' },
      { pin: 'GPIO5', target: 'Chân CS / SS chọn thiết bị', wireColor: '#7C3AED' },
    ],
    wiringNote:
      'Dùng riêng mỗi thiết bị SPI một chân CS khác nhau nếu gắn nhiều module trên cùng bus VSPI.',
    checkpoint: {
      question: 'Khi gắn đồng thời cả màn hình TFT và thẻ nhớ microSD lên cùng bus VSPI (18, 19, 23), bạn cần tách riêng đường tín hiệu nào?',
      options: ['Tách riêng chân CS (Chip Select) cho từng module', 'Tách riêng chân GND không nối chung', 'Bắt buộc dùng địa chỉ 0x3C và 0x3D', 'Nối chéo MOSI với SCK'],
      correctIndex: 0,
      explanation:
        'Các thiết bị SPI dùng chung SCK, MOSI và MISO, nhưng mỗi thiết bị phải có chân CS (Chip Select) riêng để kéo LOW khi giao tiếp.',
    },
  },
  {
    id: 'lesson-8',
    chapterNumber: 3,
    lessonNumber: 3,
    shortTitle: 'Debug UART & Serial2',
    title: 'Debug qua UART & Serial Monitor',
    duration: '10 phút',
    specs: ['UART0 / UART2', '115200 bps', '10 phút'],
    catTip:
      'Giữ nguyên UART0 để debug qua USB, còn khi giao tiếp GPS hay SIM module hãy dùng HardwareSerial(2) trên GPIO16 & GPIO17!',
    theoryHeading: 'Ba bộ UART phần cứng linh hoạt',
    theoryBody:
      'ESP32 có 3 bộ UART phần cứng (UART0, UART1, UART2). UART0 nối sẵn tới chip chuyển USB-UART để nạp code và debug. UART2 (RX=16, TX=17) là lựa chọn an toàn nhất để nối cảm biến RS485, GPS hoặc DFPlayer.',
    statBoxes: [
      { label: 'Baudrate', value: '115200' },
      { label: 'RX2', value: 'GPIO16' },
      { label: 'TX2', value: 'GPIO17' },
    ],
    simulatorType: 'uart',
    simulatorTitle: 'Mô phỏng cầu nối Serial2 UART (GPIO16 / 17)',
    codeFile: 'uart2_bridge.ino · HardwareSerial',
    code: `void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);
  Serial.println("UART2 san sang nhan du lieu!");
}

void loop() {
  while (Serial2.available()) {
    char c = Serial2.read();
    Serial.print(c);
  }
}`,
    wiringRows: [
      { pin: 'GPIO16 (RX2)', target: 'Nối chéo vào chân TX của thiết bị ngoài', wireColor: '#15803D', isPrimary: true },
      { pin: 'GPIO17 (TX2)', target: 'Nối chéo vào chân RX của thiết bị ngoài', wireColor: '#0284C7' },
      { pin: 'GND', target: 'Nối chung GND giữa hai bo mạch', wireColor: '#374151' },
    ],
    wiringNote:
      'Luôn đấu chéo TX → RX và RX → TX. Nếu thiết bị ngoài xuất 5V TX, cần cầu chia áp xuống 3.3V trước khi vào GPIO16.',
    checkpoint: {
      question: 'Tại sao khi nối module GPS hoặc SIM vào ESP32 ta nên dùng UART2 (GPIO16/17) thay vì UART0 (GPIO1/3)?',
      options: [
        'UART0 chỉ truyền được tốc độ 300 bps',
        'UART0 dùng chung đường nạp code và debug USB nên gắn ngoại vi dễ gây lỗi nạp code',
        'UART2 chạy trực tiếp ở mức điện áp 12V',
        'GPIO1 và GPIO3 là chân Input-Only',
      ],
      correctIndex: 1,
      explanation:
        'UART0 (GPIO1 TX0, GPIO3 RX0) nối tới chip USB-UART trên bo. Dùng UART2 (GPIO16 RX2, GPIO17 TX2) giúp debug và nạp firmware luôn thông suốt.',
    },
  },
  {
    id: 'lesson-9',
    chapterNumber: 4,
    lessonNumber: 1,
    shortTitle: 'Kết nối Wi-Fi STA',
    title: 'Kết nối Wi-Fi STA & xử lý mất mạng',
    duration: '14 phút',
    specs: ['Wi-Fi 2.4GHz', 'Auto Reconnect', '14 phút'],
    catTip:
      'ESP32 chỉ hỗ trợ băng tần Wi-Fi 2.4 GHz! Đừng quên bật tự kết nối lại khi router khởi động lại nhé.',
    theoryHeading: 'Chế độ Station (STA) ổn định',
    theoryBody:
      'Ở chế độ WIFI_STA, ESP32 đóng vai trò thiết bị khách kết nối vào bộ phát Wi-Fi trong nhà. Việc theo dõi sự kiện WiFi.status() hoặc WiFi.onEvent() giúp thiết bị tự động kết nối lại nếu tín hiệu bị gián đoạn.',
    statBoxes: [
      { label: 'Băng tần', value: '2.4 GHz' },
      { label: 'Chế độ', value: 'WIFI_STA' },
      { label: 'Chuẩn', value: '802.11n' },
    ],
    simulatorType: 'wifi',
    simulatorTitle: 'Mô phỏng kết nối Wi-Fi STA 2.4GHz & RSSI',
    codeFile: 'wifi_sta_reconnect.ino · WiFi.h',
    code: `#include <WiFi.h>

const char* SSID = "ESP32_Lab_WiFi";
const char* PASS = "matkhau123";

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(SSID, PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println(WiFi.localIP());
}`,
    wiringRows: [
      { pin: 'Anten PCB', target: 'Giữ vùng anten đầu bo mạch thông thoáng, tránh kim loại', wireColor: '#0284C7', isPrimary: true },
      { pin: 'Nguồn 5V / USB', target: 'Đảm bảo dòng ≥ 500mA khi phát sóng Wi-Fi', wireColor: '#DC2626' },
    ],
    wiringNote:
      'Khi khởi động Wi-Fi, dòng đỉnh có thể lên tới 250–350mA; nguồn yếu dễ gây reset ngẫu nhiên (Brownout Detector).',
    checkpoint: {
      question: 'Nếu ESP32 liên tục tự khởi động lại và báo lỗi "Brownout detector was triggered" ngay lúc gọi WiFi.begin(), bạn cần kiểm tra gì đầu tiên?',
      options: [
        'Cáp USB hoặc nguồn cấp yếu (không đủ dòng đỉnh ~350–500mA khi bật RF Wi-Fi)',
        'Quên khai báo ledcAttach() cho anten',
        'Router Wi-Fi dùng mật khẩu dài hơn 8 ký tự',
        'Chân GPIO2 chưa gắn điện trở 10kΩ',
      ],
      correctIndex: 0,
      explanation:
        'Khối Wi-Fi kéo dòng xung đỉnh cao lúc khởi tạo. Nguồn hoặc dây USB kém chất lượng làm sụt áp dưới ngưỡng an toàn, kích hoạt Brownout Detector reset chip.',
    },
  },
  {
    id: 'lesson-10',
    chapterNumber: 4,
    lessonNumber: 2,
    shortTitle: 'WebServer cấu hình cục bộ',
    title: 'Tạo WebServer cấu hình cục bộ',
    duration: '16 phút',
    specs: ['HTTP Port 80', 'WebServer.h', '16 phút'],
    catTip:
      'Mở trang web trực tiếp trên IP của ESP32 giúp bạn bật/tắt rơ-le trong mạng LAN mà không cần Internet!',
    theoryHeading: 'Điều khiển thiết bị qua trình duyệt nội bộ',
    theoryBody:
      'Thư viện WebServer tích hợp sẵn cho phép ESP32 phản hồi các route HTTP GET/POST như /led/on hoặc /status. Người dùng chỉ cần mở trình duyệt trên điện thoại cùng mạng Wi-Fi để điều khiển GPIO.',
    statBoxes: [
      { label: 'Giao thức', value: 'HTTP/1.1' },
      { label: 'Cổng', value: 'Port 80' },
      { label: 'Độ trễ', value: '< 20 ms' },
    ],
    simulatorType: 'webserver',
    simulatorTitle: 'Mô phỏng HTTP WebServer nội bộ (Port 80)',
    codeFile: 'local_webserver.ino · WebServer.h',
    code: `#include <WiFi.h>
#include <WebServer.h>

WebServer server(80);

void setup() {
  pinMode(2, OUTPUT);
  server.on("/on", []() {
    digitalWrite(2, HIGH);
    server.send(200, "text/plain", "LED ON");
  });
  server.begin();
}

void loop() {
  server.handleClient();
}`,
    wiringRows: [
      { pin: 'GPIO2', target: 'LED báo trạng thái hoặc module Relay kích mức cao', wireColor: '#0284C7', isPrimary: true },
      { pin: 'GND', target: 'Mass chung', wireColor: '#374151' },
    ],
    wiringNote:
      'Gọi server.handleClient() liên tục trong loop() và tránh dùng delay() quá dài để trang web phản hồi tức thì.',
    checkpoint: {
      question: 'Trong hàm loop() của WebServer ESP32, lệnh nào bắt buộc phải được gọi thường xuyên để xử lý yêu cầu từ trình duyệt?',
      options: ['server.handleClient()', 'WiFi.disconnect()', 'ESP.restart()', 'analogReadResolution(12)'],
      correctIndex: 0,
      explanation:
        'server.handleClient() lắng nghe và phục vụ các request HTTP gửi tới cổng 80. Tránh dùng delay() dài để trang web phản hồi mượt.',
    },
  },
  {
    id: 'lesson-11',
    chapterNumber: 4,
    lessonNumber: 3,
    shortTitle: 'Điều khiển Servo SG90',
    title: 'Điều khiển góc quay Servo SG90',
    duration: '12 phút',
    specs: ['PWM · GPIO18', '50 Hz · 16-bit', '12 phút'],
    catTip: 'Servo SG90 dùng chu kỳ 20ms (50Hz). Độ rộng xung 1ms–2ms sẽ xoay trục từ 0° đến 180°.',
    theoryHeading: 'Xung PWM 50Hz độ phân giải cao 16-bit',
    theoryBody:
      'Để điều khiển động cơ servo mượt mà không cần thư viện ngoài, ta cấu hình LEDC ở tần số 50Hz và độ phân giải 16-bit (0–65535). Với độ phân giải này, góc 90° (1.5ms / 20ms) tương ứng giá trị duty khoảng 4915.',
    statBoxes: [
      { label: 'Tần số', value: '50 Hz' },
      { label: 'Phân giải', value: '16-bit' },
      { label: 'Góc 90°', value: 'Duty 4915' },
    ],
    simulatorType: 'servo',
    simulatorTitle: 'Mô phỏng góc quay Servo SG90 (0° – 180°)',
    codeFile: 'servo_ledc.ino · ESP32 Core 3.x',
    code: `const int SERVO_PIN = 18;

void setup() {
  ledcAttach(SERVO_PIN, 50, 16);
}

void loop() {
  ledcWrite(SERVO_PIN, 1638); // ~0°
  delay(1000);
  ledcWrite(SERVO_PIN, 4915); // ~90°
  delay(1000);
  ledcWrite(SERVO_PIN, 8192); // ~180°
  delay(1000);
}`,
    wiringRows: [
      { pin: 'GPIO18', target: 'Dây tín hiệu màu cam/vàng của Servo SG90', wireColor: '#EA580C', isPrimary: true },
      { pin: 'VIN (5V)', target: 'Dây nguồn đỏ của Servo', wireColor: '#DC2626' },
      { pin: 'GND', target: 'Dây nâu của Servo nối chung Mass ESP32', wireColor: '#78350F' },
    ],
    wiringNote:
      'Servo SG90 cần nguồn 5V (chân VIN) để đủ lực kéo, không nên lấy nguồn từ chân 3V3 của ESP32.',
    checkpoint: {
      question: 'Dây nguồn màu đỏ của Servo SG90 nên nối vào chân nào trên ESP32-DevKitC V1 để động cơ đủ lực kéo và không sụt áp 3.3V?',
      options: ['Chân VIN (5V) và nối chung GND', 'Chân GPIO34 (Input-Only)', 'Chân 3V3 của chip ổn áp', 'Chân GPIO6 (Flash CLK)'],
      correctIndex: 0,
      explanation:
        'Servo SG90 hoạt động ổn định ở nguồn 4.8V–6V nên cần lấy 5V từ chân VIN (hoặc nguồn 5V ngoài) và nối chung GND với ESP32; dây tín hiệu cam vẫn nhận xung PWM 3.3V bình thường.',
    },
  },
  {
    id: 'lesson-12',
    chapterNumber: 4,
    lessonNumber: 4,
    shortTitle: 'Publish & Subscribe MQTT',
    title: 'Gửi dữ liệu cảm biến lên MQTT Broker',
    duration: '20 phút',
    specs: ['Wi-Fi · MQTT', 'Port 1883', '20 phút'],
    catTip: 'MQTT nhẹ hơn HTTP nhiều lần, cực kỳ thích hợp gửi telemetry nhiệt độ/độ ẩm theo thời gian thực!',
    theoryHeading: 'Kiến trúc Publish / Subscribe cho IoT',
    theoryBody:
      'ESP32 kết nối Wi-Fi rồi duy trì phiên TCP tới MQTT Broker (như Mosquitto hoặc EMQX). Dữ liệu được đóng gói dạng JSON gọn nhẹ và gửi lên topic esp32/temp mỗi 5 giây để Dashboard hoặc app di động nhận tức thì.',
    statBoxes: [
      { label: 'Giao thức', value: 'MQTT 3.1.1' },
      { label: 'Cổng', value: '1883' },
      { label: 'Chu kỳ gửi', value: '5 giây' },
    ],
    simulatorType: 'mqtt',
    simulatorTitle: 'Mô phỏng Telemetry MQTT Broker (Port 1883)',
    codeFile: 'mqtt_telemetry.ino · PubSubClient',
    code: `#include <WiFi.h>
#include <PubSubClient.h>

WiFiClient espClient;
PubSubClient client(espClient);

void loop() {
  if (!client.connected()) {
    client.connect("ESP32_Lab_Node");
  }
  client.loop();
  client.publish("esp32/temp", "28.5");
  delay(5000);
}`,
    wiringRows: [
      { pin: 'GPIO4', target: 'Cảm biến DHT22 đo nhiệt độ / độ ẩm', wireColor: '#15803D', isPrimary: true },
      { pin: 'GPIO2', target: 'LED nháy báo hiệu mỗi lần gửi gói tin MQTT thành công', wireColor: '#0284C7' },
    ],
    wiringNote:
      'Dùng millis() thay cho delay(5000) trong dự án thực tế để client.loop() luôn giữ kết nối Keep-Alive ổn định.',
    checkpoint: {
      question: 'Vì sao nên dùng millis() thay cho delay(5000) khi gửi dữ liệu MQTT bằng thư viện PubSubClient?',
      options: [
        'Giúp client.loop() chạy liên tục để nhận tin nhắn Subscribe và duy trì gói tin Keep-Alive không bị rớt kết nối',
        'Vì hàm delay() làm tăng điện áp GPIO từ 3.3V lên 5V',
        'Vì MQTT chỉ cho phép gửi dữ liệu khi CPU ngừng chạy',
        'Để chuyển cổng giao tiếp MQTT từ 1883 sang 80',
      ],
      correctIndex: 0,
      explanation:
        'Hàm delay() chặn toàn bộ vòng lặp khiến client.loop() không xử lý được gói PING/Subscribe kịp thời. Dùng millis() giúp kết nối MQTT ổn định 24/7.',
    },
  },
];

export const CHAPTERS: Chapter[] = [
  {
    id: 'chapter-1',
    number: 1,
    label: 'CHƯƠNG 01',
    title: 'Kiến trúc ESP32 & GPIO số',
    summary: 'Mức logic 3.3V, ngõ vào/ra số và điện trở kéo lên nội.',
    lessonIds: ['lesson-1', 'lesson-2'],
  },
  {
    id: 'chapter-2',
    number: 2,
    label: 'CHƯƠNG 02',
    title: 'PWM, ADC & Cảm biến cơ bản',
    summary: 'Điều chỉnh độ sáng LED với LEDC, đọc cảm biến analog ADC1 và DHT22.',
    lessonIds: ['lesson-3', 'lesson-4', 'lesson-5'],
  },
  {
    id: 'chapter-3',
    number: 3,
    label: 'CHƯƠNG 03 · 3 BÀI',
    title: 'Giao tiếp I2C, SPI & UART',
    summary: 'Đọc cảm biến nhiệt độ BME280, màn hình OLED, VSPI và Serial2.',
    lessonIds: ['lesson-6', 'lesson-7', 'lesson-8'],
  },
  {
    id: 'chapter-4',
    number: 4,
    label: 'CHƯƠNG 04 · 4 BÀI',
    title: 'Wi-Fi & Gửi dữ liệu MQTT',
    summary: 'Kết nối mạng nội bộ, WebServer, điều khiển Servo SG90 và đẩy telemetry lên broker.',
    lessonIds: ['lesson-9', 'lesson-10', 'lesson-11', 'lesson-12'],
  },
];

export const PINS: PinInfo[] = [
  // Left column (1..19) - ESP32-DevKitC V1 38-pin top to bottom
  {
    pinNumber: 1,
    name: '3V3',
    alias: '3.3V',
    side: 'left',
    tags: ['power'],
    safety: 'power',
    dotTone: 'success',
    role: 'Nguồn ra 3.3V',
    volt: '3.3V · Max ~500mA',
    desc: 'Cấp nguồn 3.3V đã qua IC ổn áp AMS1117 trên bo DevKitC cho cảm biến và module ngoại vi công suất nhỏ.',
    warn: 'Không cấp nguồn 5V vào chân này. Nếu dùng nhiều ngoại vi (OLED, thẻ SD), tránh vượt quá dòng ổn áp ~500mA.',
    code: '// Nguồn 3.3V ổn định cho cảm biến (DHT22, OLED, BME280)',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 2,
    name: 'EN',
    alias: 'RESET',
    side: 'left',
    tags: ['power'],
    safety: 'power',
    dotTone: 'outline',
    role: 'Chip Enable / Reset',
    volt: '3.3V (Active HIGH)',
    desc: 'Chân cho phép chip hoạt động (CHIP_PU). Đã kéo lên sẵn qua trở và nút bấm EN/RST trên bo; kéo xuống GND sẽ reset ESP32.',
    warn: 'Không dùng làm chân GPIO thông thường. Nếu mạch ngoài giữ EN ở mức LOW, ESP32 sẽ không khởi động.',
    code: '// Kéo LOW xuống GND để Reset phần cứng ESP32',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 3,
    name: 'GPIO36',
    alias: 'VP',
    side: 'left',
    tags: ['adc'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'ADC1_CH0 · Input-Only',
    volt: '0 – 3.3V · Chỉ đọc',
    desc: 'Kênh ADC1 đầu tiên (SENSOR_VP), chỉ đọc tín hiệu vào, độ nhiễu thấp và hoạt động ổn định ngay cả khi bật Wi-Fi.',
    warn: 'Chỉ đọc (Input-Only): không dùng làm OUTPUT, không xuất PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int adc = analogRead(36); // ADC1_CH0 ổn định cùng Wi-Fi',
    relatedLessonId: 'lesson-4',
  },
  {
    pinNumber: 4,
    name: 'GPIO39',
    alias: 'VN',
    side: 'left',
    tags: ['adc'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'ADC1_CH3 · Input-Only',
    volt: '0 – 3.3V · Chỉ đọc',
    desc: 'Kênh ADC1_CH3 (SENSOR_VN), chỉ đọc tín hiệu vào, không bị ảnh hưởng khi sử dụng Wi-Fi.',
    warn: 'Chỉ đọc (Input-Only): không hỗ trợ OUTPUT/PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int adc = analogRead(39); // ADC1_CH3 ổn định cùng Wi-Fi',
    relatedLessonId: 'lesson-4',
  },
  {
    pinNumber: 5,
    name: 'GPIO34',
    alias: 'ADC1_CH6',
    side: 'left',
    tags: ['adc'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'ADC1_CH6 · Input-Only',
    volt: '0 – 3.3V · Chỉ đọc',
    desc: 'Chỉ hỗ trợ ngõ vào (Input-Only), rất lý tưởng để đọc biến trở, quang trở hoặc cảm biến analog khi đang dùng Wi-Fi.',
    warn: 'Chỉ đọc (Input-Only): không xuất tín hiệu OUTPUT/PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int adc = analogRead(34); // Đọc biến trở trên ADC1_CH6',
    relatedLessonId: 'lesson-4',
  },
  {
    pinNumber: 6,
    name: 'GPIO35',
    alias: 'ADC1_CH7',
    side: 'left',
    tags: ['adc'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'ADC1_CH7 · Input-Only',
    volt: '0 – 3.3V · Chỉ đọc',
    desc: 'Kênh ADC1_CH7 chỉ đọc ngõ vào, không xung đột với Wi-Fi, thường dùng đo điện áp pin qua cầu chia áp.',
    warn: 'Chỉ đọc (Input-Only): không dùng làm OUTPUT/PWM và KHÔNG có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
    code: 'int adc = analogRead(35); // Đọc cảm biến analog ADC1_CH7',
    relatedLessonId: 'lesson-4',
  },
  {
    pinNumber: 7,
    name: 'GPIO32',
    alias: 'T9',
    side: 'left',
    tags: ['adc', 'pwm', 'touch'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'ADC1_CH4 · Touch9 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân GPIO đa năng hỗ trợ cả Input/Output, PWM (LEDC), cảm biến chạm Touch9 và ADC1_CH4 ổn định khi đang bật Wi-Fi.',
    warn: 'An toàn hoàn toàn khi khởi động. Không đưa điện áp vượt quá 3.3V vào chân.',
    code: 'int raw = analogRead(32); // ADC1_CH4 ổn định với Wi-Fi',
    relatedLessonId: 'lesson-4',
  },
  {
    pinNumber: 8,
    name: 'GPIO33',
    alias: 'T8',
    side: 'left',
    tags: ['adc', 'pwm', 'touch'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'ADC1_CH5 · Touch8 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Thuộc bộ ADC1, hỗ trợ đầy đủ Input/Output, PWM (LEDC) và cảm biến chạm điện dung Touch8.',
    warn: 'An toàn khi khởi động. Giữ mức tín hiệu ≤ 3.3V.',
    code: 'int raw = analogRead(33); // hoặc touchRead(33)',
    relatedLessonId: 'lesson-4',
  },
  {
    pinNumber: 9,
    name: 'GPIO25',
    alias: 'DAC1',
    side: 'left',
    tags: ['adc', 'dac', 'pwm'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'DAC1 · ADC2_CH8 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Tích hợp bộ chuyển đổi số sang tương tự DAC 8-bit thực thụ (xuất áp 0–3.3V), hỗ trợ PWM và I/O số.',
    warn: 'Thuộc nhóm ADC2_CH8 nên không dùng analogRead(25) khi đang bật Wi-Fi; chức năng dacWrite() và I/O số vẫn hoạt động bình thường.',
    code: 'dacWrite(25, 128); // Xuất điện áp tương tự ~1.65V',
    relatedLessonId: 'lesson-3',
  },
  {
    pinNumber: 10,
    name: 'GPIO26',
    alias: 'DAC2',
    side: 'left',
    tags: ['adc', 'dac', 'pwm'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'DAC2 · ADC2_CH9 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Kênh DAC 8-bit thực thụ thứ hai trên ESP32, phù hợp phát sóng âm thanh analog, PWM và điều khiển tải số.',
    warn: 'Thuộc nhóm ADC2_CH9 nên xung đột analogRead(26) khi bật Wi-Fi; hãy ưu tiên ADC1 (GPIO32–39) để đọc analog.',
    code: 'dacWrite(26, 200); // Xuất điện áp DAC2 ~2.58V',
    relatedLessonId: 'lesson-3',
  },
  {
    pinNumber: 11,
    name: 'GPIO27',
    alias: 'T7',
    side: 'left',
    tags: ['adc', 'pwm', 'touch'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'GPIO · Touch7 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân GPIO sạch, an toàn lúc boot, dùng tốt cho nút bấm INPUT_PULLUP, PWM và cảm biến chạm Touch7.',
    warn: 'Thuộc nhóm ADC2_CH7 nên không dùng analogRead(27) khi Wi-Fi đang bật.',
    code: 'pinMode(27, OUTPUT); digitalWrite(27, HIGH);',
    relatedLessonId: 'lesson-2',
  },
  {
    pinNumber: 12,
    name: 'GPIO14',
    alias: 'T6',
    side: 'left',
    tags: ['adc', 'pwm', 'bus', 'touch'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'HSPI_SCK · Touch6 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân đa năng hỗ trợ PWM, cảm biến chạm Touch6, nút bấm INPUT_PULLUP và xung nhịp HSPI_SCK.',
    warn: 'Lưu ý: Có thể xuất xung PWM ngắn lúc khởi động và thuộc ADC2_CH6 (xung đột analogRead khi bật Wi-Fi).',
    code: 'pinMode(14, INPUT_PULLUP); // Nút bấm kéo nội ổn định',
    relatedLessonId: 'lesson-2',
  },
  {
    pinNumber: 13,
    name: 'GPIO12',
    alias: 'MTDI',
    side: 'left',
    tags: ['adc', 'pwm', 'bus', 'touch', 'strapping'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'Strapping · HSPI_MISO · ADC2',
    volt: '3.3V · 40mA',
    desc: 'Strapping Pin (MTDI) quyết định điện áp Flash nội lúc khởi động, đồng thời hỗ trợ HSPI_MISO, Touch5 và PWM.',
    warn: 'Cảnh báo Boot (Strapping Pin): Nếu chân này bị kéo HIGH khi cấp nguồn, chip chọn sai Flash 1.8V và lỗi boot! Đồng thời ADC2_CH5 xung đột Wi-Fi.',
    code: '// Tránh kéo GPIO12 lên HIGH lúc cấp nguồn / Reset',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 14,
    name: 'GND-14',
    alias: 'GND',
    side: 'left',
    tags: ['power'],
    safety: 'power',
    dotTone: 'on-surface',
    role: 'Mass (0V)',
    volt: '0V',
    desc: 'Chân nối đất (Ground) dãy bên trái, thông mạch nội với tất cả chân GND trên bo ESP32-DevKitC V1.',
    warn: 'Luôn nối chung Mass (GND) giữa ESP32, cảm biến và nguồn ngoài.',
    code: '// Nối chung GND với mạch cảm biến / nguồn 5V ngoài',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 15,
    name: 'GPIO13',
    alias: 'T4',
    side: 'left',
    tags: ['adc', 'pwm', 'bus', 'touch'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'HSPI_MOSI · Touch4 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân GPIO ổn định cho xuất/nhập số, PWM (LEDC), cảm biến chạm Touch4 và đường dữ liệu HSPI_MOSI.',
    warn: 'Thuộc ADC2_CH4 nên tránh dùng analogRead(13) khi bật Wi-Fi; dùng digital và PWM bình thường.',
    code: 'ledcAttach(13, 5000, 8); ledcWrite(13, 128);',
    relatedLessonId: 'lesson-3',
  },
  {
    pinNumber: 16,
    name: 'GPIO9',
    alias: 'SD2',
    side: 'left',
    tags: ['flash'],
    safety: 'avoid',
    dotTone: 'error',
    role: 'Flash nội (SD2 / D2)',
    volt: '3.3V · Cấm dùng GPIO',
    desc: 'Kết nối trực tiếp tới đường dữ liệu D2 của chip SPI Flash bên trong module ESP32-WROOM-32.',
    warn: 'TUYỆT ĐỐI TRÁNH (Flash Pin): GPIO6–GPIO11 nối với Flash nội. Dùng làm GPIO hoặc nối linh kiện ngoài sẽ làm treo/crash ESP32 ngay lập tức!',
    code: '// KHÔNG DÙNG GPIO9 (nối trực tiếp Flash nội SD2)',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 17,
    name: 'GPIO10',
    alias: 'SD3',
    side: 'left',
    tags: ['flash'],
    safety: 'avoid',
    dotTone: 'error',
    role: 'Flash nội (SD3 / D3)',
    volt: '3.3V · Cấm dùng GPIO',
    desc: 'Kết nối trực tiếp tới đường dữ liệu D3 của bộ nhớ SPI Flash nội trên module ESP32-WROOM-32.',
    warn: 'TUYỆT ĐỐI TRÁNH (Flash Pin): GPIO6–GPIO11 thuộc bus Flash nội. Không nối dây hay gọi pinMode() vào chân này.',
    code: '// KHÔNG DÙNG GPIO10 (nối trực tiếp Flash nội SD3)',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 18,
    name: 'GPIO11',
    alias: 'CMD',
    side: 'left',
    tags: ['flash'],
    safety: 'avoid',
    dotTone: 'error',
    role: 'Flash nội (CMD / CS)',
    volt: '3.3V · Cấm dùng GPIO',
    desc: 'Đường điều khiển lệnh/chọn chip (CMD) nối thẳng vào bộ nhớ SPI Flash nội chứa firmware ESP32.',
    warn: 'TUYỆT ĐỐI TRÁNH (Flash Pin): Mọi tác động vào GPIO11 (CMD) sẽ làm hỏng quá trình đọc Flash và reset liên tục.',
    code: '// KHÔNG DÙNG GPIO11 (nối trực tiếp Flash nội CMD)',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 19,
    name: 'VIN',
    alias: '5V',
    side: 'left',
    tags: ['power'],
    safety: 'power',
    dotTone: 'success',
    role: 'Nguồn vào/ra 5V',
    volt: '5V · Từ cổng USB',
    desc: 'Cung cấp nguồn 5V (khi cắm USB) để nuôi Servo SG90/Relay, hoặc dùng làm ngõ vào cấp nguồn 5V ổn định khi chạy độc lập.',
    warn: 'Đây là mức 5V! Tuyệt đối KHÔNG nối dây từ chân VIN vào các chân GPIO (chỉ chịu 3.3V).',
    code: '// Lấy nguồn 5V từ VIN cấp cho dây đỏ Servo SG90',
    relatedLessonId: 'lesson-11',
  },

  // Right column (20..38) - ESP32-DevKitC V1 38-pin top to bottom
  {
    pinNumber: 20,
    name: 'GND-20',
    alias: 'GND',
    side: 'right',
    tags: ['power'],
    safety: 'power',
    dotTone: 'on-surface',
    role: 'Mass (0V)',
    volt: '0V',
    desc: 'Chân nối đất (Ground) trên cùng dãy bên phải, thông mạch nội với toàn bộ chân GND trên bo DevKitC.',
    warn: 'Luôn nối chung GND giữa ESP32 và mọi cảm biến, màn hình hoặc nguồn ngoài.',
    code: '// Nối chung GND với ngoại vi',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 21,
    name: 'GPIO23',
    alias: 'MOSI',
    side: 'right',
    tags: ['pwm', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'VSPI_MOSI · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân truyền dữ liệu (MOSI) mặc định của bus VSPI tốc độ cao và hỗ trợ I/O, PWM rất an toàn.',
    warn: 'An toàn lúc khởi động và không xung đột với Wi-Fi hay Flash.',
    code: 'SPI.begin(18, 19, 23, 5); // MOSI = GPIO23',
    relatedLessonId: 'lesson-7',
  },
  {
    pinNumber: 22,
    name: 'GPIO22',
    alias: 'SCL',
    side: 'right',
    tags: ['pwm', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'I2C_SCL · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân xung nhịp I2C mặc định trên ESP32, thường nối với màn hình OLED SSD1306 hoặc cảm biến BME280.',
    warn: 'Bus I2C cần trở kéo lên 4.7kΩ lên 3.3V (đa số module đã tích hợp sẵn).',
    code: 'Wire.begin(21, 22); // SCL = GPIO22',
    relatedLessonId: 'lesson-6',
  },
  {
    pinNumber: 23,
    name: 'GPIO1',
    alias: 'TX0',
    side: 'right',
    tags: ['uart', 'bus'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'UART0_TX · Debug/Nạp code',
    volt: '3.3V · 40mA',
    desc: 'Chân truyền UART0 mặc định nối với chip USB-UART trên bo mạch dùng để in Serial Monitor và nạp firmware.',
    warn: 'Cảnh báo: Xuất log lúc boot và dùng để nạp code qua USB. Tránh gắn ngoại vi vào GPIO1; hãy dùng UART2 (GPIO16/17).',
    code: 'Serial.begin(115200); // Dùng TX0/RX0 cho debug USB',
    relatedLessonId: 'lesson-8',
  },
  {
    pinNumber: 24,
    name: 'GPIO3',
    alias: 'RX0',
    side: 'right',
    tags: ['uart', 'bus'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'UART0_RX · Debug/Nạp code',
    volt: '3.3V · 40mA',
    desc: 'Chân nhận UART0 mặc định nối với chip USB-UART để nhận dữ liệu từ máy tính và nạp chương trình.',
    warn: 'Cảnh báo: Nếu mạch ngoài kéo giữ mức trên GPIO3 có thể làm hỏng quá trình nạp code qua USB. Ưu tiên dùng GPIO16/17 cho UART ngoài.',
    code: '// Nên dùng Serial2.begin(9600, SERIAL_8N1, 16, 17)',
    relatedLessonId: 'lesson-8',
  },
  {
    pinNumber: 25,
    name: 'GPIO21',
    alias: 'SDA',
    side: 'right',
    tags: ['pwm', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'I2C_SDA · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân dữ liệu I2C mặc định trên ESP32, rất ổn định cho màn hình OLED SSD1306, BME280 và đồng hồ RTC DS3231.',
    warn: 'Giữ dây I2C gọn và đảm bảo dùng mức logic 3.3V.',
    code: 'Wire.begin(21, 22); // SDA = GPIO21',
    relatedLessonId: 'lesson-6',
  },
  {
    pinNumber: 26,
    name: 'GND-26',
    alias: 'GND',
    side: 'right',
    tags: ['power'],
    safety: 'power',
    dotTone: 'on-surface',
    role: 'Mass (0V)',
    volt: '0V',
    desc: 'Chân nối đất (Ground) giữa dãy phải, thuận tiện nối mass cho các thiết bị SPI/UART.',
    warn: 'Luôn nối chung GND với toàn bộ module ngoại vi.',
    code: '// Nối chung GND với thiết bị SPI/I2C/UART',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 27,
    name: 'GPIO19',
    alias: 'MISO',
    side: 'right',
    tags: ['pwm', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'VSPI_MISO · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân nhận dữ liệu từ ngoại vi về ESP32 trong chuẩn VSPI tốc độ cao, hỗ trợ I/O và PWM sạch.',
    warn: 'An toàn lúc khởi động, không vướng Strapping hay ADC2.',
    code: 'SPI.begin(18, 19, 23, 5); // MISO = GPIO19',
    relatedLessonId: 'lesson-7',
  },
  {
    pinNumber: 28,
    name: 'GPIO18',
    alias: 'SCK',
    side: 'right',
    tags: ['pwm', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'VSPI_SCK · PWM / Servo',
    volt: '3.3V · 40mA',
    desc: 'Chân xung nhịp mặc định cho giao tiếp VSPI (màn hình TFT, thẻ SD) và xuất xung PWM 50Hz rất sạch cho Servo SG90.',
    warn: 'Không xung đột boot. Nếu đang dùng bus VSPI thì chọn chân PWM khác cho Servo.',
    code: 'ledcAttach(18, 50, 16); ledcWrite(18, 4915);',
    relatedLessonId: 'lesson-11',
  },
  {
    pinNumber: 29,
    name: 'GPIO5',
    alias: 'CS',
    side: 'right',
    tags: ['pwm', 'bus', 'strapping'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'VSPI_CS · Strapping · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân chọn chip mặc định (CS/SS) của bus VSPI và là Strapping Pin điều khiển timing SDIO Slave lúc boot.',
    warn: 'Strapping Pin: Có thể xuất xung PWM ngắn lúc boot. Rất hợp làm chân CS cho module SPI (vốn cần mức HIGH lúc nghỉ).',
    code: 'SPI.begin(18, 19, 23, 5); // CS = GPIO5',
    relatedLessonId: 'lesson-7',
  },
  {
    pinNumber: 30,
    name: 'GPIO17',
    alias: 'TX2',
    side: 'right',
    tags: ['pwm', 'uart', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'UART2_TX · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân truyền UART2 phần cứng (Serial2), tách biệt khỏi cổng USB nên không làm gián đoạn quá trình nạp firmware.',
    warn: 'An toàn trên ESP32-WROOM-32 DevKitC (chỉ lưu ý tránh dùng trên một số bo WROVER có chip PSRAM ngoài).',
    code: 'Serial2.begin(9600, SERIAL_8N1, 16, 17);',
    relatedLessonId: 'lesson-8',
  },
  {
    pinNumber: 31,
    name: 'GPIO16',
    alias: 'RX2',
    side: 'right',
    tags: ['pwm', 'uart', 'bus'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'UART2_RX · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân nhận UART2 phần cứng (Serial2), lý tưởng để nhận dữ liệu từ GPS, SIM hoặc RS485.',
    warn: 'Nếu thiết bị ngoài xuất TX mức 5V, bắt buộc dùng cầu chia áp xuống 3.3V trước khi nối vào GPIO16.',
    code: 'Serial2.begin(9600, SERIAL_8N1, 16, 17);',
    relatedLessonId: 'lesson-8',
  },
  {
    pinNumber: 32,
    name: 'GPIO4',
    alias: 'T0',
    side: 'right',
    tags: ['adc', 'pwm', 'touch'],
    safety: 'safe',
    dotTone: 'secondary',
    role: 'GPIO · Touch0 · PWM · DHT22',
    volt: '3.3V · 40mA',
    desc: 'Chân đa năng dùng cực tốt cho cảm biến DHT22, nút bấm INPUT_PULLUP, PWM và cảm biến chạm điện dung (Touch0).',
    warn: 'Thuộc ADC2_CH0 nên không đọc analogRead(4) khi bật Wi-Fi; dùng digital (DHT22, nút bấm) và PWM bình thường.',
    code: 'int val = touchRead(4); // hoặc #define DHTPIN 4',
    relatedLessonId: 'lesson-5',
  },
  {
    pinNumber: 33,
    name: 'GPIO0',
    alias: 'BOOT',
    side: 'right',
    tags: ['adc', 'pwm', 'touch', 'strapping'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'BOOT Strapping · Touch1 · ADC2',
    volt: '3.3V · 40mA',
    desc: 'Chân Strapping điều khiển chế độ khởi động, nối sẵn nút nhấn BOOT trên bo DevKitC V1.',
    warn: 'Strapping Pin: Kéo LOW lúc cấp nguồn/reset sẽ đưa ESP32 vào chế độ nạp firmware UART (không chạy app). Thuộc ADC2_CH1 nên xung đột Wi-Fi.',
    code: '// Giữ mức HIGH/thả nổi lúc khởi động để chạy chương trình',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 34,
    name: 'GPIO2',
    alias: 'LED',
    side: 'right',
    tags: ['adc', 'pwm', 'touch', 'strapping'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'LED Onboard · Strapping · PWM',
    volt: '3.3V · 40mA',
    desc: 'Nối sẵn đèn LED xanh trên bo DevKitC V1, hỗ trợ xuất PWM (LEDC) và Touch2 rất tiện để kiểm thử nhanh.',
    warn: 'Strapping Pin: Không kéo lên mức cao (3.3V) khi nạp firmware qua UART. Thuộc ADC2_CH2 nên xung đột analogRead(2) khi bật Wi-Fi.',
    code: 'pinMode(2, OUTPUT); digitalWrite(2, HIGH);',
    relatedLessonId: 'lesson-3',
  },
  {
    pinNumber: 35,
    name: 'GPIO15',
    alias: 'MTDO',
    side: 'right',
    tags: ['adc', 'pwm', 'bus', 'touch', 'strapping'],
    safety: 'caution',
    dotTone: 'warning',
    role: 'Strapping · HSPI_CS · Touch3',
    volt: '3.3V · 40mA',
    desc: 'Chân Strapping (MTDO) điều khiển log ROM UART0 khi boot, đồng thời hỗ trợ HSPI_CS, Touch3 và PWM.',
    warn: 'Strapping Pin: Xuất xung PWM ngắn lúc khởi động và thuộc ADC2_CH3 (xung đột Wi-Fi khi đọc analog).',
    code: 'int val = touchRead(15); // Đọc cảm biến chạm Touch3',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 36,
    name: 'GPIO8',
    alias: 'SD1',
    side: 'right',
    tags: ['flash'],
    safety: 'avoid',
    dotTone: 'error',
    role: 'Flash nội (SD1 / D1)',
    volt: '3.3V · Cấm dùng GPIO',
    desc: 'Đường dữ liệu D1 kết nối trực tiếp tới bộ nhớ SPI Flash nội của module ESP32-WROOM-32.',
    warn: 'TUYỆT ĐỐI TRÁNH (Flash Pin): GPIO6–GPIO11 dành riêng cho Flash nội. Tác động IO sẽ làm chip crash hoặc khởi động lại liên tục.',
    code: '// KHÔNG DÙNG GPIO8 (nối trực tiếp Flash nội SD1)',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 37,
    name: 'GPIO7',
    alias: 'SD0',
    side: 'right',
    tags: ['flash'],
    safety: 'avoid',
    dotTone: 'error',
    role: 'Flash nội (SD0 / D0)',
    volt: '3.3V · Cấm dùng GPIO',
    desc: 'Đường dữ liệu D0 kết nối trực tiếp tới bộ nhớ SPI Flash nội của module ESP32-WROOM-32.',
    warn: 'TUYỆT ĐỐI TRÁNH (Flash Pin): GPIO6–GPIO11 thuộc bus Flash nội. Tuyệt đối không nối cảm biến hay cấu hình pinMode().',
    code: '// KHÔNG DÙNG GPIO7 (nối trực tiếp Flash nội SD0)',
    relatedLessonId: 'lesson-1',
  },
  {
    pinNumber: 38,
    name: 'GPIO6',
    alias: 'CLK',
    side: 'right',
    tags: ['flash'],
    safety: 'avoid',
    dotTone: 'error',
    role: 'Flash nội (CLK / SCK)',
    volt: '3.3V · Cấm dùng GPIO',
    desc: 'Chân xung nhịp chính (SCK) nối trực tiếp tới chip nhớ SPI Flash nội trên module ESP32-WROOM-32.',
    warn: 'TUYỆT ĐỐI TRÁNH (Flash Pin): GPIO6–GPIO11 nối vào Flash nội. Cấp tín hiệu vào GPIO6 sẽ làm vi điều khiển ngừng chạy ngay lập tức.',
    code: '// KHÔNG DÙNG GPIO6 (chân xung nhịp Flash nội CLK)',
    relatedLessonId: 'lesson-1',
  },
];

export const LAB_PROJECTS: LabProject[] = [
  {
    id: 'lab-dht22',
    cat: 'sensor',
    badge: 'GPIO4 · 1-Wire',
    duration: '15 phút',
    title: 'Đọc nhiệt độ & độ ẩm DHT22',
    description:
      'Đấu nối chân DATA vào GPIO4 kèm điện trở kéo lên 10kΩ lên nguồn 3.3V để đọc dữ liệu môi trường ổn định mỗi 2 giây.',
    code: `#include <DHT.h>
#define DHTPIN 4
#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    Serial.printf("Temp: %.1f C | Hum: %.1f%%\\n", t, h);
  }
  delay(2000);
}`,
    lessonId: 'lesson-5',
    featured: true,
    defaultPin: 'GPIO4',
    baudRate: 115200,
    wiringPins: ['3V3', 'GPIO4', 'GND'],
    simSampleLogs: [
      '[00:00.120] DHT22 initialized on GPIO4 (10kΩ pull-up OK)',
      '[00:02.150] Temp: 28.4 C | Hum: 64.2%',
      '[00:04.160] Temp: 28.5 C | Hum: 64.0%',
      '[00:06.170] Temp: 28.5 C | Hum: 63.8%',
    ],
  },
  {
    id: 'lab-oled',
    cat: 'display',
    badge: 'I2C · GPIO21 / 22',
    duration: '15 phút',
    title: 'Màn hình OLED SSD1306',
    description:
      'Khởi tạo bus I2C với Wire.begin(21, 22) và hiển thị thông số lên màn hình 0.96 inch địa chỉ 0x3C.',
    code: `#include <Wire.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 10);
  display.println("ESP32 Lab OLED Ready!");
  display.display();
}

void loop() {}`,
    lessonId: 'lesson-6',
    defaultPin: 'GPIO21',
    baudRate: 115200,
    wiringPins: ['3V3', 'GPIO21 (SDA)', 'GPIO22 (SCL)', 'GND'],
    simSampleLogs: [
      '[00:00.080] I2C Scanner: found device at 0x3C',
      '[00:00.145] SSD1306 128x64 initialized @ 400kHz',
      '[00:00.190] Framebuffer flushed: "ESP32 Lab OLED Ready!"',
    ],
  },
  {
    id: 'lab-servo',
    cat: 'motor',
    badge: 'PWM · GPIO18',
    duration: '12 phút',
    title: 'Điều khiển góc quay Servo SG90',
    description:
      'Tạo xung PWM 50 Hz độ phân giải 16-bit bằng LEDC trên GPIO18 và cấp nguồn 5V từ VIN để xoay servo từ 0° đến 180°.',
    code: `const int SERVO_PIN = 18;

void setup() {
  Serial.begin(115200);
  ledcAttach(SERVO_PIN, 50, 16);
}

void loop() {
  ledcWrite(SERVO_PIN, 1638); // ~0°
  Serial.println("Servo -> 0 deg");
  delay(1000);
  ledcWrite(SERVO_PIN, 4915); // ~90°
  Serial.println("Servo -> 90 deg");
  delay(1000);
  ledcWrite(SERVO_PIN, 8192); // ~180°
  Serial.println("Servo -> 180 deg");
  delay(1000);
}`,
    lessonId: 'lesson-11',
    defaultPin: 'GPIO18',
    baudRate: 115200,
    wiringPins: ['VIN (5V)', 'GPIO18', 'GND'],
    simSampleLogs: [
      '[00:00.050] LEDC attached GPIO18 @ 50Hz (16-bit)',
      '[00:00.060] Servo -> 0 deg (duty=1638, pulse=1.00ms)',
      '[00:01.060] Servo -> 90 deg (duty=4915, pulse=1.50ms)',
      '[00:02.060] Servo -> 180 deg (duty=8192, pulse=2.00ms)',
    ],
  },
  {
    id: 'lab-mqtt',
    cat: 'iot',
    badge: 'Wi-Fi · MQTT',
    duration: '20 phút',
    title: 'Gửi dữ liệu cảm biến lên MQTT Broker',
    description:
      'Kết nối Wi-Fi 2.4 GHz và duy trì PubSubClient để publish gói telemetry JSON mỗi 5 giây mà không chặn client.loop().',
    code: `#include <WiFi.h>
#include <PubSubClient.h>

WiFiClient espClient;
PubSubClient client(espClient);
unsigned long lastSend = 0;

void loop() {
  if (!client.connected()) {
    client.connect("ESP32_Lab_Node");
  }
  client.loop();
  if (millis() - lastSend >= 5000) {
    lastSend = millis();
    client.publish("esp32/temp", "{\\"t\\":28.5,\\"h\\":64}");
  }
}`,
    lessonId: 'lesson-12',
    defaultPin: 'GPIO4',
    baudRate: 115200,
    wiringPins: ['3V3', 'GPIO4', 'GPIO2', 'GND'],
    simSampleLogs: [
      '[00:01.420] WiFi connected IP=192.168.1.42 RSSI=-54dBm',
      '[00:01.680] MQTT connected to broker:1883 (ESP32_Lab_Node)',
      '[00:05.000] PUB esp32/temp -> {"t":28.5,"h":64} (OK)',
      '[00:10.000] PUB esp32/temp -> {"t":28.6,"h":63} (OK)',
    ],
  },
  {
    id: 'lab-adc-pot',
    cat: 'sensor',
    badge: 'ADC1 · GPIO34',
    duration: '10 phút',
    title: 'Đọc biến trở & quy đổi điện áp ADC1',
    description:
      'Đọc tín hiệu analog 12-bit (0–4095) trên chân Input-Only GPIO34 thuộc ADC1 để tránh xung đột khi chạy Wi-Fi.',
    code: `const int POT_PIN = 34;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  int raw = analogRead(POT_PIN);
  float volt = (raw / 4095.0f) * 3.3f;
  Serial.printf("ADC1: %4d | Voltage: %.2f V\\n", raw, volt);
  delay(250);
}`,
    lessonId: 'lesson-4',
    defaultPin: 'GPIO34',
    baudRate: 115200,
    wiringPins: ['3V3', 'GPIO34', 'GND'],
    simSampleLogs: [
      '[00:00.050] ADC1_CH6 (GPIO34) resolution=12-bit',
      '[00:00.300] ADC1: 1024 | Voltage: 0.83 V',
      '[00:00.550] ADC1: 2048 | Voltage: 1.65 V',
      '[00:00.800] ADC1: 3580 | Voltage: 2.88 V',
    ],
  },
  {
    id: 'lab-webserver',
    cat: 'iot',
    badge: 'HTTP · Port 80',
    duration: '16 phút',
    title: 'WebServer bật/tắt LED mạng LAN',
    description:
      'Tạo máy chủ HTTP cục bộ trên ESP32 để điều khiển đèn LED trên GPIO2 và xem trạng thái qua trình duyệt điện thoại.',
    code: `#include <WiFi.h>
#include <WebServer.h>

WebServer server(80);

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  server.on("/on", []() {
    digitalWrite(2, HIGH);
    server.send(200, "text/plain", "LED ON");
  });
  server.on("/off", []() {
    digitalWrite(2, LOW);
    server.send(200, "text/plain", "LED OFF");
  });
  server.begin();
}

void loop() {
  server.handleClient();
}`,
    lessonId: 'lesson-10',
    defaultPin: 'GPIO2',
    baudRate: 115200,
    wiringPins: ['VIN / USB', 'GPIO2', 'GND'],
    simSampleLogs: [
      '[00:01.210] WiFi STA ready -> http://192.168.1.42/',
      '[00:01.220] HTTP WebServer listening on port 80',
      '[00:04.815] GET /on 200 OK -> GPIO2 HIGH',
      '[00:07.340] GET /off 200 OK -> GPIO2 LOW',
    ],
  },
];

export const QUIZ_BANK: QuizQuestion[] = [
  // Topic 1: GPIO & Điện áp (4 câu)
  {
    id: 'q1',
    topic: 'GPIO & Điện áp',
    question: 'Nhóm chân GPIO34, GPIO35, GPIO36, GPIO39 có đặc điểm phần cứng nào cần lưu ý?',
    options: [
      'Chỉ hỗ trợ ngõ vào (Input-Only) và không có trở kéo nội',
      'Có sẵn LED onboard nối tiếp bên trong chip',
      'Là 4 chân xuất DAC 12-bit tốc độ cao',
      'Chịu được điện áp 5V trực tiếp từ cảm biến siêu âm',
    ],
    correctIndex: 0,
    explanation:
      'Các chân 34–39 chỉ nhận tín hiệu vào (Input-Only), không xuất tín hiệu OUTPUT và không có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
  },
  {
    id: 'q2',
    topic: 'GPIO & Điện áp',
    question: 'Để nối một đèn LED thường vào chân GPIO2 (3.3V), cần mắc nối tiếp linh kiện nào để bảo vệ chân vi điều khiển?',
    options: [
      'Tụ hóa 1000µF song song với LED',
      'Điện trở hạn dòng khoảng 220 Ω – 330 Ω',
      'Cuộn cảm 10mH nối xuống chân EN',
      'Không cần linh kiện nào vì GPIO tự giới hạn 5V',
    ],
    correctIndex: 1,
    explanation:
      'Điện trở hạn dòng 220 Ω giữ dòng qua LED ở mức ~5–8mA, an toàn tuyệt đối cho cả LED lẫn chân GPIO ESP32.',
  },
  {
    id: 'q3',
    topic: 'GPIO & Điện áp',
    question: 'Nếu một cảm biến (như HC-SR04 bản 5V) xuất tín hiệu mức 5V về chân GPIO của ESP32, bạn cần làm gì?',
    options: [
      'Nối thẳng vào GPIO vì ESP32 chịu được tối đa 12V',
      'Dùng cầu chia áp hoặc mạch chuyển mức logic xuống 3.3V',
      'Nối vào chân VIN để tự động chuyển sang tín hiệu số',
      'Cắm vào chân EN để chip tự hạ áp',
    ],
    correctIndex: 1,
    explanation:
      'Chân GPIO ESP32 chỉ chịu mức logic 3.3V. Tín hiệu 5V từ ngoại vi cần được hạ xuống 3.3V bằng cầu chia áp (VD: 1kΩ + 2kΩ) hoặc mạch Logic Level Shifter.',
  },
  {
    id: 'q4',
    topic: 'GPIO & Điện áp',
    question: 'Khi cấu hình nút bấm nối xuống GND bằng INPUT_PULLUP trên GPIO4, trạng thái bình thường khi CHƯA nhấn nút là gì?',
    options: ['LOW (0V)', 'HIGH (~3.3V)', 'Trôi ngẫu nhiên 0–4095', 'Chập nguồn 5V'],
    correctIndex: 1,
    explanation:
      'Điện trở kéo lên nội (~45kΩ) kéo chân GPIO4 lên mức HIGH (~3.3V) khi nhả nút, giúp chống nhiễu trôi trạng thái.',
  },

  // Topic 2: ADC & DAC (3 câu)
  {
    id: 'q5',
    topic: 'ADC & DAC',
    question: 'Khi ESP32 đang bật Wi-Fi, nhóm chân ADC nào hoạt động ổn định và không bị xung đột?',
    options: [
      'ADC1 (GPIO32 – GPIO39)',
      'ADC2 (GPIO0, GPIO2, GPIO4, GPIO12 – GPIO15)',
      'Bất kỳ chân GPIO nào có gắn DAC',
      'Chỉ duy nhất chân GPIO1 và GPIO3',
    ],
    correctIndex: 0,
    explanation:
      'ADC2 dùng chung mạch phần cứng với module Wi-Fi nên bị khóa khi Wi-Fi hoạt động. Hãy luôn ưu tiên ADC1 (GPIO32–GPIO39) cho cảm biến analog.',
  },
  {
    id: 'q6',
    topic: 'ADC & DAC',
    question: 'Với độ phân giải mặc định 12-bit trên ESP32, hàm analogRead() trả về dải giá trị số nguyên nào?',
    options: ['0 – 255', '0 – 1023', '0 – 4095', '0 – 65535'],
    correctIndex: 2,
    explanation:
      'Bộ ADC của ESP32 có độ phân giải 12-bit (2^12 = 4096 mức), nên giá trị trả về nằm trong khoảng 0 đến 4095.',
  },
  {
    id: 'q7',
    topic: 'ADC & DAC',
    question: 'Hai chân nào trên ESP32 tích hợp bộ DAC 8-bit thực thụ để xuất điện áp tương tự liên tục qua hàm dacWrite()?',
    options: ['GPIO21 và GPIO22', 'GPIO25 (DAC1) và GPIO26 (DAC2)', 'GPIO34 và GPIO35', 'GPIO16 và GPIO17'],
    correctIndex: 1,
    explanation:
      'GPIO25 (DAC1) và GPIO26 (DAC2) là hai kênh DAC 8-bit phần cứng thực thụ, xuất điện áp thực từ 0V đến ~3.3V (không phải xung PWM).',
  },

  // Topic 3: PWM & Servo (3 câu)
  {
    id: 'q8',
    topic: 'PWM & Servo',
    question: 'Trong ESP32 Arduino Core 3.x, hàm nào dùng để gắn một chân GPIO vào bộ phát xung PWM với tần số và độ phân giải?',
    options: [
      'ledcSetupChannel(pin, freq)',
      'analogWriteFrequency(pin, 5000)',
      'ledcAttach(pin, freq, resolution)',
      'Wire.begin(pin, freq)',
    ],
    correctIndex: 2,
    explanation:
      'Core 3.x đơn giản hóa API LEDC: chỉ cần gọi ledcAttach(pin, freq, resolution) ở setup() rồi gọi ledcWrite(pin, duty).',
  },
  {
    id: 'q9',
    topic: 'PWM & Servo',
    question: 'Động cơ Servo SG90 tiêu chuẩn hoạt động với tần số PWM và chu kỳ xung bao nhiêu?',
    options: ['50 Hz (chu kỳ 20 ms)', '5000 Hz (chu kỳ 0.2 ms)', '400 kHz (tốc độ I2C)', '115200 Hz (tốc độ UART)'],
    correctIndex: 0,
    explanation:
      'Servo SG90 dùng xung PWM tần số 50 Hz (chu kỳ 20 ms), độ rộng xung từ 1 ms (0°) đến 2 ms (180°).',
  },
  {
    id: 'q10',
    topic: 'PWM & Servo',
    question: 'Khi điều khiển Servo SG90 bằng ESP32 ở tần số 50 Hz và độ phân giải 16-bit (0–65535), dây nguồn đỏ của Servo nên nối vào đâu?',
    options: [
      'Nối vào chân 3V3 của ESP32',
      'Nối vào chân VIN (5V) hoặc nguồn 5V ngoài và nối chung GND',
      'Nối vào chân GPIO36 (VP)',
      'Nối vào chân GPIO11 (CMD)',
    ],
    correctIndex: 1,
    explanation:
      'Servo SG90 cần nguồn 5V đủ dòng để quay ổn định; lấy từ chân 3V3 dễ làm sụt áp và reset ESP32.',
  },

  // Topic 4: I2C / SPI / UART (4 câu)
  {
    id: 'q11',
    topic: 'I2C / SPI / UART',
    question: 'Hai chân mặc định cho giao tiếp I2C (SDA và SCL) trên bo mạch ESP32-DevKitC V1 là chân nào?',
    options: [
      'GPIO18 (SDA) và GPIO19 (SCL)',
      'GPIO21 (SDA) và GPIO22 (SCL)',
      'GPIO34 (SDA) và GPIO35 (SCL)',
      'GPIO16 (SDA) và GPIO17 (SCL)',
    ],
    correctIndex: 1,
    explanation:
      'Theo chuẩn thư viện Wire của ESP32, GPIO21 là SDA và GPIO22 là SCL mặc định khi gọi Wire.begin().',
  },
  {
    id: 'q12',
    topic: 'I2C / SPI / UART',
    question: 'Bộ chân mặc định của giao tiếp VSPI trên ESP32-WROOM-32 gồm những chân nào?',
    options: [
      'SCK=18, MISO=19, MOSI=23, CS=5',
      'SCK=21, MISO=22, MOSI=4, CS=2',
      'SCK=6, MISO=7, MOSI=8, CS=11',
      'SCK=34, MISO=35, MOSI=36, CS=39',
    ],
    correctIndex: 0,
    explanation:
      'VSPI mặc định dùng GPIO18 (SCK), GPIO19 (MISO), GPIO23 (MOSI) và GPIO5 (CS) — rất an toàn và không chạm chân Flash.',
  },
  {
    id: 'q13',
    topic: 'I2C / SPI / UART',
    question: 'Cặp chân mặc định cho Serial2 (UART2) để giao tiếp GPS hoặc module SIM mà không ảnh hưởng cổng nạp USB là cặp nào?',
    options: ['GPIO1 (TX0) và GPIO3 (RX0)', 'GPIO16 (RX2) và GPIO17 (TX2)', 'GPIO9 và GPIO10', 'GPIO34 và GPIO35'],
    correctIndex: 1,
    explanation:
      'UART2 mặc định trên GPIO16 (RX2) và GPIO17 (TX2), tách biệt hoàn toàn với UART0 (GPIO1/3) đang phục vụ nạp code USB.',
  },
  {
    id: 'q14',
    topic: 'I2C / SPI / UART',
    question: 'Khi màn hình OLED I2C không hiển thị, công cụ phần mềm nào giúp kiểm tra đúng địa chỉ (0x3C hay 0x3D) nhanh nhất?',
    options: [
      'I2C Scanner dùng Wire.beginTransmission() dò từ 0x01 đến 0x7F',
      'Chạy ledcAttach() ở 5000 Hz',
      'Đo cảm ứng điện dung bằng touchRead(21)',
      'Thay đổi baudrate UART lên 921600',
    ],
    correctIndex: 0,
    explanation:
      'I2C Scanner quét toàn bộ địa chỉ 7-bit trên bus I2C (GPIO21/22) để xác nhận thiết bị có phản hồi ACK và ở địa chỉ nào.',
  },

  // Topic 5: Wi-Fi & MQTT (3 câu)
  {
    id: 'q15',
    topic: 'Wi-Fi & MQTT',
    question: 'ESP32-WROOM-32 hỗ trợ băng tần Wi-Fi nào khi hoạt động ở chế độ WIFI_STA?',
    options: [
      'Chỉ băng tần 2.4 GHz (802.11 b/g/n)',
      'Cả 2.4 GHz và 5 GHz',
      'Chỉ băng tần 5 GHz (Wi-Fi 6)',
      'Chỉ mạng di động 4G LTE tích hợp sẵn',
    ],
    correctIndex: 0,
    explanation:
      'Chip ESP32-WROOM-32 chỉ tích hợp radio Wi-Fi 2.4 GHz; nếu router chỉ phát SSID 5 GHz thì ESP32 sẽ không tìm thấy mạng.',
  },
  {
    id: 'q16',
    topic: 'Wi-Fi & MQTT',
    question: 'Cổng TCP mặc định (không mã hóa) thường dùng khi ESP32 kết nối tới MQTT Broker như Mosquitto là cổng nào?',
    options: ['Port 80', 'Port 443', 'Port 1883', 'Port 115200'],
    correctIndex: 2,
    explanation:
      'Giao thức MQTT sử dụng cổng 1883 cho kết nối TCP tiêu chuẩn (và cổng 8883 cho kết nối MQTT qua TLS).',
  },
  {
    id: 'q17',
    topic: 'Wi-Fi & MQTT',
    question: 'Để tránh tình trạng Brownout Detector reset ngẫu nhiên khi ESP32 bật Wi-Fi, nguồn USB cấp cho bo cần đảm bảo tối thiểu bao nhiêu?',
    options: ['50 mA ở 1.8V', '≥ 500 mA ở 5V qua cáp truyền dữ liệu tốt', '10 mA từ pin cúc áo CR2032', 'Cắm qua điện trở 10kΩ vào chân VIN'],
    correctIndex: 1,
    explanation:
      'Khi phát sóng Wi-Fi, dòng đỉnh có thể vọt lên 250–350 mA; dây cáp mỏng hoặc cổng nguồn < 500 mA dễ gây sụt áp và reset Brownout.',
  },

  // Topic 6: Strapping & Flash (3 câu)
  {
    id: 'q18',
    topic: 'Strapping & Flash',
    question: 'Tại sao nối cảm biến kéo mức HIGH vào GPIO12 có thể khiến ESP32 không boot được?',
    options: [
      'GPIO12 chỉ hỗ trợ ngõ ra PWM, không nhận tín hiệu vào',
      'GPIO12 quyết định điện áp cấp cho bộ nhớ Flash khi khởi động',
      'GPIO12 nối thẳng vào chân Reset (EN) của chip',
      'GPIO12 chạy ở mức logic 5V khác với các chân còn lại',
    ],
    correctIndex: 1,
    explanation:
      'GPIO12 là Strapping Pin quy định mức điện áp Flash (1.8V hoặc 3.3V). Nếu bị kéo HIGH lúc cấp nguồn, Flash 3.3V không đọc được firmware.',
  },
  {
    id: 'q19',
    topic: 'Strapping & Flash',
    question: 'Nhóm chân GPIO nào trên ESP32-DevKitC V1 kết nối trực tiếp với bộ nhớ SPI Flash nội và tuyệt đối KHÔNG được dùng làm GPIO?',
    options: ['GPIO32 – GPIO39', 'GPIO6 – GPIO11 (CLK, SD0, SD1, SD2, SD3, CMD)', 'GPIO16 – GPIO19', 'GPIO21 – GPIO23'],
    correctIndex: 1,
    explanation:
      'Các chân GPIO6 đến GPIO11 gắn trực tiếp vào bus của chip SPI Flash chứa chương trình. Mọi tác động IO vào nhóm chân này sẽ làm treo/crash chip.',
  },
  {
    id: 'q20',
    topic: 'Strapping & Flash',
    question: 'Chân Strapping nào quyết định việc ESP32 vào chế độ nạp firmware (Download Mode) khi ở mức LOW lúc reset?',
    options: ['GPIO0 (nối với nút BOOT trên bo mạch)', 'GPIO34 (ADC1_CH6)', 'GPIO21 (I2C_SDA)', 'GPIO25 (DAC1)'],
    correctIndex: 0,
    explanation:
      'GPIO0 là chân BOOT Strapping: nếu giữ mức LOW trong lúc Reset/cấp nguồn, ESP32 sẽ vào chế độ chờ nạp firmware thay vì chạy chương trình đã lưu.',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-spark',
    title: 'Tia lửa đầu tiên',
    description: 'Hoàn thành bài học đầu tiên trên hành trình làm chủ phần cứng ESP32.',
    icon: 'bolt',
    requirementLabel: 'Hoàn thành 1 bài học',
  },
  {
    id: 'gpio-master',
    title: 'Bậc thầy GPIO',
    description: 'Hoàn thành ít nhất 4 bài học và nắm vững nguyên tắc an toàn điện áp 3.3V.',
    icon: 'memory',
    requirementLabel: 'Hoàn thành 4 bài học',
  },
  {
    id: 'sensor-builder',
    title: 'Thợ lắp cảm biến',
    description: 'Chạy thử tối thiểu 2 dự án thực hành mạch trong Phòng Lab ảo.',
    icon: 'sensors',
    requirementLabel: 'Chạy 2 dự án Lab',
  },
  {
    id: 'quiz-ace',
    title: 'Quán quân Trắc nghiệm',
    description: 'Trả lời đúng tuyệt đối 100% câu hỏi trong một lượt kiểm tra kiến thức.',
    icon: 'emoji_events',
    requirementLabel: 'Đạt 100% ở 1 lượt Quiz',
  },
  {
    id: 'iot-explorer',
    title: 'Nhà thám hiểm IoT',
    description: 'Chinh phục toàn bộ 12 bài học từ GPIO cơ bản đến Wi-Fi, Servo & MQTT.',
    icon: 'rocket_launch',
    requirementLabel: 'Hoàn thành 12/12 bài học',
  },
  {
    id: 'streak-7',
    title: 'Bền bỉ 7 ngày',
    description: 'Duy trì chuỗi học tập đều đặn từ 7 ngày liên tiếp trở lên cùng Mèo Kỹ Sư.',
    icon: 'local_fire_department',
    requirementLabel: 'Chuỗi học ≥ 7 ngày',
  },
  {
    id: 'stage-champion',
    title: 'Chinh phục Ải',
    description: 'Hoàn thành ít nhất 6 màn luyện tập tương tác trên bản đồ thực chiến ESP32.',
    icon: 'military_tech',
    requirementLabel: '6 màn',
  },
  {
    id: 'xp-500',
    title: 'Kỹ sư 500 EXP',
    description: 'Tích lũy từ 500 EXP trở lên qua các màn luyện tập, bài học và Phòng Lab.',
    icon: 'bolt',
    requirementLabel: '500 EXP',
  },
];

const PIN_SAFETY_LABELS: Record<PinInfo['safety'], string> = {
  safe: 'An toàn',
  caution: 'Thận trọng',
  avoid: 'TUYỆT ĐỐI TRÁNH',
  power: 'Nguồn / Điều khiển',
};

function formatPinInfoReply(pin: PinInfo): string {
  const aliasPart = pin.alias ? ` (${pin.alias})` : '';
  const safetyLabel = PIN_SAFETY_LABELS[pin.safety];
  const gndExtra =
    pin.alias === 'GND'
      ? ' Bo ESP32-DevKitC V1 có 3 chân GND thông mạch nội (chân #14, #20 và #26).'
      : '';
  return `${pin.name}${aliasPart} [Chân #${pin.pinNumber} · ${safetyLabel}] — ${pin.role} (${pin.volt}). ${pin.desc}${gndExtra} Lưu ý: ${pin.warn} Mẫu code: \`${pin.code}\``;
}

function findSinglePinQuery(q: string): { pin?: PinInfo; missingGpio?: number } | null {
  // Check 3V3 / 3.3V first so "chân 3.3V" never parses as GPIO3
  if (/\b3v3\b/.test(q) || /\b(?:chân|chan|pin)\s*3\.3\s*v\b/.test(q)) {
    const found = PINS.find((p) => p.name === '3V3');
    if (found) return { pin: found };
  }

  // Check explicit GPIO / chân / pin numbers (avoid matching voltages/units like "5 V", "3.3V")
  const gpioMatches = Array.from(
    q.matchAll(/\b(?:gpio|chân|chan|pin|io)\s*(\d{1,2})\b(?!\s*(?:\.\d|v\b|volt|ma\b|hz\b|khz\b|mhz\b|ms\b|k?ω|k?ohm))/g),
  );
  const uniqueNums = Array.from(new Set(gpioMatches.map((m) => Number(m[1]))));
  if (uniqueNums.length === 1) {
    const num = uniqueNums[0];
    const targetName = `GPIO${num}`;
    const found = PINS.find((p) => p.name === targetName);
    if (found) {
      return { pin: found };
    }
    if (num >= 0 && num <= 39) {
      return { missingGpio: num };
    }
  }
  if (uniqueNums.length > 1) {
    return null;
  }

  // Named power / control / alias pins
  if (/\bvin\b/.test(q) && !q.includes('servo') && !q.includes('sg90')) {
    const found = PINS.find((p) => p.name === 'VIN');
    if (found) return { pin: found };
  }
  if (
    /\b(?:chân|chan|pin|nút|nut)\s+en\b/.test(q) ||
    /^\s*en\s*\??$/.test(q) ||
    q.includes('chip_pu')
  ) {
    const found = PINS.find((p) => p.name === 'EN');
    if (found) return { pin: found };
  }
  if (
    /\bgnd\b/.test(q) &&
    !q.includes('servo') &&
    !q.includes('dht') &&
    !q.includes('pullup') &&
    !q.includes('nút') &&
    !q.includes('nut') &&
    !q.includes('oled')
  ) {
    const found = PINS.find((p) => p.name === 'GND-14');
    if (found) return { pin: found };
  }

  const aliasMap: Record<string, string> = {
    vp: 'GPIO36',
    vn: 'GPIO39',
    dac1: 'GPIO25',
    dac2: 'GPIO26',
    tx0: 'GPIO1',
    rx0: 'GPIO3',
    tx2: 'GPIO17',
    rx2: 'GPIO16',
    mtdi: 'GPIO12',
    mtdo: 'GPIO15',
  };
  for (const [alias, pinName] of Object.entries(aliasMap)) {
    if (new RegExp(`\\b${alias}\\b`).test(q)) {
      const found = PINS.find((p) => p.name === pinName);
      if (found) return { pin: found };
    }
  }

  return null;
}

function getCodeSnippetReply(q: string): string | null {
  const wantsCode =
    q.includes('code') ||
    q.includes('mẫu') ||
    q.includes('mau') ||
    q.includes('ví dụ') ||
    q.includes('vi du') ||
    q.includes('sketch') ||
    q.includes('snippet') ||
    q.includes('viết');

  if (!wantsCode) {
    return null;
  }

  const matchLesson = (id: string, intro: string): string => {
    const lesson = LESSONS.find((l) => l.id === id);
    if (!lesson) return intro;
    return `${intro}\n\`\`\`cpp\n${lesson.code}\n\`\`\``;
  };

  if (q.includes('mqtt') || q.includes('pubsub')) {
    return matchLesson('lesson-12', 'Code mẫu gửi telemetry MQTT (Port 1883, nhớ dùng millis() trong dự án thực tế):');
  }
  if (q.includes('servo') || q.includes('sg90')) {
    return matchLesson('lesson-11', 'Code mẫu xoay Servo SG90 (50Hz, 16-bit LEDC Core 3.x trên GPIO18, nguồn 5V VIN):');
  }
  if (q.includes('webserver') || q.includes('web server') || q.includes('http')) {
    return matchLesson('lesson-10', 'Code mẫu tạo WebServer cục bộ cổng 80 điều khiển LED trên GPIO2:');
  }
  if (q.includes('wifi') || q.includes('wi-fi')) {
    return matchLesson('lesson-9', 'Code mẫu kết nối Wi-Fi 2.4GHz chế độ WIFI_STA có tự động kết nối lại:');
  }
  if (q.includes('uart') || q.includes('serial2') || q.includes('gps')) {
    return matchLesson('lesson-8', 'Code mẫu cầu nối HardwareSerial UART2 (RX2=GPIO16, TX2=GPIO17):');
  }
  if (/\b(?:v?spi|hspi)\b/.test(q) || q.includes('tft') || q.includes('microsd')) {
    return matchLesson('lesson-7', 'Code mẫu khởi tạo bus VSPI (SCK=18, MISO=19, MOSI=23, CS=5):');
  }
  if (q.includes('oled') || q.includes('i2c') || q.includes('ssd1306')) {
    return matchLesson('lesson-6', 'Code mẫu hiển thị màn hình OLED SSD1306 địa chỉ 0x3C qua I2C (GPIO21/22):');
  }
  if (q.includes('dht')) {
    return matchLesson('lesson-5', 'Code mẫu đọc nhiệt độ & độ ẩm DHT22 trên GPIO4 (nhớ trở kéo 10kΩ và delay 2000ms):');
  }
  if (q.includes('adc') || q.includes('analog') || q.includes('biến trở') || q.includes('bien tro')) {
    return matchLesson('lesson-4', 'Code mẫu đọc biến trở 12-bit qua ADC1 (GPIO34 — an toàn khi chạy Wi-Fi):');
  }
  if (q.includes('pwm') || q.includes('ledc') || q.includes('mờ led') || q.includes('mo led')) {
    return matchLesson('lesson-3', 'Code mẫu làm mờ LED bằng PWM LEDC chuẩn Arduino Core 3.x (5000Hz, 8-bit):');
  }
  if (q.includes('nút') || q.includes('nut') || q.includes('button') || q.includes('pullup')) {
    return matchLesson('lesson-2', 'Code mẫu đọc nút bấm chống nhiễu trôi với INPUT_PULLUP trên GPIO4:');
  }
  if (q.includes('blink') || q.includes('nháy') || q.includes('nhay') || q.includes('led')) {
    return matchLesson('lesson-1', 'Code mẫu nháy đèn LED Onboard trên GPIO2 và in thông tin chip ESP32:');
  }

  return null;
}

export function getCatAssistantReply(query: string, contextRoute: AppRoute): string {
  const q = query.trim().toLowerCase();

  // 0. Error Debugging & Core 3.x Migration (highest priority)
  if (
    q.includes('ledcsetup') ||
    q.includes('ledcattachpin') ||
    q.includes('core 2') ||
    ((q.includes('core 3') || q.includes('ledc')) &&
      (q.includes('lỗi') ||
        q.includes('loi') ||
        q.includes('error') ||
        q.includes('not declared') ||
        q.includes('khác gì') ||
        q.includes('khac gi') ||
        q.includes('migration') ||
        q.includes('chuyển')))
  ) {
    return 'Lỗi kinh điển khi nâng lên ESP32 Arduino Core 3.x: hai hàm cũ `ledcSetup()` và `ledcAttachPin()` đã bị gỡ bỏ! Hãy đổi sang cú pháp mới gọn hơn: `ledcAttach(pin, 5000, 8);` trong `setup()` và `ledcWrite(pin, duty);` trong `loop()` (truyền trực tiếp số chân `pin`, không cần quản lý channel nữa).';
  }

  if (
    q.includes('brownout') ||
    q.includes('tự reset') ||
    q.includes('tu reset') ||
    q.includes('reset liên tục') ||
    q.includes('reset lien tuc') ||
    q.includes('sụt áp') ||
    q.includes('sut ap')
  ) {
    return 'Lỗi "Brownout detector was triggered" xảy ra khi điện áp nguồn sụt đột ngột (thường lúc bật Wi-Fi hút đỉnh 250–350mA hoặc Servo quay). Cách xử lý: (1) Đổi cáp USB truyền dữ liệu lõi dày + nguồn 5V ≥ 500mA; (2) Cấp nguồn 5V cho Servo từ VIN/nguồn rời và nối chung GND; (3) Thêm tụ lọc 100µF–470µF gần chân nguồn nếu tải biến thiên mạnh.';
  }

  if (
    /\bnan\b/.test(q) ||
    (q.includes('dht') && (q.includes('lỗi') || q.includes('loi') || q.includes('không đọc') || q.includes('khong doc')))
  ) {
    return 'Gỡ lỗi DHT22 trả về NaN: (1) Đảm bảo chu kỳ đọc tối thiểu 2000ms (2 giây/lần); (2) Với cảm biến trần 4 chân, mắc điện trở kéo lên 10kΩ từ DATA lên 3.3V; (3) Kiểm tra đúng `#define DHTTYPE DHT22` và nối DATA vào GPIO4, VCC vào 3V3, GND vào GND; (4) Luôn kiểm tra `if (!isnan(t) && !isnan(h))`.';
  }

  if (
    (q.includes('oled') && (q.includes('đen') || q.includes('den') || q.includes('không lên') || q.includes('khong len') || q.includes('lỗi') || q.includes('loi') || q.includes('trắng') || q.includes('blank'))) ||
    q.includes('0x3c') ||
    q.includes('0x3d') ||
    q.includes('i2c scanner')
  ) {
    return 'Gỡ lỗi màn hình OLED SSD1306 không lên hình: (1) Chạy I2C Scanner trên `Wire.begin(21, 22)` để kiểm tra địa chỉ thực tế là `0x3C` hay `0x3D`; (2) Kiểm tra đúng thứ tự SDA=GPIO21, SCL=GPIO22 và nguồn 3.3V; (3) Nhớ gọi `display.display()` sau khi vẽ/in chữ để đẩy bộ đệm ra màn hình!';
  }

  if (
    q.includes('boot fail') ||
    q.includes('không boot') ||
    q.includes('khong boot') ||
    q.includes('lỗi boot') ||
    q.includes('loi boot') ||
    q.includes('không nạp') ||
    q.includes('khong nap') ||
    q.includes('lỗi nạp') ||
    q.includes('loi nap') ||
    q.includes('failed to connect') ||
    q.includes('timed out') ||
    q.includes('packet header')
  ) {
    return 'Gỡ lỗi ESP32 không boot / không nạp được code: (1) Giữ nút BOOT (GPIO0), nhấn thả nút EN (RESET) rồi nhả BOOT khi IDE hiện "Connecting..."; (2) Rút dây khỏi GPIO12 (bị kéo HIGH lúc boot sẽ chọn sai Flash 1.8V!) và GPIO2 (không kéo HIGH khi nạp UART); (3) Ngắt thiết bị ngoài đang cắm vào UART0 (GPIO1/GPIO3); (4) Kiểm tra driver CP2102/CH340 và dùng cáp USB có dây dữ liệu.';
  }

  // 1. Duolingo Practice, EXP, Level & Streak Freeze tips
  if (
    /\b(?:exp|xp)\b/.test(q) ||
    q.includes('streak') ||
    q.includes('chuỗi') ||
    q.includes('chuoi') ||
    q.includes('freeze') ||
    q.includes('đóng băng') ||
    q.includes('dong bang') ||
    q.includes('khiên') ||
    q.includes('khien') ||
    q.includes('duolingo') ||
    q.includes('level') ||
    q.includes('cấp độ') ||
    q.includes('cap do') ||
    q.includes('màn chơi') ||
    q.includes('man choi') ||
    q.includes('mục tiêu ngày') ||
    q.includes('muc tieu ngay')
  ) {
    return 'Mẹo cày EXP & giữ Streak cùng Mèo Kỹ Sư: Lộ trình có 12 màn luyện tập chia làm 4 Chương (màn 3, 6, 9, 12 là Boss thưởng lớn). Đạt ≥ 95% chính xác hoặc giữ trọn Tim để nhận 3 sao! Hoàn thành màn chơi, bài học và Phòng Lab sẽ tích EXP tăng từ Lv.1 Tân binh 3.3V lên Lv.10 Kiến trúc sư Silicon, đồng thời tăng chuỗi ngày Streak. Bạn còn có thể dùng 100 EXP mua Khiên đóng băng (Streak Freeze) để tự động bảo vệ chuỗi nếu lỡ bận 1 ngày!';
  }

  // 2. Direct Code Snippet Requests
  const codeReply = getCodeSnippetReply(q);
  if (codeReply) {
    return codeReply;
  }

  // 3. Specific Single-Pin Lookup powered directly by PINS (all 38 DevKitC V1 pins)
  const pinLookup = findSinglePinQuery(q);
  if (pinLookup?.pin) {
    return formatPinInfoReply(pinLookup.pin);
  }
  if (pinLookup?.missingGpio !== undefined) {
    return `Chân GPIO${pinLookup.missingGpio} không được đưa ra hàng rào chân trên bo ESP32-DevKitC V1 (38 chân). Bạn hãy ưu tiên các chân an toàn như GPIO4, GPIO13, GPIO16, GPIO17, GPIO18, GPIO19, GPIO21, GPIO22, GPIO23, GPIO27, GPIO32 hoặc GPIO33 nhé!`;
  }

  // 4. GPIO6-11 Flash pins
  if (
    q.includes('flash') ||
    q.includes('sd0') ||
    q.includes('sd1') ||
    q.includes('sd2') ||
    q.includes('sd3') ||
    /\bcmd\b/.test(q) ||
    /\bclk\b/.test(q)
  ) {
    return 'Cảnh báo đỏ! Nhóm chân GPIO6–GPIO11 (CLK, SD0, SD1, SD2, SD3, CMD) nối thẳng với bộ nhớ SPI Flash nội của ESP32-WROOM-32. Tuyệt đối KHÔNG dùng làm GPIO hay gắn linh kiện ngoài vì sẽ làm chip treo/crash ngay lập tức!';
  }

  // 5. DAC pins (GPIO25 / GPIO26)
  if (/\bdac\d?\b/.test(q) || q.includes('dacwrite') || q.includes('âm thanh') || q.includes('am thanh')) {
    return 'ESP32 có 2 bộ DAC 8-bit thực thụ là GPIO25 (DAC1) và GPIO26 (DAC2), xuất điện áp tương tự 0–3.3V bằng hàm `dacWrite(pin, 0..255)`. Lưu ý: chức năng ADC2 trên hai chân này bị khóa khi bật Wi-Fi, nhưng `dacWrite()` và I/O số vẫn chạy bình thường!';
  }

  // 6. Capacitive Touch pins
  if (q.includes('touch') || q.includes('chạm') || q.includes('cham') || q.includes('cảm ứng') || q.includes('cam ung')) {
    return 'ESP32 có 10 kênh cảm biến chạm điện dung (Touch0–Touch9) trên GPIO4, 0, 2, 15, 13, 12, 14, 27, 33, 32, đọc bằng `touchRead(pin)` (giá trị giảm khi chạm tay). Nên ưu tiên GPIO32, 33, 27, 13, 4 để tránh chạm chân Strapping!';
  }

  // 7. Input-only GPIO34-39 & Pull-up
  if (
    q.includes('input-only') ||
    q.includes('input only') ||
    q.includes('pullup') ||
    q.includes('nút bấm') ||
    q.includes('nut bam')
  ) {
    return 'Lưu ý: GPIO34, 35, 36 (VP) và 39 (VN) là các chân chỉ đọc (Input-Only): không thể xuất OUTPUT/PWM và KHÔNG có điện trở kéo nội `INPUT_PULLUP`/`INPUT_PULLDOWN`. Nếu làm nút bấm dùng kéo nội, hãy chọn GPIO4, GPIO13, GPIO27 hoặc GPIO32 nhé!';
  }

  // 8. Strapping pins (GPIO0, 2, 5, 12, 15)
  if (q.includes('strapping') || q.includes('boot')) {
    return '5 chân Strapping cần chú ý lúc cấp nguồn/reset: GPIO0 (kéo LOW sẽ vào chế độ nạp firmware), GPIO2 (phải LOW/thả nổi khi nạp UART), GPIO12 (nếu kéo HIGH lúc boot sẽ chọn sai Flash 1.8V gây lỗi khởi động!), GPIO5 và GPIO15 (ảnh hưởng timing/log ROM). Tránh ép mức sai lên các chân này khi khởi động!';
  }

  // 9. ADC1 vs ADC2
  if (q.includes('adc') || q.includes('analog') || q.includes('biến trở') || q.includes('bien tro')) {
    return 'ESP32 có ADC 12-bit (0–4095). Luôn ưu tiên ADC1 (GPIO32, 33, 34, 35, 36, 39) vì bộ ADC2 (GPIO0, 2, 4, 12–15, 25–27) dùng chung phần cứng với khối RF và sẽ báo lỗi khi bạn bật Wi-Fi!';
  }

  // 10. Servo SG90 (check before generic PWM)
  if (q.includes('servo') || q.includes('sg90')) {
    return 'Servo SG90 dùng xung PWM tần số 50 Hz (chu kỳ 20ms) với độ phân giải 16-bit: `ledcAttach(18, 50, 16)` — duty ~1638 (0°), ~4915 (90°), ~8192 (180°). Quan trọng: cấp nguồn 5V từ chân VIN (không lấy từ 3V3) và nối chung GND với ESP32!';
  }

  // 11. PWM / LEDC
  if (q.includes('pwm') || q.includes('ledc') || q.includes('duty') || q.includes('độ sáng') || q.includes('do sang')) {
    return 'Với ESP32 Arduino Core 3.x, dùng bộ LEDC 16 kênh phần cứng bằng `ledcAttach(pin, freq, bits)` rồi gọi `ledcWrite(pin, duty)`. Đèn LED dùng tốt ở 5000 Hz / 8-bit (0–255), còn Servo SG90 dùng 50 Hz / 16-bit.';
  }

  // 12. I2C / OLED
  if (
    q.includes('i2c') ||
    q.includes('oled') ||
    q.includes('ssd1306') ||
    q.includes('bme280') ||
    /\bsda\b/.test(q) ||
    /\bscl\b/.test(q)
  ) {
    return 'Chân I2C mặc định trên ESP32 là GPIO21 (SDA) và GPIO22 (SCL) qua `Wire.begin(21, 22)`. Nếu màn hình OLED không lên hình, hãy chạy I2C Scanner để kiểm tra đúng địa chỉ `0x3C` hay `0x3D` và chắc chắn đang cấp nguồn 3.3V ổn định!';
  }

  // 13. SPI / VSPI
  if (
    /\b(?:v?spi|hspi)\b/.test(q) ||
    q.includes('tft') ||
    q.includes('microsd') ||
    q.includes('thẻ nhớ') ||
    q.includes('the nho') ||
    /\b(?:mosi|miso|sck)\b/.test(q)
  ) {
    return 'Hãy ưu tiên bus VSPI tốc độ cao: GPIO18 (SCK), GPIO19 (MISO), GPIO23 (MOSI) và GPIO5 (CS) qua `SPI.begin(18, 19, 23, 5)`. Nếu gắn nhiều module SPI cùng lúc, mỗi module phải có một chân CS riêng!';
  }

  // 14. UART2 / Serial
  if (q.includes('uart') || q.includes('serial') || q.includes('gps') || q.includes('rs485')) {
    return 'Giữ nguyên UART0 (GPIO1 TX0 / GPIO3 RX0) cho nạp code & Serial Monitor (115200 bps). Khi nối GPS, SIM hay RS485, hãy dùng `Serial2.begin(9600, SERIAL_8N1, 16, 17)` đấu chéo TX↔RX — và nhớ chia áp xuống 3.3V nếu thiết bị ngoài xuất 5V TX!';
  }

  // 15. DHT22
  if (q.includes('dht') || q.includes('nhiệt') || q.includes('nhiet') || q.includes('độ ẩm') || q.includes('do am')) {
    return 'Cảm biến DHT22 nối DATA vào GPIO4, VCC vào 3V3, GND vào GND. Nếu dùng loại cảm biến trần 4 chân, nhớ mắc thêm điện trở kéo lên 10kΩ từ DATA lên 3.3V và đọc cách nhau tối thiểu 2 giây (2000ms) để tránh trả về NaN!';
  }

  // 16. WebServer (check before generic wifi)
  if (q.includes('webserver') || q.includes('web server') || q.includes('http') || q.includes('port 80') || q.includes('handleclient')) {
    return 'Thư viện `WebServer(80)` cho phép điều khiển ESP32 qua trình duyệt trong mạng LAN không cần Internet. Nhớ gọi `server.handleClient()` liên tục trong `loop()` và tránh dùng `delay()` dài để trang web phản hồi tức thì!';
  }

  // 17. MQTT
  if (q.includes('mqtt') || q.includes('broker') || q.includes('pubsub') || q.includes('1883') || q.includes('millis')) {
    return 'MQTT chạy mặc định qua cổng 1883, rất nhẹ cho telemetry IoT. Khi dùng `PubSubClient`, hãy thay `delay(5000)` bằng bộ đếm `millis()` để `client.loop()` chạy liên tục, giữ gói tin Keep-Alive không bị rớt kết nối!';
  }

  // 18. Wi-Fi
  if (q.includes('wifi') || q.includes('wi-fi') || q.includes('2.4') || q.includes('reset')) {
    return 'ESP32-WROOM-32 chỉ hỗ trợ Wi-Fi 2.4 GHz (không bắt được 5 GHz). Lúc khởi tạo RF dòng đỉnh đạt 250–350mA: nếu nguồn yếu dưới 500mA hoặc cáp USB kém sẽ kích hoạt Brownout Detector tự reset. Hãy dùng nguồn ổn định và bật `WiFi.setAutoReconnect(true)`!';
  }

  // 19. 3.3V Protection, LED Resistor, Power
  if (
    q.includes('3.3v') ||
    q.includes('5v') ||
    q.includes('điện trở') ||
    q.includes('dien tro') ||
    q.includes('220') ||
    q.includes('40ma') ||
    q.includes('cháy') ||
    q.includes('bảo vệ') ||
    q.includes('led')
  ) {
    return 'Toàn bộ chân GPIO ESP32 chạy mức logic 3.3V (dòng khuyến nghị tối đa 40mA/chân): tuyệt đối không đưa trực tiếp 5V vào GPIO! Khi mắc LED ngoài, luôn nối tiếp trở hạn dòng 220 Ω – 330 Ω; chỉ lấy 5V từ chân VIN cho tải như Servo SG90/Relay.';
  }

  if (contextRoute === 'pinout') {
    return 'Mình gợi ý bạn chạm trực tiếp vào bất kỳ chân nào trên sơ đồ 38 chân DevKitC V1 hoặc gõ tên chân (ví dụ "GPIO12", "GPIO34", "VIN", "3V3") để xem mức an toàn, chức năng và mẫu code ngay nhé!';
  }
  if (contextRoute === 'lab') {
    return 'Nhớ kiểm tra nguồn 3.3V, nối chung GND giữa ESP32 với cảm biến và thử chạy mô phỏng Serial Monitor để nhận thêm EXP trước khi nạp code thật nhé!';
  }
  if (contextRoute === 'lesson') {
    return 'Bạn thử tương tác với mô phỏng trong tab Nguyên lý, trả lời câu hỏi kiểm tra nhanh, rồi chuyển sang tab Đấu dây để kiểm từng màu dây nối nhé!';
  }
  if (contextRoute === 'quiz') {
    return 'Mẹo chinh phục các màn luyện tập & Quiz: luôn nhớ ADC1 (32–39) chạy cùng Wi-Fi, GPIO6–11 dành cho Flash nội, 5 chân Strapping là 0, 2, 5, 12, 15, và Arduino Core 3.x dùng `ledcAttach()`!';
  }
  return `Mình đã sẵn sàng hỗ trợ về "${query}"! Bạn có thể hỏi mình tra cứu bất kỳ chân nào (GPIO0–GPIO39, 3V3, VIN, EN, GND), xin code mẫu Arduino Core 3.x, gỡ lỗi Brownout / DHT22 NaN / OLED 0x3C / boot fail, hoặc mẹo cày EXP & giữ Streak nhé!`;
}

