import type { PracticeStage } from '../types/app';

export const PRACTICE_STAGES: PracticeStage[] = [
  // =========================================================================
  // UNIT 1: Khởi động ESP32 & GPIO 3.3V (Stages 1 - 3)
  // =========================================================================
  {
    id: 'stage-1',
    stageNumber: 1,
    unitNumber: 1,
    unitTitle: 'Khởi động ESP32 & GPIO 3.3V',
    title: 'Điện áp 3.3V & Nháy LED',
    subtitle: 'Làm quen mức logic 3.3V, trở hạn dòng 220Ω và điều khiển LED Onboard.',
    icon: 'bolt',
    xpReward: 35,
    relatedLessonId: 'lesson-1',
    exercises: [
      {
        id: 's1-e1',
        type: 'true-false',
        prompt: 'Kiểm tra an toàn phần cứng ESP32-DevKitC V1',
        statement:
          'Mọi chân GPIO của ESP32 đều chịu được mức logic 5V trực tiếp giống như Arduino Uno.',
        isTrue: false,
        explanation:
          'Sai! Toàn bộ chân GPIO của ESP32 hoạt động ở mức logic 3.3V (dòng khuyến nghị tối đa 40mA). Cấp 5V trực tiếp vào GPIO có thể làm hỏng chip.',
        xp: 10,
      },
      {
        id: 's1-e2',
        type: 'code-fill',
        prompt: 'Hoàn thiện chương trình nháy đèn LED tích hợp trên GPIO2 mỗi 500ms',
        templateLines: [
          'void setup() {',
          '  ___(2, OUTPUT);',
          '}',
          'void loop() {',
          '  digitalWrite(2, ___);',
          '  delay(500);',
          '  digitalWrite(2, ___);',
          '  delay(500);',
          '}',
        ],
        blanks: ['pinMode', 'HIGH', 'LOW'],
        wordBank: ['pinMode', 'HIGH', 'LOW', 'analogRead', 'INPUT_PULLUP', 'Wire.begin'],
        explanation:
          'Cấu hình GPIO2 bằng pinMode(2, OUTPUT), sau đó dùng digitalWrite(2, HIGH) để bật LED và digitalWrite(2, LOW) để tắt LED.',
        xp: 10,
      },
      {
        id: 's1-e3',
        type: 'pin-pick',
        prompt: 'Chọn chân nối sẵn đèn LED xanh Onboard trên bo ESP32-DevKitC V1',
        scenario:
          'Bạn vừa mở hộp bo mạch ESP32-DevKitC V1 và muốn thử nháy đèn LED tích hợp sẵn mà chưa cần cắm breadboard.',
        candidatePins: ['GPIO2', 'GPIO34', 'GPIO6', 'VIN'],
        correctPin: 'GPIO2',
        explanation:
          'GPIO2 nối sẵn với đèn LED xanh tích hợp trên bo ESP32-DevKitC V1, rất tiện để kiểm tra nạp code đầu tiên.',
        xp: 10,
      },
      {
        id: 's1-e4',
        type: 'mcq',
        prompt: 'Khi mắc thêm 1 đèn LED ngoài vào GPIO13 (3.3V), bạn cần nối tiếp linh kiện nào để bảo vệ chân chip?',
        options: [
          'Điện trở hạn dòng khoảng 220 Ω – 330 Ω',
          'Nối thẳng từ VIN (5V) sang GPIO13 không cần trở',
          'Tụ hóa 1000 µF nối tiếp với chân dương LED',
          'Không cần điện trở vì ESP32 tự giảm xuống 0.5V',
        ],
        correctIndex: 0,
        explanation:
          'Điện trở 220 Ω – 330 Ω giúp giới hạn dòng qua LED ở mức ~5–8mA, an toàn cho cả LED và chân GPIO ESP32.',
        xp: 10,
      },
    ],
  },
  {
    id: 'stage-2',
    stageNumber: 2,
    unitNumber: 1,
    unitTitle: 'Khởi động ESP32 & GPIO 3.3V',
    title: 'Nút bấm & Trở kéo nội',
    subtitle: 'Chống nhiễu trôi trạng thái với INPUT_PULLUP và tránh nhóm chân Input-Only.',
    icon: 'toggle_on',
    xpReward: 40,
    relatedLessonId: 'lesson-2',
    exercises: [
      {
        id: 's2-e1',
        type: 'mcq',
        prompt: 'Nút nhấn nối giữa GPIO4 và GND với pinMode(4, INPUT_PULLUP). Khi NHẤN nút, digitalRead(4) trả về giá trị nào?',
        codeSnippet: `pinMode(4, INPUT_PULLUP);\nint state = digitalRead(4);`,
        options: ['LOW (0)', 'HIGH (1)', 'Ngẫu nhiên do nhiễu trôi', '4095'],
        correctIndex: 0,
        explanation:
          'Trở kéo lên nội ~45kΩ giữ GPIO4 ở HIGH khi thả nút; khi nhấn nút, chân nối trực tiếp xuống GND nên đọc về mức LOW (0).',
        xp: 10,
      },
      {
        id: 's2-e2',
        type: 'code-fill',
        prompt: 'Điền đúng mã đọc nút nhấn trên GPIO4 để bật đèn LED trên GPIO2',
        templateLines: [
          'void setup() {',
          '  pinMode(4, ___);',
          '  pinMode(2, OUTPUT);',
          '}',
          'void loop() {',
          '  bool pressed = (___(4) == ___);',
          '  digitalWrite(2, pressed ? HIGH : LOW);',
          '}',
        ],
        blanks: ['INPUT_PULLUP', 'digitalRead', 'LOW'],
        wordBank: ['INPUT_PULLUP', 'digitalRead', 'LOW', 'OUTPUT', 'analogRead', 'HIGH'],
        explanation:
          'Dùng INPUT_PULLUP để bật trở kéo lên nội, đọc trạng thái bằng digitalRead(4) và kiểm tra == LOW vì nút nhấn kéo chân xuống GND.',
        xp: 10,
      },
      {
        id: 's2-e3',
        type: 'pin-pick',
        prompt: 'Chọn chân hỗ trợ INPUT_PULLUP ổn định cho nút nhấn (không phải Input-Only)',
        scenario:
          'Bạn muốn nối nút bấm xuống GND mà KHÔNG cần gắn điện trở kéo lên ngoài. Trong 4 chân dưới đây, chân nào có trở kéo nội?',
        candidatePins: ['GPIO34', 'GPIO35', 'GPIO36', 'GPIO27'],
        correctPin: 'GPIO27',
        explanation:
          'GPIO34, GPIO35, GPIO36 và GPIO39 là nhóm chân Input-Only KHÔNG có trở kéo nội. GPIO27 hỗ trợ đầy đủ INPUT_PULLUP và rất an toàn lúc boot!',
        xp: 10,
      },
      {
        id: 's2-e4',
        type: 'match-pairs',
        prompt: 'Ghép đúng chế độ hoặc chân GPIO với đặc tính phần cứng tương ứng',
        pairs: [
          { id: 'p1', left: 'INPUT_PULLUP', right: 'Kéo lên nội ~45kΩ, nhấn xuống GND đọc LOW' },
          { id: 'p2', left: 'GPIO34 – GPIO39', right: 'Chỉ đọc (Input-Only), không có trở kéo nội' },
          { id: 'p3', left: 'EN (RESET)', right: 'Kéo LOW xuống GND để khởi động lại chip' },
          { id: 'p4', left: '3V3', right: 'Nguồn ra 3.3V qua IC ổn áp (~500mA)' },
        ],
        explanation:
          'Hiểu rõ trở kéo nội, nhóm Input-Only (34–39), chân EN và nguồn 3V3 giúp bạn thiết kế mạch nút bấm không bị nhiễu trôi.',
        xp: 15,
      },
    ],
  },
  {
    id: 'stage-3',
    stageNumber: 3,
    unitNumber: 1,
    unitTitle: 'Khởi động ESP32 & GPIO 3.3V',
    title: 'Boss Chương 1: Tránh bẫy Flash & Strapping',
    subtitle: 'Vượt qua bài kiểm tra sinh tử về GPIO6–11 Flash nội và 5 chân Strapping!',
    icon: 'shield',
    isBoss: true,
    xpReward: 65,
    relatedLessonId: 'lesson-1',
    exercises: [
      {
        id: 's3-e1',
        type: 'pin-pick',
        prompt: 'Xác định chân CẤM TUYỆT ĐỐI vì nối thẳng tới bộ nhớ SPI Flash nội',
        scenario:
          'Một đồng đội định nối còi Buzzer vào một chân trống trên bo mạch. Chân nào dưới đây sẽ làm ESP32 treo/crash ngay lập tức nếu gọi pinMode()?',
        candidatePins: ['GPIO13', 'GPIO9', 'GPIO27', 'GPIO32'],
        correctPin: 'GPIO9',
        explanation:
          'GPIO6–GPIO11 (CLK, SD0, SD1, SD2, SD3, CMD) kết nối trực tiếp tới chip SPI Flash nội. Dùng GPIO9 làm GPIO sẽ làm chip crash tức thì!',
        xp: 15,
      },
      {
        id: 's3-e2',
        type: 'true-false',
        prompt: 'Cảnh báo khởi động với chân Strapping GPIO12 (MTDI)',
        statement:
          'Nếu mạch ngoài kéo chân GPIO12 lên mức HIGH (3.3V) ngay lúc cấp nguồn, ESP32 có thể chọn sai điện áp Flash 1.8V và không boot được.',
        isTrue: true,
        explanation:
          'Chính xác! GPIO12 là chân Strapping quyết định điện áp nguồn Flash (VDD_SDIO). Kéo HIGH lúc khởi động sẽ chọn 1.8V làm chip Flash 3.3V không đọc được firmware.',
        xp: 10,
      },
      {
        id: 's3-e3',
        type: 'match-pairs',
        prompt: 'Ghép đúng các chân nguy hiểm / Strapping với hành vi lúc khởi động',
        pairs: [
          { id: 'p1', left: 'GPIO6 – GPIO11', right: 'Bus SPI Flash nội — tuyệt đối không dùng' },
          { id: 'p2', left: 'GPIO0 (BOOT)', right: 'Kéo LOW lúc reset sẽ vào chế độ nạp firmware' },
          { id: 'p3', left: 'GPIO12 (MTDI)', right: 'Kéo HIGH lúc boot chọn sai Flash 1.8V' },
          { id: 'p4', left: 'VIN (5V)', right: 'Nguồn 5V từ USB — không nối vào GPIO 3.3V' },
        ],
        explanation:
          'Nắm chắc 4 quy tắc vàng này sẽ cứu bo ESP32 của bạn khỏi 90% lỗi "không nạp được code" và "chip không khởi động".',
        xp: 15,
      },
      {
        id: 's3-e4',
        type: 'code-fill',
        prompt: 'Hoàn thiện đoạn kiểm tra thông tin chip qua Serial 115200 bps trên chân an toàn',
        templateLines: [
          'const int SAFE_LED = ___;',
          'void setup() {',
          '  Serial.___(115200);',
          '  pinMode(SAFE_LED, OUTPUT);',
          '  Serial.printf("Model: %s\\n", ESP.___());',
          '}',
        ],
        blanks: ['27', 'begin', 'getChipModel'],
        wordBank: ['27', 'begin', 'getChipModel', '6', '11', 'readTemperature'],
        explanation:
          'Chọn GPIO27 an toàn (tránh GPIO6, GPIO11 thuộc Flash nội), khởi tạo Serial.begin(115200) và in tên chip bằng ESP.getChipModel().',
        xp: 15,
      },
      {
        id: 's3-e5',
        type: 'mcq',
        prompt: 'Bạn gắn một mạch cảm biến kéo mức 5V về chân GPIO14. Cách xử lý đúng chuẩn kỹ sư là gì?',
        options: [
          'Dùng cầu chia áp (VD: 1kΩ + 2kΩ) hoặc mạch Logic Level Shifter hạ xuống 3.3V',
          'Nối trực tiếp vào GPIO14 vì dòng điện cảm biến nhỏ',
          'Chuyển dây tín hiệu sang chân GPIO6 cho an toàn',
          'Chuyển dây tín hiệu sang chân VIN để chip tự đọc số',
        ],
        correctIndex: 0,
        explanation:
          'Mọi tín hiệu 5V đưa vào GPIO ESP32 đều cần hạ xuống 3.3V bằng cầu chia áp hoặc mạch chuyển mức logic để bảo vệ cổng vào.',
        xp: 10,
      },
    ],
  },

  // =========================================================================
  // UNIT 2: PWM, ADC & Cảm biến (Stages 4 - 6)
  // =========================================================================
  {
    id: 'stage-4',
    stageNumber: 4,
    unitNumber: 2,
    unitTitle: 'PWM, ADC & Cảm biến',
    title: 'Điều chế xung PWM với LEDC',
    subtitle: 'Làm chủ bộ LEDC 16 kênh trên ESP32 Arduino Core 3.x với ledcAttach.',
    icon: 'tune',
    xpReward: 40,
    relatedLessonId: 'lesson-3',
    exercises: [
      {
        id: 's4-e1',
        type: 'code-fill',
        prompt: 'Khởi tạo PWM 5000 Hz, độ phân giải 8-bit trên GPIO2 theo chuẩn ESP32 Core 3.x',
        templateLines: [
          'const int LED_PIN = 2;',
          'void setup() {',
          '  ___(LED_PIN, 5000, ___);',
          '}',
          'void loop() {',
          '  ___(LED_PIN, 128);',
          '}',
        ],
        blanks: ['ledcAttach', '8', 'ledcWrite'],
        wordBank: ['ledcAttach', '8', 'ledcWrite', 'ledcSetup', '16', 'analogRead'],
        explanation:
          'Từ Arduino-ESP32 Core 3.x, API LEDC được gom gọn chỉ còn ledcAttach(pin, freq, resolution) và ledcWrite(pin, duty), thay thế cho ledcSetup + ledcAttachPin cũ.',
        xp: 10,
      },
      {
        id: 's4-e2',
        type: 'mcq',
        prompt: 'Khi cấu hình ledcAttach(13, 5000, 8), giá trị duty tối đa (LED sáng 100%) là bao nhiêu?',
        options: ['100', '255', '1023', '4095'],
        correctIndex: 1,
        explanation:
          'Độ phân giải 8-bit cho dải duty từ 0 đến 2^8 - 1 = 255. Mức 50% tương ứng khoảng 128 và 100% là 255.',
        xp: 10,
      },
      {
        id: 's4-e3',
        type: 'true-false',
        prompt: 'Kiểm tra khả năng xuất PWM của nhóm chân Input-Only',
        statement:
          'Ta có thể gọi ledcAttach(34, 5000, 8) để xuất xung PWM làm mờ LED trên chân GPIO34.',
        isTrue: false,
        explanation:
          'Sai! GPIO34 thuộc nhóm chân chỉ đọc (Input-Only: 34, 35, 36, 39) nên không có mạch ngõ ra để xuất digital OUTPUT hay xung PWM.',
        xp: 10,
      },
      {
        id: 's4-e4',
        type: 'match-pairs',
        prompt: 'Ghép tham số LEDC PWM với ý nghĩa chính xác',
        pairs: [
          { id: 'p1', left: 'ledcAttach(pin, 5000, 8)', right: 'Gắn chân vào PWM 5kHz, 8-bit (Core 3.x)' },
          { id: 'p2', left: 'Duty = 128 (8-bit)', right: 'Độ sáng LED khoảng 50%' },
          { id: 'p3', left: '16 kênh LEDC', right: 'Số kênh phát xung PWM phần cứng trên ESP32' },
          { id: 'p4', left: 'Duty = 0', right: 'Tắt hoàn toàn tải PWM (0% chu kỳ)' },
        ],
        explanation:
          'Bộ phát xung phần cứng LEDC 16 kênh giúp PWM chạy mượt độc lập với CPU mà không bị giật khi xử lý tác vụ khác.',
        xp: 15,
      },
    ],
  },
  {
    id: 'stage-5',
    stageNumber: 5,
    unitNumber: 2,
    unitTitle: 'PWM, ADC & Cảm biến',
    title: 'ADC1 12-bit & Bẫy ADC2 Wi-Fi',
    subtitle: 'Đọc cảm biến tương tự 0–4095 không xung đột khi ESP32 kết nối Wi-Fi.',
    icon: 'speed',
    xpReward: 45,
    relatedLessonId: 'lesson-4',
    exercises: [
      {
        id: 's5-e1',
        type: 'pin-pick',
        prompt: 'Chọn chân đọc cảm biến độ ẩm đất Analog chạy ổn định CẢ KHI BẬT WI-FI',
        scenario:
          'Dự án tưới cây IoT bật Wi-Fi liên tục để gửi dữ liệu lên máy chủ. Chân nào thuộc bộ ADC1 để không bị khóa khi Wi-Fi chạy?',
        candidatePins: ['GPIO4', 'GPIO12', 'GPIO25', 'GPIO34'],
        correctPin: 'GPIO34',
        explanation:
          'GPIO34 (ADC1_CH6) thuộc bộ ADC1 (GPIO32–GPIO39) độc lập với khối RF. Còn GPIO4, GPIO12, GPIO25 đều thuộc ADC2 và sẽ lỗi analogRead khi Wi-Fi hoạt động!',
        xp: 10,
      },
      {
        id: 's5-e2',
        type: 'code-fill',
        prompt: 'Hoàn thiện hàm đọc biến trở 12-bit trên GPIO34 và đổi sang điện áp (Volt)',
        templateLines: [
          'void setup() {',
          '  Serial.begin(115200);',
          '  ___(12);',
          '}',
          'void loop() {',
          '  int raw = ___(34);',
          '  float volt = (raw / ___) * 3.3;',
          '}',
        ],
        blanks: ['analogReadResolution', 'analogRead', '4095.0'],
        wordBank: ['analogReadResolution', 'analogRead', '4095.0', '1023.0', 'digitalRead', 'ledcWrite'],
        explanation:
          'ESP32 dùng ADC 12-bit có giá trị tối đa 2^12 - 1 = 4095, nên quy đổi điện áp là (raw / 4095.0) * 3.3.',
        xp: 10,
      },
      {
        id: 's5-e3',
        type: 'mcq',
        prompt: 'Trên ESP32 ở độ phân giải 12-bit, nếu analogRead(36) trả về khoảng 2048 thì điện áp đo được trên GPIO36 xấp xỉ bao nhiêu?',
        options: ['~0.50 V', '~1.65 V', '~3.30 V', '~5.00 V'],
        correctIndex: 1,
        explanation:
          '2048 là một nửa của 4095, tương ứng một nửa điện áp tham chiếu 3.3V tức khoảng 1.65V.',
        xp: 10,
      },
      {
        id: 's5-e4',
        type: 'true-false',
        prompt: 'Kiểm tra nguyên nhân lỗi ADC2 khi chạy dự án IoT',
        statement:
          'Bộ ADC2 (gồm GPIO0, 2, 4, 12–15, 25–27) dùng chung phần cứng với khối RF Wi-Fi nên không thể đọc analog ổn định khi Wi-Fi đang bật.',
        isTrue: true,
        explanation:
          'Đúng! Khối RF Wi-Fi chiếm dụng bộ ADC2. Với mọi dự án có Wi-Fi, luôn chọn ADC1 (GPIO32, 33, 34, 35, 36, 39).',
        xp: 10,
      },
    ],
  },
  {
    id: 'stage-6',
    stageNumber: 6,
    unitNumber: 2,
    unitTitle: 'PWM, ADC & Cảm biến',
    title: 'Boss Chương 2: Chuyên gia Cảm biến DHT22 & DAC',
    subtitle: 'Tổng hợp xử lý lỗi DHT22 NaN, trở kéo 10kΩ, cảm biến chạm Touch và DAC 8-bit.',
    icon: 'sensors',
    isBoss: true,
    xpReward: 75,
    relatedLessonId: 'lesson-5',
    exercises: [
      {
        id: 's6-e1',
        type: 'code-fill',
        prompt: 'Hoàn thiện đoạn đọc cảm biến DHT22 trên GPIO4 và chống in lỗi NaN',
        templateLines: [
          '#include <DHT.h>',
          'DHT dht(4, ___);',
          'void loop() {',
          '  float t = dht.readTemperature();',
          '  if (!___(t)) Serial.println(t);',
          '  delay(___);',
          '}',
        ],
        blanks: ['DHT22', 'isnan', '2000'],
        wordBank: ['DHT22', 'isnan', '2000', '100', 'digitalRead', 'DHT_I2C'],
        explanation:
          'DHT22 cần chu kỳ đọc tối thiểu 2000ms (2 giây) và luôn kiểm tra !isnan(t) để tránh in giá trị lỗi nếu gói tin 1-Wire bị nhiễu.',
        xp: 15,
      },
      {
        id: 's6-e2',
        type: 'pin-pick',
        prompt: 'Chọn chân tích hợp DAC 8-bit thực thụ để phát sóng âm thanh tương tự bằng dacWrite()',
        scenario:
          'Bạn cần xuất điện áp tương tự mượt thật sự (không phải xung PWM) trong dải 0–3.3V để phát tiếng bíp ra mạch khuếch đại nhỏ.',
        candidatePins: ['GPIO25', 'GPIO21', 'GPIO34', 'GPIO16'],
        correctPin: 'GPIO25',
        explanation:
          'ESP32 có đúng 2 kênh DAC 8-bit phần cứng là GPIO25 (DAC1) và GPIO26 (DAC2), điều khiển trực tiếp qua dacWrite(pin, 0..255).',
        xp: 15,
      },
      {
        id: 's6-e3',
        type: 'match-pairs',
        prompt: 'Ghép linh kiện/cảm biến với yêu cầu phần cứng ESP32 đúng',
        pairs: [
          { id: 'p1', left: 'DHT22 trần (4 chân)', right: 'Cần trở kéo 10kΩ từ DATA lên 3.3V, đọc ≥ 2s' },
          { id: 'p2', left: 'GPIO25 & GPIO26', right: 'Hai kênh DAC 8-bit thực thụ (dacWrite)' },
          { id: 'p3', left: 'touchRead(32)', right: 'Đọc cảm biến chạm điện dung (giảm khi chạm)' },
          { id: 'p4', left: 'ADC1 (GPIO32–39)', right: 'Đọc analog 12-bit an toàn cùng Wi-Fi' },
        ],
        explanation:
          'Phân biệt đúng DHT22 (1-Wire digital), ADC1 (đọc analog), DAC (xuất analog) và Touch giúp bạn chọn chân chuẩn ngay từ lần đầu lắp mạch.',
        xp: 15,
      },
      {
        id: 's6-e4',
        type: 'true-false',
        prompt: 'Chẩn đoán lỗi đọc DHT22 trả về NaN',
        statement:
          'Cảm biến DHT22 có thể đọc chính xác với tần suất 10 lần/giây (delay(100)) mà không gây lỗi NaN.',
        isTrue: false,
        explanation:
          'Sai! Cảm biến DHT22 có tốc độ lấy mẫu tối đa 0.5 Hz (tức tối thiểu 2 giây/lần). Đọc quá nhanh là nguyên nhân hàng đầu gây ra giá trị NaN.',
        xp: 10,
      },
      {
        id: 's6-e5',
        type: 'mcq',
        prompt: 'Mạch đo điện áp pin 4.2V muốn đọc bằng GPIO35 (ADC1). Bạn cần làm gì trước khi nối vào GPIO35?',
        options: [
          'Qua cầu chia áp (VD: hai điện trở 100kΩ) để chia đôi còn tối đa 2.1V (≤ 3.3V)',
          'Nối thẳng cực dương 4.2V vào GPIO35 vì ADC chịu tới 5V',
          'Bật INPUT_PULLUP trên GPIO35 để tự giảm áp',
          'Chuyển sang đọc bằng hàm dacWrite(35, 128)',
        ],
        correctIndex: 0,
        explanation:
          'Chân ADC ESP32 chỉ chịu tối đa 3.3V. Cầu chia áp 1:1 đưa 4.2V xuống 2.1V nằm gọn trong dải tuyến tính đẹp của ADC1.',
        xp: 15,
      },
    ],
  },

  // =========================================================================
  // UNIT 3: Giao tiếp Bus I2C, SPI & UART (Stages 7 - 9)
  // =========================================================================
  {
    id: 'stage-7',
    stageNumber: 7,
    unitNumber: 3,
    unitTitle: 'Giao tiếp Bus I2C, SPI & UART',
    title: 'Bus I2C & Màn hình OLED',
    subtitle: 'Đấu nối đúng SDA/SCL mặc định (GPIO21/22) và dò địa chỉ OLED 0x3C.',
    icon: 'monitor',
    xpReward: 45,
    relatedLessonId: 'lesson-6',
    exercises: [
      {
        id: 's7-e1',
        type: 'pin-pick',
        prompt: 'Chọn chân SDA mặc định của giao tiếp I2C trên ESP32-DevKitC V1',
        scenario:
          'Bạn đang nối màn hình OLED SSD1306 0.96 inch vào bus I2C chuẩn của thư viện Wire.h. Chân dữ liệu SDA nối vào đâu?',
        candidatePins: ['GPIO21', 'GPIO22', 'GPIO18', 'GPIO16'],
        correctPin: 'GPIO21',
        explanation:
          'Trên ESP32, bộ chân I2C mặc định là GPIO21 (SDA - dữ liệu) và GPIO22 (SCL - xung nhịp).',
        xp: 10,
      },
      {
        id: 's7-e2',
        type: 'code-fill',
        prompt: 'Hoàn thiện đoạn khởi tạo bus I2C và hiển thị chữ lên màn hình OLED SSD1306',
        templateLines: [
          'void setup() {',
          '  Wire.___(21, 22);',
          '  display.begin(SSD1306_SWITCHCAPVCC, ___);',
          '  display.clearDisplay();',
          '  display.println("ESP32 Ready!");',
          '  display.___();',
          '}',
        ],
        blanks: ['begin', '0x3C', 'display'],
        wordBank: ['begin', '0x3C', 'display', '1883', 'attach', 'handleClient'],
        explanation:
          'Khởi tạo I2C bằng Wire.begin(21, 22), mở OLED ở địa chỉ 0x3C, và BẮT BUỘC gọi display.display() để đẩy bộ đệm ảnh ra màn hình!',
        xp: 10,
      },
      {
        id: 's7-e3',
        type: 'true-false',
        prompt: 'Kiểm tra khả năng nối nhiều thiết bị trên cùng một bus I2C',
        statement:
          'Bạn có thể nối chung cả màn hình OLED (0x3C) và cảm biến BME280 (0x76) vào cùng 2 dây GPIO21 (SDA) và GPIO22 (SCL).',
        isTrue: true,
        explanation:
          'Chính xác! Bus I2C định danh mỗi thiết bị bằng địa chỉ 7-bit riêng (0x3C khác 0x76), nên nhiều cảm biến dùng chung cặp dây SDA/SCL thoải mái.',
        xp: 10,
      },
      {
        id: 's7-e4',
        type: 'mcq',
        prompt: 'Màn hình OLED SSD1306 đã cấp nguồn 3.3V nhưng vẫn tối đen. Bước kiểm tra nhanh hiệu quả nhất là gì?',
        options: [
          'Chạy I2C Scanner để kiểm tra địa chỉ ACK (0x3C hay 0x3D) và kiểm tra lại thứ tự SDA/SCL',
          'Nâng nguồn màn hình OLED lên 12V cho sáng rõ hơn',
          'Gọi analogReadResolution(12) trong setup()',
          'Đổi dây SDA sang chân GPIO6 (Flash CLK)',
        ],
        correctIndex: 0,
        explanation:
          'Chạy I2C Scanner xác minh ngay thiết bị có phản hồi ACK trên bus GPIO21/22 hay không, và xác định chính xác địa chỉ 0x3C hay 0x3D.',
        xp: 10,
      },
    ],
  },
  {
    id: 'stage-8',
    stageNumber: 8,
    unitNumber: 3,
    unitTitle: 'Giao tiếp Bus I2C, SPI & UART',
    title: 'VSPI Tốc độ cao & Serial2 UART',
    subtitle: 'Phân biệt bộ 4 chân VSPI (18/19/23/5) và cầu nối Serial2 (16/17).',
    icon: 'cable',
    xpReward: 45,
    relatedLessonId: 'lesson-7',
    exercises: [
      {
        id: 's8-e1',
        type: 'match-pairs',
        prompt: 'Ghép đúng 4 đường tín hiệu của bus VSPI mặc định trên ESP32',
        pairs: [
          { id: 'p1', left: 'GPIO18', right: 'VSPI_SCK (Xung nhịp đồng bộ)' },
          { id: 'p2', left: 'GPIO19', right: 'VSPI_MISO (Dữ liệu từ Slave về ESP32)' },
          { id: 'p3', left: 'GPIO23', right: 'VSPI_MOSI (Dữ liệu từ ESP32 tới Slave)' },
          { id: 'p4', left: 'GPIO5', right: 'VSPI_CS (Chọn thiết bị Chip Select)' },
        ],
        explanation:
          'Bộ chân VSPI chuẩn là 18 (SCK), 19 (MISO), 23 (MOSI) và 5 (CS) — rất lý tưởng cho màn hình TFT màu và thẻ nhớ microSD.',
        xp: 15,
      },
      {
        id: 's8-e2',
        type: 'code-fill',
        prompt: 'Khởi tạo UART2 (Serial2) ở tốc độ 9600 bps trên chân RX=16, TX=17 để đọc GPS',
        templateLines: [
          'void setup() {',
          '  Serial.begin(115200);',
          '  ___.begin(9600, SERIAL_8N1, ___, ___);',
          '}',
        ],
        blanks: ['Serial2', '16', '17'],
        wordBank: ['Serial2', '16', '17', '1', '3', 'Wire'],
        explanation:
          'Serial2.begin(9600, SERIAL_8N1, 16, 17) gán RX2=GPIO16 và TX2=GPIO17, giữ nguyên UART0 (GPIO1/3) cho debug và nạp code qua USB.',
        xp: 10,
      },
      {
        id: 's8-e3',
        type: 'pin-pick',
        prompt: 'Chọn chân nhận dữ liệu RX2 của UART2 để nối với chân TX của module GPS',
        scenario:
          'Bạn cần nối chân TX (3.3V) của module GPS NEO-6M vào bộ UART2 của ESP32 mà không ảnh hưởng cổng nạp USB.',
        candidatePins: ['GPIO16', 'GPIO1', 'GPIO3', 'GPIO10'],
        correctPin: 'GPIO16',
        explanation:
          'UART phải đấu chéo TX thiết bị → RX ESP32. GPIO16 là RX2 mặc định của UART2, không xung đột với UART0 nạp code (GPIO1/3).',
        xp: 10,
      },
      {
        id: 's8-e4',
        type: 'mcq',
        prompt: 'Khi gắn cả màn hình TFT và thẻ nhớ microSD lên cùng bus VSPI (18, 19, 23), bạn cần làm gì để hai thiết bị không xung đột?',
        options: [
          'Dùng chung SCK, MOSI, MISO nhưng cấp cho mỗi module một chân CS (Chip Select) riêng',
          'Đấu chéo MOSI của màn hình vào MISO của thẻ nhớ',
          'Không nối chung chân GND giữa hai module',
          'Gán địa chỉ I2C 0x3C cho màn hình và 0x3D cho thẻ nhớ',
        ],
        correctIndex: 0,
        explanation:
          'Trong SPI, các thiết bị dùng chung 3 đường dữ liệu/xung nhịp nhưng mỗi thiết bị cần một chân CS riêng biệt để chỉ 1 thiết bị được kéo LOW tại một thời điểm.',
        xp: 10,
      },
    ],
  },
  {
    id: 'stage-9',
    stageNumber: 9,
    unitNumber: 3,
    unitTitle: 'Giao tiếp Bus I2C, SPI & UART',
    title: 'Boss Chương 3: Kiến trúc sư Giao tiếp Bus',
    subtitle: 'Xử lý thực chiến lỗi nạp code UART0, đấu chéo TX/RX, chia áp và chọn chuẩn Bus.',
    icon: 'hub',
    isBoss: true,
    xpReward: 80,
    relatedLessonId: 'lesson-8',
    exercises: [
      {
        id: 's9-e1',
        type: 'pin-pick',
        prompt: 'Chọn chân truyền dữ liệu VSPI_MOSI khi khởi tạo SPI.begin(18, 19, 23, 5)',
        scenario:
          'Bạn đang kiểm tra sơ đồ nối dây sang chân DIN/MOSI của màn hình TFT ILI9341 trên bus VSPI.',
        candidatePins: ['GPIO18', 'GPIO19', 'GPIO23', 'GPIO22'],
        correctPin: 'GPIO23',
        explanation:
          'Trong SPI.begin(SCK=18, MISO=19, MOSI=23, SS=5), chân GPIO23 là đường truyền dữ liệu chính từ ESP32 ra thiết bị (MOSI).',
        xp: 15,
      },
      {
        id: 's9-e2',
        type: 'code-fill',
        prompt: 'Hoàn thiện đoạn gửi lệnh đọc ID 0x9F qua VSPI với chân chọn thiết bị CS = GPIO5',
        templateLines: [
          'SPI.begin(18, 19, 23, 5);',
          'digitalWrite(5, ___);',
          'byte id = SPI.___(0x9F);',
          'digitalWrite(5, ___);',
        ],
        blanks: ['LOW', 'transfer', 'HIGH'],
        wordBank: ['LOW', 'transfer', 'HIGH', 'writeByte', 'INPUT', 'publish'],
        explanation:
          'Thiết bị SPI hoạt động theo chuẩn CS tích cực thấp: kéo CS xuống LOW trước khi gọi SPI.transfer(0x9F), rồi nhả lên HIGH khi xong.',
        xp: 15,
      },
      {
        id: 's9-e3',
        type: 'match-pairs',
        prompt: 'Ghép chuẩn giao tiếp với kịch bản ứng dụng tối ưu nhất trên ESP32',
        pairs: [
          { id: 'p1', left: 'I2C (GPIO21 / 22)', right: 'OLED 0.96", cảm biến BME280, RTC DS3231' },
          { id: 'p2', left: 'VSPI (18 / 19 / 23 / 5)', right: 'Màn hình TFT tốc độ cao, thẻ nhớ microSD' },
          { id: 'p3', left: 'UART2 (GPIO16 / 17)', right: 'Module GPS, SIM 4G, DFPlayer, RS485' },
          { id: 'p4', left: 'UART0 (GPIO1 / 3)', right: 'Nạp firmware & in log Serial Monitor USB' },
        ],
        explanation:
          'Phân bổ đúng thiết bị vào đúng bus phần cứng giúp hệ thống vừa đạt tốc độ cao vừa giữ cổng USB debug sạch sẽ.',
        xp: 15,
      },
      {
        id: 's9-e4',
        type: 'true-false',
        prompt: 'Kiểm tra an toàn khi nối thiết bị UART xuất mức 5V vào ESP32',
        statement:
          'Khi nối module ngoài có chân TX xuất mức logic 5V vào chân RX2 (GPIO16) của ESP32, ta cần dùng cầu chia áp hoặc mạch chuyển mức xuống 3.3V.',
        isTrue: true,
        explanation:
          'Chính xác! Tín hiệu 5V từ TX của module ngoài đưa thẳng vào GPIO16 sẽ vượt ngưỡng 3.3V của ESP32; luôn cần cầu chia áp hoặc level shifter.',
        xp: 10,
      },
      {
        id: 's9-e5',
        type: 'mcq',
        prompt: 'Sau khi gắn thêm module Bluetooth vào chân GPIO1 và GPIO3, bạn bỗng không thể nạp code mới qua cổng USB. Nguyên nhân là gì?',
        options: [
          'GPIO1 (TX0) và GPIO3 (RX0) dùng chung bus UART0 với chip USB-UART nạp firmware',
          'GPIO1 và GPIO3 chỉ dùng được cho màn hình OLED I2C',
          'Module ngoài làm tăng xung nhịp CPU vượt quá 240 MHz',
          'Cổng USB bị khóa vì chưa gọi Wire.begin(21, 22)',
        ],
        correctIndex: 0,
        explanation:
          'UART0 (GPIO1/3) phục vụ trực tiếp việc nạp code và debug qua USB. Hãy chuyển module ngoại vi sang UART2 (GPIO16/17)!',
        xp: 15,
      },
    ],
  },

  // =========================================================================
  // UNIT 4: Wi-Fi, Servo & IoT MQTT (Stages 10 - 12)
  // =========================================================================
  {
    id: 'stage-10',
    stageNumber: 10,
    unitNumber: 4,
    unitTitle: 'Wi-Fi, Servo & IoT MQTT',
    title: 'Wi-Fi 2.4GHz & WebServer LAN',
    subtitle: 'Kết nối WIFI_STA tự phục hồi, chống Brownout và dựng WebServer Port 80.',
    icon: 'wifi',
    xpReward: 50,
    relatedLessonId: 'lesson-9',
    exercises: [
      {
        id: 's10-e1',
        type: 'true-false',
        prompt: 'Kiểm tra băng tần hỗ trợ của module ESP32-WROOM-32',
        statement:
          'ESP32-WROOM-32 có thể kết nối trực tiếp vào mạng Wi-Fi băng tần 5 GHz tốc độ cao.',
        isTrue: false,
        explanation:
          'Sai! Chip ESP32-WROOM-32 chỉ hỗ trợ băng tần Wi-Fi 2.4 GHz (802.11 b/g/n). Nếu router chỉ phát 5 GHz, ESP32 sẽ không tìm thấy SSID.',
        xp: 10,
      },
      {
        id: 's10-e2',
        type: 'code-fill',
        prompt: 'Hoàn thiện cấu hình Wi-Fi Station tự kết nối lại và vòng lặp WebServer Port 80',
        templateLines: [
          'void setup() {',
          '  WiFi.mode(___);',
          '  WiFi.setAutoReconnect(true);',
          '  WiFi.begin(SSID, PASS);',
          '  server.___();',
          '}',
          'void loop() {',
          '  server.___();',
          '}',
        ],
        blanks: ['WIFI_STA', 'begin', 'handleClient'],
        wordBank: ['WIFI_STA', 'begin', 'handleClient', 'ledcAttach', 'WIFI_5GHZ', 'disconnect'],
        explanation:
          'Chọn chế độ WIFI_STA, gọi server.begin() khi khởi động và gọi server.handleClient() liên tục trong loop() để phản hồi trình duyệt ngay lập tức.',
        xp: 15,
      },
      {
        id: 's10-e3',
        type: 'mcq',
        prompt: 'ESP32 tự reset liên tục kèm dòng log "Brownout detector was triggered" ngay khi gọi WiFi.begin(). Cần xử lý gì đầu tiên?',
        options: [
          'Đổi sang cáp USB truyền dữ liệu tốt và nguồn 5V đủ dòng tối thiểu 500mA',
          'Giảm độ phân giải ADC xuống 8-bit',
          'Chuyển chân đèn LED sang GPIO9',
          'Tắt Serial.begin(115200) trong setup()',
        ],
        correctIndex: 0,
        explanation:
          'Khối RF Wi-Fi tạo xung dòng đỉnh 250–350mA lúc khởi tạo. Dây USB mỏng hoặc nguồn yếu gây sụt áp tức thời kích hoạt Brownout Detector.',
        xp: 10,
      },
      {
        id: 's10-e4',
        type: 'match-pairs',
        prompt: 'Ghép thành phần mạng ESP32 với vai trò tương ứng',
        pairs: [
          { id: 'p1', left: 'WIFI_STA', right: 'Chế độ thiết bị khách kết nối router 2.4GHz' },
          { id: 'p2', left: 'WebServer server(80)', right: 'Mở máy chủ HTTP cục bộ cổng 80 trong LAN' },
          { id: 'p3', left: 'server.handleClient()', right: 'Xử lý các yêu cầu GET/POST từ trình duyệt' },
          { id: 'p4', left: 'Brownout Detector', right: 'Tự reset chip khi điện áp nguồn sụt quá thấp' },
        ],
        explanation:
          'Kết hợp nguồn ổn định ≥ 500mA, WIFI_STA tự reconnect và handleClient() không bị chặn giúp WebServer chạy bền bỉ.',
        xp: 15,
      },
    ],
  },
  {
    id: 'stage-11',
    stageNumber: 11,
    unitNumber: 4,
    unitTitle: 'Wi-Fi, Servo & IoT MQTT',
    title: 'Servo SG90 50Hz & Nguồn VIN',
    subtitle: 'Điều khiển góc xoay 0°–180° bằng PWM 50Hz 16-bit và cấp nguồn 5V an toàn.',
    icon: 'precision_manufacturing',
    xpReward: 50,
    relatedLessonId: 'lesson-11',
    exercises: [
      {
        id: 's11-e1',
        type: 'pin-pick',
        prompt: 'Chọn chân cấp nguồn cho dây ĐỎ của động cơ Servo SG90 trên bo DevKitC V1',
        scenario:
          'Servo SG90 cần nguồn 4.8V–6V để đủ mô-men xoắn và không làm sụt áp IC ổn áp 3.3V của ESP32. Dây đỏ Servo nối vào chân nào?',
        candidatePins: ['VIN', '3V3', 'GPIO18', 'GPIO34'],
        correctPin: 'VIN',
        explanation:
          'Dây đỏ Servo nối vào chân VIN (5V) hoặc nguồn 5V ngoài (và luôn nối chung GND). Dây tín hiệu cam mới nối vào chân PWM như GPIO18.',
        xp: 10,
      },
      {
        id: 's11-e2',
        type: 'code-fill',
        prompt: 'Cấu hình LEDC điều khiển Servo SG90 trên GPIO18 ở 50Hz, 16-bit và xoay về góc 90°',
        templateLines: [
          'const int SERVO_PIN = 18;',
          'void setup() {',
          '  ledcAttach(SERVO_PIN, ___, ___);',
          '}',
          'void loop() {',
          '  ledcWrite(SERVO_PIN, ___); // ~90 độ (1.5ms)',
          '  delay(1000);',
          '}',
        ],
        blanks: ['50', '16', '4915'],
        wordBank: ['50', '16', '4915', '5000', '8', '128'],
        explanation:
          'Servo SG90 dùng chu kỳ 20ms (50Hz). Ở độ phân giải 16-bit (0–65535), xung 1.5ms (90°) tương ứng duty = (1.5/20) * 65535 ≈ 4915.',
        xp: 15,
      },
      {
        id: 's11-e3',
        type: 'true-false',
        prompt: 'Kiểm tra nguyên tắc nối dây Mass chung khi dùng nguồn 5V ngoài cho Servo',
        statement:
          'Nếu cấp nguồn cho Servo SG90 bằng bộ nguồn 5V rời bên ngoài, ta vẫn BẮT BUỘC nối chung dây GND của nguồn 5V với chân GND của ESP32.',
        isTrue: true,
        explanation:
          'Chính xác! Không nối chung GND sẽ không có mức tham chiếu 0V cho xung PWM 3.3V từ GPIO18, khiến Servo giật loạn hoặc đứng yên.',
        xp: 10,
      },
      {
        id: 's11-e4',
        type: 'mcq',
        prompt: 'Với Servo SG90 (tần số 50Hz, chu kỳ 20ms), độ rộng xung khoảng 1ms đến 2ms tương ứng điều gì?',
        options: [
          'Xoay trục Servo mượt mà từ góc 0° đến 180°',
          'Thay đổi tốc độ truyền Serial từ 9600 lên 115200 bps',
          'Chuyển băng tần Wi-Fi từ 2.4GHz sang 5GHz',
          'Chuyển độ phân giải ADC từ 10-bit lên 12-bit',
        ],
        correctIndex: 0,
        explanation:
          'Chuẩn xung điều khiển Servo RC dùng độ rộng xung ~1ms cho góc 0°, ~1.5ms cho 90° và ~2ms cho 180° trong mỗi chu kỳ 20ms.',
        xp: 10,
      },
    ],
  },
  {
    id: 'stage-12',
    stageNumber: 12,
    unitNumber: 4,
    unitTitle: 'Wi-Fi, Servo & IoT MQTT',
    title: 'Boss Cuối: Toàn tài IoT MQTT & Debug',
    subtitle: 'Thử thách tốt nghiệp: Telemetry MQTT Port 1883, non-blocking millis() và debug toàn hệ thống!',
    icon: 'military_tech',
    isBoss: true,
    xpReward: 100,
    relatedLessonId: 'lesson-12',
    exercises: [
      {
        id: 's12-e1',
        type: 'code-fill',
        prompt: 'Hoàn thiện vòng lặp gửi telemetry MQTT không chặn (non-blocking) dùng millis()',
        templateLines: [
          'void loop() {',
          '  if (!client.connected()) client.connect("ESP32_Node");',
          '  client.___();',
          '  if (___() - lastSend >= 5000) {',
          '    lastSend = millis();',
          '    client.___("esp32/temp", "28.5");',
          '  }',
          '}',
        ],
        blanks: ['loop', 'millis', 'publish'],
        wordBank: ['loop', 'millis', 'publish', 'delay', 'handleClient', 'transfer'],
        explanation:
          'Dùng millis() thay vì delay(5000) để client.loop() được gọi liên tục, đảm bảo giữ kết nối Keep-Alive và nhận lệnh Subscribe tức thời.',
        xp: 15,
      },
      {
        id: 's12-e2',
        type: 'pin-pick',
        prompt: 'Chọn chân AN TOÀN để đọc cảm biến ánh sáng Analog trong trạm quan trắc Wi-Fi + MQTT',
        scenario:
          'Trạm IoT của bạn chạy Wi-Fi 24/7, OLED I2C (21/22), DHT22 (GPIO4) và cần thêm 1 cảm biến quang trở Analog. Chọn chân nào không xung đột?',
        candidatePins: ['GPIO36', 'GPIO12', 'GPIO2', 'GPIO6'],
        correctPin: 'GPIO36',
        explanation:
          'GPIO36 (VP / ADC1_CH0) độc lập với Wi-Fi, không phải Strapping và không chạm Flash nội — lựa chọn hoàn hảo cho cảm biến analog trên node MQTT!',
        xp: 15,
      },
      {
        id: 's12-e3',
        type: 'match-pairs',
        prompt: 'Ghép triệu chứng lỗi thực tế trên ESP32 với giải pháp sửa đúng chuẩn',
        pairs: [
          { id: 'p1', left: 'Brownout detector reset', right: 'Thay nguồn 5V ≥ 500mA và cáp USB tốt' },
          { id: 'p2', left: 'DHT22 trả về NaN', right: 'Đọc giãn cách ≥ 2000ms + trở kéo 10kΩ' },
          { id: 'p3', left: 'Lỗi ledcSetup trên Core 3.x', right: 'Chuyển sang dùng ledcAttach(pin, freq, bits)' },
          { id: 'p4', left: 'MQTT tự rớt kết nối', right: 'Bỏ delay() dài, gọi client.loop() + millis()' },
        ],
        explanation:
          'Đây là 4 lỗi kinh điển nhất khi làm dự án ESP32 thực tế. Xử lý nhanh 4 lỗi này giúp bạn tự tin thiết kế mọi sản phẩm IoT!',
        xp: 20,
      },
      {
        id: 's12-e4',
        type: 'true-false',
        prompt: 'Kiểm tra cổng TCP mặc định của giao thức MQTT',
        statement:
          'Cổng TCP tiêu chuẩn (không mã hóa) để ESP32 kết nối tới MQTT Broker như Mosquitto hoặc EMQX là cổng 1883.',
        isTrue: true,
        explanation:
          'Chính xác! MQTT dùng cổng 1883 cho TCP chuẩn và cổng 8883 cho kết nối bảo mật MQTT over TLS.',
        xp: 10,
      },
      {
        id: 's12-e5',
        type: 'mcq',
        prompt: 'Tại sao MQTT được ưa chuộng hơn HTTP polling trong các node cảm biến ESP32 chạy 24/7?',
        options: [
          'Gói tin siêu nhẹ theo mô hình Publish/Subscribe, độ trễ thấp và tiết kiệm băng thông/pin',
          'MQTT truyền trực tiếp qua dây I2C không cần Wi-Fi',
          'MQTT cho phép chân GPIO chịu điện áp lên tới 12V',
          'MQTT không cần địa chỉ Broker hay tên Topic',
        ],
        correctIndex: 0,
        explanation:
          'MQTT duy trì phiên TCP gọn nhẹ với header chỉ vài byte, gửi/nhận dữ liệu real-time theo topic nên cực tối ưu cho thiết bị nhúng ESP32.',
        xp: 15,
      },
      {
        id: 's12-e6',
        type: 'code-fill',
        prompt: 'Hoàn thiện hàm khởi tạo MQTT Broker cổng 1883 và đăng ký nhận lệnh điều khiển LED',
        templateLines: [
          'client.setServer("broker.hivemq.com", ___);',
          'if (client.connect("ESP32_CatLab")) {',
          '  client.___("esp32/cmd/led");',
          '}',
        ],
        blanks: ['1883', 'subscribe'],
        wordBank: ['1883', 'subscribe', '80', 'analogRead', 'beginTransmission'],
        explanation:
          'Đặt broker với cổng 1883 qua client.setServer(..., 1883) và dùng client.subscribe("esp32/cmd/led") để ESP32 lắng nghe lệnh điều khiển từ xa.',
        xp: 15,
      },
    ],
  },
];
