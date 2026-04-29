'use client';
/**
 * MCPPanel — v2: MCP Server Discovery & Management
 */
import React, { useState, useEffect } from 'react';

interface MCPServer {
  key: string; name: string; source: string;
  command: string; enabled: boolean;
}

interface MCPSummary {
  total: number; enabled: number; sources: string[];
  servers: MCPServer[];
}

const SOURCE_META: Record<string, { color: string; gradient: string }> = {
  'claude-code':    { color: 'var(--agent-claude)',  gradient: 'linear-gradient(135deg, #a78bfa, #7c3aed)' },
  'gemini-cli':     { color: 'var(--agent-gemini)',  gradient: 'linear-gradient(135deg, #38bdf8, #0284c7)' },
  'vscode':         { color: 'var(--neon-blue)',     gradient: 'linear-gradient(135deg, #3b82f6, #2563eb)' },
  'agenthub-config':{ color: 'var(--neon-green)',    gradient: 'linear-gradient(135deg, #10b981, #059669)' },
  'database':       { color: 'var(--agent-opencode)', gradient: 'linear-gradient(135deg, #fb923c, #ea580c)' },
};

export default function MCPPanel() {
  const [summary, setSummary] = useState<MCPSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCommand, setNewCommand] = useState('');
  const [newArgs, setNewArgs] = useState('');

  useEffect(() => { loadMCP(); }, []);

  const loadMCP = async () => {
    setLoading(true);
    const hub = (window as any).agentHub;
    if (hub?.mcp) {
      const data = await hub.mcp.discover();
      setSummary(data);
    } else {
      setSummary({
        total: 3, enabled: 2, sources: ['claude-code', 'gemini-cli'],
        servers: [
          { key: 'claude:filesystem', name: 'filesystem', source: 'claude-code', command: 'npx', enabled: true },
          { key: 'claude:memory', name: 'memory', source: 'claude-code', command: 'npx', enabled: true },
          { key: 'gemini:web-search', name: 'web-search', source: 'gemini-cli', command: 'node', enabled: false },
        ],
      });
    }
    setLoading(false);
  };

  const handleAdd = async () => {
    if (!newName || !newCommand) return;
    const hub = (window as any).agentHub;
    if (hub?.mcp) {
      await hub.mcp.add(newName, {
        command: newCommand,
        args: newArgs ? newArgs.split(' ') : [],
      });
    }
    setShowAdd(false); setNewName(''); setNewCommand(''); setNewArgs('');
    loadMCP();
  };

  const handleToggle = async (key: string, enabled: boolean) => {
    const hub = (window as any).agentHub;
    if (hub?.mcp) {
      await hub.mcp.toggle(key, enabled);
      loadMCP();
    } else {
      // Mock mode: update state locally
      setSummary(prev => {
        if (!prev) return prev;
        const servers = prev.servers.map(s =>
          s.key === key ? { ...s, enabled } : s
        );
        return { ...prev, servers, enabled: servers.filter(s => s.enabled).length };
      });
    }
  };

  if (loading) return (
    <div style={s.loadingState}>
      <div style={s.loadingPulse} className="anim-pulse" />
      <span className="font-mono" style={s.loadingText}>Discovering MCP servers...</span>
    </div>
  );

  return (
    <div style={s.container} className="anim-fade-up">
      <div style={s.header}>
        <div>
          <h2 style={s.title}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--neon-cyan)" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
            MCP Server Management
          </h2>
          <p style={s.subtitle}>Unified configuration hub for all Model Context Protocol servers</p>
        </div>
        <button className={showAdd ? 'btn-ghost' : 'btn-primary'} onClick={() => setShowAdd(!showAdd)} style={{ fontSize: 12 }}>
          {showAdd ? 'Cancel' : '+ Add Server'}
        </button>
      </div>

      {/* Stats */}
      <div style={s.statsRow}>
        <div className="glass anim-scale-in stagger-1" style={s.statCard}>
          <div className="font-mono" style={{ ...s.statValue, color: 'var(--neon-blue)' }}>{summary?.total || 0}</div>
          <div className="font-mono" style={s.statLabel}>TOTAL</div>
        </div>
        <div className="glass anim-scale-in stagger-2" style={s.statCard}>
          <div className="font-mono" style={{ ...s.statValue, color: 'var(--neon-green)' }}>{summary?.enabled || 0}</div>
          <div className="font-mono" style={s.statLabel}>ENABLED</div>
        </div>
        <div className="glass anim-scale-in stagger-3" style={s.statCard}>
          <div className="font-mono" style={{ ...s.statValue, color: 'var(--neon-cyan)' }}>{summary?.sources?.length || 0}</div>
          <div className="font-mono" style={s.statLabel}>SOURCES</div>
        </div>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="glass-elevated anim-scale-in" style={s.addForm}>
          <div style={s.formTitle}>Register New MCP Server</div>
          <div style={s.formGrid}>
            <input className="input-field" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Server name" />
            <input className="input-field" value={newCommand} onChange={e => setNewCommand(e.target.value)} placeholder="Command (e.g., npx)" />
            <input className="input-field" value={newArgs} onChange={e => setNewArgs(e.target.value)} placeholder="Arguments (space separated)" />
          </div>
          <button className="btn-primary" onClick={handleAdd} style={{ alignSelf: 'flex-end' }}>
            Register Server
          </button>
        </div>
      )}

      {/* Server list */}
      <div style={s.serverList}>
        {summary?.servers?.map((server, i) => {
          const srcMeta = SOURCE_META[server.source] || { color: 'var(--text-2)', gradient: 'var(--surface-2)' };
          return (
            <div key={server.key} className={`neon-card anim-fade-up stagger-${Math.min(i + 1, 5)}`} style={s.serverCard}>
              <div style={{ ...s.serverBar, background: srcMeta.gradient }} />
              <div style={s.serverInner}>
                <div style={{ ...s.serverOrb, background: srcMeta.gradient }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
                    <rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><circle cx="6" cy="6" r="1"/><circle cx="6" cy="18" r="1"/>
                  </svg>
                </div>
                <div style={s.serverInfo}>
                  <span style={s.serverName}>{server.name}</span>
                  <span className="font-mono" style={s.serverSource}>{server.source}</span>
                </div>
                <span className="font-mono badge badge-blue" style={{ fontSize: 10 }}>{server.command}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); handleToggle(server.key, !server.enabled); }}
                  style={{
                    ...s.toggleBtn,
                    ...(server.enabled ? s.toggleOn : s.toggleOff),
                  }}>
                  <span style={{
                    ...s.toggleDot,
                    ...(server.enabled ? s.toggleDotOn : s.toggleDotOff),
                  }} />
                  {server.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          );
        })}
        {(!summary?.servers || summary.servers.length === 0) && (
          <div style={s.empty}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="1.5" strokeLinecap="round">
              <rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/>
            </svg>
            <span>No MCP servers discovered</span>
          </div>
        )}
      </div>

      {/* Sources legend */}
      <div style={s.legend}>
        <span className="font-mono" style={s.legendTitle}>SOURCES</span>
        {Object.entries(SOURCE_META).map(([source, meta]) => (
          <span key={source} style={s.legendItem}>
            <span style={{ ...s.legendDot, background: meta.gradient }} />
            <span className="font-mono">{source}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: { display: 'flex', flexDirection: 'column', gap: 20, height: '100%', overflowY: 'auto', paddingBottom: 40 },
  loadingState: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 16 },
  loadingPulse: { width: 40, height: 40, borderRadius: '50%', background: 'var(--glow-cyan)', border: '2px solid var(--neon-cyan)' },
  loadingText: { fontSize: 13, color: 'var(--text-2)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: 22, fontWeight: 700, color: 'var(--text-0)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 },
  subtitle: { fontSize: 13, color: 'var(--text-2)', marginTop: 6 },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 },
  statCard: { padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 4, cursor: 'default' },
  statValue: { fontSize: 28, fontWeight: 700 },
  statLabel: { fontSize: 10, color: 'var(--text-3)', letterSpacing: '0.1em' },
  addForm: { padding: 24, display: 'flex', flexDirection: 'column', gap: 16 },
  formTitle: { fontSize: 14, fontWeight: 600, color: 'var(--text-0)' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 },
  serverList: { display: 'flex', flexDirection: 'column', gap: 8 },
  serverCard: { display: 'flex', overflow: 'hidden' },
  serverBar: { width: 4, flexShrink: 0 },
  serverInner: { flex: 1, display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px' },
  serverOrb: {
    width: 36, height: 36, borderRadius: 10,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  serverInfo: { flex: 1, display: 'flex', flexDirection: 'column', gap: 2 },
  serverName: { fontSize: 14, fontWeight: 600, color: 'var(--text-0)' },
  serverSource: { fontSize: 11, color: 'var(--text-2)' },
  toggleBtn: {
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '5px 12px', borderRadius: 20, border: 'none',
    fontSize: 10, fontWeight: 700, cursor: 'pointer',
    fontFamily: 'var(--font-mono)', letterSpacing: '0.05em',
    transition: 'all 0.2s ease',
  },
  toggleOn: { background: 'var(--glow-green)', color: 'var(--neon-green)' },
  toggleOff: { background: 'var(--surface-2)', color: 'var(--text-3)' },
  toggleDot: {
    width: 6, height: 6, borderRadius: '50%', transition: 'all 0.2s ease',
  },
  toggleDotOn: { background: 'var(--neon-green)', boxShadow: '0 0 6px var(--neon-green)' },
  toggleDotOff: { background: 'var(--text-3)' },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 40, color: 'var(--text-3)', fontSize: 14 },
  legend: { display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: '12px 0' },
  legendTitle: { fontSize: 10, color: 'var(--text-3)', letterSpacing: '0.1em' },
  legendItem: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-2)' },
  legendDot: { width: 8, height: 8, borderRadius: 3 },
};
