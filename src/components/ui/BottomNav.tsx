'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { softTick } from './softTick';

function HomeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z"/>
      <path d="M9 21V12h6v9"/>
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
      <circle cx="8" cy="15" r="1" fill="currentColor" stroke="none"/>
      <circle cx="12" cy="15" r="1" fill="currentColor" stroke="none"/>
      <circle cx="16" cy="15" r="1" fill="currentColor" stroke="none"/>
    </svg>
  );
}

function InsightsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  );
}

const TABS = [
  { href: '/home',     label: 'Today',    Icon: HomeIcon },
  { href: '/calendar', label: 'Calendar', Icon: CalendarIcon },
  { href: '/insights', label: 'Insights', Icon: InsightsIcon },
  { href: '/settings', label: 'Settings', Icon: SettingsIcon },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  // The guide is a full screen with its own way back out, so the tabs step
  // aside for it. Every other route in the shell keeps them.
  if (pathname.startsWith('/guide')) return null;

  const activeIndex = TABS.findIndex(
    ({ href }) => pathname === href || pathname.startsWith(href + '/'),
  );

  // A floating capsule, clear of every screen edge, with the page scrolling on
  // underneath. It is absolute inside the shell rather than position:fixed, so it
  // cannot drift on iOS. The outer box only centres it and lets taps through.
  return (
    <nav
      aria-label="Primary"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-5"
      style={{ paddingBottom: 'max(20px, calc(env(safe-area-inset-bottom) + 3px))' }}
    >
      <div
        className="pointer-events-auto mx-auto h-[60px] max-w-md rounded-full px-2 py-1"
        onClick={softTick}
        style={{
          // Translucent paper with a blur, so the page passes softly beneath it.
          background: 'color-mix(in srgb, var(--color-surface-solid) 88%, transparent)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          boxShadow:
            '0 0 0 1px color-mix(in srgb, var(--color-foreground) 12%, transparent), 0 12px 32px -8px rgba(0, 0, 0, 0.30), 0 2px 8px rgba(0, 0, 0, 0.08)',
        }}
      >
        <div className="relative flex h-full">
          {/* One highlight, sliding between tabs. They are all the same width, so
              it is one tab wide plus 4px either side, the proportions Audible
              uses, and moves a tab at a time. */}
          {activeIndex >= 0 && (
            <span
              aria-hidden
              className="absolute inset-y-0 -left-1 rounded-full transition duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
              style={{
                width: `calc(${100 / TABS.length}% + 8px)`,
                transform: `translateX(calc(${activeIndex} * (100% - 8px)))`,
                background: 'var(--color-accent-soft)',
                boxShadow: 'inset 0 1px 3px rgba(0, 0, 0, 0.12)',
              }}
            />
          )}
          {TABS.map(({ href, label, Icon }, i) => {
            const active = i === activeIndex;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full tab-soft ${
                  active ? '' : 'active:bg-[var(--color-surface)]'
                }`}
                style={{ color: active ? 'var(--color-accent)' : 'var(--color-foreground-muted)' }}
              >
                <Icon />
                <span className="text-[10px] font-bold tracking-wide">{label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
