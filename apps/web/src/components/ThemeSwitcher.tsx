import { THEME_OPTIONS, useThemeStore } from '../stores/themeStore';

export function ThemeSwitcher() {
  const { theme, setTheme } = useThemeStore();

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Escolha o tema">
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(opt.id)}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-transform active:scale-95"
            style={{
              backgroundColor: active ? 'var(--primary-soft)' : 'var(--surface)',
              borderColor: active ? 'var(--primary)' : 'var(--border)',
              color: active ? 'var(--primary-soft-text)' : 'var(--text)',
            }}
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: opt.swatch }}
            />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
