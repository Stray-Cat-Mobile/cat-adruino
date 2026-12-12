import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ASSETS, getCatAssistantReply, type AppRoute } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

interface ChatMessage {
  id: string;
  text: string;
  isUser: boolean;
}

interface CatAssistantProps {
  currentRoute: AppRoute;
}

const CONTEXT_CONFIG: Record<
  AppRoute,
  { subtitle: string; greeting: string; placeholder: string; quickPrompts?: string[] }
> = {
  roadmap: {
    subtitle: 'Hỏi đáp ESP32 & mạch nhúng',
    greeting: 'Meow! Bạn cần hỏi về chân GPIO, lỗi nạp code hay cách nối cảm biến nào không?',
    placeholder: 'Hỏi Mèo Kỹ Sư...',
    quickPrompts: ['Chân ADC nào ổn định?', 'Tại sao GPIO12 lỗi boot?'],
  },
  lesson: {
    subtitle: 'Hỏi đáp bài học ESP32',
    greeting: 'Meow! Cần giải thích hàm ledcAttach() hoặc cách tính điện trở LED không?',
    placeholder: 'Hỏi về bài học này...',
    quickPrompts: ['Hàm ledcAttach() là gì?', 'Tính điện trở LED 3.3V'],
  },
  pinout: {
    subtitle: 'Hỏi đáp ESP32 & mạch nhúng',
    greeting: 'Meow! Đang xem sơ đồ chân à? Hỏi mình nếu bạn phân vân chọn chân I2C hay ADC nhé!',
    placeholder: 'Hỏi về chân GPIO...',
    quickPrompts: ['Chân I2C mặc định?', 'GPIO34 có OUTPUT được không?'],
  },
  lab: {
    subtitle: 'Hỏi đáp thực hành mạch',
    greeting: 'Meow! Đang lắp mạch thử à? Hỏi mình cách chọn điện trở hoặc thư viện Arduino cho ESP32 nhé!',
    placeholder: 'Hỏi về mạch & code...',
    quickPrompts: ['Trở kéo lên DHT22?', 'Địa chỉ OLED 0x3C?'],
  },
  quiz: {
    subtitle: 'Ôn tập cùng Mèo Kỹ Sư',
    greeting: 'Meow! Có câu hỏi nào về chân GPIO hay PWM làm bạn phân vân không?',
    placeholder: 'Hỏi gợi ý ôn tập...',
    quickPrompts: ['ADC1 khác gì ADC2?', 'Strapping pin gồm chân nào?'],
  },
  profile: {
    subtitle: 'Hỏi đáp ESP32 & mạch nhúng',
    greeting: 'Meow! Bạn muốn tiếp tục bài học nào trong lộ trình hôm nay?',
    placeholder: 'Hỏi Mèo Kỹ Sư...',
  },
};

export function CatAssistant({ currentRoute }: CatAssistantProps) {
  const ctx = CONTEXT_CONFIG[currentRoute];
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'init', text: ctx.greeting, isUser: false },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastRouteRef = useRef<AppRoute>(currentRoute);

  useEffect(() => {
    if (lastRouteRef.current !== currentRoute) {
      lastRouteRef.current = currentRoute;
      setMessages([{ id: `init-${currentRoute}`, text: CONTEXT_CONFIG[currentRoute].greeting, isUser: false }]);
    }
  }, [currentRoute]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendQuery = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reply = getCatAssistantReply(trimmed, currentRoute);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, text: trimmed, isUser: true },
      { id: `a-${Date.now() + 1}`, text: reply, isUser: false },
    ]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    sendQuery(input);
    setInput('');
  };

  return (
    <div className="fixed bottom-20 lg:bottom-6 left-0 right-0 z-40 max-w-[430px] lg:max-w-6xl mx-auto px-4 lg:px-8 pointer-events-none flex flex-col items-end gap-2">
      {open && (
        <section
          id="ai-chat-panel"
          aria-label="Trợ lý Mèo Kỹ Sư AI"
          className="pointer-events-auto w-full sm:w-[360px] bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-3 flex flex-col gap-3 shadow-lg"
        >
          <header className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2">
              <ResilientImage
                src={ASSETS.mascot3d}
                alt="Mèo Kỹ Sư AI"
                className="w-8 h-8 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
              />
              <div className="flex flex-col">
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Mèo Kỹ Sư AI
                </span>
                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                  {ctx.subtitle}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng chat AI"
              className="w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </header>

          <div ref={scrollRef} className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.isUser
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary rounded-lg p-2 max-w-[85%] self-end'
                    : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container rounded-lg p-2 max-w-[85%] self-start'
                }
              >
                <p className="font-body text-body-sm text-pretty">{msg.text}</p>
              </div>
            ))}
          </div>

          {ctx.quickPrompts && ctx.quickPrompts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ctx.quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuery(prompt)}
                  className="px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                >
                  <span className="font-label text-label-sm">{prompt}</span>
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={ctx.placeholder}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            />
            <button
              type="submit"
              aria-label="Gửi câu hỏi"
              className="w-9 h-9 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0 hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Hỏi Mèo Kỹ Sư AI"
        aria-expanded={open}
        aria-controls="ai-chat-panel"
        className="pointer-events-auto w-14 h-14 rounded-full overflow-hidden bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-light-primary dark:border-dark-primary hover:scale-105 transition-transform duration-150 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
      >
        <ResilientImage
          src={ASSETS.mascot3d}
          alt="Mèo Kỹ Sư AI 3D"
          className="w-full h-full object-cover"
        />
      </button>
    </div>
  );
}
