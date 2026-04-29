'use client';
import React, { useState } from 'react';

const AGENT_META: Record<string, { color: string; letter: string }> = {
  'claude-code': { color: 'var(--agent-claude)', letter: 'C' },
  'codex':       { color: 'var(--agent-codex)',   letter: 'X' },
  'gemini-cli':  { color: 'var(--agent-gemini)',  letter: 'G' },
  'opencode':    { color: 'var(--agent-opencode)', letter: 'O' },
  'hermes':      { color: 'var(--agent-hermes)',  letter: 'H' },
  'goose':       { color: 'var(--agent-goose)',   letter: 'Go' },
};

interface SidebarProps {
  currentView: string;
  onNavigate: (view: any) => void;
  detectedAgents: string[];
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="4" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>
    </svg>
  )},
  { id: 'chat', label: 'Workspace', icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>
  )},
  { id: 'agents', label: 'Agents', icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>
    </svg>
  )},
  { id: 'tasks', label: 'Tasks', icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
    </svg>
  )},
  { id: 'mcp', label: 'MCP', icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  )},
];

export default function Sidebar({ currentView, onNavigate, detectedAgents, collapsed, onToggleCollapse }: SidebarProps) {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  return (
    <aside style={{
      ...styles.sidebar,
      width: collapsed ? 64 : 240,
      minWidth: collapsed ? 64 : 240,
    }}>
      {/* Decorative top edge line */}
      <div style={styles.topEdge} />

      {/* Logo */}
      <div style={styles.logoArea}>
        <div style={styles.logoMark}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="url(#bolt)" stroke="url(#bolt)" strokeWidth="0.5"/>
            <defs>
              <linearGradient id="bolt" x1="3" y1="2" x2="22" y2="22">
                <stop stopColor="#3b82f6"/>
                <stop offset="1" stopColor="#8b5cf6"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        {!collapsed && (
          <div style={styles.logoTextArea}>
            <span style={styles.logoText}>AgentHub</span>
            <span style={styles.logoBadge}>PRO</span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav style={styles.nav}>
        {NAV_ITEMS.map((item, i) => {
          const isActive = currentView === item.id;
          const isHovered = hoveredItem === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              onMouseEnter={() => setHoveredItem(item.id)}
              onMouseLeave={() => setHoveredItem(null)}
              style={{
                ...styles.navBtn,
                ...(isActive ? styles.navBtnActive : {}),
                ...(isHovered && !isActive ? styles.navBtnHover : {}),
              }}
              className={`anim-slide-right stagger-${i + 1}`}
            >
              {/* Active indicator bar */}
              {isActive && <div style={styles.activeBar} />}
              <span style={{
                ...styles.navIconWrap,
                color: isActive ? 'var(--neon-blue)' : 'var(--text-2)',
              }}>{item.icon}</span>
              {!collapsed && (
                <span style={{
                  ...styles.navLabel,
                  color: isActive ? 'var(--text-0)' : isHovered ? 'var(--text-1)' : 'var(--text-2)',
                }}>{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Separator */}
      <div style={styles.divider}>
        <div style={styles.dividerLine} />
        {!collapsed && <span style={styles.dividerLabel}>AGENTS</span>}
        <div style={styles.dividerLine} />
      </div>

      {/* Agent Status List */}
      <div style={styles.agentList}>
        {detectedAgents.length === 0 && !collapsed && (
          <div style={styles.emptyAgents}>No agents detected</div>
        )}
        {detectedAgents.map((id, i) => {
          const meta = AGENT_META[id] || { color: 'var(--text-2)', letter: id[0].toUpperCase() };
          return (
            <div key={id} style={styles.agentRow} className={`anim-fade-up stagger-${i + 1}`}>
              <div style={{
                ...styles.agentAvatar,
                background: `linear-gradient(135deg, ${meta.color}, ${meta.color}88)`,
                boxShadow: `0 0 12px ${meta.color}30`,
              }}>
                <span style={styles.agentLetter}>{meta.letter}</span>
              </div>
              {!collapsed && (
                <>
                  <span style={styles.agentId}>{id}</span>
                  <span className="status-dot status-online" />
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div style={styles.footer}>
        {!collapsed && (
          <div style={styles.footerInner}>
            <div style={styles.versionRow}>
              <span className="font-mono" style={styles.versionText}>v0.2.0</span>
              <span style={styles.buildBadge}>M5</span>
            </div>
          </div>
        )}
        <button onClick={onToggleCollapse} style={styles.collapseBtn}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            style={{ transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.3s ease' }}>
            <polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/>
          </svg>
        </button>
      </div>
    </aside>
  );
}

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    background: 'linear-gradient(180deg, rgba(7,7,20,0.98) 0%, rgba(3,3,8,0.99) 100%)',
    borderRight: '1px solid var(--border-0)',
    transition: 'width 0.3s cubic-bezier(0.16,1,0.3,1), min-width 0.3s cubic-bezier(0.16,1,0.3,1)',
    position: 'relative',
    overflow: 'hidden',
  },
  topEdge: {
    height: 2,
    background: 'linear-gradient(90deg, transparent, var(--neon-blue), var(--neon-violet), transparent)',
    opacity: 0.6,
  },
  logoArea: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '20px 20px 24px',
  },
  logoMark: {
    width: 36,
    height: 36,
    borderRadius: 10,
    background: 'var(--surface-2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid var(--border-1)',
    flexShrink: 0,
  },
  logoTextArea: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  logoText: {
    fontSize: 18,
    fontWeight: 700,
    letterSpacing: '-0.02em',
    color: 'var(--text-0)',
  },
  logoBadge: {
    fontSize: 9,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 4,
    background: 'linear-gradient(135deg, var(--neon-blue), var(--neon-violet))',
    color: '#fff',
    letterSpacing: '0.05em',
  },
  nav: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    padding: '0 12px',
  },
  navBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 12px',
    borderRadius: 10,
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    fontFamily: 'var(--font-display)',
    fontSize: 13,
    fontWeight: 500,
    textAlign: 'left' as const,
    position: 'relative',
    overflow: 'hidden',
  },
  navBtnActive: {
    background: 'var(--glow-blue)',
  },
  navBtnHover: {
    background: 'var(--surface-1)',
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: '20%',
    bottom: '20%',
    width: 3,
    borderRadius: '0 3px 3px 0',
    background: 'var(--neon-blue)',
    boxShadow: '0 0 8px var(--neon-blue)',
  },
  navIconWrap: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 20,
    flexShrink: 0,
    transition: 'color 0.2s ease',
  },
  navLabel: {
    transition: 'color 0.2s ease',
    letterSpacing: '-0.01em',
  },
  divider: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '20px 20px 12px',
  },
  dividerLine: {
    flex: 1,
    height: 1,
    background: 'var(--border-0)',
  },
  dividerLabel: {
    fontSize: 10,
    fontWeight: 600,
    color: 'var(--text-3)',
    letterSpacing: '0.1em',
    fontFamily: 'var(--font-mono)',
  },
  agentList: {
    flex: 1,
    padding: '0 12px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  emptyAgents: {
    fontSize: 12,
    color: 'var(--text-3)',
    fontStyle: 'italic',
    padding: '8px 12px',
  },
  agentRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '6px 8px',
    borderRadius: 8,
    transition: 'background 0.15s ease',
  },
  agentAvatar: {
    width: 28,
    height: 28,
    borderRadius: 8,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  agentLetter: {
    fontSize: 11,
    fontWeight: 700,
    color: '#fff',
    fontFamily: 'var(--font-mono)',
  },
  agentId: {
    flex: 1,
    fontSize: 12,
    color: 'var(--text-2)',
    fontFamily: 'var(--font-mono)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  footer: {
    padding: '12px',
    borderTop: '1px solid var(--border-0)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerInner: {
    flex: 1,
  },
  versionRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '0 8px',
  },
  versionText: {
    fontSize: 11,
    color: 'var(--text-3)',
  },
  buildBadge: {
    fontSize: 9,
    fontWeight: 700,
    padding: '1px 5px',
    borderRadius: 3,
    background: 'var(--surface-2)',
    color: 'var(--text-2)',
    border: '1px solid var(--border-1)',
    fontFamily: 'var(--font-mono)',
  },
  collapseBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    border: '1px solid var(--border-0)',
    background: 'transparent',
    color: 'var(--text-3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    flexShrink: 0,
  },
};
