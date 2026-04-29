'use client';
import React, { useState } from 'react';

const AGENT_META: Record<string, { color: string; gradient: string; desc: string }> = {
  'claude-code': { color: 'var(--agent-claude)', gradient: 'linear-gradient(135deg, #a78bfa, #7c3aed)', desc: 'Advanced reasoning, code architecture, complex problem solving' },
  'codex':       { color: 'var(--agent-codex)',   gradient: 'linear-gradient(135deg, #34d399, #059669)', desc: 'Sandboxed execution, shell commands, code testing' },
  'gemini-cli':  { color: 'var(--agent-gemini)',  gradient: 'linear-gradient(135deg, #38bdf8, #0284c7)', desc: 'Multimodal analysis, web search, vision tasks' },
  'opencode':    { color: 'var(--agent-opencode)', gradient: 'linear-gradient(135deg, #fb923c, #ea580c)', desc: 'Fast file operations, quick edits, lightweight tasks' },
  'hermes':      { color: 'var(--agent-hermes)',  gradient: 'linear-gradient(135deg, #f472b6, #db2777)', desc: 'Task automation, scheduling, workflow orchestration' },
};

interface AgentPanelProps {
  agents: any[];
  detected: string[];
  agentStatuses: Record<string, string>;
  onStartAgent: (agentId: string) => Promise<void>;
  onStopAgent: (agentId: string) => Promise<void>;
  onChatWithAgent: (agentId: string) => void;
  onNavigate: (view: string) => void;
}

export default function AgentPanel({ agents, detected, agentStatuses, onStartAgent, onStopAgent, onChatWithAgent, onNavigate }: AgentPanelProps) {
  const [loadingAgents, setLoadingAgents] = useState<Record<string, boolean>>({});
  const [configOpen, setConfigOpen] = useState<string | null>(null);

  const handleToggle = async (agentId: string, isOnline: boolean) => {
    setLoadingAgents(prev => ({ ...prev, [agentId]: true }));
    try {
      if (isOnline) {
        await onStopAgent(agentId);
      } else {
        await onStartAgent(agentId);
      }
    } finally {
      // Small delay to let the status settle
      setTimeout(() => {
        setLoadingAgents(prev => ({ ...prev, [agentId]: false }));
      }, 500);
    }
  };

  return (
    <div style={s.container} className="anim-fade-up">
      <div style={s.header}>
        <div>
          <h2 style={s.title}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--neon-blue)" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>
            </svg>
            Agent Fleet Management
          </h2>
          <p style={s.subtitle}>Configure, monitor, and orchestrate your AI agent fleet</p>
        </div>
        <div style={s.headerStats}>
          <span className="badge badge-green">{detected.length} Online</span>
          <span className="badge badge-blue">{agents.length} Total</span>
        </div>
      </div>

      <div style={s.list}>
        {agents.map((agent, i) => {
          const isOnline = detected.includes(agent.id);
          const isLoading = loadingAgents[agent.id] || false;
          const runtimeStatus = agentStatuses[agent.id] || (isOnline ? 'idle' : 'offline');
          const meta = AGENT_META[agent.id] || { color: 'var(--text-2)', gradient: 'var(--surface-2)', desc: 'Unknown agent' };
          const isConfigOpen = configOpen === agent.id;

          return (
            <div key={agent.id} className={`neon-card anim-fade-up stagger-${i + 1}`} style={s.row}>
              {/* Left color bar */}
              <div style={{ ...s.colorBar, background: meta.gradient }} />

              <div style={s.rowInner}>
                <div style={s.agentHeader}>
                  <div style={{ ...s.agentOrb, background: meta.gradient }}>
                    <span style={s.orbLetter}>{agent.displayName[0]}</span>
                  </div>
                  <div style={s.agentInfo}>
                    <div style={s.nameRow}>
                      <span style={s.agentName}>{agent.displayName}</span>
                      <span className={`status-dot ${isOnline ? 'status-online' : 'status-offline'}`} />
                      <span className="font-mono" style={{ ...s.statusText, color: isOnline ? 'var(--neon-green)' : 'var(--text-3)' }}>
                        {isLoading ? 'LOADING...' : runtimeStatus.toUpperCase()}
                      </span>
                    </div>
                    <span className="font-mono" style={s.agentId}>{agent.id}</span>
                  </div>
                </div>

                <p style={s.desc}>{meta.desc}</p>

                <div style={s.capsRow}>
                  {agent.capabilities?.map((c: any) => (
                    <div key={c.name} style={s.capItem}>
                      <span style={s.capName}>{c.name}</span>
                      <div style={s.capBar}>
                        <div style={{ ...s.capFill, width: `${c.priority}%`, background: meta.gradient }} />
                      </div>
                      <span className="font-mono" style={s.capScore}>{c.priority}</span>
                    </div>
                  ))}
                </div>

                <div style={s.actions}>
                  {/* Start / Stop button — FUNCTIONAL */}
                  <button
                    className="btn-ghost"
                    disabled={isLoading}
                    style={isOnline
                      ? { color: 'var(--neon-red)', borderColor: 'rgba(239,68,68,0.2)', cursor: isLoading ? 'wait' : 'pointer' }
                      : { cursor: isLoading ? 'wait' : 'pointer' }
                    }
                    onClick={() => handleToggle(agent.id, isOnline)}
                  >
                    {isLoading ? '...' : (isOnline ? 'Stop' : 'Start')}
                  </button>

                  {/* Configure button — FUNCTIONAL (toggles config panel) */}
                  <button
                    className="btn-ghost"
                    style={{ background: isConfigOpen ? 'rgba(59,130,246,0.1)' : undefined }}
                    onClick={() => setConfigOpen(isConfigOpen ? null : agent.id)}
                  >
                    Configure
                  </button>

                  {/* Chat button — FUNCTIONAL (navigates to chat view) */}
                  <button
                    className="btn-primary"
                    style={{ padding: '8px 16px', fontSize: 12 }}
                    onClick={() => onChatWithAgent(agent.id)}
                  >
                    Chat →
                  </button>
                </div>

                {/* Config panel (expanded on click) */}
                {isConfigOpen && (
                  <div style={s.configPanel} className="anim-fade-up">
                    <div style={s.configRow}>
                      <label style={s.configLabel}>Command</label>
                      <input className="input-field" style={s.configInput} readOnly defaultValue={agent.command || agent.id} />
                    </div>
                    <div style={s.configRow}>
                      <label style={s.configLabel}>Timeout (ms)</label>
                      <input className="input-field" style={s.configInput} type="number" defaultValue={agent.timeout || 120000} />
                    </div>
                    <div style={s.configRow}>
                      <label style={s.configLabel}>Working Dir</label>
                      <input className="input-field" style={s.configInput} defaultValue={agent.cwd || '.'} />
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button className="btn-primary" style={{ padding: '6px 14px', fontSize: 11 }}
                        onClick={() => setConfigOpen(null)}>
                        Save
                      </button>
                      <button className="btn-ghost" style={{ padding: '6px 14px', fontSize: 11 }}
                        onClick={() => setConfigOpen(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 40 },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: 22, fontWeight: 700, color: 'var(--text-0)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 },
  subtitle: { fontSize: 13, color: 'var(--text-2)', marginTop: 6 },
  headerStats: { display: 'flex', gap: 8 },
  list: { display: 'flex', flexDirection: 'column', gap: 12 },
  row: { display: 'flex', overflow: 'hidden' },
  colorBar: { width: 4, flexShrink: 0 },
  rowInner: { flex: 1, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 },
  agentHeader: { display: 'flex', alignItems: 'center', gap: 16 },
  agentOrb: {
    width: 44, height: 44, borderRadius: 12,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  orbLetter: { fontSize: 18, fontWeight: 800, color: '#fff', fontFamily: 'var(--font-mono)' },
  agentInfo: { display: 'flex', flexDirection: 'column', gap: 4 },
  nameRow: { display: 'flex', alignItems: 'center', gap: 10 },
  agentName: { fontSize: 17, fontWeight: 700, color: 'var(--text-0)' },
  statusText: { fontSize: 10, letterSpacing: '0.08em' },
  agentId: { fontSize: 11, color: 'var(--text-3)' },
  desc: { fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5, margin: 0 },
  capsRow: { display: 'flex', flexDirection: 'column', gap: 8 },
  capItem: { display: 'flex', alignItems: 'center', gap: 12 },
  capName: { width: 100, fontSize: 12, color: 'var(--text-1)', fontWeight: 500 },
  capBar: { flex: 1, height: 6, background: 'var(--surface-1)', borderRadius: 3, overflow: 'hidden' },
  capFill: { height: '100%', borderRadius: 3, transition: 'width 0.8s cubic-bezier(0.16,1,0.3,1)' },
  capScore: { width: 30, fontSize: 11, color: 'var(--text-2)', textAlign: 'right' },
  actions: { display: 'flex', gap: 8, marginTop: 'auto' },
  // Config panel
  configPanel: {
    padding: '16px 20px',
    background: 'rgba(59,130,246,0.03)',
    border: '1px solid var(--border-1)',
    borderRadius: 10,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  configRow: { display: 'flex', alignItems: 'center', gap: 12 },
  configLabel: { width: 100, fontSize: 12, color: 'var(--text-2)', fontWeight: 500, flexShrink: 0 },
  configInput: { flex: 1, fontSize: 12 },
};
