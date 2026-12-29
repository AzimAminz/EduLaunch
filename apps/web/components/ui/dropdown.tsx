'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/icon';
import { InfoTip } from '@/components/ui/info-tip';

export interface DropdownOption {
  value: string;
  label: string;
  /** Other words that find this option when typing (English name, short forms such as "Add Maths"). */
  keywords?: string[];
  /** A short line under the label in the list (an example of what the option means). */
  detail?: string;
}

interface DropdownProps {
  label: string;
  /** A short note behind an "i" beside the label. */
  info?: string;
  /** Must be filled in: a red "*" after the label. */
  mark?: boolean;
  /** Hide the label visually (it is still read by screen readers), e.g. inside a table row. */
  hideLabel?: boolean;
  labelClassName?: string;
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder: string;
  noMatchesLabel: string;
  /** false = pick from the list only (no typing), for short lists such as grades. */
  searchable?: boolean;
  /** When set, typing something not in the list offers to add it: `createLabel("Tasawwuf")` → "Add “Tasawwuf”". */
  createLabel?: (text: string) => string;
  onCreate?: (text: string) => void;
  /** Keeps the field empty after a choice: for "Add subject", which adds and starts again. */
  resetAfterChoice?: boolean;
  size?: 'md' | 'sm';
  invalid?: boolean;
  /** Yellow field, used for target grades. */
  highlight?: boolean;
  className?: string;
}

const CREATE = '\u0000create';

/**
 * The EduLaunch dropdown (ARIA combobox pattern), one look for every list in the system.
 * Searchable: click to open, type to narrow. Both modes: arrows and Enter to choose, Escape to cancel.
 */
export function Dropdown({
  label,
  info,
  mark,
  hideLabel,
  labelClassName = 'text-sm font-semibold',
  value,
  onChange,
  options,
  placeholder,
  noMatchesLabel,
  searchable = true,
  createLabel,
  onCreate,
  resetAfterChoice,
  size = 'md',
  invalid,
  highlight,
  className = '',
}: DropdownProps) {
  const id = useId();
  const listId = `${id}-list`;
  const fieldRef = useRef<HTMLInputElement & HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Where the open list sits: on top of the page (so no card, table or modal clips it), below the field when there
  // is room and above it when there is more room there, never taller than the space it has.
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? '';
  // An empty value ("All …") leaves the search field empty so its placeholder shows.
  const textOf = (v: string) => (v ? labelOf(v) : '');

  const [text, setText] = useState(textOf(value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [typed, setTyped] = useState(false);
  // Shown text follows the value when it changes from outside (unless the user is typing).
  const [shownFor, setShownFor] = useState(value);
  if (shownFor !== value && !typed) {
    setShownFor(value);
    setText(textOf(value));
  }

  const visible = useMemo(() => {
    const query = text.trim().toLocaleLowerCase();
    const list: DropdownOption[] =
      !searchable || !typed || !query
        ? options
        : options.filter((o) => [o.label, ...(o.keywords ?? [])].some((word) => word.toLocaleLowerCase().includes(query)));
    // No "add …" when the text already names an option (by its label or another name).
    const exact = options.some((o) => [o.label, ...(o.keywords ?? [])].some((word) => word.toLocaleLowerCase() === query));
    if (createLabel && onCreate && typed && query && !exact) return [...list, { value: CREATE, label: createLabel(text.trim()) }];
    return list;
  }, [createLabel, onCreate, options, searchable, text, typed]);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const box = boxRef.current?.getBoundingClientRect();
      if (!box) return;
      const gap = 6;
      const margin = 12;
      const below = window.innerHeight - box.bottom - gap - margin;
      const above = box.top - gap - margin;
      const up = below < 220 && above > below;
      setPlace({
        position: 'fixed',
        left: Math.max(margin, Math.min(box.left, window.innerWidth - margin - box.width)),
        minWidth: box.width,
        maxWidth: window.innerWidth - margin * 2,
        maxHeight: Math.max(120, Math.min(288, up ? above : below)),
        ...(up ? { bottom: window.innerHeight - box.top + gap } : { top: box.bottom + gap }),
      });
    };
    measure();
    // The page (or a box around the field) moved: follow it. Scrolling the list itself changes nothing.
    const onScroll = (e: Event) => {
      if (!document.getElementById(listId)?.contains(e.target as Node)) measure();
    };
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, listId]);

  // On opening and on arrow keys the highlighted option is brought into view by scrolling the list alone: never
  // scrollIntoView, which also scrolls the page (and did, before the list had its place, dropping the page down).
  const follow = useRef(false);
  useEffect(() => {
    if (!open || !place || !follow.current) return;
    follow.current = false;
    const list = document.getElementById(listId);
    const option = document.getElementById(`${id}-opt-${active}`);
    if (!list || !option) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [active, id, listId, open, place]);

  function openList() {
    if (open) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    follow.current = true;
    setOpen(true);
  }

  function choose(option: DropdownOption) {
    if (option.value === CREATE) onCreate?.(text.trim());
    else onChange(option.value);
    setText(resetAfterChoice || option.value === CREATE ? '' : textOf(option.value));
    setOpen(false);
    setTyped(false);
  }

  function cancel() {
    setText(resetAfterChoice ? '' : textOf(value));
    setOpen(false);
    setTyped(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      follow.current = true;
      setActive((i) => (visible.length ? (i + step + visible.length) % visible.length : 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      const option = visible[active];
      if (option) choose(option);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      cancel();
    } else if (!searchable && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openList();
    }
  }

  function onBlur(e: FocusEvent<HTMLElement>) {
    if (!e.relatedTarget?.closest(`#${CSS.escape(listId)}`)) cancel();
  }

  const fieldA11y = {
    id: `${id}-field`,
    role: 'combobox' as const,
    'aria-expanded': open,
    'aria-controls': listId,
    'aria-labelledby': `${id}-label`,
    'aria-invalid': invalid || undefined,
    'aria-required': mark || undefined,
    'aria-activedescendant': open && visible[active] ? `${id}-opt-${active}` : undefined,
    onKeyDown,
    onBlur,
  };

  const small = size === 'sm';
  const border = invalid ? 'border-red' : highlight ? 'border-yellow' : 'border-[#8792a6]';

  return (
    <div className={`relative flex min-w-0 flex-col gap-2 ${className}`}>
      {info && !hideLabel ? (
        <div className="flex items-center gap-1.5">
          <label id={`${id}-label`} htmlFor={`${id}-field`} className={labelClassName}>
            {label}
            {mark && <span aria-hidden className="ml-0.5 text-red">*</span>}
          </label>
          <InfoTip text={info} />
        </div>
      ) : (
        <label id={`${id}-label`} htmlFor={`${id}-field`} className={hideLabel ? 'sr-only' : labelClassName}>
          {label}
          {mark && <span aria-hidden className="ml-0.5 text-red">*</span>}
        </label>
      )}
      <div
        ref={boxRef}
        data-box
        className={`flex cursor-pointer items-center rounded-xl border-[1.5px] ${border} ${highlight ? 'bg-yellow' : 'bg-white'} focus-within:ring-2 focus-within:ring-yellow ${
          small ? 'gap-1.5 rounded-[9px] px-3 py-2' : 'gap-2.5 px-4 py-[15px]'
        }`}
        onMouseDown={(e) => {
          if (e.target !== fieldRef.current) e.preventDefault();
          fieldRef.current?.focus();
          if (open && !searchable) cancel();
          else openList();
        }}
      >
        {searchable && <Icon src="/icons/search.svg" size={small ? 16 : 18} className="shrink-0" />}
        {searchable ? (
          <input
            ref={fieldRef}
            {...fieldA11y}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder={placeholder}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTyped(true);
              setOpen(true);
              setActive(0);
            }}
            className={`min-w-0 flex-1 bg-transparent text-navy outline-none placeholder:text-muted ${small ? 'text-sm' : 'text-base'}`}
          />
        ) : (
          <div ref={fieldRef} {...fieldA11y} tabIndex={0} className={`min-w-0 flex-1 truncate font-semibold text-navy outline-none ${small ? 'text-sm' : 'text-base font-medium'}`}>
            {labelOf(value) || <span className="font-normal text-muted">{placeholder}</span>}
          </div>
        )}
        <Icon src="/icons/chevron-down.svg" size={small ? 16 : 20} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </div>

      {open &&
        createPortal(
          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            // Fixed from the first frame, so the list never sits at the foot of the page while it is placed.
            style={place ?? { position: 'fixed', top: 0, left: 0, visibility: 'hidden' }}
            className="z-[60] overflow-y-auto overscroll-contain rounded-xl border border-line bg-white py-1 shadow-lg"
          >
          {visible.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">{noMatchesLabel}</li>
          ) : (
            visible.map((option, i) => (
              <li
                key={option.value || 'empty'}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={option.value === value}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer text-navy ${option.detail ? 'whitespace-normal' : 'whitespace-nowrap'} ${small ? 'px-3 py-2 text-sm' : 'px-4 py-2.5 text-[15px]'} ${i === active ? 'bg-blue' : ''} ${
                  option.value === value ? 'font-semibold' : ''
                } ${option.value === CREATE ? 'border-t border-line font-semibold text-[#2f5bd3]' : ''}`}
              >
                {option.label}
                {option.detail && <span className="block text-[12px] font-normal text-muted">{option.detail}</span>}
              </li>
            ))
          )}
          </ul>,
          document.body,
        )}
    </div>
  );
}
