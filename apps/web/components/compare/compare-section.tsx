'use client';

import { useId, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { format, type Dictionary } from '@/lib/i18n/locale';

export interface CompareOption {
  id: string;
  name: string;
  institution: string;
}

interface CompareSectionProps {
  action: string;
  options: CompareOption[];
  selectedIds: string[];
  maxCompared: number;
  defaultOpen?: boolean;
  t: Dictionary['compare'];
  children: ReactNode;
}

/**
 * Header row ("Compare programmes" + toggle button), collapsible two-column selection panel above the table,
 * and the server-rendered comparison table underneath.
 */
export function CompareSection({ action, options, selectedIds, maxCompared, defaultOpen = false, t, children }: CompareSectionProps) {
  const panelId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [draft, setDraft] = useState<string[]>(selectedIds);
  const atLimit = draft.length >= maxCompared;

  const toggle = (id: string) => {
    setDraft((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= maxCompared) return prev;
      return [...prev, id];
    });
  };

  const cancel = () => {
    setDraft(selectedIds);
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] font-bold leading-tight lg:text-[36px]">{t.title}</h1>
          <p className="text-[15px] text-muted">{format(t.comparing, { count: selectedIds.length, total: options.length })}</p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-bg"
        >
          <Icon src="/icons/chevron-down.svg" size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          {open ? t.hide : t.change}
        </button>
      </header>

      {open && (
        <form id={panelId} action={action} className="flex flex-col gap-4 rounded-[18px] border border-line bg-white p-4 sm:p-5">
          <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="text-[16px] font-bold text-navy">{t.pick}</legend>
            <p className="text-[13px] text-muted">{format(t.pickHint, { max: maxCompared })}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {options.map((item) => {
                const checked = draft.includes(item.id);
                const disabled = !checked && atLimit;
                return (
                  <label
                    key={item.id}
                    className={`flex items-center gap-3 rounded-[10px] border px-3.5 py-2.5 transition-colors ${
                      checked
                        ? 'cursor-pointer border-[#c4d5f3] bg-blue'
                        : disabled
                          ? 'cursor-not-allowed border-line bg-white opacity-60'
                          : 'cursor-pointer border-line bg-white hover:bg-bg'
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="p"
                      value={item.id}
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggle(item.id)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden
                      className={`flex size-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-yellow ${
                        checked ? 'border-navy bg-navy' : 'border-[#9aa3b2] bg-white'
                      }`}
                    >
                      {checked && <Icon src="/icons/check-white.svg" size={14} />}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold leading-snug text-navy">{item.name}</span>
                      <span className="truncate text-[12px] text-muted">{item.institution}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <p className="text-[13px] tabular-nums text-muted">{format(t.selectedCount, { count: draft.length, max: maxCompared })}</p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={cancel}
                className="inline-flex h-10 items-center rounded-[10px] border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-bg"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={draft.length < 2}
                className="inline-flex h-10 items-center rounded-[10px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t.update}
              </button>
            </div>
          </div>
        </form>
      )}

      {children}
    </div>
  );
}
