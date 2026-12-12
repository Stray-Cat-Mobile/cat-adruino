import { useState } from 'react';
import { PINS, type PinInfo } from '../data/esp32Data';

type PinFilter = 'all' | 'adc' | 'pwm' | 'bus' | 'strapping';

const FILTERS: { id: PinFilter; label: string; isCode?: boolean }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'adc', label: 'ADC', isCode: true },
  { id: 'pwm', label: 'PWM', isCode: true },
  { id: 'bus', label: 'I2C / SPI', isCode: true },
  { id: 'strapping', label: 'Lưu ý Boot' },
];

export function PinoutView() {
  const [selectedPinName, setSelectedPinName] = useState<string>('GPIO2');
  const [activeFilter, setActiveFilter] = useState<PinFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  const leftPins = PINS.filter((p) => p.side === 'left');
  const rightPins = PINS.filter((p) => p.side === 'right');
  const selectedPin = PINS.find((p) => p.name === selectedPinName) || PINS[PINS.length - 1];

  const isPinDimmed = (pin: PinInfo): boolean => {
    const q = searchQuery.trim().toLowerCase();
    const filterMismatch =
      activeFilter !== 'all' && !pin.tags.includes(activeFilter);
    if (filterMismatch) return true;
    if (q !== '') {
      const hay = `${pin.name} ${pin.tags.join(' ')} ${pin.role} ${pin.desc}`.toLowerCase();
      return !hay.includes(q);
    }
    return false;
  };

  const getPinClasses = (pin: PinInfo, isSelected: boolean, dimmed: boolean) => {
    const base =
      'flex items-center gap-1.5 px-2 py-1.5 rounded-sm border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-h-[34px]';
    const dimClass = dimmed ? 'opacity-30' : 'opacity-100';

    if (isSelected) {
      return `${base} ${dimClass} border-light-primary dark:border-dark-primary bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary`;
    }
    if (pin.tags.includes('strapping') && pin.name === 'GPIO12') {
      return `${base} ${dimClass} border-warning bg-warning-container text-on-warning-container`;
    }
    if (pin.tags.includes('power')) {
      return `${base} ${dimClass} border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary`;
    }
    return `${base} ${dimClass} border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary`;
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
    setTimeout(() => setCopiedCode(false), 1400);
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Pin Search Bar */}
        <section aria-label="Tìm kiếm chân ESP32" className="lg:w-80">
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
              placeholder="Tìm chân (vd: 21, ADC, PWM, 34)..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            />
          </div>
        </section>

        {/* Protocol Filter Chips */}
        <section aria-label="Lọc chức năng chân" className="flex flex-wrap items-center gap-2">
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
                <span className={`${f.isCode ? 'font-code text-code-sm' : 'font-label text-label-sm'} whitespace-nowrap`}>
                  {f.label}
                </span>
              </button>
            );
          })}
        </section>
      </div>

      {/* Main Content Split on Desktop: Board Diagram Left + Pin Inspector Right */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
        {/* Interactive ESP32 DevKit Board Diagram */}
        <section
          aria-label="Bo mạch ESP32-WROOM-32"
          className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              ESP32-DevKitC V1
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Chạm chân để xem chi tiết
            </span>
          </div>

          <div className="grid grid-cols-[1fr_92px_1fr] gap-2 items-center">
            {/* Left Pins Column */}
            <div className="flex flex-col gap-1.5">
              {leftPins.map((pin) => {
                const isSelected = selectedPin.name === pin.name;
                const dimmed = isPinDimmed(pin);
                return (
                  <button
                    key={pin.name}
                    type="button"
                    onClick={() => setSelectedPinName(pin.name)}
                    aria-pressed={isSelected}
                    className={`${getPinClasses(pin, isSelected, dimmed)} justify-end`}
                  >
                    <span className="font-code text-code-sm tabular-nums">{pin.name}</span>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${getDotClass(pin, isSelected)}`} />
                  </button>
                );
              })}
            </div>

            {/* Center ESP32 Module Graphic */}
            <div className="h-full min-h-[260px] rounded-lg bg-light-inverse-surface dark:bg-dark-surface-container-highest text-light-inverse-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline flex flex-col items-center justify-between py-3 px-1">
              <div className="w-14 h-10 rounded-sm bg-light-surface-container-highest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline flex items-center justify-center">
                <span className="font-code text-code-sm">WiFi</span>
              </div>
              <div className="flex flex-col items-center text-center gap-1">
                <span className="font-code text-code-sm">ESP32</span>
                <span className="font-label text-label-sm opacity-80">WROOM</span>
              </div>
              <div className="w-10 h-5 rounded-sm bg-light-outline-variant dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
                <span className="font-code text-code-sm">USB</span>
              </div>
            </div>

            {/* Right Pins Column */}
            <div className="flex flex-col gap-1.5">
              {rightPins.map((pin) => {
                const isSelected = selectedPin.name === pin.name;
                const dimmed = isPinDimmed(pin);
                return (
                  <button
                    key={pin.name}
                    type="button"
                    onClick={() => setSelectedPinName(pin.name)}
                    aria-pressed={isSelected}
                    className={`${getPinClasses(pin, isSelected, dimmed)} justify-start`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${getDotClass(pin, isSelected)}`} />
                    <span className="font-code text-code-sm tabular-nums">{pin.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pin Inspector Card */}
        <section aria-label="Thông số chân đang chọn" className="lg:col-span-6 lg:sticky lg:top-24">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <h2 className="font-code text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                  {selectedPin.name}
                </h2>
                <span className="font-label text-label-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  {selectedPin.role}
                </span>
              </div>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {selectedPin.volt}
              </span>
            </header>

            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
              {selectedPin.desc}
            </p>

            {selectedPin.warn && (
              <div className="flex items-start gap-2 px-3 py-2 rounded-sm bg-warning-container text-on-warning-container border border-warning">
                <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                  warning
                </span>
                <p className="font-body text-body-sm text-pretty">{selectedPin.warn}</p>
              </div>
            )}

            <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-3 flex items-center justify-between gap-2">
              <code className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface overflow-x-auto">
                {selectedPin.code}
              </code>
              <button
                type="button"
                onClick={handleCopyPinCode}
                aria-label="Sao chép đoạn code mẫu"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline shrink-0 px-2 py-1"
              >
                {copiedCode ? 'Đã chép' : 'Arduino'}
              </button>
            </div>
          </article>
        </section>
      </div>
    </div>
  );
}
