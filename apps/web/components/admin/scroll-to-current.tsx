'use client';

import { useEffect, useRef } from 'react';

/** On a phone a row of tabs or filters may be wider than the screen: brings the current one into view. */
export function ScrollToCurrent({ current }: { current: string | undefined }) {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = mark.current?.parentElement;
    const item = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !item || row.scrollWidth <= row.clientWidth) return;
    const by = item.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - item.offsetWidth) / 2;
    row.scrollBy({ left: by });
  }, [current]);
  return <span ref={mark} hidden />;
}
