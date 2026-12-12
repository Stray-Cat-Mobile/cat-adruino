export type AppRoute = 'roadmap' | 'pinout' | 'lab' | 'quiz' | 'lesson' | 'profile';

export const ASSETS = {
  mascot2d:
    'https://lh3.googleusercontent.com/aida/ALJJyrBNp2Z3SCTmz3Re5D58MaxVw_eW4gMSk6sP6se1Yz0brooJgDrGdiYsrdEuXZjHQRkE6TCOM6ezAz_6o-Hi9mo6kHp3nIJhZwnNY4z2rfKDT7c13Mc3DGGCC7Yp0F636CZBA-4F0HQkdwxNBzXGfYz2tjy39CRZ8uCvWH0uvehhy23ayqYdRWVGUp0kmC1SIal7tPXsBj56N7LlLhK-v45q4btRiLjnb6e7yCMhr_-ttrOJK5CGB-o2WZLIx58',
  mascot3d:
    'https://lh3.googleusercontent.com/aida/ALJJyrDA44HT8cctSvXmTnwJn4dRXJg64UgWlNwkECLvm2gxpXPrnLpg9KM12n6jAelYBO4t7fRayiqVvcJwvP2b3gM3D4tXxrGTyCAYnYVaA2XvAyIcDUiMo9dZxLznLQo-Yoc0hYra8_lPRB-XfkxNn4gWig6H43nkDmM3QFM4GdsQk6nc4qwdKJgX7JhodcMET9OSRKttpXcfpo6LZMVYjlED_QA3WUJLkTzHlz5rit2xNgfMfNkutpPTAnw',
  dht22Diagram:
    'https://lh3.googleusercontent.com/aida/ALJJyrDgWOI4W4doVhMZlMlTfGjTKwhGf-LZ2JQBYqj33M7ciUCw6UXllzsiYDItHLiNhCWmt-SUz7MBQtmbx81heuQxeaCyJaMPVraahgDTqEVuNNdi8sc9gCO8PqO1iq5RMBqEvCNAX3uuseYEF4TO-HdmhfeB7zfaO_Qxh8dKOIt7_nFVSk4XTq49WCBtX2oUz-B1FYLO3_8L5A2MvnlX6OT3zcHi6S-bJxgcvZPYYMWRe5da-GJWD-aca7PH8tvZ5g',
};

export interface WiringRow {
  pin: string;
  target: string;
  isPrimary?: boolean;
}

export interface Lesson {
  id: string;
  chapterNumber: number;
  lessonNumber: number;
  shortTitle: string;
  title: string;
  duration: string;
  specs: string[];
  catTip: string;
  theoryHeading: string;
  theoryBody: string;
  statBoxes: { label: string; value: string }[];
  hasPwmSimulator?: boolean;
  codeFile: string;
  code: string;
  wiringRows: WiringRow[];
  wiringNote: string;
}

export interface Chapter {
  id: string;
  number: number;
  label: string;
  title: string;
  summary: string;
  lessonIds: string[];
}

export const LESSONS: Lesson[] = [
  {
    id: 'lesson-1',
    chapterNumber: 1,
    lessonNumber: 1,
    shortTitle: 'Kiến trúc ESP32 & 3.3V',
    title: 'Tổng quan lõi kép Xtensa LX6 & 3.3V',
    duration: '8 phút',
    specs: ['Dual-Core 240MHz', 'Logic 3.3V', '8 phút'],
    catTip: 'ESP32 dùng điện áp logic 3.3V cho mọi chân GPIO. Không bao giờ cấp trực tiếp 5V vào chân tín hiệu nhé!',
    theoryHeading: 'Kiến trúc phần cứng ESP32-WROOM-32',
    theoryBody:
      'ESP32 sở hữu 2 nhân xử lý Xtensa LX6 chạy tới 240 MHz, tích hợp sẵn Wi-Fi 802.11 b/g/n và Bluetooth Low Energy. Khác với Arduino Uno (5V), toàn bộ chân I/O của ESP32 hoạt động ở mức 3.3V với dòng tối đa khuyến nghị 40mA mỗi chân.',
    statBoxes: [
      { label: 'Xung nhịp', value: '240 MHz' },
      { label: 'Logic I/O', value: '3.3V' },
      { label: 'SRAM', value: '520 KB' },
    ],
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
      { pin: 'VIN / USB', target: 'Nguồn 5V từ cáp USB máy tính', isPrimary: true },
      { pin: 'GPIO2', target: 'LED tích hợp sẵn trên bo DevKitC' },
      { pin: 'GND', target: 'Mass chung toàn mạch (0V)' },
    ],
    wiringNote: 'Lưu ý: Cấp nguồn qua cổng Micro-USB/Type-C đã có mạch hạ áp AMS1117 xuống 3.3V an toàn cho chip.',
  },
  {
    id: 'lesson-2',
    chapterNumber: 1,
    lessonNumber: 2,
    shortTitle: 'Nút bấm INPUT_PULLUP',
    title: 'Đọc nút bấm với INPUT_PULLUP',
    duration: '10 phút',
    specs: ['GPIO4 / GPIO14', 'Trở kéo nội', '10 phút'],
    catTip: 'Chế độ INPUT_PULLUP bật điện trở kéo lên nội ~45kΩ giúp tránh nhiễu trôi trạng thái mà không cần điện trở ngoài.',
    theoryHeading: 'Ngõ vào số & Chống trôi (Floating)',
    theoryBody:
      'Khi đọc nút bấm nối về GND, chân GPIO nếu để lơ lửng sẽ đọc sai giá trị do nhiễu điện từ. Kích hoạt INPUT_PULLUP giữ chân ở mức HIGH (1) khi thả nút và xuống LOW (0) khi nhấn. Lưu ý các chân chỉ đọc (GPIO34–GPIO39) không có trở kéo nội.',
    statBoxes: [
      { label: 'Mức nhả', value: 'HIGH (1)' },
      { label: 'Mức nhấn', value: 'LOW (0)' },
      { label: 'Trở nội', value: '~45 kΩ' },
    ],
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
      { pin: 'GPIO4', target: 'Một chân của nút nhấn 4 chân', isPrimary: true },
      { pin: 'GND', target: 'Chân đối diện của nút nhấn' },
    ],
    wiringNote: 'Không dùng GPIO34, 35, 36, 39 cho INPUT_PULLUP vì 4 chân này chỉ hỗ trợ ngõ vào thuần và thiếu mạch pull-up nội.',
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
      { pin: 'GPIO2', target: 'Điện trở 220 Ω → Chân dài LED (+)', isPrimary: true },
      { pin: 'GND', target: 'Chân ngắn LED (−)' },
    ],
    wiringNote: 'Lưu ý: Điện áp ra trên GPIO2 là 3.3V. Luôn mắc nối tiếp điện trở hạn dòng 220 Ω để bảo vệ chân vi điều khiển.',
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
      { pin: '3V3', target: 'Chân VCC biến trở / cảm biến', isPrimary: true },
      { pin: 'GPIO34', target: 'Chân tín hiệu giữa (SIG / OUT)' },
      { pin: 'GND', target: 'Chân GND biến trở' },
    ],
    wiringNote: 'Không đưa điện áp vượt quá 3.3V vào chân ADC để tránh sai lệch giá trị hoặc hỏng mạch đầu vào.',
  },
  {
    id: 'lesson-5',
    chapterNumber: 2,
    lessonNumber: 5,
    shortTitle: 'Đọc nhiệt ẩm DHT22',
    title: 'Đọc nhiệt độ & độ ẩm DHT22 qua GPIO4',
    duration: '15 phút',
    specs: ['GPIO4 · 1-Wire', 'DHT22 / AM2302', '15 phút'],
    catTip: 'Cảm biến DHT22 cần điện trở kéo lên 10kΩ từ chân DATA lên 3.3V nếu dùng loại cảm biến trần 4 chân.',
    theoryHeading: 'Giao thức 1-Wire đơn dây với DHT22',
    theoryBody:
      'DHT22 giao tiếp qua một đường dữ liệu duy nhất với chu kỳ lấy mẫu tối thiểu 2 giây/lần. Trên ESP32, chân GPIO4 ổn định cho giao thức định thời vi giây và không vướng xung đột khởi động.',
    statBoxes: [
      { label: 'Nguồn cấp', value: '3.3V' },
      { label: 'Chân DATA', value: 'GPIO4' },
      { label: 'Chu kỳ', value: '2000 ms' },
    ],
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
      { pin: '3V3', target: 'Chân VCC (+) của cảm biến DHT22', isPrimary: true },
      { pin: 'GPIO4', target: 'Chân DATA (kèm trở kéo 10kΩ lên 3.3V)' },
      { pin: 'GND', target: 'Chân GND (−) của cảm biến' },
    ],
    wiringNote: 'Khoảng thời gian giữa hai lần đọc DHT22 tối thiểu là 2 giây để tránh trả về giá trị NaN.',
  },
  {
    id: 'lesson-6',
    chapterNumber: 3,
    lessonNumber: 1,
    shortTitle: 'Quét địa chỉ I2C & OLED',
    title: 'Quét địa chỉ I2C trên GPIO21 & GPIO22',
    duration: '15 phút',
    specs: ['I2C · GPIO21 / 22', 'Địa chỉ 0x3C', '15 phút'],
    catTip: 'Nếu màn hình OLED không lên hình, hãy chạy đoạn code I2C Scanner trước để kiểm tra đúng địa chỉ 0x3C hay 0x3D nhé!',
    theoryHeading: 'Bus giao tiếp hai dây I2C mặc định',
    theoryBody:
      'ESP32 mặc định gán SDA vào GPIO21 và SCL vào GPIO22. Giao thức I2C cho phép nhiều thiết bị như OLED SSD1306, cảm biến BME280 cùng nối chung 2 dây nhờ mỗi thiết bị có một địa chỉ 7-bit riêng biệt.',
    statBoxes: [
      { label: 'SDA', value: 'GPIO21' },
      { label: 'SCL', value: 'GPIO22' },
      { label: 'Tốc độ', value: '400 kHz' },
    ],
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
      { pin: 'GPIO21 (SDA)', target: 'Chân SDA trên màn hình OLED / BME280', isPrimary: true },
      { pin: 'GPIO22 (SCL)', target: 'Chân SCL trên màn hình OLED / BME280' },
      { pin: '3V3 / GND', target: 'Cấp nguồn 3.3V và nối chung Mass' },
    ],
    wiringNote: 'Đa số module OLED 0.96 inch đã hàn sẵn trở kéo lên 4.7kΩ trên mạch, không cần lắp thêm trở ngoài.',
  },
  {
    id: 'lesson-7',
    chapterNumber: 3,
    lessonNumber: 2,
    shortTitle: 'Giao tiếp SPI với VSPI',
    title: 'Giao tiếp SPI tốc độ cao với VSPI',
    duration: '14 phút',
    specs: ['VSPI · 4 dây', 'GPIO18 / 19 / 23', '14 phút'],
    catTip: 'VSPI dùng bộ chân 18 (SCK), 19 (MISO), 23 (MOSI) và 5 (CS) — rất lý tưởng cho màn hình TFT màu và thẻ nhớ microSD.',
    theoryHeading: 'Chuẩn truyền dữ liệu đồng bộ VSPI',
    theoryBody:
      'Khác với I2C, SPI sử dụng 4 đường truyền tách biệt để gửi và nhận dữ liệu song công ở tốc độ hàng chục MHz. Trên ESP32-WROOM, bus VSPI được khuyến nghị thay vì HSPI để tránh chạm chân Flash hoặc Strapping.',
    statBoxes: [
      { label: 'SCK', value: 'GPIO18' },
      { label: 'MISO / MOSI', value: '19 / 23' },
      { label: 'CS', value: 'GPIO5' },
    ],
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
      { pin: 'GPIO18', target: 'Chân SCK / CLK của module SPI', isPrimary: true },
      { pin: 'GPIO23', target: 'Chân MOSI / DIN' },
      { pin: 'GPIO19', target: 'Chân MISO / DOUT' },
      { pin: 'GPIO5', target: 'Chân CS / SS chọn thiết bị' },
    ],
    wiringNote: 'Dùng riêng mỗi thiết bị SPI một chân CS khác nhau nếu gắn nhiều module trên cùng bus VSPI.',
  },
  {
    id: 'lesson-8',
    chapterNumber: 3,
    lessonNumber: 3,
    shortTitle: 'Debug UART & Serial2',
    title: 'Debug qua UART & Serial Monitor',
    duration: '10 phút',
    specs: ['UART0 / UART2', '115200 bps', '10 phút'],
    catTip: 'Giữ nguyên UART0 để debug qua USB, còn khi giao tiếp GPS hay SIM module hãy dùng HardwareSerial(2) trên GPIO16 & GPIO17!',
    theoryHeading: 'Ba bộ UART phần cứng linh hoạt',
    theoryBody:
      'ESP32 có 3 bộ UART phần cứng (UART0, UART1, UART2). UART0 nối sẵn tới chip chuyển USB-UART để nạp code và debug. UART2 (RX=16, TX=17) là lựa chọn an toàn nhất để nối cảm biến RS485, GPS hoặc DFPlayer.',
    statBoxes: [
      { label: 'Baudrate', value: '115200' },
      { label: 'RX2', value: 'GPIO16' },
      { label: 'TX2', value: 'GPIO17' },
    ],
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
      { pin: 'GPIO16 (RX2)', target: 'Nối chéo vào chân TX của thiết bị ngoài', isPrimary: true },
      { pin: 'GPIO17 (TX2)', target: 'Nối chéo vào chân RX của thiết bị ngoài' },
      { pin: 'GND', target: 'Nối chung GND giữa hai bo mạch' },
    ],
    wiringNote: 'Luôn đấu chéo TX → RX và RX → TX. Nếu thiết bị ngoài xuất 5V TX, cần cầu chia áp xuống 3.3V trước khi vào GPIO16.',
  },
  {
    id: 'lesson-9',
    chapterNumber: 4,
    lessonNumber: 1,
    shortTitle: 'Kết nối Wi-Fi STA',
    title: 'Kết nối Wi-Fi STA & xử lý mất mạng',
    duration: '14 phút',
    specs: ['Wi-Fi 2.4GHz', 'Auto Reconnect', '14 phút'],
    catTip: 'ESP32 chỉ hỗ trợ băng tần Wi-Fi 2.4 GHz! Đừng quên bật tự kết nối lại khi router khởi động lại nhé.',
    theoryHeading: 'Chế độ Station (STA) ổn định',
    theoryBody:
      'Ở chế độ WIFI_STA, ESP32 đóng vai trò thiết bị khách kết nối vào bộ phát Wi-Fi trong nhà. Việc theo dõi sự kiện WiFi.status() hoặc WiFi.onEvent() giúp thiết bị tự động kết nối lại nếu tín hiệu bị gián đoạn.',
    statBoxes: [
      { label: 'Băng tần', value: '2.4 GHz' },
      { label: 'Chế độ', value: 'WIFI_STA' },
      { label: 'Chuẩn', value: '802.11n' },
    ],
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
      { pin: 'Anten PCB', target: 'Giữ vùng anten đầu bo mạch thông thoáng, tránh kim loại', isPrimary: true },
      { pin: 'Nguồn 5V / USB', target: 'Đảm bảo dòng ≥ 500mA khi phát sóng Wi-Fi' },
    ],
    wiringNote: 'Khi khởi động Wi-Fi, dòng đỉnh có thể lên tới 250–350mA; nguồn yếu dễ gây reset ngẫu nhiên (Brownout Detector).',
  },
  {
    id: 'lesson-10',
    chapterNumber: 4,
    lessonNumber: 2,
    shortTitle: 'WebServer cấu hình cục bộ',
    title: 'Tạo WebServer cấu hình cục bộ',
    duration: '16 phút',
    specs: ['HTTP Port 80', 'WebServer.h', '16 phút'],
    catTip: 'Mở trang web trực tiếp trên IP của ESP32 giúp bạn bật/tắt rơ-le trong mạng LAN mà không cần Internet!',
    theoryHeading: 'Điều khiển thiết bị qua trình duyệt nội bộ',
    theoryBody:
      'Thư viện WebServer tích hợp sẵn cho phép ESP32 phản hồi các route HTTP GET/POST như /led/on hoặc /status. Người dùng chỉ cần mở trình duyệt trên điện thoại cùng mạng Wi-Fi để điều khiển GPIO.',
    statBoxes: [
      { label: 'Giao thức', value: 'HTTP/1.1' },
      { label: 'Cổng', value: 'Port 80' },
      { label: 'Độ trễ', value: '< 20 ms' },
    ],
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
      { pin: 'GPIO2', target: 'LED báo trạng thái hoặc module Relay kích mức cao', isPrimary: true },
      { pin: 'GND', target: 'Mass chung' },
    ],
    wiringNote: 'Gọi server.handleClient() liên tục trong loop() và tránh dùng delay() quá dài để trang web phản hồi tức thì.',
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
      { pin: 'GPIO18', target: 'Dây tín hiệu màu cam/vàng của Servo SG90', isPrimary: true },
      { pin: 'VIN (5V)', target: 'Dây nguồn đỏ của Servo' },
      { pin: 'GND', target: 'Dây nâu của Servo nối chung Mass ESP32' },
    ],
    wiringNote: 'Servo SG90 cần nguồn 5V (chân VIN) để đủ lực kéo, không nên lấy nguồn từ chân 3V3 của ESP32.',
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
      { pin: 'GPIO4', target: 'Cảm biến DHT22 đo nhiệt độ / độ ẩm', isPrimary: true },
      { pin: 'GPIO2', target: 'LED nháy báo hiệu mỗi lần gửi gói tin MQTT thành công' },
    ],
    wiringNote: 'Dùng millis() thay cho delay(5000) trong dự án thực tế để client.loop() luôn giữ kết nối Keep-Alive ổn định.',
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
    summary: 'Đọc cảm biến nhiệt độ BME280 và màn hình OLED.',
    lessonIds: ['lesson-6', 'lesson-7', 'lesson-8'],
  },
  {
    id: 'chapter-4',
    number: 4,
    label: 'CHƯƠNG 04 · 4 BÀI',
    title: 'Wi-Fi & Gửi dữ liệu MQTT',
    summary: 'Kết nối mạng nội bộ và đẩy telemetry lên broker.',
    lessonIds: ['lesson-9', 'lesson-10', 'lesson-11', 'lesson-12'],
  },
];

export interface PinInfo {
  name: string;
  side: 'left' | 'right';
  tags: ('power' | 'adc' | 'pwm' | 'bus' | 'strapping')[];
  dotTone: 'success' | 'outline' | 'secondary' | 'warning' | 'on-surface';
  role: string;
  volt: string;
  desc: string;
  warn: string;
  code: string;
}

export const PINS: PinInfo[] = [
  // Left column
  {
    name: '3V3',
    side: 'left',
    tags: ['power'],
    dotTone: 'success',
    role: 'Nguồn ra 3.3V',
    volt: '3.3V · Max 500mA',
    desc: 'Cấp nguồn 3.3V ổn áp cho cảm biến và module ngoại vi công suất nhỏ.',
    warn: 'Không cấp nguồn 5V vào chân này.',
    code: '// Nguồn 3.3V ổn định',
  },
  {
    name: 'EN',
    side: 'left',
    tags: ['power'],
    dotTone: 'outline',
    role: 'Chip Enable / Reset',
    volt: '3.3V',
    desc: 'Kéo xuống GND để khởi động lại (Reset) vi điều khiển ESP32.',
    warn: '',
    code: '// Kéo LOW để Reset',
  },
  {
    name: 'GPIO36',
    side: 'left',
    tags: ['adc'],
    dotTone: 'secondary',
    role: 'ADC1_CH0 · VP',
    volt: '3.3V · Chỉ đọc',
    desc: 'Kênh ADC1 đầu tiên (VP), chỉ đọc tín hiệu vào, độ nhiễu thấp cho cảm biến analog.',
    warn: 'Không dùng làm chân OUTPUT hoặc gọi INPUT_PULLUP.',
    code: 'int adc = analogRead(36);',
  },
  {
    name: 'GPIO34',
    side: 'left',
    tags: ['adc'],
    dotTone: 'secondary',
    role: 'ADC1_CH6 · Input Only',
    volt: '3.3V · Chỉ đọc',
    desc: 'Chỉ hỗ trợ ngõ vào (Input-only), không xuất tín hiệu Output và không có trở kéo nội.',
    warn: 'Không dùng làm chân OUTPUT hoặc gọi INPUT_PULLUP.',
    code: 'int adc = analogRead(34);',
  },
  {
    name: 'GPIO32',
    side: 'left',
    tags: ['adc', 'pwm'],
    dotTone: 'secondary',
    role: 'ADC1_CH4 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Thuộc bộ ADC1, hoạt động ổn định ngay cả khi đang bật Wi-Fi.',
    warn: '',
    code: 'int raw = analogRead(32);',
  },
  {
    name: 'GPIO33',
    side: 'left',
    tags: ['adc', 'pwm'],
    dotTone: 'secondary',
    role: 'ADC1_CH5 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Thuộc bộ ADC1, thích hợp đọc biến trở hoặc cảm biến ánh sáng khi dùng Wi-Fi.',
    warn: '',
    code: 'int raw = analogRead(33);',
  },
  {
    name: 'GPIO25',
    side: 'left',
    tags: ['adc', 'pwm'],
    dotTone: 'secondary',
    role: 'DAC1 · ADC2 · PWM',
    volt: '3.3V · 40mA',
    desc: 'Tích hợp bộ chuyển đổi số sang tương tự DAC 8-bit thực thụ (xuất sóng sin hoặc âm thanh).',
    warn: '',
    code: 'dacWrite(25, 128);',
  },
  {
    name: 'GPIO12',
    side: 'left',
    tags: ['adc', 'pwm', 'strapping'],
    dotTone: 'warning',
    role: 'ADC2 · Strapping',
    volt: '3.3V · 40mA',
    desc: 'Hỗ trợ ADC2_CH5 và HSPI_MISO, nhưng ảnh hưởng trực tiếp tới điện áp Flash khi khởi động.',
    warn: 'Cảnh báo Boot: Nếu chân này ở mức HIGH khi cấp nguồn, ESP32 có thể lỗi boot Flash.',
    code: '// Tránh kéo HIGH lúc khởi động',
  },
  // Right column
  {
    name: 'GND',
    side: 'right',
    tags: ['power'],
    dotTone: 'on-surface',
    role: 'Mass (0V)',
    volt: '0V',
    desc: 'Chân nối đất chung cho toàn bộ mạch và các module giao tiếp với ESP32.',
    warn: '',
    code: '// Nối chung GND với ngoại vi',
  },
  {
    name: 'GPIO23',
    side: 'right',
    tags: ['pwm', 'bus'],
    dotTone: 'secondary',
    role: 'VSPI_MOSI · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân truyền dữ liệu từ ESP32 ra thiết bị ngoại vi trong chuẩn VSPI.',
    warn: '',
    code: 'SPI.begin(18, 19, 23, 5);',
  },
  {
    name: 'GPIO22',
    side: 'right',
    tags: ['pwm', 'bus'],
    dotTone: 'secondary',
    role: 'I2C_SCL · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân xung nhịp I2C mặc định trên ESP32. Nên có trở kéo lên 4.7kΩ trên bus.',
    warn: '',
    code: 'Wire.begin(21, 22);',
  },
  {
    name: 'GPIO21',
    side: 'right',
    tags: ['pwm', 'bus'],
    dotTone: 'secondary',
    role: 'I2C_SDA · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân dữ liệu I2C mặc định trên ESP32, thường nối với màn hình OLED SSD1306 hoặc cảm biến BME280.',
    warn: '',
    code: 'Wire.begin(21, 22);',
  },
  {
    name: 'GPIO19',
    side: 'right',
    tags: ['pwm', 'bus'],
    dotTone: 'secondary',
    role: 'VSPI_MISO · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân nhận dữ liệu từ thiết bị ngoại vi về ESP32 trong chuẩn giao tiếp VSPI.',
    warn: '',
    code: 'SPI.begin(18, 19, 23, 5);',
  },
  {
    name: 'GPIO18',
    side: 'right',
    tags: ['pwm', 'bus'],
    dotTone: 'secondary',
    role: 'VSPI_SCK · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân xung nhịp mặc định cho giao tiếp SPI tốc độ cao (màn hình TFT, thẻ nhớ SD).',
    warn: '',
    code: 'SPI.begin(18, 19, 23, 5);',
  },
  {
    name: 'GPIO4',
    side: 'right',
    tags: ['adc', 'pwm'],
    dotTone: 'secondary',
    role: 'ADC2 · Touch · PWM',
    volt: '3.3V · 40mA',
    desc: 'Chân đa năng dùng tốt cho PWM, cảm biến chạm điện dung (Touch0) hoặc đọc nút bấm.',
    warn: '',
    code: 'int val = touchRead(4);',
  },
  {
    name: 'GPIO2',
    side: 'right',
    tags: ['adc', 'pwm', 'strapping'],
    dotTone: 'secondary',
    role: 'LED Onboard · PWM',
    volt: '3.3V · 40mA',
    desc: 'Hỗ trợ xuất PWM (LEDC), đọc ADC2_CH2 và kết nối sẵn đèn LED xanh trên bo mạch DevKit.',
    warn: 'Strapping Pin: Không kéo lên mức cao khi nạp firmware qua UART.',
    code: 'pinMode(2, OUTPUT);',
  },
];

export interface LabProject {
  id: string;
  cat: 'sensor' | 'display' | 'iot';
  badge: string;
  duration: string;
  title: string;
  description: string;
  code: string;
  lessonId: string;
  featured?: boolean;
}

export const LAB_PROJECTS: LabProject[] = [
  {
    id: 'lab-dht22',
    cat: 'sensor',
    badge: 'GPIO4 · 1-Wire',
    duration: '15 phút',
    title: 'Đọc nhiệt độ & độ ẩm DHT22',
    description:
      'Đấu nối chân DATA vào GPIO4 kèm điện trở kéo lên 10kΩ lên nguồn 3.3V để đọc dữ liệu ổn định.',
    code: `float t = dht.readTemperature();
float h = dht.readHumidity();`,
    lessonId: 'lesson-5',
    featured: true,
  },
  {
    id: 'lab-oled',
    cat: 'display',
    badge: 'I2C · GPIO21 / 22',
    duration: '15 phút',
    title: 'Màn hình OLED SSD1306',
    description:
      'Khởi tạo bus I2C với Wire.begin(21, 22) và hiển thị thông số lên màn hình 0.96 inch.',
    code: `Wire.begin(21, 22);
display.begin(SSD1306_SWITCHCAPVCC, 0x3C);`,
    lessonId: 'lesson-6',
  },
  {
    id: 'lab-servo',
    cat: 'display',
    badge: 'PWM · GPIO18',
    duration: '12 phút',
    title: 'Điều khiển góc quay Servo SG90',
    description:
      'Tạo xung PWM 50 Hz (chu kỳ 20 ms) bằng LEDC để xoay servo từ 0° đến 180°.',
    code: `ledcAttach(18, 50, 16);
ledcWrite(18, 4915); // ~90°`,
    lessonId: 'lesson-11',
  },
  {
    id: 'lab-mqtt',
    cat: 'iot',
    badge: 'Wi-Fi · MQTT',
    duration: '20 phút',
    title: 'Gửi dữ liệu cảm biến lên MQTT Broker',
    description:
      'Kết nối Wi-Fi nội bộ với WiFi.begin() và publish JSON mỗi 5 giây.',
    code: `client.publish("esp32/temp", "28.5");`,
    lessonId: 'lesson-12',
  },
];

export interface QuizQuestion {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const QUIZ_BANK: QuizQuestion[] = [
  {
    id: 'q1',
    topic: 'ADC & Wi-Fi',
    question: 'Khi ESP32 đang bật Wi-Fi, nhóm chân ADC nào hoạt động ổn định và không bị xung đột?',
    options: [
      'ADC1 (GPIO32 – GPIO39)',
      'ADC2 (GPIO0, GPIO2, GPIO4, GPIO12 – GPIO15)',
      'Bất kỳ chân GPIO nào có gắn DAC',
      'Chỉ duy nhất chân GPIO1 và GPIO3',
    ],
    correctIndex: 0,
    explanation: 'ADC2 dùng chung mạch phần cứng với module Wi-Fi nên bị khóa khi Wi-Fi hoạt động. Hãy luôn ưu tiên ADC1 (GPIO32–GPIO39) cho cảm biến analog.',
  },
  {
    id: 'q2',
    topic: 'Strapping Pin',
    question: 'Tại sao nối cảm biến kéo mức HIGH vào GPIO12 có thể khiến ESP32 không boot được?',
    options: [
      'GPIO12 chỉ hỗ trợ ngõ ra PWM, không nhận tín hiệu vào',
      'GPIO12 quyết định điện áp cấp cho bộ nhớ Flash khi khởi động',
      'GPIO12 nối thẳng vào chân Reset (EN) của chip',
      'GPIO12 chạy ở mức logic 5V khác với các chân còn lại',
    ],
    correctIndex: 1,
    explanation: 'GPIO12 là Strapping Pin quy định mức điện áp Flash (1.8V hoặc 3.3V). Nếu bị kéo HIGH lúc cấp nguồn, Flash không đọc được firmware.',
  },
  {
    id: 'q3',
    topic: 'LEDC PWM',
    question: 'Trong ESP32 Arduino Core 3.x, hàm nào dùng để gắn một chân GPIO vào bộ phát xung PWM với tần số và độ phân giải?',
    options: [
      'ledcSetupChannel(pin, freq)',
      'analogWriteFrequency(pin, 5000)',
      'ledcAttach(pin, freq, resolution)',
      'Wire.begin(pin, freq)',
    ],
    correctIndex: 2,
    explanation: 'Core 3.x đơn giản hóa API LEDC: chỉ cần gọi ledcAttach(pin, freq, resolution) ở setup() rồi gọi ledcWrite(pin, duty).',
  },
  {
    id: 'q4',
    topic: 'I2C Bus',
    question: 'Hai chân mặc định cho giao tiếp I2C (SDA và SCL) trên bo mạch ESP32-DevKitC V1 là chân nào?',
    options: [
      'GPIO18 (SDA) và GPIO19 (SCL)',
      'GPIO21 (SDA) và GPIO22 (SCL)',
      'GPIO34 (SDA) và GPIO35 (SCL)',
      'GPIO16 (SDA) và GPIO17 (SCL)',
    ],
    correctIndex: 1,
    explanation: 'Theo chuẩn thư viện Wire của ESP32, GPIO21 là SDA và GPIO22 là SCL mặc định khi gọi Wire.begin().',
  },
  {
    id: 'q5',
    topic: 'Input-Only',
    question: 'Nhóm chân GPIO34, GPIO35, GPIO36, GPIO39 có đặc điểm phần cứng nào cần lưu ý?',
    options: [
      'Chỉ hỗ trợ ngõ vào (Input-only) và không có trở kéo nội',
      'Có sẵn LED onboard nối nối tiếp bên trong chip',
      'Là 4 chân xuất DAC 12-bit tốc độ cao',
      'Chịu được điện áp 5V trực tiếp từ cảm biến siêu âm',
    ],
    correctIndex: 0,
    explanation: 'Các chân 34–39 chỉ nhận tín hiệu vào (Input-only), không xuất tín hiệu OUTPUT và không có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN.',
  },
  {
    id: 'q6',
    topic: 'Điện áp & Bảo vệ',
    question: 'Để nối một đèn LED thường vào chân GPIO2 (3.3V), cần mắc nối tiếp linh kiện nào để bảo vệ chân vi điều khiển?',
    options: [
      'Tụ hóa 1000µF song song với LED',
      'Điện trở hạn dòng khoảng 220 Ω – 330 Ω',
      'Cuộn cảm 10mH nối xuống chân EN',
      'Không cần linh kiện nào vì GPIO tự giới hạn 5V',
    ],
    correctIndex: 1,
    explanation: 'Điện trở hạn dòng 220 Ω giữ dòng qua LED ở mức ~5–8mA, an toàn tuyệt đối cho cả LED lẫn chân GPIO ESP32.',
  },
];

export function getCatAssistantReply(query: string, contextRoute: AppRoute): string {
  const q = query.toLowerCase();
  if (q.includes('adc')) {
    return 'Hãy dùng bộ ADC1 (GPIO32–GPIO39) vì ADC2 sẽ bị xung đột khi bạn bật Wi-Fi!';
  }
  if (q.includes('gpio12') || q.includes('boot') || q.includes('strapping')) {
    return 'GPIO12 là Strapping Pin: nếu bị kéo HIGH lúc khởi động, chip sẽ chọn sai điện áp Flash và lỗi boot. Các chân 0, 2, 12, 15 đều cần lưu ý lúc cấp nguồn!';
  }
  if (q.includes('pwm') || q.includes('ledc') || q.includes('servo')) {
    return 'Với ESP32 Core 3.x, bạn chỉ cần gọi ledcAttach(pin, freq, bits) rồi ledcWrite(pin, duty) là xung PWM mượt ngay! Servo dùng 50 Hz, LED thường dùng 5000 Hz.';
  }
  if (q.includes('i2c') || q.includes('oled') || q.includes('21') || q.includes('22')) {
    return 'Chân I2C mặc định là GPIO21 (SDA) và GPIO22 (SCL). Nếu màn hình OLED không lên, hãy kiểm tra địa chỉ 0x3C và nguồn 3.3V nhé!';
  }
  if (q.includes('dht') || q.includes('nhiệt') || q.includes('độ ẩm')) {
    return 'Với cảm biến DHT22 nối vào GPIO4, nhớ mắc điện trở kéo lên 10kΩ giữa DATA và 3.3V (nếu dùng loại 4 chân trần) và đọc cách nhau tối thiểu 2 giây.';
  }
  if (q.includes('34') || q.includes('36') || q.includes('pullup')) {
    return 'Lưu ý: GPIO34, 35, 36, 39 là các chân chỉ đọc (Input-only) và không có trở kéo nội INPUT_PULLUP. Dùng GPIO4 hoặc GPIO32 nếu cần nút bấm kéo nội!';
  }
  if (q.includes('wifi') || q.includes('mqtt')) {
    return 'ESP32 dùng Wi-Fi 2.4 GHz. Nhớ cấp nguồn USB ổn định ≥ 500mA và tránh dùng delay() quá dài khi chạy client.loop() của MQTT nhé!';
  }

  if (contextRoute === 'pinout') {
    return 'Mình gợi ý bạn chạm trực tiếp vào từng chân trên sơ đồ DevKitC để xem điện áp 3.3V, chức năng ADC/PWM và cảnh báo Boot nhé!';
  }
  if (contextRoute === 'lab') {
    return 'Nhớ kiểm tra nguồn 3.3V và nối chung GND giữa ESP32 với cảm biến trước khi nạp code nhé!';
  }
  if (contextRoute === 'lesson') {
    return 'Bạn thử kéo thanh trượt Duty Cycle trong tab Nguyên lý hoặc chuyển sang tab Đấu dây để xem điện trở 220 Ω nối vào GPIO2 nhé!';
  }
  return `Mình đã ghi nhận câu hỏi "${query}". Bạn có thể tra cứu chi tiết từng chân ở tab Chân ESP32 hoặc mở bài PWM/DHT22 để xem code mẫu nhé!`;
}
