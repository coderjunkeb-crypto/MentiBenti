// src/app/mini-app/page.tsx
//
// Mini App entry point.
//
// Renders inside a Telegram WebView. The page must:
//   - call `tg.ready()` in useEffect (not during render)
//   - apply Telegram.WebApp.themeParams + force the brand palette
//   - call `tg.expand()` so the viewport takes the full screen
//   - wire MainButton / BackButton / HapticFeedback
//   - auth itself by POSTing initData to /api/webapp/auth (sets cookie)
//   - fetch /api/catalog and render the list
//
// Color dots for deadline urgency are SVG rects (per the AI manifesto:
// no emoji as UI icons). The accent #FF6B35 is used at most 3 times on
// the visible screen — see the deadline / days-left / rec-dot uses below.

'use client';

import { useEffect, useMemo, useState } from 'react';
import { applyTheme, BRAND_PALETTE } from '@/lib/telegram/mini-app/theme-params';

interface CatalogOpportunity {
  id: string;
  slug: string;
  title: string;
  category: string;
  direction: string;
  format: string;
  deadline: string;
  deadline_iso: string;
  days_left: number;
  grade_min: number;
  grade_max: number;
  description: string;
  apply_url: string;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: Record<string, unknown>;
  ready: () => void;
  expand: () => void;
  close: () => void;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string>;
  MainButton: {
    text: string;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
    setText: (text: string) => void;
  };
  BackButton: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
  };
  HapticFeedback: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp: TelegramWebApp };
  }
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; items: CatalogOpportunity[]; authed: boolean }
  | { kind: 'error'; message: string };

const HUB_URL = 'https://mentoria-hub.vercel.app/catalog';

function deadlineTone(daysLeft: number): 'urgent' | 'soon' | 'open' {
  if (daysLeft <= 7) return 'urgent';
  if (daysLeft <= 30) return 'soon';
  return 'open';
}

function GlyphCell({ on }: { on: boolean }) {
  // 3x3 pixel LED square; on = accent, off = glyph-off. Pure SVG rects.
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 3 3"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="3" height="3" fill={on ? BRAND_PALETTE.accent : BRAND_PALETTE['glyph-off']} />
    </svg>
  );
}

function DeadlineDot({ tone }: { tone: 'urgent' | 'soon' | 'open' }) {
  // Color dot for urgency — semantic use of color, not decorative.
  const fill =
    tone === 'urgent'
      ? BRAND_PALETTE.accent
      : tone === 'soon'
        ? BRAND_PALETTE['glyph-mid']
        : BRAND_PALETTE['fg-dim'];
  return (
    <svg
      width="8"
      height="8"
      viewBox="0 0 2 2"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 6 }}
    >
      <rect x="0" y="0" width="2" height="2" fill={fill} />
    </svg>
  );
}

export default function MiniAppPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const tg = window.Telegram?.WebApp;
    if (!tg) {
      // Outside Telegram: render catalog in degraded mode (no SDK).
      void loadAndRender(false);
      return;
    }

    try {
      tg.ready();
      tg.expand();
    } catch {
      // ignore — older clients may not support expand
    }

    applyTheme(tg.themeParams);
    document.documentElement.classList.add('in-telegram');

    void loadAndRender(true, tg);

    const openHub = () => {
      try {
        tg.HapticFeedback.impactOccurred('light');
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined') window.open(HUB_URL, '_blank', 'noopener,noreferrer');
    };

    tg.MainButton.setText('Open in Hub');
    tg.MainButton.show();
    tg.MainButton.onClick(openHub);

    tg.BackButton.show();
    tg.BackButton.onClick(() => {
      try {
        tg.close();
      } catch {
        // ignore
      }
    });

    return () => {
      tg.MainButton.offClick(openHub);
      tg.BackButton.hide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadAndRender(authed: boolean, tg?: TelegramWebApp): Promise<void> {
    try {
      if (authed && tg && tg.initData) {
        await fetch('/api/webapp/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ initData: tg.initData }),
        }).catch(() => {
          // Non-fatal: catalog may still load if cookie was set previously.
        });
      }

      const res = await fetch('/api/catalog', {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) {
        setState({ kind: 'error', message: `catalog responded ${res.status}` });
        return;
      }
      const body = (await res.json()) as {
        ok: boolean;
        opportunities?: CatalogOpportunity[];
      };
      if (!body.ok || !body.opportunities) {
        setState({ kind: 'error', message: 'catalog payload malformed' });
        return;
      }
      setState({ kind: 'ready', items: body.opportunities, authed });
    } catch (err) {
      setState({ kind: 'error', message: (err as Error).message });
    }
  }

  const summary = useMemo(() => {
    if (state.kind !== 'ready') return null;
    const total = state.items.length;
    const within30 = state.items.filter((o: CatalogOpportunity) => o.days_left <= 30).length;
    return { total, within30 };
  }, [state]);

  if (state.kind === 'loading') {
    return (
      <main className="mini-app" aria-busy="true">
        <div className="mini-app-loading">
          <GlyphCell on={false} />
          <span style={{ marginLeft: 12 }}>LOADING CATALOG</span>
        </div>
      </main>
    );
  }

  if (state.kind === 'error') {
    return (
      <main className="mini-app">
        <h1 className="mini-app-title">Catalog unavailable</h1>
        <p className="mini-app-sub">ERROR · {state.message}</p>
        <p className="mini-app-meta">Close and reopen this Mini App.</p>
      </main>
    );
  }

  return (
    <main className="mini-app">
      <header className="mini-app-header">
        <div className="mini-app-eyebrow">
          <GlyphCell on />
          <span>OPPORTUNITIES · GRADE 8–11 · KZ + CIS</span>
        </div>
        <h1 className="mini-app-title">Catalog</h1>
        <p className="mini-app-sub">
          {summary?.total ?? 0} programs · {summary?.within30 ?? 0} closing within 30 days
        </p>
      </header>

      <ul className="mini-app-list">
        {state.items.map((opp: CatalogOpportunity) => {
          const tone = deadlineTone(opp.days_left);
          return (
            <li key={opp.id} className="mini-app-item">
              <div className="mini-app-item-row">
                <DeadlineDot tone={tone} />
                <span className="mini-app-item-eyebrow">
                  {opp.category} · {opp.direction}
                </span>
              </div>
              <div className="mini-app-item-title">{opp.title}</div>
              <div className="mini-app-item-meta">
                grades {opp.grade_min}–{opp.grade_max} · {opp.format}
              </div>
              <div className="mini-app-item-deadline">
                {opp.days_left <= 0
                  ? 'CLOSED'
                  : opp.days_left === 1
                    ? '1 day left'
                    : `${opp.days_left} days left`}
              </div>
              <p className="mini-app-item-desc">{opp.description}</p>
              <a
                className="mini-app-item-link"
                href={opp.apply_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Apply · {opp.apply_url.replace(/^https?:\/\//, '')}
              </a>
            </li>
          );
        })}
      </ul>

      <footer className="mini-app-footer">
        <GlyphCell on={false} />
        <GlyphCell on />
        <GlyphCell on={false} />
        <span className="mini-app-footer-text">END OF CATALOG</span>
      </footer>
    </main>
  );
}
