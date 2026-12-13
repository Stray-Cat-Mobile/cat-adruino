import { useMemo, useState } from 'react';
import {
  LESSONS,
  PINS,
  type PinInfo,
  type PinSafety,
  type PinTag,
} from '../data/esp32Data';

export interface PinoutViewProps {
  selectedPinName?: string;
  onSelectPinName?: (pinName: string) => void;
  onOpenLesson: (lessonId: string) => void;
}

type PinFilter =
  | 'all'
  | 'adc'
  | 'dac'
  | 'pwm'
  | 'bus'
  | 'touch'
  | 'uart'
  | 'boot-flash';

const FILTERS: { id: PinFilter; label: string; isCode?: boolean }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'adc', label: 'ADC', isCode: true },
  { id: 'dac', label: 'DAC', isCode: true },
  { id: 'pwm', label: 'PWM', isCode: true },
  { id: 'bus', label: 'I2C / SPI', isCode: true },
  { id: 'touch', label: 'Touch', isCode: true },
  { id: 'uart', label: 'UART', isCode: true },
  { id: 'boot-flash', label: 'Boot / Flash' },
];

const ADC2_PIN_NAMES = new Set([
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

const TAG_LABELS: Record<PinTag, string> = {
  power: 'Power',
  adc: 'ADC',
  dac: 'DAC',
  pwm: 'PWM',
  bus: 'I2C / SPI',
  touch: 'Touch',
  uart: 'UART',
  strapping: 'Strapping',
  flash: 'Flash nội',
};

const SAFETY_META: Record<
  PinSafety,
  { label: string; pillClass: string }
> = {
  power: {
    label: 'Nguồn / Điều khiển',
    pillClass: 'bg-success-container text-on-success-container border border-success/40',
  },
  safe: {
    label: 'An toàn',
    pillClass:
      'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-primary/30 dark:border-dark-primary/30',
  },
  caution: {
    label: 'Strapping / Lưu ý',
    pillClass: 'bg-warning-container text-on-warning-container border border-warning/40',
  },
  avoid: {
    label: 'Flash nội (Tránh)',
    pillClass:
      'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/50 dark:border-dark-error/50',
  },
};

function formatPinLabel(pin: PinInfo): string {
  const cleanName = pin.name.replace(/-\d+$/, '');
  if (!pin.alias || pin.alias === cleanName) return cleanName;
  return `${pin.alias} · ${cleanName}`;
}

interface PinConflictResult {
  hasConflict: boolean;
  severity: 'error' | 'warning' | null;
  reasons: string[];
}

function getPinConflict(
  pin: PinInfo,
  wifiEnabled: boolean,
  bootStableRequired: boolean,
): PinConflictResult {
  const reasons: string[] = [];
  let severity: 'error' | 'warning' | null = null;

  if ((wifiEnabled || bootStableRequired) && pin.tags.includes('flash')) {
    severity = 'error';
    reasons.push(
      'Flash nội (GPIO6–GPIO11): kết nối trực tiếp bộ nhớ SPI Flash — tuyệt đối không dùng làm GPIO.',
    );
  }

  if (wifiEnabled && ADC2_PIN_NAMES.has(pin.name)) {
    severity = severity ?? 'warning';
    reasons.push(
      'Xung đột ADC2 + Wi-Fi: Không thể gọi analogRead() trên chân này khi Wi-Fi đang bật (hãy dùng ADC1: GPIO32–39).',
    );
  }

  if (bootStableRequired && pin.tags.includes('strapping')) {
    severity = severity ?? 'warning';
    reasons.push(
      'Strapping Pin (Boot): Kéo sai mức logic lúc cấp nguồn/reset có thể gây lỗi Boot hoặc kẹt chế độ nạp firmware.',
    );
  }

  if (bootStableRequired && (pin.name === 'GPIO1' || pin.name === 'GPIO3')) {
    severity = severity ?? 'warning';
    reasons.push(
      'UART0 (TX0/RX0): Dùng để nạp firmware và xuất log boot qua USB; nối ngoại vi có thể gây lỗi nạp code.',
    );
  }

  return {
    hasConflict: reasons.length > 0,
    severity,
    reasons,
  };
}

export function PinoutView({
  selectedPinName,
  onSelectPinName,
  onOpenLesson,
}: PinoutViewProps) {
  const [internalPinName, setInternalPinName] = useState<string>('GPIO2');
  const [activeFilter, setActiveFilter] = useState<PinFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [wifiEnabled, setWifiEnabled] = useState<boolean>(false);
  const [bootStableRequired, setBootStableRequired] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const activePinName = selectedPinName ?? internalPinName;

  const handleSelectPin = (pinName: string) => {
    setInternalPinName(pinName);
    onSelectPinName?.(pinName);
  };

  const leftPins = useMemo(
    () =>
      PINS.filter((p) => p.side === 'left').sort(
        (a, b) => a.pinNumber - b.pinNumber,
      ),
    [],
  );

  const rightPins = useMemo(
    () =>
      PINS.filter((p) => p.side === 'right').sort(
        (a, b) => a.pinNumber - b.pinNumber,
      ),
    [],
  );

  const selectedPin = useMemo(
    () =>
      PINS.find((p) => p.name === activePinName) ||
      PINS.find((p) => p.name === 'GPIO2') ||
      PINS[0],
    [activePinName],
  );

  const relatedLesson = useMemo(
    () =>
      selectedPin.relatedLessonId
        ? LESSONS.find((l) => l.id === selectedPin.relatedLessonId)
        : undefined,
    [selectedPin.relatedLessonId],
  );

  const isPinMatched = (pin: PinInfo): boolean => {
    const q = searchQuery.trim().toLowerCase();

    if (activeFilter !== 'all') {
      if (activeFilter === 'boot-flash') {
        if (!pin.tags.includes('strapping') && !pin.tags.includes('flash')) {
          return false;
        }
      } else if (!pin.tags.includes(activeFilter)) {
        return false;
      }
    }

    if (q !== '') {
      const hay = [
        pin.name,
        pin.alias || '',
        `pin ${pin.pinNumber}`,
        String(pin.pinNumber),
        pin.tags.join(' '),
        pin.role,
        pin.desc,
        pin.warn,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    }

    return true;
  };

  const matchedCount = useMemo(
    () => PINS.filter(isPinMatched).length,
    [activeFilter, searchQuery],
  );

  const conflictCount = useMemo(
    () =>
      PINS.filter(
        (p) => getPinConflict(p, wifiEnabled, bootStableRequired).hasConflict,
      ).length,
    [wifiEnabled, bootStableRequired],
  );

  const selectedConflict = getPinConflict(
    selectedPin,
    wifiEnabled,
    bootStableRequired,
  );

  const getPinButtonClasses = (
    pin: PinInfo,
    isSelected: boolean,
    dimmed: boolean,
    conflict: PinConflictResult,
  ) => {
    const base =
      'min-w-0 w-full flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded-sm border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-h-[34px]';
    const dimClass = dimmed ? 'opacity-25' : 'opacity-100';
    const conflictRing =
      conflict.hasConflict && !isSelected
        ? conflict.severity === 'error'
          ? 'ring-2 ring-light-error/80 dark:ring-dark-error/80'
          : 'ring-2 ring-warning/80'
        : '';

    if (isSelected) {
      return `${base} ${dimClass} border-light-primary dark:border-dark-primary bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm`;
    }
    if (pin.safety === 'avoid') {
      return `${base} ${dimClass} ${conflictRing} border-light-error/70 dark:border-dark-error/70 bg-light-error-container/60 dark:bg-dark-error-container/40 text-light-on-error-container dark:text-dark-on-error-container hover:border-light-error dark:hover:border-dark-error`;
    }
    if (pin.safety === 'caution') {
      return `${base} ${dimClass} ${conflictRing} border-warning/70 bg-warning-container/60 text-on-warning-container hover:border-warning`;
    }
    if (pin.safety === 'power') {
      return `${base} ${dimClass} ${conflictRing} border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary`;
    }
    return `${base} ${dimClass} ${conflictRing} border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary`;
  };

  const getDotClass = (pin: PinInfo, isSelected: boolean) => {
    if (isSelected) {
      return 'bg-light-on-primary dark:bg-dark-on-primary';
    }
    switch (pin.dotTone) {
      case 'success':
        return 'bg-success';
      case 'outline':
        return 'bg-light-outline dark:bg-dark-outline';
      case 'warning':
        return 'bg-warning';
      case 'error':
        return 'bg-light-error dark:bg-dark-error';
      case 'on-surface':
        return 'bg-light-on-surface dark:bg-dark-on-surface';
      default:
        return 'bg-light-secondary dark:bg-dark-secondary';
    }
  };

  const handleCopyPinCode = async () => {
    try {
      await navigator.clipboard.writeText(selectedPin.code);
    } catch {
      // Ignore restricted clipboard
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1400);
  };

  const safetyMeta = SAFETY_META[selectedPin.safety];

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Pin Search Bar */}
          <section aria-label="Tìm kiếm chân ESP32" className="lg:w-96">
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm chân (vd: 21, ADC, PWM, Flash, DAC)..."
                aria-label="Tìm kiếm chân ESP32"
                className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
              />
              {searchQuery !== '' && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm chân"
                  className="absolute right-2 w-7 h-7 inline-flex items-center justify-center rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              )}
            </div>
          </section>

          <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Hiển thị {matchedCount} / {PINS.length} chân
          </span>
        </div>

        {/* Protocol Filter Chips */}
        <section
          aria-label="Lọc chức năng chân"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTERS.map((f) => {
            const pressed = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => setActiveFilter(f.id)}
                className={`min-h-[34px] inline-flex items-center px-3 py-1 rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                  pressed
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                }`}
              >
                <span
                  className={`${
                    f.isCode ? 'font-code text-code-sm' : 'font-label text-label-sm'
                  } whitespace-nowrap`}
                >
                  {f.label}
                </span>
              </button>
            );
          })}
        </section>
      </div>

      {/* Pin Conflict Checker Toggle Card */}
      <section aria-label="Kiểm tra xung đột chân">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                rule
              </span>
              <div className="flex flex-col">
                <h2 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Kiểm tra xung đột chân (Pin Conflict Checker)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Bật điều kiện dự án để đánh dấu các chân ADC2, Strapping hoặc Flash cần tránh
                </p>
              </div>
            </div>

            {(wifiEnabled || bootStableRequired) && (
              <span className="font-code text-code-sm px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container border border-warning/40 tabular-nums">
                {conflictCount} chân lưu ý
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={wifiEnabled}
              onClick={() => setWifiEnabled((w) => !w)}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                wifiEnabled
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                wifi
              </span>
              <span className="font-label text-label-sm">Đang bật Wi-Fi</span>
            </button>

            <button
              type="button"
              aria-pressed={bootStableRequired}
              onClick={() => setBootStableRequired((b) => !b)}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                bootStableRequired
                  ? 'bg-warning text-on-warning border-warning'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                power_settings_new
              </span>
              <span className="font-label text-label-sm">Cần Boot ổn định</span>
            </button>
          </div>
        </article>
      </section>

      {/* Main Content Split on Desktop: 38-Pin Board Left + Inspector Right */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
        {/* Interactive 38-Pin ESP32 DevKitC V1 Board Diagram */}
        <section
          aria-label="Bo mạch ESP32-DevKitC V1 38 chân"
          className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-2.5 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              ESP32-DevKitC V1 (38 chân)
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Chạm chân để tra cứu
            </span>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_74px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] gap-1 sm:gap-2 items-stretch">
            {/* Left 19 Pins Column (Pin 1..19) */}
            <div className="flex flex-col gap-1 min-w-0">
              {leftPins.map((pin) => {
                const isSelected = selectedPin.name === pin.name;
                const dimmed = !isPinMatched(pin);
                const conflict = getPinConflict(
                  pin,
                  wifiEnabled,
                  bootStableRequired,
                );
                const label = formatPinLabel(pin);
                const cleanName = pin.name.replace(/-\d+$/, '');
                const mobileLabel = label.length > 14 ? cleanName : label;
                return (
                  <button
                    key={pin.name}
                    type="button"
                    onClick={() => handleSelectPin(pin.name)}
                    aria-pressed={isSelected}
                    title={`Pin #${pin.pinNumber}: ${label} — ${pin.role}`}
                    className={`${getPinButtonClasses(pin, isSelected, dimmed, conflict)} justify-end`}
                  >
                    <span className="font-code text-[9px] opacity-60 tabular-nums shrink-0 hidden sm:inline">
                      #{pin.pinNumber}
                    </span>
                    <span className="font-code text-[10px] sm:text-[11px] leading-tight truncate min-w-0">
                      <span className="sm:hidden">{mobileLabel}</span>
                      <span className="hidden sm:inline">{label}</span>
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${getDotClass(pin, isSelected)}`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Center ESP32-WROOM-32 DevKitC V1 Graphic */}
            <div className="rounded-lg bg-[#16212B] dark:bg-dark-surface-container-highest text-[#E6F2FF] border-2 border-[#334659] dark:border-dark-outline flex flex-col items-center justify-between py-2.5 px-1.5 select-none">
              {/* PCB Meander Antenna SVG */}
              <div className="w-full flex flex-col items-center gap-1">
                <div className="w-full h-11 rounded-sm bg-[#0F172A] border border-[#334659] flex items-center justify-center px-1">
                  <svg
                    viewBox="0 0 68 32"
                    className="w-full h-7 text-[#FBBF24]"
                    aria-hidden="true"
                  >
                    <path
                      d="M6 28 V10 H16 V22 H24 V8 H34 V22 H42 V8 H52 V22 H60 V10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="square"
                    />
                  </svg>
                </div>
                <span className="font-code text-[9px] text-[#94A3B8]">2.4GHz ANT</span>
              </div>

              {/* ESP-WROOM-32 Metallic Shield */}
              <div className="w-full my-2 py-6 px-1 rounded-sm bg-gradient-to-b from-[#64748B]/45 to-[#334155]/70 border border-[#94A3B8]/50 flex flex-col items-center justify-center text-center gap-1.5">
                <span className="font-code text-[11px] font-semibold tracking-tight text-white whitespace-nowrap">
                  ESP32
                </span>
                <span className="font-code text-[9px] text-[#7DD3FC] whitespace-nowrap">WROOM-32</span>
                <span className="font-label text-[9px] opacity-80 whitespace-nowrap">Wi-Fi · BLE</span>
                <div className="flex items-center gap-2 pt-2">
                  <span className="flex items-center gap-0.5 font-code text-[8px] text-[#FCA5A5]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
                    PWR
                  </span>
                  <span className="flex items-center gap-0.5 font-code text-[8px] text-[#93C5FD]">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        selectedPin.name === 'GPIO2'
                          ? 'bg-[#38BDF8] shadow-[0_0_6px_#38BDF8]'
                          : 'bg-[#3B82F6]/60'
                      }`}
                    />
                    LED
                  </span>
                </div>
              </div>

              {/* EN & BOOT Tactile Buttons + USB Port */}
              <div className="w-full flex flex-col items-center gap-2">
                <div className="w-full grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectPin('EN')}
                    title="Chọn chân EN (Reset)"
                    className="py-1 rounded-sm bg-[#334155] hover:bg-[#475569] border border-[#64748B] font-code text-[9px] text-white text-center"
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPin('GPIO0')}
                    title="Chọn chân GPIO0 (BOOT)"
                    className="py-1 rounded-sm bg-[#334155] hover:bg-[#475569] border border-[#64748B] font-code text-[9px] text-white text-center"
                  >
                    BOOT
                  </button>
                </div>

                <div className="w-12 h-6 rounded-sm bg-[#CBD5E1] text-[#0F172A] border border-[#94A3B8] flex items-center justify-center">
                  <span className="font-code text-[10px] font-semibold">USB</span>
                </div>
              </div>
            </div>

            {/* Right 19 Pins Column (Pin 20..38) */}
            <div className="flex flex-col gap-1 min-w-0">
              {rightPins.map((pin) => {
                const isSelected = selectedPin.name === pin.name;
                const dimmed = !isPinMatched(pin);
                const conflict = getPinConflict(
                  pin,
                  wifiEnabled,
                  bootStableRequired,
                );
                const label = formatPinLabel(pin);
                const cleanName = pin.name.replace(/-\d+$/, '');
                const mobileLabel = label.length > 14 ? cleanName : label;
                return (
                  <button
                    key={pin.name}
                    type="button"
                    onClick={() => handleSelectPin(pin.name)}
                    aria-pressed={isSelected}
                    title={`Pin #${pin.pinNumber}: ${label} — ${pin.role}`}
                    className={`${getPinButtonClasses(pin, isSelected, dimmed, conflict)} justify-start`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${getDotClass(pin, isSelected)}`}
                    />
                    <span className="font-code text-[10px] sm:text-[11px] leading-tight truncate min-w-0">
                      <span className="sm:hidden">{mobileLabel}</span>
                      <span className="hidden sm:inline">{label}</span>
                    </span>
                    <span className="font-code text-[9px] opacity-60 tabular-nums shrink-0 ml-auto hidden sm:inline">
                      #{pin.pinNumber}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pin Legend Row */}
          <div
            aria-label="Chú thích màu chân"
            className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1"
          >
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0" />
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nguồn
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-light-secondary dark:bg-dark-secondary shrink-0" />
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                An toàn
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-warning shrink-0" />
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Strapping / Lưu ý
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-light-error dark:bg-dark-error shrink-0" />
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Flash nội (Tránh)
              </span>
            </div>
          </div>
        </section>

        {/* Pin Inspector Card */}
        <section
          aria-label="Thông số chân đang chọn"
          className="lg:col-span-5 lg:sticky lg:top-24 lg:pb-20"
        >
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3.5">
            <header className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-code text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                    {selectedPin.name.replace(/-\d+$/, '')}
                  </h2>
                  {selectedPin.alias &&
                    selectedPin.alias !== selectedPin.name.replace(/-\d+$/, '') && (
                      <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface">
                        {selectedPin.alias}
                      </span>
                    )}
                  <span className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    Pin #{selectedPin.pinNumber}
                  </span>
                </div>

                <span
                  className={`font-label text-label-sm px-2 py-0.5 rounded-full ${safetyMeta.pillClass}`}
                >
                  {safetyMeta.label}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-label text-label-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  {selectedPin.role}
                </span>
                <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {selectedPin.volt}
                </span>
              </div>
            </header>

            {/* Tags pills */}
            <div className="flex flex-wrap gap-1.5">
              {selectedPin.tags.map((tag) => (
                <span
                  key={tag}
                  className="font-code text-code-sm px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  {TAG_LABELS[tag] || tag}
                </span>
              ))}
            </div>

            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
              {selectedPin.desc}
            </p>

            {/* Active Conflict Checker Alert */}
            {selectedConflict.hasConflict && (
              <div
                className={`flex items-start gap-2 px-3 py-2.5 rounded-sm border ${
                  selectedConflict.severity === 'error'
                    ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error'
                    : 'bg-warning-container text-on-warning-container border-warning'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  report
                </span>
                <div className="flex flex-col gap-1 font-body text-body-sm">
                  <strong className="font-semibold">
                    Phát hiện xung đột theo bộ lọc hiện tại:
                  </strong>
                  {selectedConflict.reasons.map((r) => (
                    <span key={r}>{r}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Pin Safety / Warning Box */}
            {selectedPin.warn && (
              <div
                className={`flex items-start gap-2 px-3 py-2.5 rounded-sm border ${
                  selectedPin.safety === 'avoid'
                    ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error'
                    : 'bg-warning-container text-on-warning-container border-warning'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  {selectedPin.safety === 'avoid' ? 'dangerous' : 'warning'}
                </span>
                <p className="font-body text-body-sm text-pretty">
                  {selectedPin.warn}
                </p>
              </div>
            )}

            {/* Copyable Arduino Code Snippet */}
            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Code mẫu Arduino
                </span>
                <button
                  type="button"
                  onClick={handleCopyPinCode}
                  aria-label="Sao chép đoạn code mẫu"
                  className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary hover:border-light-primary shrink-0"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {copiedCode ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedCode ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
              <code className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface overflow-x-auto">
                {selectedPin.code}
              </code>
            </div>

            {/* Related Lesson CTA */}
            {selectedPin.relatedLessonId && (
              <button
                type="button"
                onClick={() => onOpenLesson(selectedPin.relatedLessonId!)}
                className="w-full min-h-[44px] inline-flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
              >
                <div className="flex flex-col items-start text-left min-w-0">
                  <span className="font-label text-label-sm">
                    Mở bài học liên quan
                  </span>
                  {relatedLesson && (
                    <span className="font-body text-body-sm opacity-90 truncate max-w-full">
                      C{relatedLesson.chapterNumber}.{relatedLesson.lessonNumber}: {relatedLesson.shortTitle}
                    </span>
                  )}
                </div>
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            )}
          </article>
        </section>
      </div>
    </div>
  );
}
