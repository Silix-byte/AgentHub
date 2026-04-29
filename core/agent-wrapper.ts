/**
 * AgentWrapper — 智能体进程封装器
 * 将 CLI 智能体封装为统一接口
 */
import { ChildProcess, spawn } from 'child_process';
import { EventEmitter } from 'events';
import { v4 as uuid } from 'uuid';
import type { AgentConfig, AgentInstance, AgentStatus, AgentMetrics, Message } from './types';
import { MessageBus } from './message-bus';

function parseOutput(raw: string) {
  if (raw.includes('Error:')) return { type: 'error' as const, content: raw };
  if (raw.includes('```')) return { type: 'code' as const, content: raw };
  if (raw.includes('Thinking')) return { type: 'thinking' as const, content: raw };
  return { type: 'text' as const, content: raw };
}

export class AgentWrapper extends EventEmitter {
  readonly instanceId = uuid();
  private process: ChildProcess | null = null;
  private status: AgentStatus = 'offline';
  private outputBuffer = '';
  private startTime = 0;
  private lastActivity = 0;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private metrics: AgentMetrics = {
    messagesProcessed: 0, tasksCompleted: 0,
    averageResponseTime: 0, errorCount: 0, uptime: 0,
  };
  private pending = new Map<string, {
    resolve: (v: string) => void;
    reject: (e: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();

  constructor(private config: AgentConfig, private bus: MessageBus) {
    super();
    bus.subscribeDirect(config.id, (msg) => this.onDirectMessage(msg));
  }

  async start(): Promise<void> {
    if (this.status === 'idle' || this.status === 'busy') return;
    this.setStatus('starting');
    try {
      this.process = spawn(this.config.command, this.config.args, {
        cwd: this.config.cwd || process.cwd(),
        env: { ...process.env, ...this.config.env },
        shell: true, stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.startTime = Date.now();
      this.wireProcess();
      this.healthTimer = setInterval(() => this.healthCheck(), 30000);
      this.setStatus('idle');
      this.bus.emitEvent('agent:started', { agentId: this.config.id, pid: this.process.pid }, this.config.id);
    } catch (e) {
      this.setStatus('error');
      throw e;
    }
  }

  async stop(): Promise<void> {
    if (this.healthTimer) clearInterval(this.healthTimer);
    if (this.process) {
      this.process.stdin?.write('/exit\n');
      await new Promise<void>(r => {
        const t = setTimeout(() => { this.process?.kill('SIGKILL'); r(); }, 5000);
        this.process?.on('exit', () => { clearTimeout(t); r(); });
      });
      this.process = null;
    }
    this.setStatus('offline');
  }

  async sendPrompt(prompt: string, timeout?: number): Promise<string> {
    if (!this.process?.stdin || this.status === 'offline')
      throw new Error(`Agent ${this.config.id} not running`);
    const id = uuid();
    const ms = timeout || this.config.timeout;
    this.setStatus('busy');
    this.lastActivity = Date.now();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.setStatus('idle');
        reject(new Error(`Timeout after ${ms}ms`));
      }, ms);
      this.pending.set(id, { resolve, reject, timer });
      this.process!.stdin!.write(prompt + '\n');
      this.metrics.messagesProcessed++;
    });
  }

  private wireProcess() {
    if (!this.process) return;
    this.process.stdout?.on('data', (d: Buffer) => {
      const raw = d.toString();
      this.outputBuffer += raw;
      this.lastActivity = Date.now();
      this.emit('output', parseOutput(raw));
      this.bus.emitEvent('agent:output', { agentId: this.config.id, output: raw }, this.config.id);
      if (/\n>\s*$|\$ $|\n\n$/.test(raw)) {
        this.resolveFirst(this.outputBuffer.trim());
        this.outputBuffer = '';
        this.setStatus('idle');
      }
    });
    this.process.stderr?.on('data', (d: Buffer) => { this.emit('error_output', d.toString()); this.metrics.errorCount++; });
    this.process.on('exit', (code) => { this.setStatus('offline'); this.rejectAll(code); });
    this.process.on('error', () => { this.setStatus('error'); this.metrics.errorCount++; });
  }

  private resolveFirst(output: string) {
    const [id] = this.pending.keys();
    if (id) { const cb = this.pending.get(id)!; clearTimeout(cb.timer); cb.resolve(output); this.pending.delete(id); this.metrics.tasksCompleted++; }
  }
  private rejectAll(code: number | null) {
    for (const [, cb] of this.pending) { clearTimeout(cb.timer); cb.reject(new Error(`Exited ${code}`)); }
    this.pending.clear();
  }
  private onDirectMessage(msg: Message) {
    if (msg.type === 'agent_command') {
      this.sendPrompt(msg.content).then(r => this.bus.sendDirect(this.config.id, msg.from, r, 'agent_response'))
        .catch(e => this.bus.sendDirect(this.config.id, msg.from, `Error: ${e.message}`, 'error'));
    }
  }
  private healthCheck() {
    if (!this.process || this.process.exitCode !== null) this.setStatus('offline');
  }
  private setStatus(s: AgentStatus) { this.status = s; this.emit('status_change', s); }
  getStatus() { return this.status; }
  getConfig() { return this.config; }
  getInstance(): AgentInstance {
    return { id: this.instanceId, configId: this.config.id, status: this.status, pid: this.process?.pid,
      startedAt: this.startTime, lastActivity: this.lastActivity, metrics: { ...this.metrics, uptime: Date.now() - this.startTime } };
  }
  static async detectAgent(config: AgentConfig): Promise<boolean> {
    if (!config.autoDetect) return false;
    return new Promise(r => {
      const p = spawn(config.autoDetect!.command, [], { shell: true, stdio: 'pipe' });
      p.on('exit', c => r(c === 0)); p.on('error', () => r(false));
      setTimeout(() => { p.kill(); r(false); }, 5000);
    });
  }
}
