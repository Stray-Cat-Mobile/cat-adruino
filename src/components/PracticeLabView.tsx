import { useState } from 'react';
import { ASSETS, LAB_PROJECTS, type AppRoute } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

type LabCategory = 'all' | 'sensor' | 'display' | 'iot';

const CATEGORIES: { id: LabCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'sensor', label: 'Cảm biến' },
  { id: 'display', label: 'OLED & PWM' },
  { id: 'iot', label: 'Wi-Fi / MQTT' },
];

interface PracticeLabViewProps {
  onOpenLesson: (lessonId: string) => void;
  onNavigate?: (route: AppRoute) => void;
}

export function PracticeLabView({ onOpenLesson }: PracticeLabViewProps) {
  const [activeCat, setActiveCat] = useState<LabCategory>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const featuredProject = LAB_PROJECTS.find((p) => p.featured);
  const secondaryProjects = LAB_PROJECTS.filter((p) => !p.featured);

  const matchesCategory = (cat: LabCategory) => activeCat === 'all' || activeCat === cat;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Ignore restricted clipboard
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {/* Category Filter Chips */}
      <section aria-label="Lọc bài thực hành" className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map((cat) => {
          const pressed = activeCat === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={pressed}
              onClick={() => setActiveCat(cat.id)}
              className={`min-h-[34px] inline-flex items-center px-3 py-1 rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                pressed
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
              }`}
            >
              <span className="font-label text-label-sm whitespace-nowrap">{cat.label}</span>
            </button>
          );
        })}
      </section>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
        {/* Featured Hands-on Lab Card with Wiring Diagram */}
        {featuredProject && matchesCategory(featuredProject.cat) && (
          <article className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-4 flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <span className="font-code text-code-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                {featuredProject.badge}
              </span>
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

            <div className="bg-light-inverse-surface dark:bg-dark-surface-container text-light-inverse-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline-variant rounded-sm p-3 flex items-center justify-between gap-2">
              <pre className="font-code text-code-sm overflow-x-auto leading-relaxed">
                <code>{featuredProject.code}</code>
              </pre>
              <button
                type="button"
                onClick={() => handleCopy(featuredProject.id, featuredProject.code)}
                aria-label="Sao chép code DHT22"
                className="min-h-[32px] px-2.5 py-1 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shrink-0 hover:opacity-90 transition-opacity"
              >
                <span className="font-label text-label-sm whitespace-nowrap">
                  {copiedId === featuredProject.id ? 'Đã chép' : 'Chép'}
                </span>
              </button>
            </div>

            <footer className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenLesson(featuredProject.lessonId)}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-primary dark:border-dark-primary hover:bg-light-primary-container transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  play_arrow
                </span>
                <span className="font-label text-label-lg whitespace-nowrap">Mở bài thực hành</span>
              </button>
            </footer>
          </article>
        )}

        {/* Lab Project List (Expandable Code) */}
        <section
          aria-label="Danh sách bài thực hành"
          className={`flex flex-col gap-3 ${
            featuredProject && matchesCategory(featuredProject.cat)
              ? 'lg:col-span-6'
              : 'lg:col-span-12 lg:grid lg:grid-cols-2 lg:gap-4'
          }`}
        >
          {secondaryProjects
            .filter((p) => matchesCategory(p.cat))
            .map((project) => {
              const expanded = Boolean(expandedIds[project.id]);
              return (
                <article
                  key={project.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-2"
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleExpand(project.id)}
                    className="w-full text-left flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-code text-code-sm px-2 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant">
                        {project.badge}
                      </span>
                      <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {project.duration}
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      {project.title}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                      {project.description}
                    </p>
                  </button>

                  {expanded && (
                    <div className="flex flex-col gap-2 pt-1">
                      <div className="bg-light-inverse-surface dark:bg-dark-surface-container text-light-inverse-on-surface dark:text-dark-on-surface p-3 rounded-sm flex items-center justify-between gap-2">
                        <pre className="font-code text-code-sm overflow-x-auto">
                          <code>{project.code}</code>
                        </pre>
                        <button
                          type="button"
                          onClick={() => handleCopy(project.id, project.code)}
                          className="px-2 py-1 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shrink-0"
                        >
                          <span className="font-label text-label-sm">
                            {copiedId === project.id ? 'Đã chép' : 'Chép'}
                          </span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenLesson(project.lessonId)}
                        className="self-start inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline py-1"
                      >
                        <span>Xem hướng dẫn đầy đủ</span>
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
        </section>
      </div>
    </div>
  );
}
