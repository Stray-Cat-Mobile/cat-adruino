import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSETS,
  LAB_PROJECTS,
  PINS,
  type AppRoute,
  type LabProject,
  type LabRunRecord,
} from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

export interface PracticeLabViewProps {
  labRuns: LabRunRecord[];
  aiLabel?: string;
  geminiModel?: string;
  onOpenLesson: (lessonId: string) => void;
  onRecordLabRun: (run: { projectId: string; projectTitle: string; pin: string }) => void;
  onExplainCode: (
    code: string,
    question?: string,
  ) => Promise<{ explanation: string; mode: 'gemini' | 'offline' }>;
  onNavigate?: (route: AppRoute) => void;
}

type LabCategory = 'all' | LabProject['cat'];

const CATEGORIES: { id: LabCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'sensor', label: 'Cảm biến' },
  { id: 'display', label: 'OLED & PWM' },
  { id: 'motor', label: 'Động cơ' },
  { id: 'iot', label: 'Wi-Fi / MQTT' },
];

const FLASH_PINS = new Set(['GPIO6', 'GPIO7', 'GPIO8', 'GPIO9', 'GPIO10', 'GPIO11']);
const INPUT_ONLY_PINS = new Set(['GPIO34', 'GPIO35', 'GPIO36', 'GPIO39']);
const STRAPPING_PINS = new Set(['GPIO0', 'GPIO2', 'GPIO5', 'GPIO12', 'GPIO15']);
const UART0_PINS = new Set(['GPIO1', 'GPIO3']);
const ADC2_PINS = new Set([
  'GPIO0',
  'GPIO2',
  'GPIO4',
  'GPIO12',
  'GPIO13',
  'GPIO14',
  'GPIO15',
  'GPIO25',
  'GPIO26',
  'GPIO27',
]);

interface PinAnalysis {
  severity: 'ok' | 'warning' | 'error';
  title: string;
  message: string;
}

function analyzePinOverride(pinName: string, project: LabProject): PinAnalysis {
  if (FLASH_PINS.has(pinName)) {
    return {
      severity: 'error',
      title: 'Nguy hiểm đỏ — Chân SPI Flash nội!',
      message: `${pinName} kết nối trực tiếp tới bộ nhớ SPI Flash nội (GPIO6–GPIO11). Dùng chân này làm GPIO sẽ làm ESP32 treo hoặc reset liên tục (Guru Meditation Error).`,
    };
  }

  if (INPUT_ONLY_PINS.has(pinName) && project.id !== 'lab-adc-pot') {
    return {
      severity: 'error',
      title: 'Không tương thích Output — Chân chỉ đọc!',
      message: `${pinName} thuộc nhóm GPIO34–GPIO39 (Input-Only), không hỗ trợ xuất xung OUTPUT/PWM, không có trở kéo nội và không truyền dữ liệu hai chiều cho "${project.title}".`,
    };
  }

  if (project.id === 'lab-adc-pot' && ADC2_PINS.has(pinName)) {
    return {
      severity: 'warning',
      title: 'Xung đột ADC2 khi bật Wi-Fi',
      message: `${pinName} dùng bộ ADC2 chia sẻ phần cứng RF nên sẽ đọc lỗi khi ESP32 kết nối Wi-Fi. Nên ưu tiên nhóm ADC1 (GPIO32–GPIO39).`,
    };
  }

  if (pinName === 'GPIO12') {
    return {
      severity: 'warning',
      title: 'Lưu ý Strapping Pin (MTDI)',
      message:
        'GPIO12 quyết định điện áp Flash nội lúc khởi động. Tránh để cảm biến kéo chân này lên mức HIGH khi cấp nguồn/Reset.',
    };
  }

  if (STRAPPING_PINS.has(pinName) && !(project.id === 'lab-webserver' && pinName === 'GPIO2')) {
    return {
      severity: 'warning',
      title: 'Lưu ý Strapping Pin lúc Boot',
      message: `${pinName} là chân Strapping cấu hình chế độ khởi động ESP32 và có thể xuất xung ngắn khi bật nguồn.`,
    };
  }

  if (UART0_PINS.has(pinName)) {
    return {
      severity: 'warning',
      title: 'Cảnh báo cổng nạp & debug UART0',
      message: `${pinName} nối tới chip USB-UART trên bo DevKitC. Gắn ngoại vi vào chân này có thể gây nhiễu Serial Monitor hoặc lỗi nạp firmware.`,
    };
  }

  if (pinName === project.defaultPin) {
    return {
      severity: 'ok',
      title: 'Chân khuyến nghị mặc định',
      message: `${pinName} an toàn ở mức logic 3.3V và tối ưu cho bài thực hành "${project.title}".`,
    };
  }

  return {
    severity: 'ok',
    title: 'Tương thích an toàn (3.3V)',
    message: `${pinName} hoạt động an toàn ở mức logic 3.3V cho bài "${project.title}" (nhớ cập nhật hằng số chân trong code khi nạp thật).`,
  };
}

function formatRunTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Vừa xong';
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

function renderFormattedText(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${idx}-${part}`}
          className="font-code text-code-sm px-1.5 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${idx}-${part}`} className="font-semibold text-light-on-surface dark:text-dark-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function PracticeLabView({
  labRuns,
  aiLabel,
  geminiModel,
  onOpenLesson,
  onRecordLabRun,
  onExplainCode,
  onNavigate,
}: PracticeLabViewProps) {
  const [activeCat, setActiveCat] = useState<LabCategory>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(LAB_PROJECTS[0].id);
  const [selectedPin, setSelectedPin] = useState<string>(LAB_PROJECTS[0].defaultPin);

  // Interactive bench parameters per simulator type
  const [dhtTemp, setDhtTemp] = useState<number>(28.5);
  const [dhtHum, setDhtHum] = useState<number>(64);
  const [servoAngle, setServoAngle] = useState<number>(90);
  const [oledText, setOledText] = useState<string>('ESP32 Lab OLED Ready!');
  const [oledInvert, setOledInvert] = useState<boolean>(false);
  const [adcRaw, setAdcRaw] = useState<number>(2048);
  const [mqttTopic, setMqttTopic] = useState<string>('esp32/temp');
  const [mqttTemp, setMqttTemp] = useState<number>(28.5);
  const [webLedOn, setWebLedOn] = useState<boolean>(true);

  // Serial monitor state
  const [serialLogs, setSerialLogs] = useState<string[]>([
    `[${LAB_PROJECTS[0].baudRate} baud] Sẵn sàng mô phỏng "${LAB_PROJECTS[0].title}" trên ${LAB_PROJECTS[0].defaultPin}.`,
  ]);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [simErrorFlag, setSimErrorFlag] = useState<boolean>(false);
  const [simXpRewardVisible, setSimXpRewardVisible] = useState<boolean>(false);
  const streamTimersRef = useRef<number[]>([]);
  const xpBadgeTimerRef = useRef<number | null>(null);
  const serialBoxRef = useRef<HTMLDivElement | null>(null);
  const benchRef = useRef<HTMLElement | null>(null);

  // Code copy & AI explanation state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [aiQuestion, setAiQuestion] = useState<string>('');
  const [explaining, setExplaining] = useState<boolean>(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainResult, setExplainResult] = useState<{
    projectId: string;
    explanation: string;
    mode: 'gemini' | 'offline';
  } | null>(null);

  const gpioOptions = useMemo(() => {
    return PINS.filter((p) => p.name.startsWith('GPIO')).sort((a, b) => {
      const numA = Number(a.name.replace('GPIO', ''));
      const numB = Number(b.name.replace('GPIO', ''));
      return numA - numB;
    });
  }, []);

  const activeProject = useMemo(
    () => LAB_PROJECTS.find((p) => p.id === selectedProjectId) || LAB_PROJECTS[0],
    [selectedProjectId],
  );

  const featuredProject = LAB_PROJECTS.find((p) => p.featured);
  const filteredProjects = useMemo(
    () => LAB_PROJECTS.filter((p) => activeCat === 'all' || p.cat === activeCat),
    [activeCat],
  );

  const pinAnalysis = useMemo(
    () => analyzePinOverride(selectedPin, activeProject),
    [selectedPin, activeProject],
  );

  const clearStreamTimers = () => {
    for (const timerId of streamTimersRef.current) {
      window.clearTimeout(timerId);
    }
    streamTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearStreamTimers();
      if (xpBadgeTimerRef.current !== null) {
        window.clearTimeout(xpBadgeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (serialBoxRef.current) {
      serialBoxRef.current.scrollTop = serialBoxRef.current.scrollHeight;
    }
  }, [serialLogs]);

  const handleSelectProject = (project: LabProject, scrollToBench = false) => {
    clearStreamTimers();
    setIsStreaming(false);
    setSimErrorFlag(false);
    setSelectedProjectId(project.id);
    setSelectedPin(project.defaultPin);
    setExplainError(null);
    setSerialLogs([
      `[${project.baudRate} baud] Đã nạp mạch "${project.title}" (chân mặc định ${project.defaultPin}).`,
      'Nhấn "Chạy mô phỏng" để xem log Serial Monitor thời gian thực.',
    ]);
    if (scrollToBench && benchRef.current) {
      benchRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const buildLiveSampleLines = (project: LabProject, pin: string): string[] => {
    const baseLogs = project.simSampleLogs.map((line) =>
      pin !== project.defaultPin ? line.replaceAll(project.defaultPin, pin) : line,
    );

    if (pinAnalysis.severity === 'error') {
      if (FLASH_PINS.has(pin)) {
        return [
          `[00:00.015] Initializing ${project.title} on ${pin}...`,
          `[00:00.040] E (40) spi_flash: Conflict on internal Flash pin ${pin}!`,
          '[00:00.052] Guru Meditation Error: Core 0 panic\'ed (Cache disabled but cached memory region accessed).',
          '[00:00.080] Rebooting... Hãy đổi sang chân GPIO an toàn (VD: GPIO4, 18, 21, 32)!',
        ];
      }
      return [
        `[00:00.020] Configuring ${pin} for ${project.title}...`,
        `[00:00.035] ERROR: ${pin} is Input-Only (GPIO34-39) and cannot output/drive signal!`,
        `[00:00.045] Khuyến nghị: Chọn lại ${project.defaultPin} hoặc chân GPIO hỗ trợ Output.`,
      ];
    }

    const dynamicLines: string[] = [];
    if (project.id === 'lab-dht22') {
      dynamicLines.push(
        `[00:08.180] LIVE (${pin}) -> Temp: ${dhtTemp.toFixed(1)} C | Hum: ${dhtHum.toFixed(1)}%`,
      );
    } else if (project.id === 'lab-oled') {
      const cleanText = oledText.trim() || 'ESP32 Lab OLED Ready!';
      dynamicLines.push(
        `[00:00.320] LIVE (${pin}) -> Display ${oledInvert ? '[INVERTED]' : '[NORMAL]'}: "${cleanText}"`,
      );
    } else if (project.id === 'lab-servo') {
      const duty = Math.round(1638 + (servoAngle / 180) * (8192 - 1638));
      const pulseMs = (1 + servoAngle / 180).toFixed(2);
      dynamicLines.push(
        `[00:03.060] LIVE (${pin}) -> Servo -> ${servoAngle} deg (duty=${duty}, pulse=${pulseMs}ms)`,
      );
    } else if (project.id === 'lab-adc-pot') {
      const volt = ((adcRaw / 4095) * 3.3).toFixed(2);
      dynamicLines.push(
        `[00:01.050] LIVE (${pin}) -> ADC1: ${adcRaw} | Voltage: ${volt} V`,
      );
    } else if (project.id === 'lab-mqtt') {
      const cleanTopic = mqttTopic.trim() || 'esp32/temp';
      const payload = JSON.stringify({ t: Number(mqttTemp.toFixed(1)), h: dhtHum, pin });
      dynamicLines.push(`[00:15.000] LIVE PUB ${cleanTopic} -> ${payload} (QoS 0 · OK)`);
    } else if (project.id === 'lab-webserver') {
      dynamicLines.push(
        `[00:09.120] LIVE (${pin}) -> GET ${webLedOn ? '/on' : '/off'} 200 OK -> ${pin} ${webLedOn ? 'HIGH (LED SÁNG)' : 'LOW (LED TẮT)'}`,
      );
    }

    return [...baseLogs, ...dynamicLines];
  };

  const handleRunSimulation = () => {
    clearStreamTimers();
    const lines = buildLiveSampleLines(activeProject, selectedPin);
    const hasFatalError = pinAnalysis.severity === 'error';
    setSimErrorFlag(hasFatalError);
    setIsStreaming(true);
    setSimXpRewardVisible(true);
    if (xpBadgeTimerRef.current !== null) {
      window.clearTimeout(xpBadgeTimerRef.current);
    }
    xpBadgeTimerRef.current = window.setTimeout(() => {
      setSimXpRewardVisible(false);
    }, 2600);
    setSerialLogs([
      `--- Khởi chạy ${activeProject.title} @ ${activeProject.baudRate} baud (${selectedPin}) ---`,
    ]);

    lines.forEach((line, idx) => {
      const timerId = window.setTimeout(() => {
        setSerialLogs((prev) => [...prev, line]);
        if (idx === lines.length - 1) {
          setIsStreaming(false);
        }
      }, (idx + 1) * 240);
      streamTimersRef.current.push(timerId);
    });

    onRecordLabRun({
      projectId: activeProject.id,
      projectTitle: activeProject.title,
      pin: selectedPin,
    });
  };

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Ignore restricted clipboard
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
  };

  const handleDownloadIno = (project: LabProject) => {
    const headerComment = `// ESP32 Lab — ${project.title}\n// Chân thực hành đã chọn: ${selectedPin} (Mặc định: ${project.defaultPin})\n\n`;
    const blob = new Blob([headerComment + project.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${project.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.ino`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  const handleExplainClick = async () => {
    if (explaining) return;
    setExplaining(true);
    setExplainError(null);
    try {
      const question = aiQuestion.trim() || undefined;
      const result = await onExplainCode(activeProject.code, question);
      setExplainResult({
        projectId: activeProject.id,
        explanation: result.explanation,
        mode: result.mode,
      });
    } catch (err) {
      setExplainError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối Mèo AI lúc này, hãy thử lại sau nhé!',
      );
    } finally {
      setExplaining(false);
    }
  };

  const servoDuty = Math.round(1638 + (servoAngle / 180) * (8192 - 1638));
  const servoPulseMs = (1 + servoAngle / 180).toFixed(2);
  const adcVoltage = ((adcRaw / 4095) * 3.3).toFixed(2);
  const adcPercent = Math.round((adcRaw / 4095) * 100);
  const activeExplain =
    explainResult && explainResult.projectId === activeProject.id ? explainResult : null;

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Top Toolbar: Category Chips & Pinout Shortcut */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <section aria-label="Lọc bài thực hành" className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const pressed = activeCat === cat.id;
            const count =
              cat.id === 'all'
                ? LAB_PROJECTS.length
                : LAB_PROJECTS.filter((p) => p.cat === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => setActiveCat(cat.id)}
                className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                  pressed
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                }`}
              >
                <span className="font-label text-label-sm whitespace-nowrap">{cat.label}</span>
                <span
                  className={`font-code text-code-sm tabular-nums ${
                    pressed ? 'opacity-90' : 'opacity-70'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </section>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('pinout')}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              memory
            </span>
            <span className="font-label text-label-sm whitespace-nowrap">Tra cứu 38 chân</span>
          </button>
        )}
      </div>

      {/* Main Split: Left Featured + Project List | Right Interactive Virtual Bench */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:gap-7 lg:items-start min-w-0">
        {/* Left Column: Featured DHT22 Card & Selectable 6 Projects */}
        <div className="flex flex-col gap-4 lg:col-span-5 min-w-0">
          {featuredProject && (activeCat === 'all' || activeCat === featuredProject.cat) && (
            <article
              className={`bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest rounded-lg p-4 flex flex-col gap-3 border transition-colors min-w-0 ${
                selectedProjectId === featuredProject.id
                  ? 'border-light-primary dark:border-dark-primary ring-1 ring-light-primary/30 dark:ring-dark-primary/30'
                  : 'border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              <header className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                    NỔI BẬT · {featuredProject.badge}
                  </span>
                </div>
                <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {featuredProject.duration}
                </span>
              </header>

              <ResilientImage
                src={ASSETS.dht22Diagram}
                fallbackType="wiring"
                alt="Sơ đồ đấu dây cảm biến DHT22 với ESP32-DevKitC qua GPIO4"
                className="w-full aspect-video object-cover rounded-sm border border-light-outline-variant dark:border-dark-outline-variant"
              />

              <div className="flex flex-col gap-1">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {featuredProject.title}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  {featuredProject.description}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {featuredProject.wiringPins.map((wire) => (
                  <span
                    key={wire}
                    className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    {wire}
                  </span>
                ))}
              </div>

              <footer className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleSelectProject(featuredProject, true)}
                  className={`flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border transition-colors ${
                    selectedProjectId === featuredProject.id
                      ? 'bg-success border-success text-on-success'
                      : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary hover:bg-light-primary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {selectedProjectId === featuredProject.id ? 'check_circle' : 'terminal'}
                  </span>
                  <span className="font-label text-label-sm whitespace-nowrap">
                    {selectedProjectId === featuredProject.id
                      ? 'Đang mở trên Lab'
                      : 'Nạp vào Lab ảo'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLesson(featuredProject.lessonId)}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                >
                  <span className="font-label text-label-sm whitespace-nowrap">Bài học</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>
          )}

          {/* Selectable Lab Projects List */}
          <section aria-label="Danh sách dự án Lab" className="flex flex-col gap-2.5 min-w-0">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Chọn mạch nạp vào Bench ({filteredProjects.length})
              </h2>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                6 dự án ESP32
              </span>
            </div>

            {filteredProjects.map((project) => {
              const isSelected = project.id === selectedProjectId;
              return (
                <article
                  key={project.id}
                  className={`rounded-lg border p-3.5 transition-colors flex flex-col gap-2 min-w-0 ${
                    isSelected
                      ? 'bg-light-secondary-container/40 dark:bg-dark-secondary-container/30 border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectProject(project, true)}
                    aria-pressed={isSelected}
                    className="w-full text-left flex flex-col gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant">
                        {project.badge}
                      </span>
                      <div className="flex items-center gap-2">
                        {isSelected && (
                          <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                            Đang chọn
                          </span>
                        )}
                        <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {project.duration}
                        </span>
                      </div>
                    </div>

                    <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      {project.title}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                      {project.description}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                    <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Chân gốc: {project.defaultPin}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenLesson(project.lessonId)}
                      className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline py-0.5"
                    >
                      <span>Mở bài học chi tiết</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </div>

        {/* Right Column: Interactive Virtual Bench & Serial Monitor */}
        <section
          ref={benchRef}
          aria-label="Bàn thực hành ảo & Serial Monitor"
          className="lg:col-span-7 flex flex-col gap-4 lg:sticky lg:top-20 min-w-0"
        >
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-4 flex flex-col gap-4 min-w-0">
            {/* Bench Header */}
            <header className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                    VIRTUAL BENCH
                  </span>
                  <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {activeProject.baudRate} baud
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {activeProject.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => onOpenLesson(activeProject.lessonId)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  menu_book
                </span>
                <span className="font-label text-label-sm whitespace-nowrap">
                  Mở bài học chi tiết
                </span>
              </button>
            </header>

            {/* Wiring Overview & GPIO Override Selector */}
            <div className="flex flex-col gap-3 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                <label
                  htmlFor="lab-pin-override"
                  className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                    pin_drop
                  </span>
                  <span>Chọn chân GPIO thử nghiệm</span>
                </label>

                <div className="flex items-center gap-2 min-w-0">
                  <select
                    id="lab-pin-override"
                    value={selectedPin}
                    onChange={(e) => {
                      setSelectedPin(e.target.value);
                      setSimErrorFlag(false);
                    }}
                    className="w-full sm:w-auto max-w-full min-w-0 min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  >
                    {gpioOptions.map((pin) => {
                      const isDefault = pin.name === activeProject.defaultPin;
                      const tagHint = FLASH_PINS.has(pin.name)
                        ? ' [FLASH - TRÁNH]'
                        : INPUT_ONLY_PINS.has(pin.name)
                          ? ' [Input-Only]'
                          : STRAPPING_PINS.has(pin.name)
                            ? ' [Strapping]'
                            : '';
                      return (
                        <option key={pin.name} value={pin.name}>
                          {pin.name}
                          {pin.alias ? ` (${pin.alias})` : ''}
                          {isDefault ? ' ★ Mặc định' : tagHint}
                        </option>
                      );
                    })}
                  </select>
                  {selectedPin !== activeProject.defaultPin && (
                    <button
                      type="button"
                      onClick={() => setSelectedPin(activeProject.defaultPin)}
                      className="min-h-[38px] px-2.5 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-sm whitespace-nowrap shrink-0"
                    >
                      Mặc định
                    </button>
                  )}
                </div>
              </div>

              {/* Pin Safety Feedback Alert */}
              <div
                role="status"
                className={`rounded-sm p-2.5 border flex items-start gap-2 ${
                  pinAnalysis.severity === 'error'
                    ? 'bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container'
                    : pinAnalysis.severity === 'warning'
                      ? 'bg-warning-container border-warning text-on-warning-container'
                      : 'bg-success-container border-success text-on-success-container'
                }`}
              >
                <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                  {pinAnalysis.severity === 'error'
                    ? 'dangerous'
                    : pinAnalysis.severity === 'warning'
                      ? 'warning'
                      : 'verified_user'}
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-sm">{pinAnalysis.title}</span>
                  <p className="font-body text-body-sm text-pretty">{pinAnalysis.message}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Dây đấu:
                </span>
                {activeProject.wiringPins.map((wire) => {
                  const displayWire =
                    selectedPin !== activeProject.defaultPin &&
                    wire.startsWith(activeProject.defaultPin)
                      ? wire.replace(activeProject.defaultPin, selectedPin)
                      : wire;
                  return (
                    <span
                      key={wire}
                      className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
                    >
                      {displayWire}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Interactive Simulated Sensor / Actuator Parameter Controls */}
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                    tune
                  </span>
                  <span>Thông số mô phỏng phần cứng</span>
                </span>
                <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
                  {selectedPin}
                </span>
              </div>

              {activeProject.id === 'lab-dht22' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container p-2.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Nhiệt độ môi trường
                      </span>
                      <span className="font-code text-code-md text-light-primary dark:text-dark-primary tabular-nums">
                        {dhtTemp.toFixed(1)} °C
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={45}
                      step={0.5}
                      value={dhtTemp}
                      onChange={(e) => setDhtTemp(Number(e.target.value))}
                      className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container p-2.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Độ ẩm tương đối
                      </span>
                      <span className="font-code text-code-md text-light-primary dark:text-dark-primary tabular-nums">
                        {dhtHum}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={95}
                      step={1}
                      value={dhtHum}
                      onChange={(e) => setDhtHum(Number(e.target.value))}
                      className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                    />
                  </label>
                </div>
              )}

              {activeProject.id === 'lab-oled' && (
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                  <div className="flex-1 flex flex-col gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Nội dung hiển thị SSD1306 (128×64)
                      </span>
                      <input
                        type="text"
                        maxLength={32}
                        value={oledText}
                        onChange={(e) => setOledText(e.target.value)}
                        placeholder="Nhập chữ lên màn hình OLED..."
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setOledInvert((v) => !v)}
                      aria-pressed={oledInvert}
                      className="self-start min-h-[32px] px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary"
                    >
                      {oledInvert ? 'Chế độ: Nền sáng (Invert)' : 'Chế độ: Nền tối chuẩn'}
                    </button>
                  </div>

                  {/* Mini OLED Preview */}
                  <div
                    className={`w-full sm:w-52 h-24 rounded-sm border-2 border-light-outline dark:border-dark-outline p-2.5 flex flex-col justify-between shrink-0 transition-colors ${
                      oledInvert ? 'bg-[#E6F2FF] text-[#0B1724]' : 'bg-[#07111A] text-[#6BD8CB]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-code opacity-80">
                      <span>OLED 0x3C</span>
                      <span>128x64</span>
                    </div>
                    <p className="font-code text-code-sm break-words leading-snug">
                      {oledText.trim() || 'ESP32 Lab OLED Ready!'}
                    </p>
                    <span className="font-code text-[10px] opacity-70">SDA:{selectedPin} · 400kHz</span>
                  </div>
                </div>
              )}

              {activeProject.id === 'lab-servo' && (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Rotating Servo Visual */}
                  <div className="w-24 h-20 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center shrink-0">
                    <svg viewBox="0 0 100 64" className="w-20 h-14" aria-hidden="true">
                      <path
                        d="M 16 50 A 34 34 0 0 1 84 50"
                        fill="none"
                        stroke="currentColor"
                        strokeOpacity="0.2"
                        strokeWidth="4"
                      />
                      <circle cx="50" cy="50" r="6" className="fill-light-primary dark:fill-dark-primary" />
                      <line
                        x1="50"
                        y1="50"
                        x2={50 - 30 * Math.cos((servoAngle * Math.PI) / 180)}
                        y2={50 - 30 * Math.sin((servoAngle * Math.PI) / 180)}
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        className="text-light-primary dark:text-dark-primary"
                      />
                    </svg>
                    <span className="font-code text-code-sm tabular-nums">{servoAngle}°</span>
                  </div>

                  <div className="flex-1 w-full flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Góc quay SG90 (50 Hz · 16-bit)
                      </span>
                      <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                        Duty {servoDuty} · {servoPulseMs} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      step={5}
                      value={servoAngle}
                      onChange={(e) => setServoAngle(Number(e.target.value))}
                      className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                    />
                    <div className="flex items-center gap-2">
                      {[0, 45, 90, 135, 180].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => setServoAngle(deg)}
                          className={`px-2 py-0.5 rounded-sm font-code text-code-sm border ${
                            servoAngle === deg
                              ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeProject.id === 'lab-adc-pot' && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Giá trị biến trở 12-bit (0 – 4095)
                    </span>
                    <span className="font-code text-code-md text-light-primary dark:text-dark-primary tabular-nums">
                      Raw: {adcRaw} · {adcVoltage} V ({adcPercent}%)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4095}
                    step={16}
                    value={adcRaw}
                    onChange={(e) => setAdcRaw(Number(e.target.value))}
                    className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                  />
                  <div className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className="h-full bg-light-primary dark:bg-dark-primary transition-all duration-150"
                      style={{ width: `${adcPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {activeProject.id === 'lab-mqtt' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      MQTT Topic Publish
                    </span>
                    <input
                      type="text"
                      value={mqttTopic}
                      onChange={(e) => setMqttTopic(e.target.value)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Nhiệt độ gửi kèm JSON
                      </span>
                      <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                        {mqttTemp.toFixed(1)} °C
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={45}
                      step={0.5}
                      value={mqttTemp}
                      onChange={(e) => setMqttTemp(Number(e.target.value))}
                      className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer my-auto"
                    />
                  </label>
                  <div className="sm:col-span-2 font-code text-code-sm bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface overflow-x-auto">
                    Payload: {JSON.stringify({ t: Number(mqttTemp.toFixed(1)), h: dhtHum, pin: selectedPin })}
                  </div>
                </div>
              )}

              {activeProject.id === 'lab-webserver' && (
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all ${
                        webLedOn
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary shadow-md'
                          : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        lightbulb
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                        Trạng thái LED ({selectedPin}): {webLedOn ? 'HIGH (Bật)' : 'LOW (Tắt)'}
                      </span>
                      <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        HTTP Route: GET {webLedOn ? '/on' : '/off'} → 200 OK
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWebLedOn(true)}
                      aria-pressed={webLedOn}
                      className={`min-h-[34px] px-3 py-1 rounded-sm font-code text-code-sm border ${
                        webLedOn
                          ? 'bg-success border-success text-on-success'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      GET /on
                    </button>
                    <button
                      type="button"
                      onClick={() => setWebLedOn(false)}
                      aria-pressed={!webLedOn}
                      className={`min-h-[34px] px-3 py-1 rounded-sm font-code text-code-sm border ${
                        !webLedOn
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      GET /off
                    </button>
                  </div>
                </div>
              )}

              {/* Primary Simulation CTA */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRunSimulation}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    {isStreaming ? 'sync' : 'play_arrow'}
                  </span>
                  <span className="font-label text-label-lg whitespace-nowrap">
                    {isStreaming ? 'Đang chạy mô phỏng...' : 'Chạy mô phỏng'}
                  </span>
                  <span className="font-code text-code-sm px-1.5 py-0.5 rounded-full bg-white/15 text-current tabular-nums whitespace-nowrap">
                    +10 XP
                  </span>
                </button>
              </div>
            </div>

            {/* Virtual Serial Monitor Terminal */}
            <div className="rounded-lg overflow-hidden border border-light-outline dark:border-dark-outline-variant bg-[#0B1218] text-[#E2EEF7] min-w-0 max-w-full">
              <div className="px-3 py-2 bg-[#14202B] border-b border-[#253646] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      simErrorFlag
                        ? 'bg-[#EF4444]'
                        : isStreaming
                          ? 'bg-[#22C55E] animate-pulse'
                          : 'bg-[#38BDF8]'
                    }`}
                  />
                  <span className="font-code text-code-sm text-[#CBE3F5] truncate">
                    Serial Monitor · {activeProject.baudRate} baud
                  </span>
                  {simXpRewardVisible && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-0.5 font-code text-[10px] px-1.5 py-0.5 rounded-full bg-[#15803D]/30 text-[#6EE7B7] border border-[#22C55E]/40 shrink-0 tabular-nums"
                    >
                      ⚡ +10 XP
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearStreamTimers();
                    setIsStreaming(false);
                    setSimErrorFlag(false);
                    setSerialLogs([`[${activeProject.baudRate} baud] Đã xóa log màn hình.`]);
                  }}
                  className="font-label text-label-sm text-[#94B3CC] hover:text-white px-2 py-0.5 rounded-sm shrink-0"
                >
                  Xóa log
                </button>
              </div>

              <div
                ref={serialBoxRef}
                role="log"
                aria-live="polite"
                className="p-3 h-44 overflow-y-auto overflow-x-auto font-code text-code-sm leading-relaxed flex flex-col gap-1"
              >
                {serialLogs.map((line, idx) => {
                  const isErr =
                    line.includes('ERROR') ||
                    line.includes('Guru Meditation') ||
                    line.includes('Conflict');
                  const isLive = line.includes('LIVE');
                  return (
                    <div
                      key={`${idx}-${line}`}
                      className={`break-words ${
                        isErr
                          ? 'text-[#FCA5A5]'
                          : isLive
                            ? 'text-[#6EE7B7]'
                            : 'text-[#CBE3F5]'
                      }`}
                    >
                      {line}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Arduino Code Viewer + Copy & Download .ino */}
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Code Arduino ({activeProject.id}.ino)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(activeProject.id, activeProject.code)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {copiedId === activeProject.id ? 'check' : 'content_copy'}
                    </span>
                    <span className="font-label text-label-sm whitespace-nowrap">
                      {copiedId === activeProject.id ? 'Đã chép' : 'Sao chép'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadIno(activeProject)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      download
                    </span>
                    <span className="font-label text-label-sm whitespace-nowrap">Tải .ino</span>
                  </button>
                </div>
              </div>

              <div className="bg-light-inverse-surface dark:bg-dark-surface-container text-light-inverse-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline-variant rounded-lg p-3 overflow-x-auto max-w-full min-w-0">
                <pre className="font-code text-code-sm leading-relaxed">
                  <code>{activeProject.code}</code>
                </pre>
              </div>
            </div>

            {/* Explain Code with Mèo AI */}
            <div className="bg-light-secondary-container/50 dark:bg-dark-secondary-container/40 border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ResilientImage
                    src={ASSETS.mascot3d}
                    alt="Mèo Kỹ Sư AI"
                    className="w-8 h-8 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
                  />
                  <div className="flex flex-col">
                    <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      Giải thích code cùng Mèo AI
                    </span>
                    <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
                      {aiLabel && /gemini/i.test(aiLabel)
                        ? `Gemini AI · ${geminiModel || 'gemini-2.5-flash'}`
                        : 'Mèo AI · Sẵn sàng'}
                    </span>
                  </div>
                </div>
                <span
                  className={`font-code text-code-sm px-2 py-0.5 rounded-full shrink-0 ${
                    aiLabel && /gemini/i.test(aiLabel)
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/30 dark:border-dark-tertiary/30'
                  }`}
                >
                  {aiLabel && /gemini/i.test(aiLabel) ? 'Gemini AI' : 'Mèo AI · Sẵn sàng'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder="Câu hỏi thêm (tuỳ chọn, vd: Vì sao cần delay 2000ms?)..."
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
                <button
                  type="button"
                  disabled={explaining}
                  onClick={handleExplainClick}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container disabled:opacity-60 transition-colors shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {explaining ? 'hourglass_top' : 'auto_awesome'}
                  </span>
                  <span className="font-label text-label-sm whitespace-nowrap">
                    {explaining ? 'Đang phân tích...' : 'Giải thích code cùng Mèo AI'}
                  </span>
                </button>
              </div>

              {explainError && (
                <p className="font-body text-body-sm text-light-error dark:text-dark-error">
                  {explainError}
                </p>
              )}

              {activeExplain && (
                <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                      Phân tích từ Mèo Kỹ Sư
                    </span>
                    <span
                      className={`font-code text-code-sm px-2 py-0.5 rounded-full border ${
                        activeExplain.mode === 'gemini'
                          ? 'bg-success-container text-on-success-container border-success/40'
                          : 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border-light-tertiary/40 dark:border-dark-tertiary/40'
                      }`}
                    >
                      {activeExplain.mode === 'gemini' ? 'Gemini AI' : 'Mèo AI · Sẵn sàng'}
                    </span>
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface whitespace-pre-line leading-relaxed text-pretty">
                    {renderFormattedText(activeExplain.explanation)}
                  </div>
                </div>
              )}
            </div>
          </article>

          {/* Recent Lab Runs History */}
          <section
            aria-label="Lịch sử chạy Lab gần đây"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                  history
                </span>
                <span>Lịch sử chạy Lab gần đây</span>
              </h3>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {labRuns.length} lượt
              </span>
            </div>

            {labRuns.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chưa có lượt mô phỏng nào được ghi nhận. Nhấn "Chạy mô phỏng" ở trên để bắt đầu!
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {labRuns.slice(0, 6).map((run) => {
                  const matchedProject = LAB_PROJECTS.find((p) => p.id === run.projectId);
                  return (
                    <li
                      key={run.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          {run.projectTitle}
                        </span>
                        <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {formatRunTime(run.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                          {run.pin}
                        </span>
                        {matchedProject && (
                          <button
                            type="button"
                            onClick={() => handleSelectProject(matchedProject, true)}
                            className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                          >
                            Nạp lại
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </section>
      </div>
    </div>
  );
}
