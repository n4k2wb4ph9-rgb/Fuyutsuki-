import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';

export function SettingsSection({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      {title && (
        <h3 className="px-1 text-xs font-medium text-gray-600 dark:text-zinc-400">
          {title}
        </h3>
      )}
      <div className="overflow-hidden rounded-2xl border border-black/10 bg-white divide-y divide-black/10 dark:border-white/10 dark:bg-[#121214] dark:divide-white/10">
        {children}
      </div>
      {footer && (
        <p className="px-1 text-xs leading-relaxed text-gray-600 dark:text-zinc-400">
          {footer}
        </p>
      )}
    </section>
  );
}

export function SettingsRow({
  label,
  description,
  children,
  stacked = false,
}: {
  label: string;
  description?: string;
  children: ReactNode;
  stacked?: boolean;
}) {
  return (
    <div
      className={`px-4 py-3.5 ${
        stacked
          ? 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
          : 'flex items-center justify-between gap-4'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">
          {label}
        </p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const { playUiFeedbackSound } = useAppState();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        playUiFeedbackSound();
        onChange(!checked);
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
        checked
          ? 'bg-gray-900 dark:bg-white'
          : 'bg-black/20 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 transform rounded-full shadow transition-transform ${
          checked
            ? 'translate-x-5 bg-white dark:bg-black'
            : 'translate-x-0 bg-white dark:bg-zinc-200'
        }`}
      />
    </button>
  );
}

export function SettingsSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const { playUiFeedbackSound } = useAppState();
  return (
    <div className="relative inline-block">
      <select
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          playUiFeedbackSound();
          const raw = e.target.value;
          const match = options.find((opt) => String(opt.value) === raw);
          if (match) onChange(match.value);
        }}
        className="min-h-[40px] appearance-none rounded-xl border border-black/15 bg-black/5 py-2 pr-8 pl-3 text-xs font-medium text-gray-900 transition-colors hover:bg-black/10 focus:border-[#0A84FF] focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800"
      >
        {options.map((opt) => (
          <option key={String(opt.value)} value={String(opt.value)}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-500 dark:text-zinc-400"
        aria-hidden="true"
      />
    </div>
  );
}

export function SettingsRangeSlider({
  id,
  label,
  valueLabel,
  description,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  id: string;
  label: string;
  valueLabel: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
}) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <div className="space-y-2.5 px-4 py-3.5">
      <div className="flex items-baseline gap-2.5">
        <label
          htmlFor={id}
          className="text-sm font-semibold text-gray-900 dark:text-white"
        >
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-gray-600 dark:text-zinc-400">
          {valueLabel}
        </span>
      </div>
      {description && (
        <p className="text-xs leading-relaxed text-gray-600 dark:text-zinc-400">
          {description}
        </p>
      )}
      <div className="flex min-h-[36px] items-center">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right, #F472B6 0%, #F472B6 ${pct}%, rgba(255,255,255,0.16) ${pct}%, rgba(255,255,255,0.16) 100%)`,
          }}
          className="anikura-range w-full max-w-md"
        />
      </div>
    </div>
  );
}
