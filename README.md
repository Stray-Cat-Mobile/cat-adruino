# ESP32 Lab — Cùng Mèo Kỹ Sư

Ứng dụng học lập trình và thực hành phần cứng **ESP32-DevKitC V1** tương tác dành cho **Web** (React + Express + MongoDB + Gemini AI) và **iOS 16+** (Native `WKWebView` + SQLite offline + Gemini REST).

Interactive **ESP32-DevKitC V1** hardware & firmware learning platform powered by React 19, Vite, Tailwind CSS v4, Express, MongoDB, Google Gemini AI, and a native unsigned `arm64` iOS 16+ `WKWebView` shell.

---

## Tính năng nổi bật / Key Features

- **Lộ trình 4 chương · 12 bài học tương tác / Interactive 12-Lesson Roadmap**
  - Bao phủ GPIO 3.3V, `INPUT_PULLUP`, LEDC PWM (ESP32 Core 3.x), ADC1 vs ADC2, DHT22, I2C/OLED, SPI/VSPI, UART2, Wi-Fi 2.4 GHz, WebServer, Servo SG90 và MQTT.
  - Bộ mô phỏng trực quan theo từng bài học, bảng đấu dây tương tác có checklist lưu tiến độ và câu hỏi checkpoint kiểm tra hiểu bài.
- **Sơ đồ 38 chân ESP32-DevKitC V1 / Full 38-Pin Interactive Pinout**
  - Tra cứu đầy đủ 19 chân trái + 19 chân phải, lọc theo nhóm chức năng (`ADC`, `DAC`, `PWM`, `I2C/SPI`, `Touch`, `UART`, `Strapping`, `Flash`), cảnh báo an toàn (`GPIO6–11` Flash, `GPIO12` Boot, `GPIO34–39` Input-Only, xung đột `ADC2` & Wi-Fi) và code mẫu Arduino.
- **Phòng thực hành mạch / Practice Lab & Virtual Serial Monitor**
  - 6 dự án thực hành (`DHT22`, `OLED SSD1306`, `Servo SG90`, `MQTT`, `ADC Potentiometer`, `WebServer`) kèm bộ nạp mô phỏng, Serial Monitor ảo và nút nhờ **Mèo Kỹ Sư AI** giải thích code.
- **Trắc nghiệm & Huy hiệu / Quizzes & Achievements**
  - Ngân hàng 20+ câu hỏi theo 6 chủ đề + tạo đề mới bằng Gemini AI, chế độ làm bài nhanh / theo chủ đề / tính giờ, lưu lịch sử điểm số và mở khóa 6 huy hiệu thành tích.
- **Trợ lý Mèo Kỹ Sư AI / Mèo Kỹ Sư AI Assistant**
  - Tích hợp **Google Gemini (`@google/genai`)** trên server Express và gọi trực tiếp Gemini REST API trên iOS; tự động chuyển về chế độ ngoại tuyến thông minh bằng tiếng Việt khi chưa cấu hình API key hoặc mất mạng.

---

## Kiến trúc hệ thống / Architecture

```text
├── src/                        # React 19 + TypeScript + Tailwind CSS v4 UI
├── server.ts & server/         # Express API + MongoDB store (in-memory fallback) + Gemini AI
├── ios/
│   ├── project.yml             # XcodeGen spec (ESP32Lab, iOS 16.0, arm64, unsigned)
│   └── App/
│       ├── AppDelegate.swift
│       ├── WebViewController.swift        # WKWebView, safe area, theme/iosApi/haptics bridges
│       ├── LocalBundleSchemeHandler.swift # app://localhost/ bundle + /api/* interceptor
│       ├── SQLiteDatabase.swift           # Offline SQLite persistence + Gemini REST via URLSession
│       ├── LaunchScreen.storyboard        # #F4F9FC + Ocean Blue #004B71 splash
│       ├── Info.plist
│       └── Assets.xcassets/               # 1024x1024 RGB AppIcon (no alpha)
├── scripts/prepare-ios.sh      # Sync Vite dist/ -> ios/App/WebBundle & refresh AppIcon.png
└── .github/workflows/build-ios-ipa.yml    # macOS CI build & verify ESP32Lab-iOS16-arm64.ipa
```

---

## Biến môi trường / Environment Variables

Sao chép `.env.example` thành `.env` khi chạy cục bộ:

```bash
cp .env.example .env
```

| Biến / Variable | Mô tả / Description | Mặc định / Default |
|---|---|---|
| `GEMINI_API_KEY` | Khóa Gemini API cho `/api/ai/*` (tùy chọn; thiếu sẽ chạy offline fallback) | `""` |
| `GEMINI_MODEL` | Model Gemini dùng cho giải đáp, tạo quiz và giải thích code | `gemini-2.5-flash` |
| `MONGODB_URI` | Chuỗi kết nối MongoDB (tự động fallback sang memory store sau 4s nếu không kết nối được) | `""` |
| `MONGODB_DB` | Tên database MongoDB | `esp32_lab` |
| `PORT` | Cổng lắng nghe của Express server | `3000` |
| `VITE_API_BASE_URL` | URL máy chủ API tùy chọn nhúng sẵn khi build Vite / iOS `WebBundle` | `""` |

---

## Chạy Web & Express Server / Running Web & Backend

### 1. Cài đặt & phát triển / Install & Dev

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000` (Express phục vụ đồng thời `/api/*` và Vite HMR middleware).

### 2. Kiểm tra kiểu & Test / Typecheck & Tests

```bash
npm run lint
npm test
```

### 3. Build Production & Chạy máy chủ / Production Build & Start

```bash
npm run build
npm start
```

---

## Đóng gói iOS 16+ IPA (arm64, Unsigned) / Building the iOS IPA

### Yêu cầu trên macOS / macOS Requirements

- Xcode (iOS 16+ SDK)
- [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`)
- Node.js 22+

### Build cục bộ / Local Build

```bash
# 1. Build frontend web bundle
npm install
npm run build

# 2. Đồng bộ dist/ -> ios/App/WebBundle và tạo AppIcon.png (1024x1024 RGB)
bash scripts/prepare-ios.sh

# 3. Sinh ESP32Lab.xcodeproj từ ios/project.yml
cd ios && xcodegen generate && cd ..

# 4. Build archive arm64 không ký (unsigned)
xcodebuild \
  -project ios/ESP32Lab.xcodeproj \
  -scheme ESP32Lab \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -archivePath build/ESP32Lab.xcarchive \
  archive \
  ARCHS=arm64 \
  IPHONEOS_DEPLOYMENT_TARGET=16.0 \
  CODE_SIGN_IDENTITY="" \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGNING_ALLOWED=NO \
  ENABLE_BITCODE=NO

# 5. Đóng gói file .ipa
mkdir -p build/Payload output
cp -R build/ESP32Lab.xcarchive/Products/Applications/ESP32Lab.app build/Payload/
(cd build && zip -qry "../output/ESP32Lab-iOS16-arm64.ipa" Payload)
```

### Chế độ hoạt động trên iOS / How iOS Mode Works

- **Offline-first bằng SQLite**: Ứng dụng chạy từ `app://localhost/index.html` thông qua `LocalBundleSchemeHandler` và lưu tiến độ, checklist, lịch sử quiz, lượt thực hành lab và lịch sử trò chuyện trong `SQLite3` (`Application Support/ESP32Lab/esp32lab.sqlite`).
- **Hỗ trợ bridge native**:
  - `theme`: đồng bộ màu nền `#F4F9FC` / `#101417` và thanh trạng thái iOS.
  - `haptics`: rung phản hồi `UIImpactFeedbackGenerator` / `UINotificationFeedbackGenerator`.
  - `iosApi`: cầu nối bất đồng bộ trả về `window.__esp32LabIosResolve`.
- **Tùy chọn AI & Đồng bộ từ xa**: Người dùng có thể nhập **Gemini API Key** trực tiếp trong mục Hồ sơ để iOS gọi Gemini REST API bằng `URLSession`, hoặc nhập URL máy chủ Express (`serverBaseUrl`) để đồng bộ dữ liệu lên MongoDB.

### GitHub Actions CI

Workflow [`.github/workflows/build-ios-ipa.yml`](.github/workflows/build-ios-ipa.yml) tự động chạy `npm install`, `npm run lint`, `npm test`, `npm run build`, `scripts/prepare-ios.sh`, `xcodegen generate`, build archive `arm64`, kiểm tra `MinimumOSVersion=16.0`, `LaunchScreen`, `WebBundle/index.html` và tải lên artifact `ESP32Lab-iOS16-arm64-ipa` (`output/ESP32Lab-iOS16-arm64.ipa`).
Bạn cũng có thể chạy thủ công qua **workflow_dispatch** với tham số tùy chọn `app_version` và `api_base_url`.
