'use client';
/**
 * TaskPanel — v2: Mission-Control Task History & DAG Visualization
 */
import React, { useState, useEffect } from 'react';

interface Task {
  id: string; title: string; status: string;
  assigned_agent?: string; assignedAgent?: string;
  input: string; output?: string; error?: string;
  created_at?: number; createdAt?: number;
  started_at?: number; startedAt?: number;
  completed_at?: number; completedAt?: number;
  duration_ms?: number;
}

interface TaskStats {
  total: number; completed: number; failed: number; avg_duration_ms: number;
}

const STATUS_META: Record<string, { color: string; badge: string; label: string }> = {
  completed: { color: 'var(--neon-green)', badge: 'badge-green', label: 'DONE' },
  failed:    { color: 'var(--neon-red)',   badge: 'badge-red',   label: 'FAIL' },
  running:   { color: 'var(--neon-amber)', badge: 'badge-amber', label: 'RUN' },
  pending:   { color: 'var(--text-3)',     badge: 'badge-blue',  label: 'WAIT' },
  assigned:  { color: 'var(--neon-violet)', badge: 'badge-violet', label: 'ASSGN' },
};

const AGENT_COLORS: Record<string, string> = {
  'claude-code': 'var(--agent-claude)', 'codex': 'var(--agent-codex)',
  'gemini-cli': 'var(--agent-gemini)', 'opencode': 'var(--agent-opencode)', 'hermes': 'var(--agent-hermes)',
};

function formatDuration(ms: number | null | undefined) {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatTime(ts: number | null | undefined) {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

interface TaskPanelProps {
  onNavigate?: (view: string) => void;
}

export default function TaskPanel({ onNavigate }: TaskPanelProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<TaskStats | null>(null);
  const [agentStats, setAgentStats] = useState<any[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState<string | null>(null);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    setLoading(true);
    const hub = (window as any).agentHub;
    if (hub?.stats) {
      const [ts, as, th] = await Promise.all([
        hub.stats.tasks(), hub.stats.agents(7), hub.stats.history(30),
      ]);
      setStats(ts); setAgentStats(as); setTasks(th);
    } else {
      setStats({ total: 12, completed: 9, failed: 2, avg_duration_ms: 4500 });
      setAgentStats([
        { agent_id: 'claude-code', total_messages: 15, total_completed: 7, total_failed: 1, total_time_ms: 35000 },
        { agent_id: 'gemini-cli', total_messages: 6, total_completed: 2, total_failed: 0, total_time_ms: 12000 },
      ]);
      setTasks([
        { id: '1', title: 'Analyze code structure', status: 'completed', assignedAgent: 'claude-code', input: 'Analyze this project structure', output: 'The project uses...', createdAt: Date.now() - 300000, startedAt: Date.now() - 295000, completedAt: Date.now() - 290000, duration_ms: 5000 },
        { id: '2', title: 'Search latest papers', status: 'completed', assignedAgent: 'gemini-cli', input: 'Search for multi-agent papers', output: 'Found the following...', createdAt: Date.now() - 200000, startedAt: Date.now() - 198000, completedAt: Date.now() - 192000, duration_ms: 6000 },
        { id: '3', title: 'Fix type errors', status: 'failed', assignedAgent: 'codex', input: 'Fix TypeScript type errors', error: 'Timeout', createdAt: Date.now() - 100000, startedAt: Date.now() - 98000, completedAt: Date.now() - 68000, duration_ms: 30000 },
      ]);
    }
    setLoading(false);
  };

  const handleRerun = async (task: Task) => {
    setRerunning(task.id);
    const hub = (window as any).agentHub;
    if (hub?.tasks) {
      try {
        await hub.tasks.submit(task.input, task.assignedAgent || task.assigned_agent);
        await loadData(); // Refresh the list
      } catch (e) {
        console.error('Re-run failed:', e);
      }
    }
    setRerunning(null);
  };

  if (loading) return (
    <div style={s.loadingState}>
      <div style={s.loadingPulse} className="anim-pulse" />
      <span className="font-mono" style={s.loadingText}>Loading task history...</span>
    </div>
  );

  const successRate = stats && stats.total > 0
    ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <div style={s.container} className="anim-fade-up">
      <h2 style={s.title}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--neon-blue)" strokeWidth="2" strokeLinecap="round">
          <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
        </svg>
        Task Center
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className="btn-primary" style={{ padding: '6px 14px', fontSize: 11 }}
            onClick={() => onNavigate?.('chat')}>
            + New Task
          </button>
          <button className="btn-ghost" style={{ padding: '6px 14px', fontSize: 11 }}
            onClick={loadData}>
            ↻ Refresh
          </button>
        </div>
      </h2>

      {/* Stats row */}
      <div style={s.statsRow}>
        <StatCard label="TOTAL" value={stats?.total || 0} color="var(--neon-blue)" icon="◇" />
        <StatCard label="SUCCESS" value={`${successRate}%`} color="var(--neon-green)" icon="△" />
        <StatCard label="AVG TIME" value={formatDuration(stats?.avg_duration_ms)} color="var(--neon-cyan)" icon="◈" />
        <StatCard label="FAILED" value={stats?.failed || 0} color="var(--neon-red)" icon="⬡" />
      </div>

      {/* Agent usage */}
      {agentStats.length > 0 && (
        <div className="glass" style={s.chartSection}>
          <h3 style={s.sectionTitle}>Agent Usage (7 days)</h3>
          <div style={s.barChart}>
            {agentStats.map(a => {
              const total = a.total_completed + a.total_failed;
              const maxTasks = Math.max(...agentStats.map((x: any) => x.total_completed + x.total_failed), 1);
              const agentColor = AGENT_COLORS[a.agent_id] || 'var(--text-2)';
              return (
                <div key={a.agent_id} style={s.barRow}>
                  <span className="font-mono" style={{ ...s.barLabel, color: agentColor }}>{a.agent_id}</span>
                  <div style={s.barTrack}>
                    <div style={{ ...s.barFill, width: `${(a.total_completed / maxTasks) * 100}%`, background: 'var(--neon-green)' }} />
                    {a.total_failed > 0 && (
                      <div style={{ ...s.barFill, width: `${(a.total_failed / maxTasks) * 100}%`, background: 'var(--neon-red)', marginLeft: 2 }} />
                    )}
                  </div>
                  <span className="font-mono" style={s.barCount}>{total}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Task list */}
      <div>
        <h3 style={s.sectionTitle}>Task History</h3>
        <div style={s.taskList}>
          {tasks.map((task, i) => {
            const agent = task.assignedAgent || task.assigned_agent || '—';
            const status = task.status;
            const statusMeta = STATUS_META[status] || STATUS_META.pending;
            const duration = task.duration_ms || (task.completedAt && task.startedAt ? (task.completedAt as number) - (task.startedAt as number) : null);
            const isSelected = selectedTask?.id === task.id;
            return (
              <div key={task.id} className={`neon-card anim-fade-up stagger-${Math.min(i + 1, 5)}`}
                style={{ ...s.taskCard, ...(isSelected ? s.taskCardActive : {}) }}
                onClick={() => setSelectedTask(isSelected ? null : task)}>
                <div style={s.taskHeader}>
                  <span className={`badge ${statusMeta.badge}`} style={{ fontSize: 9, padding: '2px 6px' }}>
                    {statusMeta.label}
                  </span>
                  <span style={s.taskTitle}>{task.title || task.input?.slice(0, 50)}</span>
                  <span className="font-mono" style={{ ...s.agentTag, color: AGENT_COLORS[agent] || 'var(--text-2)' }}>
                    {agent}
                  </span>
                  <span className="font-mono" style={s.taskDuration}>{formatDuration(duration)}</span>
                  <span className="font-mono" style={s.taskTime}>{formatTime(task.createdAt || task.created_at)}</span>
                </div>
                {isSelected && (
                  <div style={s.taskDetail}>
                    <div style={s.detailRow}>
                      <span style={s.detailLabel}>Input</span>
                      <span style={s.detailValue}>{task.input}</span>
                    </div>
                    {task.output && (
                      <div style={s.detailRow}>
                        <span style={s.detailLabel}>Output</span>
                        <pre className="font-mono" style={s.pre}>{task.output.slice(0, 500)}</pre>
                      </div>
                    )}
                    {task.error && (
                      <div style={{ ...s.detailRow }}>
                        <span style={{ ...s.detailLabel, color: 'var(--neon-red)' }}>Error</span>
                        <span style={{ ...s.detailValue, color: 'var(--neon-red)' }}>{task.error}</span>
                      </div>
                    )}
                    {/* DAG visualization */}
                    <div style={s.dagRow}>
                      <DagNode label="User" color="var(--neon-blue)" />
                      <DagArrow />
                      <DagNode label="Router" color="var(--neon-amber)" />
                      <DagArrow />
                      <DagNode label={agent} color={AGENT_COLORS[agent] || 'var(--text-2)'} />
                      <DagArrow />
                      <DagNode label={status} color={statusMeta.color} />
                    </div>
                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      {task.status === 'failed' && (
                        <button className="btn-primary" style={{ padding: '6px 14px', fontSize: 11 }}
                          disabled={rerunning === task.id}
                          onClick={(e) => { e.stopPropagation(); handleRerun(task); }}>
                          {rerunning === task.id ? '⏳ Re-running...' : '↻ Re-run Task'}
                        </button>
                      )}
                      <button className="btn-ghost" style={{ padding: '6px 14px', fontSize: 11 }}
                        onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(task.output || task.error || task.input); }}>
                        📋 Copy Output
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {tasks.length === 0 && (
            <div style={s.empty}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="1.5" strokeLinecap="round">
                <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
              <span>No tasks recorded yet</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color, icon }: any) {
  return (
    <div className="glass anim-scale-in" style={statS.card}>
      <div style={{ ...statS.icon, color }}>{icon}</div>
      <div style={statS.body}>
        <div className="font-mono" style={{ ...statS.value, color }}>{value}</div>
        <div className="font-mono" style={statS.label}>{label}</div>
      </div>
    </div>
  );
}

function DagNode({ label, color }: { label: string; color: string }) {
  return (
    <span className="font-mono" style={{
      padding: '4px 12px', borderRadius: 8, fontSize: 11, fontWeight: 600,
      color, border: `1px solid ${color}`, background: 'var(--surface-0)',
    }}>{label}</span>
  );
}

function DagArrow() {
  return <span style={{ color: 'var(--text-3)', fontSize: 14 }}>→</span>;
}

const s: Record<string, React.CSSProperties> = {
  container: { display: 'flex', flexDirection: 'column', gap: 20, height: '100%', overflowY: 'auto', paddingBottom: 40 },
  loadingState: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 16 },
  loadingPulse: { width: 40, height: 40, borderRadius: '50%', background: 'var(--glow-blue)', border: '2px solid var(--neon-blue)' },
  loadingText: { fontSize: 13, color: 'var(--text-2)' },
  title: { fontSize: 22, fontWeight: 700, color: 'var(--text-0)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 },
  chartSection: { padding: 20 },
  sectionTitle: { fontSize: 15, fontWeight: 700, color: 'var(--text-0)', margin: '0 0 14px' },
  barChart: { display: 'flex', flexDirection: 'column', gap: 12 },
  barRow: { display: 'flex', alignItems: 'center', gap: 14 },
  barLabel: { width: 110, fontSize: 11, textAlign: 'right' as const },
  barTrack: { flex: 1, display: 'flex', height: 8, background: 'var(--surface-1)', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4, transition: 'width 0.8s cubic-bezier(0.16,1,0.3,1)' },
  barCount: { width: 30, fontSize: 11, color: 'var(--text-2)', textAlign: 'right' as const },
  taskList: { display: 'flex', flexDirection: 'column', gap: 8 },
  taskCard: { padding: '14px 18px', cursor: 'pointer' },
  taskCardActive: { borderColor: 'var(--border-active)' },
  taskHeader: { display: 'flex', alignItems: 'center', gap: 12 },
  taskTitle: { flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--text-0)' },
  agentTag: { fontSize: 11, fontWeight: 500 },
  taskDuration: { fontSize: 11, color: 'var(--text-2)' },
  taskTime: { fontSize: 10, color: 'var(--text-3)' },
  taskDetail: { marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border-0)', display: 'flex', flexDirection: 'column', gap: 10 },
  detailRow: { display: 'flex', flexDirection: 'column', gap: 4 },
  detailLabel: { fontSize: 10, fontWeight: 600, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.08em' },
  detailValue: { fontSize: 13, color: 'var(--text-1)', lineHeight: 1.6 },
  pre: { fontSize: 12, color: 'var(--text-0)', background: 'var(--surface-0)', padding: 12, borderRadius: 8, margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', border: '1px solid var(--border-0)' },
  dagRow: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: 12, background: 'var(--surface-0)', borderRadius: 10, border: '1px solid var(--border-0)' },
  empty: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 40, color: 'var(--text-3)', fontSize: 14 },
};

const statS: Record<string, React.CSSProperties> = {
  card: { padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14, cursor: 'default' },
  icon: { fontSize: 20, opacity: 0.7 },
  body: { display: 'flex', flexDirection: 'column', gap: 2 },
  value: { fontSize: 22, fontWeight: 700 },
  label: { fontSize: 10, color: 'var(--text-3)', letterSpacing: '0.1em' },
};
