import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';

export function SettingsSection({
  title,
  description,
  footer,
  children,
  className = '',
}: {
  title?: string;
  description?: string;
  footer?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`space-y-2 ${className}`}>
      {(title || description) && (
        <div className="px-0.5">
          {title && (
            <h3 className="text-sm font-medium text-gray-400">
              {title}
            </h3>
          )}
          {description && (
            <p className="mt-1 text-xs leading-relaxed text-gray-500">
              {description}
            </p>
          )}
        </div>
      )}
      <div className="divide-y divide-white/[0.08] overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
        {children}
      </div>
      {footer && (
        <p className="px-0.5 text-xs leading-relaxed text-gray-500">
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
  id,
}: {
  label: string;
  description?: string;
  children: ReactNode;
  stacked?: boolean;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`p-4 ${
        stacked
          ? 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
          : 'flex items-center justify-between gap-4'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">
          {label}
        </p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-gray-400">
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
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const { playUiFeedbackSound } = useAppState();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        playUiFeedbackSound();
        onChange(!checked);
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 disabled:opacity-40 ${
        checked ? 'bg-white' : 'bg-white/15'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 transform rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-5 bg-black' : 'translate-x-0 bg-gray-400'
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
        className="min-h-[38px] appearance-none rounded-lg border border-white/12 bg-[#111111] py-2 pr-8 pl-3 text-sm font-medium text-white transition-colors hover:border-white/25 focus:border-white/35 focus:outline-none"
      >
        {options.map((opt) => (
          <option
            key={String(opt.value)}
            value={String(opt.value)}
            className="bg-[#0A0A0A] text-white"
          >
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400"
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
    <div className="space-y-2.5 p-4">
      <div className="flex items-baseline justify-between gap-2.5">
        <label htmlFor={id} className="text-sm font-semibold text-white">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-gray-400">
          {valueLabel}
        </span>
      </div>
      {description && (
        <p className="text-xs leading-relaxed text-gray-400">
          {description}
        </p>
      )}
      <div className="flex min-h-[34px] items-center">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right, #FFFFFF 0%, #FFFFFF ${pct}%, rgba(255,255,255,0.18) ${pct}%, rgba(255,255,255,0.18) 100%)`,
          }}
          className="anikura-range w-full"
        />
      </div>
    </div>
  );
}

export function SettingsActionButton({
  children,
  onClick,
  variant = 'default',
  disabled = false,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'destructive';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors active:scale-[0.98] disabled:opacity-40 ${
        variant === 'destructive'
          ? 'border-red-500/20 bg-red-500/10 text-red-400 hover:bg-red-500/20'
          : 'border-white/12 bg-[#111111] text-white hover:border-white/25 hover:bg-white/10'
      }`}
    >
      {children}
    </button>
  );
}
