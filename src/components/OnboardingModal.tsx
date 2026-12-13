import { useEffect, useState, type FormEvent } from 'react';
import { ASSETS } from '../data/esp32Data';
import type { LearningGoal } from '../types/app';
import { ResilientImage } from './MascotImage';

export interface OnboardingModalProps {
  isOpen: boolean;
  initialDisplayName: string;
  initialLearningGoal: LearningGoal;
  onComplete: (data: { displayName: string; learningGoal: LearningGoal }) => void;
  onSkip: () => void;
}

const HIGHLIGHTS: { icon: string; title: string; subtitle: string }[] = [
  {
    icon: 'memory',
    title: '38 chân ESP32',
    subtitle: 'Tra cứu GPIO, ADC1 & Flash',
  },
  {
    icon: 'science',
    title: '12 bài mô phỏng',
    subtitle: 'PWM, DHT22, I2C, MQTT',
  },
  {
    icon: 'smart_toy',
    title: 'Mèo AI',
    subtitle: 'Giải thích mạch & code 24/7',
  },
];

const GOALS: { id: LearningGoal; title: string; desc: string; icon: string }[] = [
  {
    id: 'basics',
    title: 'Làm quen GPIO & 3.3V',
    desc: 'LED PWM, nút nhấn INPUT_PULLUP và tránh lỗi chân Boot/Flash.',
    icon: 'bolt',
  },
  {
    id: 'sensors',
    title: 'Cảm biến & Giao tiếp Bus',
    desc: 'Đọc ADC1 chính xác, DHT22, màn hình OLED I2C, VSPI & UART2.',
    icon: 'sensors',
  },
  {
    id: 'iot',
    title: 'Wi-Fi, WebServer & MQTT',
    desc: 'Điều khiển thiết bị qua mạng LAN, Servo SG90 và đẩy dữ liệu IoT.',
    icon: 'wifi',
  },
];

export function OnboardingModal({
  isOpen,
  initialDisplayName,
  initialLearningGoal,
  onComplete,
  onSkip,
}: OnboardingModalProps) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [learningGoal, setLearningGoal] = useState<LearningGoal>(initialLearningGoal);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(initialDisplayName);
      setLearningGoal(initialLearningGoal);
    }
  }, [isOpen, initialDisplayName, initialLearningGoal]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onSkip]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = displayName.trim() || 'Kỹ Sư Tập Sự';
    onComplete({ displayName: cleanedName, learningGoal });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs overflow-y-auto safe-top safe-bottom"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg shadow-xl p-5 flex flex-col gap-4 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <ResilientImage
              src={ASSETS.mascot3d}
              alt="Mèo Kỹ Sư ESP32 chào mừng bạn"
              className="w-14 h-14 rounded-full object-cover border-2 border-light-primary dark:border-dark-primary shrink-0"
            />
            <div className="flex flex-col gap-0.5">
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary uppercase">
                Chào mừng bạn mới
              </span>
              <h2
                id="onboarding-title"
                className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
              >
                ESP32 Lab — Cùng Mèo Kỹ Sư
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Lộ trình thực hành phần cứng ESP32-DevKitC V1 an toàn 3.3V.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label="Đóng hướng dẫn"
            className="w-8 h-8 rounded-md flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Highlights */}
        <div className="grid grid-cols-3 gap-2">
          {HIGHLIGHTS.map((item) => (
            <div
              key={item.title}
              className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-2.5 flex flex-col gap-1"
            >
              <span
                className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                {item.title}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {item.subtitle}
              </span>
            </div>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="onboarding-display-name"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Tên hiển thị của bạn
            </label>
            <input
              id="onboarding-display-name"
              type="text"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ví dụ: Minh Anh, Kỹ Sư Tập Sự..."
              className="w-full min-h-[42px] px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface mb-1">
              Mục tiêu học tập ưu tiên
            </legend>
            <div className="flex flex-col gap-2">
              {GOALS.map((goal) => {
                const selected = learningGoal === goal.id;
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => setLearningGoal(goal.id)}
                    aria-pressed={selected}
                    className={`w-full text-left p-3 rounded-md border flex items-start gap-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                      selected
                        ? 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[20px] mt-0.5 shrink-0 ${
                        selected
                          ? 'text-light-primary dark:text-dark-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                      aria-hidden="true"
                    >
                      {goal.icon}
                    </span>
                    <div className="flex flex-col gap-0.5 flex-1">
                      <span className="font-title text-title-sm">{goal.title}</span>
                      <span className="font-body text-body-sm opacity-85 text-pretty">
                        {goal.desc}
                      </span>
                    </div>
                    {selected && (
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-lg transition-colors"
            >
              Bỏ qua
            </button>
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-primary dark:border-dark-primary hover:bg-light-primary-container font-label text-label-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span>Bắt đầu ngay</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
