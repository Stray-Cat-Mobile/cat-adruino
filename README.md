# ESP32 Lab — Cùng Mèo Kỹ Sư

Ứng dụng học lập trình và thực hành phần cứng **ESP32-DevKitC V1** tương tác dành cho **Web** (React + Express + MongoDB + Gemini AI) và **iOS 16+** (Native `WKWebView` + SQLite offline + Gemini REST).

Interactive **ESP32-DevKitC V1** hardware & firmware learning platform powered by React 19, Vite, Tailwind CSS v4, Express, MongoDB, Google Gemini AI, and a native unsigned `arm64` iOS 16+ `WKWebView` shell.

---

## Tính năng nổi bật / Key Features

- **Lộ trình 4 chương · 12 bài học tương tác / Interactive 12-Lesson Roadmap**
  - Bao phủ GPIO 3.3V, `INPUT_PULLUP`, LEDC PWM (ESP32 Core 3.x), ADC1 vs ADC2, DHT22, I2C/OLED, SPI/VSPI, UART2, Wi-Fi 2.4 GHz, WebServer, Servo SG90 và MQTT.
  - Bộ mô phỏng trực quan theo từng bài học, bảng đấu dây tương tác có checklist lưu tiến độ và câu hỏi checkpoint kiểm tra hiểu bài.
- **Đấu trường Luyện tập 12 màn kiểu Duolingo / 12-Stage Duolingo Practice Arena**
  - **4 Chặng · 12 màn** nối tiếp trên bản đồ hành trình (Màn 3, 6, 9, 12 là **Boss Chặng**) với hơn 50 bài tập thuộc 5 dạng tương tác: Trắc nghiệm (`mcq`), Lắp ghép code (`code-fill`), Nối cặp phần cứng (`match-pairs`), Đúng/Sai an toàn mạch (`true-false`) và Chọn chân GPIO (`pin-pick`).
  - Hỗ trợ hệ thống **5 tim (Hearts)**, chuỗi **Combo x2/x3**, chấm **1–3 sao**, gọi **Mèo Kỹ Sư AI** ngay khi trả lời sai, cùng chế độ **Ôn tập & Đề AI** (hằng ngày, theo chủ đề, tính giờ 120s).
- **Hệ thống EXP, Cấp độ, Chuỗi Streak & Khiên đóng băng / EXP, Levels, Calendar Streak & Streak Freeze**
  - Tích lũy EXP từ hoàn thành màn luyện tập, bài học (`+25 XP`), checkpoint (`+10 XP`), quiz (`+5 XP`/câu đúng + `+10 XP` hoàn hảo) và chạy Lab (`+10 XP`) để thăng hạng qua **10 cấp độ** (từ *Lv.1 Tân binh 3.3V* đến *Lv.10 Kiến trúc sư Silicon*).
  - Chọn **Mục tiêu EXP hằng ngày** (`50 / 100 / 150 XP`), theo dõi **lịch hoạt động 7 ngày (`T2–CN`)**, chuỗi **Streak** theo ngày thực, kỷ lục dài nhất và **Khiên đóng băng Streak (Streak Freeze)** (đổi bằng `100 XP`, tối đa 5 khiên, tự động bảo vệ chuỗi khi lỡ nghỉ 1 ngày).
  - Mở khóa **8 huy hiệu thành tích** (bao gồm *Chinh phục Ải* và *Kỹ sư 500 EXP*).
- **Sơ đồ 38 chân ESP32-DevKitC V1 / Full 38-Pin Interactive Pinout**
  - Tra cứu đầy đủ 19 chân trái + 19 chân phải, lọc theo nhóm chức năng (`ADC`, `DAC`, `PWM`, `I2C/SPI`, `Touch`, `UART`, `Strapping`, `Flash`), cảnh báo an toàn (`GPIO6–11` Flash, `GPIO12` Boot, `GPIO34–39` Input-Only, xung đột `ADC2` & Wi-Fi) và code mẫu Arduino.
- **Phòng thực hành mạch / Practice Lab & Virtual Serial Monitor**
  - 6 dự án thực hành (`DHT22`, `OLED SSD1306`, `Servo SG90`, `MQTT`, `ADC Potentiometer`, `WebServer`) kèm bộ nạp mô phỏng (`+10 XP`), Serial Monitor ảo và nút nhờ **Mèo Kỹ Sư AI** giải thích code.
- **Trợ lý Mèo Kỹ Sư AI kích hoạt tức thì (Zero-Config) / Zero-Config Instant AI Assistant**
  - **Sẵn sàng ngay khi mở ứng dụng** — không yêu cầu người dùng phải tự nhập API Key!
  - Tự động kích hoạt **Google Gemini (`@google/genai` trên Express / Gemini REST trên iOS)** khi môi trường triển khai hoặc CI cấu hình `GEMINI_API_KEY`; khi không có khóa hoặc chạy ngoại tuyến hoàn toàn, liền mạch sử dụng **Mèo AI Nội bộ** tiếng Việt giàu kiến thức 38 chân ESP32, Core 3.x (`ledcAttach`), xử lý lỗi phần cứng (`Brownout`, `DHT22 NaN`, `OLED 0x3C`, `GPIO12 boot`) và mẹo luyện tập.

---

## Kiến trúc hệ thống / Architecture

```text
├── src/                        # React 19 + TypeScript + Tailwind CSS v4 UI (Duolingo Arena, EXP/Streak, Pinout, Lab)
├── server.ts & server/         # Express API + MongoDB store (disk-backed memory fallback) + Zero-Config Gemini/Local AI
├── ios/
│   ├── project.yml             # XcodeGen spec (ESP32Lab, iOS 16.0, arm64, unsigned)
│   └── App/
│       ├── AppDelegate.swift
│       ├── WebViewController.swift        # WKWebView, safe area, theme/iosApi/haptics bridges
│       ├── LocalBundleSchemeHandler.swift # app://localhost/ bundle + /api/* interceptor
│       ├── SQLiteDatabase.swift           # Offline SQLite (EXP/Streak/Stages) + Gemini REST + Mèo AI Nội bộ
│       ├── LaunchScreen.storyboard        # #F4F9FC + Ocean Blue #004B71 splash
│       ├── Info.plist                     # Optional CI-injected ESP32LabGeminiApiKey / ESP32LabGeminiModel
│       └── Assets.xcassets/               # 1024x1024 RGB AppIcon (no alpha)
├── scripts/prepare-ios.sh      # Sync Vite dist/ -> ios/App/WebBundle & refresh AppIcon.png
└── .github/workflows/build-ios-ipa.yml    # macOS CI build, optional secret injection & IPA verification
```

---

## Biến môi trường / Environment Variables

Sao chép `.env.example` thành `.env` khi chạy cục bộ:

```bash
cp .env.example .env
```

| Biến / Variable | Mô tả / Description | Mặc định / Default |
|---|---|---|
| `GEMINI_API_KEY` | Khóa Gemini API ở phía server/CI cho `/api/ai/*` (tùy chọn — bỏ trống vẫn kích hoạt ngay **Mèo AI Nội bộ** mà không yêu cầu người dùng nhập key) | `""` |
| `GEMINI_MODEL` | Model Gemini dùng cho giải đáp, tạo quiz và giải thích code | `gemini-2.5-flash` |
| `GEMINI_BASE_URL` | Endpoint/reverse-proxy Gemini API tùy chọn (cũng hỗ trợ alias `GEMINI_API_URL`) | `""` |
| `MONGODB_URI` | Chuỗi kết nối MongoDB (tự động fallback sang bộ nhớ cục bộ có lưu đĩa sau 4s nếu không kết nối được) | `""` |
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

- **Offline-first bằng SQLite**: Ứng dụng chạy từ `app://localhost/index.html` thông qua `LocalBundleSchemeHandler` và lưu đầy đủ tiến độ bài học, 12 màn luyện tập (`POST /api/practice/stage-complete`), EXP, cấp độ, lịch Streak 7 ngày, Khiên đóng băng (`POST /api/streak/buy-freeze`), lịch sử quiz, lượt chạy Lab và lịch sử trò chuyện trong `SQLite3` (`Application Support/ESP32Lab/esp32lab.sqlite`), tương thích ngược hoàn toàn với dữ liệu phiên bản cũ.
- **Hỗ trợ bridge native**:
  - `theme`: đồng bộ màu nền `#F4F9FC` / `#101417` và thanh trạng thái iOS.
  - `haptics`: rung phản hồi `UIImpactFeedbackGenerator` / `UINotificationFeedbackGenerator`.
  - `iosApi`: cầu nối bất đồng bộ trả về `window.__esp32LabIosResolve`.
- **Trợ lý AI kích hoạt tự động không cần nhập Key**: `SQLiteDatabase.swift` tự động kiểm tra khóa build-time `ESP32LabGeminiApiKey` trong `Info.plist` (nếu có sẽ gọi Gemini REST qua `URLSession` với nhãn `Gemini AI`), và luôn báo `aiConfigured: true` cùng bộ **Mèo AI Nội bộ** tiếng Việt toàn diện 24/7 khi ngoại tuyến hoặc không cấu hình khóa.

### GitHub Actions CI

Workflow [`.github/workflows/build-ios-ipa.yml`](.github/workflows/build-ios-ipa.yml) tự động chạy `npm install`, `npm run lint`, `npm test`, `npm run build`, `scripts/prepare-ios.sh`, `xcodegen generate`, tùy chọn nhúng build-time `secrets.GEMINI_API_KEY` vào `ios/App/Info.plist` (`ESP32LabGeminiApiKey`, không bao giờ log hoặc commit vào git), build archive `arm64`, kiểm tra `MinimumOSVersion=16.0`, `LaunchScreen`, `WebBundle/index.html` và tải lên artifact `ESP32Lab-iOS16-arm64-ipa` (`output/ESP32Lab-iOS16-arm64.ipa`).
Bạn cũng có thể cấu hình `secrets.VITE_API_BASE_URL` / `vars.VITE_API_BASE_URL` hoặc chạy thủ công qua **workflow_dispatch** với tham số tùy chọn `app_version` và `api_base_url`.
