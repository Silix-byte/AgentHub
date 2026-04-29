'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '@/components/Sidebar';
import AgentPanel from '@/components/agent-panel/AgentPanel';
import GroupChat from '@/components/chat/GroupChat';
import Dashboard from '@/components/dashboard/Dashboard';
import TaskPanel from '@/components/task/TaskPanel';
import MCPPanel from '@/components/mcp/MCPPanel';

type View = 'dashboard' | 'chat' | 'agents' | 'tasks' | 'mcp';

function getHub(): any {
  return typeof window !== 'undefined' ? (window as any).agentHub : null;
}

export default function Home() {
  const [view, setView] = useState<View>('dashboard');
  const [agents, setAgents] = useState<any[]>([]);
  const [detected, setDetected] = useState<string[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [agentStatuses, setAgentStatuses] = useState<Record<string, string>>({});

  useEffect(() => {
    const hub = getHub();
    if (hub) {
      hub.agents.list().then(setAgents);
      hub.agents.detect().then(setDetected);
      hub.on('agents:detected', (d: string[]) => setDetected(d));
      // Listen to real-time agent status changes
      hub.on('agent:status', ({ agentId, status }: any) => {
        setAgentStatuses(prev => ({ ...prev, [agentId]: status }));
        // Refresh detected list when status changes
        hub.agents.detect().then(setDetected);
      });
    } else {
      // Mock data for browser dev mode
      setAgents([
        { id: 'claude-code', displayName: 'Claude Code', capabilities: [{ name: 'coding', tags: ['coding'], priority: 95 }, { name: 'reasoning', tags: ['reasoning'], priority: 98 }] },
        { id: 'codex', displayName: 'OpenAI Codex', capabilities: [{ name: 'coding', tags: ['coding'], priority: 85 }, { name: 'execution', tags: ['execution'], priority: 90 }] },
        { id: 'gemini-cli', displayName: 'Gemini CLI', capabilities: [{ name: 'multimodal', tags: ['vision'], priority: 95 }, { name: 'search', tags: ['search'], priority: 92 }] },
        { id: 'opencode', displayName: 'OpenCode', capabilities: [{ name: 'coding', tags: ['coding'], priority: 80 }] },
        { id: 'hermes', displayName: 'Hermes Agent', capabilities: [{ name: 'automation', tags: ['automation'], priority: 85 }] },
      ]);
      setDetected(['claude-code', 'codex', 'gemini-cli', 'opencode']);
    }
  }, []);

  const refreshDetected = useCallback(async () => {
    const hub = getHub();
    if (hub) {
      const d = await hub.agents.detect();
      setDetected(d);
    }
  }, []);

  // ── Agent lifecycle handlers ────────────────────────────
  const handleStartAgent = useCallback(async (agentId: string) => {
    const hub = getHub();
    if (hub) {
      setAgentStatuses(prev => ({ ...prev, [agentId]: 'starting' }));
      try {
        await hub.agents.start(agentId);
        setAgentStatuses(prev => ({ ...prev, [agentId]: 'idle' }));
        await refreshDetected();
      } catch (e: any) {
        setAgentStatuses(prev => ({ ...prev, [agentId]: 'error' }));
        console.error(`Failed to start ${agentId}:`, e);
      }
    } else {
      // Mock mode — toggle in detected list
      setDetected(prev =>
        prev.includes(agentId) ? prev : [...prev, agentId]
      );
    }
  }, [refreshDetected]);

  const handleStopAgent = useCallback(async (agentId: string) => {
    const hub = getHub();
    if (hub) {
      setAgentStatuses(prev => ({ ...prev, [agentId]: 'stopping' }));
      try {
        await hub.agents.stop(agentId);
        setAgentStatuses(prev => ({ ...prev, [agentId]: 'offline' }));
        await refreshDetected();
      } catch (e: any) {
        console.error(`Failed to stop ${agentId}:`, e);
      }
    } else {
      // Mock mode — remove from detected list
      setDetected(prev => prev.filter(id => id !== agentId));
    }
  }, [refreshDetected]);

  const handleChatWithAgent = useCallback((agentId: string) => {
    // Navigate to workspace/chat view — agent context will be pre-selected
    setView('chat');
  }, []);

  return (
    <div style={styles.layout}>
      {/* Subtle scan-line overlay for sci-fi feel */}
      <div className="scan-overlay" />

      <Sidebar
        currentView={view}
        onNavigate={setView}
        detectedAgents={detected}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      <main style={styles.main}>
        {/* Top ambient gradient */}
        <div style={styles.ambientGlow} />

        {view === 'dashboard' && (
          <Dashboard agents={agents} detected={detected}
            onNavigate={setView as (v: string) => void}
            onAgentToggle={(id: string, action: 'start' | 'stop') => {
              const hub = getHub();
              if (hub) {
                setTimeout(refreshDetected, 2000);
              } else {
                // Mock mode: toggle detected list
                if (action === 'stop') {
                  setDetected(prev => prev.filter(d => d !== id));
                } else {
                  setDetected(prev => prev.includes(id) ? prev : [...prev, id]);
                }
              }
            }} />
        )}
        {view === 'chat' && (
          <GroupChat
            groupId="default"
            groupName="Workspace"
            members={agents.filter(a => detected.includes(a.id))}
          />
        )}
        {view === 'agents' && (
          <AgentPanel
            agents={agents}
            detected={detected}
            agentStatuses={agentStatuses}
            onStartAgent={handleStartAgent}
            onStopAgent={handleStopAgent}
            onChatWithAgent={handleChatWithAgent}
            onNavigate={setView as (v: string) => void}
          />
        )}
        {view === 'tasks' && <TaskPanel onNavigate={setView as (v: string) => void} />}
        {view === 'mcp' && <MCPPanel />}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  layout: {
    display: 'flex',
    height: '100vh',
    overflow: 'hidden',
    background: 'var(--void-0)',
    position: 'relative',
  },
  main: {
    flex: 1,
    overflow: 'hidden',
    padding: '20px 28px',
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
  },
  ambientGlow: {
    position: 'absolute',
    top: -200,
    right: -200,
    width: 500,
    height: 500,
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(59,130,246,0.04) 0%, transparent 70%)',
    pointerEvents: 'none',
    zIndex: 0,
  },
};
