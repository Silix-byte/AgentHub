/**
 * AgentRegistry — 智能体注册中心
 * 管理所有Agent的注册、发现、生命周期
 */
import { AgentWrapper } from './agent-wrapper';
import { MessageBus } from './message-bus';
import type { AgentConfig, AgentInstance } from './types';

// Default agent configurations
const DEFAULT_AGENTS: AgentConfig[] = [
  {
    id: 'claude-code', name: 'claude-code', displayName: 'Claude Code',
    command: 'claude', args: ['--print'], env: {},
    capabilities: [
      { name: 'coding', description: 'Expert code generation', tags: ['coding', 'refactoring'], priority: 95 },
      { name: 'reasoning', description: 'Complex logical reasoning', tags: ['reasoning', 'planning'], priority: 98 },
      { name: 'review', description: 'Code review', tags: ['review', 'security'], priority: 90 },
    ],
    autoDetect: { command: 'claude --version', versionFlag: '--version' },
    maxConcurrent: 3, timeout: 120000, usePty: true,
  },
  {
    id: 'codex', name: 'codex', displayName: 'OpenAI Codex',
    command: 'codex', args: [], env: {},
    capabilities: [
      { name: 'coding', description: 'Code generation', tags: ['coding'], priority: 85 },
      { name: 'execution', description: 'Run code safely', tags: ['execution', 'sandbox'], priority: 90 },
    ],
    autoDetect: { command: 'codex --version', versionFlag: '--version' },
    maxConcurrent: 2, timeout: 90000, usePty: true,
  },
  {
    id: 'gemini-cli', name: 'gemini-cli', displayName: 'Gemini CLI',
    command: 'gemini', args: [], env: {},
    capabilities: [
      { name: 'coding', description: 'Code generation', tags: ['coding'], priority: 88 },
      { name: 'multimodal', description: 'Image understanding', tags: ['vision', 'multimodal'], priority: 95 },
      { name: 'search', description: 'Web search', tags: ['search', 'research'], priority: 92 },
    ],
    autoDetect: { command: 'gemini --version', versionFlag: '--version' },
    maxConcurrent: 2, timeout: 90000, usePty: true,
  },
  {
    id: 'opencode', name: 'opencode', displayName: 'OpenCode',
    command: 'opencode', args: [], env: {},
    capabilities: [
      { name: 'coding', description: 'Code generation', tags: ['coding'], priority: 80 },
    ],
    autoDetect: { command: 'opencode --version', versionFlag: '--version' },
    maxConcurrent: 2, timeout: 90000, usePty: false,
  },
  {
    id: 'hermes', name: 'hermes', displayName: 'Hermes Agent',
    command: 'hermes', args: [], env: {},
    capabilities: [
      { name: 'automation', description: 'Task automation', tags: ['automation', 'scripting'], priority: 85 },
    ],
    autoDetect: { command: 'hermes --version', versionFlag: '--version' },
    maxConcurrent: 1, timeout: 60000, usePty: false,
  },
];

export class AgentRegistry {
  private agents = new Map<string, AgentWrapper>();
  private configs = new Map<string, AgentConfig>();

  constructor(private bus: MessageBus) {
    DEFAULT_AGENTS.forEach(c => this.configs.set(c.id, c));
  }

  /** Register a new agent config */
  register(config: AgentConfig): void {
    this.configs.set(config.id, config);
    this.bus.emitEvent('agent:registered', { agentId: config.id }, 'registry');
  }

  /** Auto-detect all installed agents */
  async autoDetect(): Promise<string[]> {
    const detected: string[] = [];
    for (const [id, config] of this.configs) {
      if (await AgentWrapper.detectAgent(config)) {
        detected.push(id);
      }
    }
    return detected;
  }

  /** Start an agent */
  async startAgent(id: string): Promise<AgentWrapper> {
    const config = this.configs.get(id);
    if (!config) throw new Error(`Unknown agent: ${id}`);
    if (this.agents.has(id)) return this.agents.get(id)!;

    const wrapper = new AgentWrapper(config, this.bus);
    await wrapper.start();
    this.agents.set(id, wrapper);
    return wrapper;
  }

  /** Stop an agent */
  async stopAgent(id: string): Promise<void> {
    const wrapper = this.agents.get(id);
    if (wrapper) { await wrapper.stop(); this.agents.delete(id); }
  }

  /** Get a running agent */
  getAgent(id: string): AgentWrapper | undefined {
    return this.agents.get(id);
  }

  /** Get all running agents */
  getRunningAgents(): AgentInstance[] {
    return Array.from(this.agents.values()).map(a => a.getInstance());
  }

  /** Get all registered configs */
  getConfigs(): AgentConfig[] {
    return Array.from(this.configs.values());
  }

  /** Find agents by capability tag */
  findByCapability(tag: string): AgentConfig[] {
    return Array.from(this.configs.values()).filter(c =>
      c.capabilities.some(cap => cap.tags.includes(tag))
    );
  }

  /** Get best agent for a capability */
  getBestForCapability(tag: string): AgentConfig | undefined {
    const candidates = this.findByCapability(tag);
    return candidates.sort((a, b) => {
      const aPri = a.capabilities.find(c => c.tags.includes(tag))?.priority || 0;
      const bPri = b.capabilities.find(c => c.tags.includes(tag))?.priority || 0;
      return bPri - aPri;
    })[0];
  }

  /** Shutdown all */
  async shutdown(): Promise<void> {
    await Promise.all(Array.from(this.agents.keys()).map(id => this.stopAgent(id)));
  }
}
