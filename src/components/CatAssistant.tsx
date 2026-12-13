import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ASSETS } from '../data/esp32Data';
import type { AppRoute, ChatMessage } from '../types/app';
import { ResilientImage } from './MascotImage';

export interface CatAssistantProps {
  currentRoute: AppRoute;
  activeLessonTitle?: string;
  selectedPinName?: string;
  messages: ChatMessage[];
  aiConfigured: boolean;
  aiLabel?: string;
  externalPrompt?: { id: number; text: string } | null;
  onExternalPromptConsumed?: () => void;
  onSendMessage: (query: string) => Promise<void>;
  onClearMessages: () => Promise<void>;
}

const CONTEXT_CONFIG: Record<
  AppRoute,
  { subtitle: string; greeting: string; placeholder: string; quickPrompts: string[] }
> = {
  roadmap: {
    subtitle: 'Hỏi đáp ESP32 & mạch nhúng',
    greeting:
      'Meow! Bạn cần hỏi về chân GPIO `3.3V`, lỗi boot `GPIO12`, hay cách nối cảm biến nào không?',
    placeholder: 'Hỏi Mèo Kỹ Sư...',
    quickPrompts: ['Chân ADC nào ổn định?', 'Tại sao GPIO12 lỗi boot?'],
  },
  lesson: {
    subtitle: 'Hỏi đáp bài học ESP32',
    greeting:
      'Meow! Cần mình giải thích hàm `ledcAttach()`, công thức chia áp `3.3V` hay sơ đồ đấu dây bài này không?',
    placeholder: 'Hỏi về bài học này...',
    quickPrompts: ['Hàm ledcAttach() là gì?', 'Tính điện trở LED 3.3V'],
  },
  pinout: {
    subtitle: 'Tra cứu 38 chân DevKitC V1',
    greeting:
      'Meow! Đang xem sơ đồ chân à? Chạm bất kỳ chân nào rồi hỏi mình về `ADC1`, `DAC`, `Strapping` hoặc `Flash` nhé!',
    placeholder: 'Hỏi về chân GPIO...',
    quickPrompts: ['Chân I2C mặc định?', 'GPIO34 có OUTPUT được không?'],
  },
  lab: {
    subtitle: 'Hỏi đáp thực hành mạch',
    greeting:
      'Meow! Đang chạy phòng Lab ảo à? Hỏi mình về trở kéo lên `DHT22`, địa chỉ OLED `0x3C`, hoặc log `115200` baud nhé!',
    placeholder: 'Hỏi về mạch & code...',
    quickPrompts: ['Trở kéo lên DHT22?', 'Địa chỉ OLED 0x3C?'],
  },
  quiz: {
    subtitle: 'Luyện tập cùng Mèo Kỹ Sư',
    greeting:
      'Meow! Đang chinh phục 12 màn luyện tập à? Hỏi mình về `ADC1` vs `ADC2`, `ledcAttach()`, nhóm Flash `GPIO6–11` hay mẹo giữ `Streak` nhé!',
    placeholder: 'Hỏi gợi ý luyện tập...',
    quickPrompts: ['ADC1 khác gì ADC2?', 'Strapping pin gồm chân nào?'],
  },
  profile: {
    subtitle: 'Trợ lý Mèo Kỹ Sư AI',
    greeting:
      'Meow! Trợ lý Mèo Kỹ Sư đã sẵn sàng 24/7. Hỏi mình tra cứu bất kỳ chân `GPIO0–39`, sửa lỗi `Brownout` / `DHT22 NaN`, hoặc mẹo tích `EXP` & giữ chuỗi `Streak` nhé!',
    placeholder: 'Hỏi Mèo Kỹ Sư...',
    quickPrompts: ['Chân nào dùng làm DAC?', 'Cách tránh lỗi Brownout Wi-Fi?'],
  },
};

function renderInlineFormatting(line: string, keyPrefix: string): ReactNode[] {
  const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={key}
          className="font-code text-code-sm px-1.5 py-0.5 rounded-sm bg-black/10 dark:bg-white/15 text-current"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={key}>{token}</Fragment>;
  });
}

function renderMessageContent(text: string): ReactNode {
  const lines = text.split('\n');
  return (
    <div className="flex flex-col gap-1">
      {lines.map((line, index) => {
        if (!line.trim()) {
          return <div key={`sp-${index}`} className="h-1" />;
        }
        return (
          <p key={`ln-${index}`} className="font-body text-body-sm text-pretty leading-relaxed">
            {renderInlineFormatting(line, `ln-${index}`)}
          </p>
        );
      })}
    </div>
  );
}

export function CatAssistant({
  currentRoute,
  activeLessonTitle,
  selectedPinName,
  messages,
  aiConfigured,
  aiLabel,
  externalPrompt,
  onExternalPromptConsumed,
  onSendMessage,
  onClearMessages,
}: CatAssistantProps) {
  const ctx = CONTEXT_CONFIG[currentRoute];
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastExternalPromptIdRef = useRef<number | null>(null);
  const onSendMessageRef = useRef(onSendMessage);
  onSendMessageRef.current = onSendMessage;
  const onExternalPromptConsumedRef = useRef(onExternalPromptConsumed);
  onExternalPromptConsumedRef.current = onExternalPromptConsumed;

  const quickPrompts = useMemo(() => {
    const base = [...ctx.quickPrompts];
    if (currentRoute === 'pinout' && selectedPinName) {
      return [`Chân ${selectedPinName} dùng làm gì?`, ...base.slice(0, 1)];
    }
    if (currentRoute === 'lesson' && activeLessonTitle) {
      return [`Tóm tắt bài "${activeLessonTitle}"`, ...base.slice(0, 1)];
    }
    return base;
  }, [ctx.quickPrompts, currentRoute, selectedPinName, activeLessonTitle]);

  const contextSubtitle = useMemo(() => {
    if (currentRoute === 'pinout' && selectedPinName) {
      return `${ctx.subtitle} · ${selectedPinName}`;
    }
    if (currentRoute === 'lesson' && activeLessonTitle) {
      return activeLessonTitle;
    }
    return ctx.subtitle;
  }, [ctx.subtitle, currentRoute, selectedPinName, activeLessonTitle]);

  const latestAssistantMode = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (!m.isUser && m.mode) {
        return m.mode;
      }
    }
    return null;
  }, [messages]);

  const labelIndicatesGemini = Boolean(aiLabel && /gemini/i.test(aiLabel));
  const isGeminiMode =
    latestAssistantMode === 'gemini' ||
    (latestAssistantMode !== 'offline' && (aiLabel ? labelIndicatesGemini : aiConfigured));

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, isSending]);

  useEffect(() => {
    if (!externalPrompt || lastExternalPromptIdRef.current === externalPrompt.id) {
      return;
    }
    const text = externalPrompt.text.trim();
    lastExternalPromptIdRef.current = externalPrompt.id;
    setOpen(true);
    onExternalPromptConsumedRef.current?.();
    if (!text) {
      return;
    }
    setIsSending(true);
    void onSendMessageRef.current(text).finally(() => {
      setIsSending(false);
    });
  }, [externalPrompt]);

  const sendQuery = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    setIsSending(true);
    try {
      await onSendMessage(trimmed);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    await sendQuery(trimmed);
  };

  const handleClear = async () => {
    if (isClearing || isSending || messages.length === 0) return;
    setIsClearing(true);
    try {
      await onClearMessages();
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-0 right-0 z-40 max-w-[430px] lg:max-w-6xl mx-auto px-4 lg:px-8 pointer-events-none flex flex-col items-end gap-2">
      {open && (
        <section
          id="ai-chat-panel"
          aria-label="Trợ lý Mèo Kỹ Sư AI"
          className="pointer-events-auto w-full sm:w-[376px] bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-3 flex flex-col gap-3 shadow-xl"
        >
          <header className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2 min-w-0">
              <ResilientImage
                src={ASSETS.mascot3d}
                alt="Mèo Kỹ Sư AI"
                className="w-9 h-9 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                    Mèo Kỹ Sư AI
                  </span>
                  <span
                    className={`font-code text-code-sm px-1.5 py-0.5 rounded-sm shrink-0 ${
                      isGeminiMode
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/30 dark:border-dark-tertiary/30'
                    }`}
                  >
                    {isGeminiMode ? 'Gemini AI' : 'Mèo AI · Sẵn sàng'}
                  </span>
                </div>
                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary truncate">
                  {contextSubtitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleClear}
                disabled={isClearing || isSending || messages.length === 0}
                title="Xóa lịch sử trò chuyện"
                aria-label="Xóa lịch sử chat"
                className="w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low disabled:opacity-40 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  delete_sweep
                </span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng chat AI"
                className="w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </header>

          <div ref={scrollRef} className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <div className="bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container rounded-lg p-2.5 max-w-[90%] self-start">
                {renderMessageContent(ctx.greeting)}
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.isUser
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary rounded-lg p-2.5 max-w-[88%] self-end'
                      : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container rounded-lg p-2.5 max-w-[90%] self-start'
                  }
                >
                  {renderMessageContent(msg.text)}
                </div>
              ))
            )}

            {isSending && (
              <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant rounded-lg px-3 py-2 max-w-[85%] self-start inline-flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin shrink-0"
                  aria-hidden="true"
                />
                <span className="font-body text-body-sm">Mèo Kỹ Sư đang trả lời...</span>
              </div>
            )}
          </div>

          {quickPrompts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendQuery(prompt)}
                  className="px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50 transition-colors"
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
              disabled={isSending}
              placeholder={ctx.placeholder}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Gửi câu hỏi"
              className="w-9 h-9 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0 hover:bg-light-primary-container disabled:opacity-50 transition-colors"
            >
              {isSending ? (
                <span
                  className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  send
                </span>
              )}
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
        className="pointer-events-auto relative w-14 h-14 rounded-full overflow-hidden bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-light-primary dark:border-dark-primary hover:scale-105 transition-transform duration-150 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
      >
        <ResilientImage
          src={ASSETS.mascot3d}
          alt="Mèo Kỹ Sư AI 3D"
          className="w-full h-full object-cover"
        />
        <span
          title={isGeminiMode ? 'Gemini AI sẵn sàng' : 'Mèo AI sẵn sàng 24/7'}
          className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full bg-success border-2 border-light-surface-container-lowest dark:border-dark-surface-container-lowest"
        />
      </button>
    </div>
  );
}
