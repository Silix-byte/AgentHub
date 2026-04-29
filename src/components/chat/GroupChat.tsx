'use client';
/**
 * GroupChat — v2: Premium Collaborative Workspace with streaming
 * Inspired by CodePilot / AionUI conversation UX
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';

interface Message {
  id: string; type: string; channel: string; from: string;
  content: string; timestamp: number;
}
interface AgentConfig { id: string; displayName: string; }

const AGENT_COLORS: Record<string, string> = {
  'claude-code': 'var(--agent-claude)', 'codex': 'var(--agent-codex)',
  'gemini-cli': 'var(--agent-gemini)', 'opencode': 'var(--agent-opencode)',
  'hermes': 'var(--agent-hermes)', 'user': 'var(--neon-blue)', 'system': 'var(--text-2)',
};

function getColor(id: string) { return AGENT_COLORS[id] || 'var(--text-2)'; }
function formatTime(ts: number) { return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }); }

interface GroupChatProps {
  groupId: string;
  groupName: string;
  members: AgentConfig[];
}

export default function GroupChat({ groupId, groupName, members }: GroupChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<string>('auto');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingAgent, setStreamingAgent] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  // Listen for messages & streaming events
  useEffect(() => {
    const hub = (window as any).agentHub;
    if (!hub) return;

    const onMsg = (msg: Message) => {
      if (msg.type === 'agent_thinking') { setIsLoading(true); return; }
      if (msg.type === 'agent_response') {
        setStreamingText(''); setStreamingAgent(''); setIsLoading(false);
      }
      setMessages(prev => [...prev, msg]);
    };

    const onStreamStart = (data: any) => {
      setStreamingAgent(data.agentId); setStreamingText(''); setIsLoading(false);
    };
    const onStreamChunk = (data: any) => {
      setStreamingText(prev => prev + data.chunk);
    };
    const onStreamEnd = () => {
      setStreamingText(''); setStreamingAgent('');
    };

    hub.on('message:received', onMsg);
    hub.on('agent:stream-start', onStreamStart);
    hub.on('agent:stream-chunk', onStreamChunk);
    hub.on('agent:stream-end', onStreamEnd);
    return () => {
      hub.off('message:received', onMsg);
      hub.off('agent:stream-start', onStreamStart);
      hub.off('agent:stream-chunk', onStreamChunk);
      hub.off('agent:stream-end', onStreamEnd);
    };
  }, [groupId]);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isLoading) return;
    const content = input.trim();
    setInput('');
    setIsLoading(true);
    if (textareaRef.current) textareaRef.current.style.height = '44px';

    const userMsg: Message = {
      id: Date.now().toString(), type: 'user_input',
      channel: `group:${groupId}`, from: 'user',
      content, timestamp: Date.now(),
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      const agent = selectedAgent === 'auto' ? undefined : selectedAgent;
      const hub = (window as any).agentHub;
      if (hub) {
        await hub.tasks.submit(content, agent);
      } else {
        setTimeout(() => {
          const mockAgent = selectedAgent === 'auto' ? 'claude-code' : selectedAgent;
          const mockReply: Message = {
            id: (Date.now() + 1).toString(), type: 'agent_response',
            channel: `group:${groupId}`, from: mockAgent,
            content: `This is a simulated response from **${mockAgent}**.\n\nIn Electron mode, the real CLI agent will process your request with full capabilities including:\n- File system operations\n- Code analysis\n- Web search\n- Tool execution`,
            timestamp: Date.now(),
          };
          setMessages(prev => [...prev, mockReply]);
          setIsLoading(false);
        }, 1200);
      }
    } catch {
      setIsLoading(false);
    }
  }, [input, isLoading, groupId, selectedAgent]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = '44px';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  };

  const getAgentName = (id: string) => members.find(m => m.id === id)?.displayName || id;

  return (
    <div style={s.container} className="anim-fade-up">
      {/* ── Header ── */}
      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.headerIcon}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--neon-blue)" strokeWidth="2" strokeLinecap="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
          </div>
          <div>
            <h2 style={s.headerTitle}>{groupName}</h2>
            <span className="font-mono" style={s.headerMeta}>{members.length} agents · auto-routing enabled</span>
          </div>
        </div>
        <div style={s.memberStack}>
          {members.slice(0, 5).map((m, i) => (
            <div key={m.id} style={{
              ...s.memberAvatar,
              background: getColor(m.id),
              zIndex: 10 - i,
              marginLeft: i > 0 ? -8 : 0,
            }} data-tooltip={m.displayName}>
              {m.displayName[0]}
            </div>
          ))}
          {members.length > 5 && <span style={s.moreMembers}>+{members.length - 5}</span>}
        </div>
      </div>

      {/* ── Messages ── */}
      <div style={s.messageArea}>
        {messages.length === 0 && !isLoading && !streamingText && (
          <div style={s.emptyState} className="anim-scale-in">
            <div style={s.emptyOrb}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="1.5" strokeLinecap="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <h3 style={s.emptyTitle}>Start a Conversation</h3>
            <p style={s.emptyDesc}>
              Type a message below. The system will automatically route your request<br/>
              to the most capable agent based on task analysis.
            </p>
            <div style={s.emptyHints}>
              {['Analyze this codebase', 'Search for papers on multi-agent systems', 'Fix the bug in this file'].map(hint => (
                <span key={hint} style={s.hintChip}
                  onClick={() => { setInput(hint); textareaRef.current?.focus(); }}>
                  &quot;{hint}&quot;
                </span>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={msg.id} style={{
            ...s.msgRow,
            ...(msg.from === 'user' ? s.msgRowUser : s.msgRowAgent),
          }} className={`anim-fade-up stagger-${Math.min(i % 3 + 1, 3)}`}>
            {msg.from !== 'user' && (
              <div style={{ ...s.msgAvatar, background: getColor(msg.from) }}>
                {getAgentName(msg.from)[0]}
              </div>
            )}
            <div style={{
              ...s.msgBubble,
              ...(msg.from === 'user' ? s.userBubble : s.agentBubble),
              ...(msg.type === 'error' ? s.errorBubble : {}),
            }}>
              {msg.from !== 'user' && (
                <div style={s.msgMeta}>
                  <span style={{ ...s.msgSender, color: getColor(msg.from) }}>{getAgentName(msg.from)}</span>
                  <span className="font-mono" style={s.msgTime}>{formatTime(msg.timestamp)}</span>
                </div>
              )}
              <div style={s.msgContent}>{msg.content}</div>
              {msg.from === 'user' && (
                <span className="font-mono" style={{ ...s.msgTime, textAlign: 'right', display: 'block', marginTop: 4 }}>
                  {formatTime(msg.timestamp)}
                </span>
              )}
            </div>
          </div>
        ))}

        {/* Streaming output */}
        {streamingText && (
          <div style={{ ...s.msgRow, ...s.msgRowAgent }}>
            <div style={{ ...s.msgAvatar, background: getColor(streamingAgent) }}>
              {getAgentName(streamingAgent)[0]}
            </div>
            <div style={{ ...s.msgBubble, ...s.agentBubble, ...s.streamBubble }}>
              <div style={s.msgMeta}>
                <span style={{ ...s.msgSender, color: getColor(streamingAgent) }}>{getAgentName(streamingAgent)}</span>
                <span className="badge badge-blue" style={{ fontSize: 9, padding: '1px 6px' }}>⚡ STREAMING</span>
              </div>
              <div style={s.msgContent} className="streaming-cursor">{streamingText}</div>
            </div>
          </div>
        )}

        {/* Loading */}
        {isLoading && !streamingText && (
          <div style={{ ...s.msgRow, ...s.msgRowAgent }}>
            <div style={{ ...s.msgAvatar, background: 'var(--surface-2)' }}>?</div>
            <div style={{ ...s.msgBubble, ...s.agentBubble }}>
              <div style={s.loadingDots}>
                <span style={s.dot} /><span style={{ ...s.dot, animationDelay: '0.2s' }} /><span style={{ ...s.dot, animationDelay: '0.4s' }} />
                <span className="font-mono" style={s.loadingLabel}>Processing...</span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Input Area ── */}
      <div style={s.inputArea}>
        <div style={s.inputRow}>
          <select value={selectedAgent} onChange={e => setSelectedAgent(e.target.value)} style={s.agentSelect}>
            <option value="auto">⚡ Auto-route</option>
            {members.map(m => (
              <option key={m.id} value={m.id}>→ {m.displayName}</option>
            ))}
          </select>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleTextareaInput}
            onKeyDown={handleKeyDown}
            placeholder="Type your message... (Enter to send, Shift+Enter for new line)"
            style={s.textarea}
            rows={1}
            disabled={isLoading}
          />
          <button onClick={sendMessage} disabled={isLoading || !input.trim()} style={{
            ...s.sendBtn,
            opacity: isLoading || !input.trim() ? 0.3 : 1,
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex', flexDirection: 'column', height: '100%',
    borderRadius: 16, overflow: 'hidden',
    border: '1px solid var(--border-1)',
    background: 'linear-gradient(180deg, var(--void-1) 0%, var(--void-0) 100%)',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 24px',
    borderBottom: '1px solid var(--border-0)',
    background: 'var(--surface-0)',
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: 14 },
  headerIcon: {
    width: 36, height: 36, borderRadius: 10,
    background: 'var(--glow-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text-0)' },
  headerMeta: { fontSize: 11, color: 'var(--text-2)' },
  memberStack: { display: 'flex', alignItems: 'center' },
  memberAvatar: {
    width: 28, height: 28, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 11, fontWeight: 700, color: '#fff',
    border: '2px solid var(--void-1)',
    position: 'relative',
  },
  moreMembers: { fontSize: 11, color: 'var(--text-2)', marginLeft: 6, fontFamily: 'var(--font-mono)' },

  // Messages
  messageArea: { flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 },
  emptyState: {
    flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16,
    padding: '40px 0',
  },
  emptyOrb: {
    width: 80, height: 80, borderRadius: '50%',
    background: 'var(--surface-1)', display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid var(--border-1)',
  },
  emptyTitle: { fontSize: 20, fontWeight: 700, color: 'var(--text-2)' },
  emptyDesc: { fontSize: 13, color: 'var(--text-3)', textAlign: 'center', lineHeight: 1.7 },
  emptyHints: { display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  hintChip: {
    fontSize: 12, color: 'var(--text-2)', padding: '6px 14px', borderRadius: 20,
    border: '1px solid var(--border-1)', background: 'var(--surface-0)',
    cursor: 'pointer', transition: 'all 0.15s ease',
  },
  msgRow: { display: 'flex', gap: 10, maxWidth: '88%' },
  msgRowUser: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  msgRowAgent: { alignSelf: 'flex-start' },
  msgAvatar: {
    width: 30, height: 30, borderRadius: 10, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 12, fontWeight: 700, color: '#fff',
    fontFamily: 'var(--font-mono)',
    marginTop: 2,
  },
  msgBubble: { padding: '10px 16px', borderRadius: 14, fontSize: 14, lineHeight: 1.7 },
  userBubble: {
    background: 'linear-gradient(135deg, var(--neon-blue), var(--neon-violet))',
    color: '#fff', borderBottomRightRadius: 4,
  },
  agentBubble: {
    background: 'var(--surface-1)', color: 'var(--text-0)',
    borderBottomLeftRadius: 4, border: '1px solid var(--border-1)',
  },
  streamBubble: {
    border: '1px solid rgba(59,130,246,0.25)',
    background: 'rgba(59,130,246,0.04)',
  },
  errorBubble: { border: '1px solid rgba(239,68,68,0.25)', background: 'rgba(239,68,68,0.04)' },
  msgMeta: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 },
  msgSender: { fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-mono)' },
  msgTime: { fontSize: 10, color: 'var(--text-3)' },
  msgContent: { whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'var(--font-display)', fontSize: 14 },
  loadingDots: { display: 'flex', alignItems: 'center', gap: 5, padding: '4px 0' },
  dot: { width: 6, height: 6, borderRadius: '50%', background: 'var(--text-3)', animation: 'bounce 1.4s infinite ease-in-out' },
  loadingLabel: { fontSize: 11, color: 'var(--text-3)', marginLeft: 8 },

  // Input
  inputArea: {
    padding: '12px 20px 16px',
    borderTop: '1px solid var(--border-0)',
    background: 'var(--surface-0)',
  },
  inputRow: { display: 'flex', alignItems: 'flex-end', gap: 10 },
  agentSelect: {
    background: 'var(--surface-1)', border: '1px solid var(--border-1)',
    color: 'var(--text-1)', padding: '10px 12px', borderRadius: 10,
    fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-display)',
    outline: 'none', minWidth: 130,
  },
  textarea: {
    flex: 1, resize: 'none',
    background: 'var(--surface-1)', border: '1px solid var(--border-1)',
    color: 'var(--text-0)', padding: '10px 16px', borderRadius: 12,
    fontSize: 14, fontFamily: 'var(--font-display)', outline: 'none',
    minHeight: 44, maxHeight: 160, lineHeight: 1.5,
    transition: 'border-color 0.15s ease',
  },
  sendBtn: {
    background: 'linear-gradient(135deg, var(--neon-blue), var(--neon-violet))',
    border: 'none', color: '#fff',
    width: 44, height: 44, borderRadius: 12, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'opacity 0.2s, transform 0.15s',
    flexShrink: 0,
  },
};
