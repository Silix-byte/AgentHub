'use client';
import React, { useState, useEffect } from 'react';

const AGENT_META: Record<string, { color: string; gradient: string; icon: string; desc: string }> = {
  'claude-code': { color: 'var(--agent-claude)', gradient: 'linear-gradient(135deg, #a78bfa, #7c3aed)', icon: 'C', desc: 'Reasoning · Coding · Architecture' },
  'codex':       { color: 'var(--agent-codex)',   gradient: 'linear-gradient(135deg, #34d399, #059669)', icon: 'X', desc: 'Execution · Shell · Sandboxed' },
  'gemini-cli':  { color: 'var(--agent-gemini)',  gradient: 'linear-gradient(135deg, #38bdf8, #0284c7)', icon: 'G', desc: 'Multimodal · Search · Analysis' },
  'opencode':    { color: 'var(--agent-opencode)', gradient: 'linear-gradient(135deg, #fb923c, #ea580c)', icon: 'O', desc: 'Coding · File Ops · Fast' },
  'hermes':      { color: 'var(--agent-hermes)',  gradient: 'linear-gradient(135deg, #f472b6, #db2777)', icon: 'H', desc: 'Automation · Scheduling' },
};

interface DashboardProps {
  agents: any[];
  detected: string[];
  onNavigate?: (view: string) => void;
  onAgentToggle?: (id: string, action: 'start' | 'stop') => void;
}

export default function Dashboard({ agents, detected, onNavigate, onAgentToggle }: DashboardProps) {
  const online = detected.length;
  const total = agents.length;
  const [time, setTime] = useState<Date | null>(null);

  useEffect(() => {
    setTime(new Date()); // Set initial value on client only
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const handleToggle = async (id: string, isOnline: boolean) => {
    const hub = (window as any).agentHub;
    if (hub) {
      if (isOnline) await hub.agents.stop(id);
      else await hub.agents.start(id);
    }
    onAgentToggle?.(id, isOnline ? 'stop' : 'start');
  };

  return (
    <div style={s.container}>
      {/* ── Hero Header ── */}
      <header style={s.hero} className="anim-fade-up">
        <div style={s.heroLeft}>
          <div style={s.heroTagline}>
            <span style={s.heroStatus} className="status-dot status-online" />
            <span className="font-mono" style={s.heroStatusText}>SYSTEM OPERATIONAL</span>
          </div>
          <h1 style={s.heroTitle}>
            <span className="text-gradient">Mission</span> Control
          </h1>
          <p style={s.heroSub}>
            {online} agents online · {total} registered · Ready for multi-agent orchestration
          </p>
        </div>
        <div style={s.heroRight}>
          <div className="font-mono" style={s.clock}>
            {time ? time.toLocaleTimeString('en-US', { hour12: false }) : '--:--:--'}
          </div>
          <div className="font-mono" style={s.date}>
            {time ? time.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '---'}
          </div>
        </div>
      </header>

      {/* ── Metrics Row ── */}
      <div style={s.metricsRow}>
        <MetricCard label="ONLINE" value={online} total={total} color="var(--neon-green)" icon="⬡" delay={0} />
        <MetricCard label="TASKS" value={0} total={0} color="var(--neon-blue)" icon="◇" delay={1} />
        <MetricCard label="UPTIME" value={99} total={100} color="var(--neon-cyan)" icon="△" suffix="%" delay={2} />
        <MetricCard label="MCP" value={9} total={0} color="var(--neon-violet)" icon="◈" delay={3} />
      </div>

      {/* ── Agent Grid ── */}
      <div style={s.sectionHeader}>
        <h2 style={s.sectionTitle}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--neon-blue)" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/></svg>
          Agent Fleet
        </h2>
        <button className="btn-ghost" onClick={() => onNavigate?.('agents')}>
          View All →
        </button>
      </div>

      <div style={s.agentGrid}>
        {agents.map((agent, i) => {
          const isOnline = detected.includes(agent.id);
          const meta = AGENT_META[agent.id] || { color: 'var(--text-2)', gradient: 'var(--surface-2)', icon: '?', desc: 'Unknown agent' };
          return (
            <div key={agent.id} className={`neon-card anim-fade-up stagger-${i + 1}`} style={s.agentCard}>
              {/* Top gradient bar */}
              <div style={{ ...s.cardTopBar, background: meta.gradient }} />

              <div style={s.cardInner}>
                <div style={s.cardHeader}>
                  <div style={{ ...s.agentOrb, background: meta.gradient, boxShadow: `0 0 20px ${meta.color}40` }}>
                    <span style={s.orbLetter}>{meta.icon}</span>
                  </div>
                  <div style={s.agentInfo}>
                    <div style={s.agentName}>{agent.displayName}</div>
                    <div style={{ ...s.agentStatus, color: isOnline ? 'var(--neon-green)' : 'var(--text-3)' }}>
                      {isOnline ? '● Online' : '○ Offline'}
                    </div>
                  </div>
                </div>

                <p className="font-mono" style={s.agentDesc}>{meta.desc}</p>

                <div style={s.capRow}>
                  {agent.capabilities?.slice(0, 3).map((cap: any) => (
                    <span key={cap.name} className="badge badge-blue" style={{ borderColor: `${meta.color}30`, color: meta.color, background: `${meta.color}12` }}>
                      {cap.name}
                    </span>
                  ))}
                </div>

                <div style={s.cardActions}>
                  <button
                    onClick={() => handleToggle(agent.id, isOnline)}
                    style={{
                      ...s.cardBtn,
                      ...(isOnline ? s.cardBtnStop : s.cardBtnStart),
                    }}>
                    {isOnline ? 'Stop' : 'Start'}
                  </button>
                  <button onClick={() => onNavigate?.('chat')} style={{ ...s.cardBtn, ...s.cardBtnChat }}>
                    Chat →
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Quick Actions ── */}
      <div style={s.sectionHeader}>
        <h2 style={s.sectionTitle}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--neon-cyan)" strokeWidth="2" strokeLinecap="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
          Quick Actions
        </h2>
      </div>
      <div style={s.quickGrid}>
        <QuickCard icon="🚀" title="Launch All" desc="Start all detected agents" color="var(--neon-green)" onClick={async () => {
          const hub = (window as any).agentHub;
          if (hub) {
            const offline = agents.filter(a => !detected.includes(a.id));
            for (const a of offline) {
              try { await hub.agents.start(a.id); } catch {}
            }
            onAgentToggle?.(agents[0]?.id, 'start');
          }
        }} />
        <QuickCard icon="💬" title="New Session" desc="Open collaborative workspace" color="var(--neon-blue)" onClick={() => onNavigate?.('chat')} />
        <QuickCard icon="📋" title="Submit Task" desc="Auto-route to best agent" color="var(--neon-violet)" onClick={() => onNavigate?.('tasks')} />
        <QuickCard icon="⚙️" title="Configure" desc="Manage MCP servers" color="var(--neon-cyan)" onClick={() => onNavigate?.('mcp')} />
      </div>
    </div>
  );
}

function MetricCard({ label, value, total, color, icon, suffix, delay }: any) {
  return (
    <div className={`glass anim-scale-in stagger-${delay + 1}`} style={metricS.card}>
      <div style={{ ...metricS.icon, color }}>{icon}</div>
      <div style={metricS.body}>
        <div className="font-mono" style={{ ...metricS.value, color }}>
          {value}{suffix || ''}{total > 0 && !suffix ? <span style={metricS.total}>/{total}</span> : null}
        </div>
        <div className="font-mono" style={metricS.label}>{label}</div>
      </div>
    </div>
  );
}

function QuickCard({ icon, title, desc, color, onClick }: any) {
  return (
    <button className="glass" style={quickS.card} onClick={onClick}>
      <span style={{ ...quickS.icon, textShadow: `0 0 16px ${color}60` }}>{icon}</span>
      <span style={quickS.title}>{title}</span>
      <span style={quickS.desc}>{desc}</span>
    </button>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24, paddingBottom: 40 },
  hero: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    padding: '8px 0 16px',
  },
  heroLeft: { display: 'flex', flexDirection: 'column', gap: 8 },
  heroTagline: { display: 'flex', alignItems: 'center', gap: 8 },
  heroStatusText: { fontSize: 11, color: 'var(--neon-green)', letterSpacing: '0.08em' },
  heroTitle: { fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1 },
  heroSub: { fontSize: 14, color: 'var(--text-2)', lineHeight: 1.5 },
  heroRight: { textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 8 },
  clock: { fontSize: 32, fontWeight: 600, color: 'var(--text-0)', letterSpacing: '0.02em' },
  date: { fontSize: 12, color: 'var(--text-2)' },
  metricsRow: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 },
  sectionHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 16, fontWeight: 700, color: 'var(--text-0)',
    display: 'flex', alignItems: 'center', gap: 10,
  },
  agentGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 },
  agentCard: { display: 'flex', flexDirection: 'column' },
  cardTopBar: { height: 3, borderRadius: '12px 12px 0 0' },
  cardInner: { padding: '18px 20px 16px', display: 'flex', flexDirection: 'column', gap: 14 },
  cardHeader: { display: 'flex', alignItems: 'center', gap: 14 },
  agentOrb: {
    width: 42, height: 42, borderRadius: 12,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  orbLetter: { fontSize: 18, fontWeight: 800, color: '#fff', fontFamily: 'var(--font-mono)' },
  agentInfo: { display: 'flex', flexDirection: 'column', gap: 2 },
  agentName: { fontSize: 15, fontWeight: 700, color: 'var(--text-0)' },
  agentStatus: { fontSize: 11, fontWeight: 500 },
  agentDesc: { fontSize: 11, color: 'var(--text-2)', letterSpacing: '0.02em' },
  capRow: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  cardActions: { display: 'flex', gap: 8, marginTop: 'auto' },
  cardBtn: {
    flex: 1, padding: '8px 0', borderRadius: 8, border: 'none',
    fontSize: 12, fontWeight: 600, cursor: 'pointer',
    fontFamily: 'var(--font-display)', transition: 'all 0.2s ease',
    letterSpacing: '0.02em',
  },
  cardBtnStart: { background: 'var(--glow-blue)', color: 'var(--neon-blue)' },
  cardBtnStop: { background: 'rgba(239,68,68,0.1)', color: 'var(--neon-red)' },
  cardBtnChat: { background: 'var(--glow-green)', color: 'var(--neon-green)' },
  quickGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 },
};

const metricS: Record<string, React.CSSProperties> = {
  card: {
    padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14,
    cursor: 'default',
  },
  icon: { fontSize: 22, opacity: 0.7 },
  body: { display: 'flex', flexDirection: 'column', gap: 2 },
  value: { fontSize: 24, fontWeight: 700 },
  total: { fontSize: 14, color: 'var(--text-3)', fontWeight: 400 },
  label: { fontSize: 10, color: 'var(--text-3)', letterSpacing: '0.1em' },
};

const quickS: Record<string, React.CSSProperties> = {
  card: {
    padding: '20px', display: 'flex', flexDirection: 'column', gap: 8,
    cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-display)', color: 'inherit',
  },
  icon: { fontSize: 28 },
  title: { fontSize: 14, fontWeight: 600, color: 'var(--text-0)' },
  desc: { fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 },
};
