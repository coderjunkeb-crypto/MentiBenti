import { createClient } from '@supabase/supabase-js';
import { loadEnv } from '@/lib/telegram/config';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /admin/bot
 *
 * Service-role-only observability dashboard. Rendered server-side on every
 * request. Shows:
 *   - 3 KPI tiles: active users (24h), reminders sent (24h), open errors
 *   - Recent events table (last 50, chat_id always hashed)
 *   - Open errors list with stack-trace excerpts
 *
 * Why server-side render? No client-side JS = zero hydration cost, instant
 * first paint. The dashboard is for the operator; interactivity is the
 * /stats command in Telegram, not this page.
 */
export default async function BotAdminPage() {
  let activeUsers = 0;
  let remindersToday = 0;
  let openErrors = 0;
  let recentEvents: Array<Record<string, unknown>> = [];
  let recentErrors: Array<Record<string, unknown>> = [];
  let loadError: string | null = null;

  try {
    const env = loadEnv();
    const supabase = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } },
    );

    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();

    const [usersRes, remindersRes, errorsRes, eventsRes] = await Promise.all([
      supabase
        .from('telegram_users')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true)
        .gte('last_seen_at', dayAgo),
      supabase
        .from('bot_reminders')
        .select('id', { count: 'exact', head: true })
        .gte('sent_at', dayAgo),
      supabase
        .from('bot_errors')
        .select('*', { count: 'exact' })
        .is('resolved_at', null)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('bot_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    activeUsers = usersRes.count ?? 0;
    remindersToday = remindersRes.count ?? 0;
    openErrors = errorsRes.count ?? 0;
    recentEvents = eventsRes.data ?? [];
    recentErrors = errorsRes.data ?? [];
  } catch (err) {
    loadError = err instanceof Error ? err.message : String(err);
  }

  return (
    <div
      style={{
        background: '#0A0A0B',
        color: '#EAEAEA',
        minHeight: '100vh',
        padding: '32px',
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
      }}
    >
      <header style={{ marginBottom: '32px' }}>
        <h1
          style={{
            fontSize: '28px',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            margin: 0,
          }}
        >
          Bot Admin
        </h1>
        <p style={{ color: '#4A4A4E', fontSize: '13px', margin: '4px 0 0' }}>
          Service-role only. No public access.
        </p>
      </header>

      {loadError ? (
        <div
          style={{
            border: '1px solid #FF6B35',
            padding: '16px',
            color: '#FF6B35',
            fontFamily: 'monospace',
            fontSize: '13px',
          }}
        >
          Load error: {loadError}
        </div>
      ) : null}

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '16px',
          marginBottom: '48px',
        }}
      >
        <Kpi label="Active users (24h)" value={activeUsers} />
        <Kpi label="Reminders sent (24h)" value={remindersToday} />
        <Kpi label="Open errors" value={openErrors} />
      </section>

      <section style={{ marginBottom: '48px' }}>
        <h2
          style={{
            fontSize: '13px',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            color: '#8A8A8E',
            marginBottom: '12px',
          }}
        >
          Recent events (last 50)
        </h2>
        <div
          style={{
            border: '1px solid #1A1A1D',
            overflow: 'auto',
            maxHeight: '480px',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2A2A2E', color: '#8A8A8E' }}>
                <Th>Time</Th>
                <Th>Chat hash</Th>
                <Th>Command</Th>
                <Th>Intent</Th>
                <Th>ms</Th>
                <Th>Err</Th>
              </tr>
            </thead>
            <tbody>
              {recentEvents.length === 0 ? (
                <tr>
                  <Td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#4A4A4E' }}>
                    No events yet.
                  </Td>
                </tr>
              ) : (
                recentEvents.map((e) => (
                  <tr key={String(e.id)} style={{ borderTop: '1px solid #1A1A1D' }}>
                    <Td>{formatTime(String(e.created_at ?? ''))}</Td>
                    <Td style={{ fontFamily: 'monospace' }}>{String(e.chat_id_hash ?? '')}</Td>
                    <Td>{String(e.command ?? '')}</Td>
                    <Td>{String(e.intent ?? '')}</Td>
                    <Td>{String(e.response_time_ms ?? '')}</Td>
                    <Td style={{ color: '#FF6B35' }}>{String(e.error_code ?? '')}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2
          style={{
            fontSize: '13px',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            color: '#8A8A8E',
            marginBottom: '12px',
          }}
        >
          Open errors (last 20)
        </h2>
        {recentErrors.length === 0 ? (
          <div
            style={{
              border: '1px solid #1A1A1D',
              padding: '24px',
              color: '#4A4A4E',
              fontFamily: 'monospace',
              fontSize: '13px',
            }}
          >
            No errors. Green.
          </div>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {recentErrors.map((err) => (
              <li
                key={String(err.id)}
                style={{
                  border: '1px solid #1A1A1D',
                  padding: '16px',
                  marginBottom: '8px',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                }}
              >
                <div style={{ color: '#FF6B35', marginBottom: '8px' }}>
                  {String(err.error_message ?? '')}
                </div>
                <pre
                  style={{
                    color: '#8A8A8E',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: 0,
                    fontSize: '11px',
                    lineHeight: 1.5,
                  }}
                >
                  {String(err.stack_trace ?? '').slice(0, 600)}
                </pre>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div
      style={{
        border: '1px solid #1A1A1D',
        padding: '24px',
        background: '#161618',
      }}
    >
      <div
        style={{
          fontSize: '11px',
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          color: '#8A8A8E',
          marginBottom: '8px',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: '36px',
          fontWeight: 600,
          color: '#EAEAEA',
          letterSpacing: '-0.02em',
        }}
      >
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      style={{
        textAlign: 'left',
        padding: '12px 16px',
        fontSize: '11px',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        fontWeight: 500,
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  style,
  colSpan,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  colSpan?: number;
}) {
  return (
    <td colSpan={colSpan} style={{ padding: '12px 16px', ...style }}>
      {children}
    </td>
  );
}

function formatTime(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toISOString().slice(11, 19);
  } catch {
    return iso;
  }
}
