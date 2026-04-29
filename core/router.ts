/**
 * TaskRouter — 任务路由引擎
 * 根据任务特征将任务分配给最合适的 Agent
 */
import { v4 as uuid } from 'uuid';
import type { Task, TaskComplexity, RoutingStrategy, AgentConfig } from './types';
import { AgentRegistry } from './registry';

interface RoutingResult {
  agentId: string;
  confidence: number;   // 0-1
  reason: string;
}

// Keyword → capability tag mapping
const KEYWORD_MAP: Record<string, string[]> = {
  // Coding
  'code': ['coding'], 'implement': ['coding'], 'fix': ['coding'], 'debug': ['coding'],
  'refactor': ['coding', 'refactoring'], 'test': ['coding'],
  // Reasoning
  'analyze': ['reasoning'], 'design': ['reasoning', 'planning'], 'plan': ['reasoning'],
  'evaluate': ['reasoning'], 'compare': ['reasoning'],
  // Search / Research
  'search': ['search'], 'find': ['search'], 'research': ['research', 'search'],
  // Review
  'review': ['review'], 'audit': ['review', 'security'],
  // Execution
  'run': ['execution'], 'execute': ['execution'], 'deploy': ['execution'],
  // Vision
  'image': ['vision', 'multimodal'], 'screenshot': ['vision'],
};

export class TaskRouter {
  constructor(private registry: AgentRegistry) {}

  /**
   * Route a task to the best agent
   */
  route(task: Task, strategy: RoutingStrategy = 'capability-match'): RoutingResult {
    switch (strategy) {
      case 'capability-match': return this.capabilityMatch(task);
      case 'load-balance': return this.loadBalance(task);
      case 'preference': return this.preferenceRoute(task);
      case 'round-robin': return this.roundRobin(task);
      default: return this.capabilityMatch(task);
    }
  }

  /**
   * Analyze task complexity based on content
   */
  analyzeComplexity(input: string): TaskComplexity {
    const words = input.split(/\s+/).length;
    const hasMultipleSteps = /\b(then|after|next|also|and then)\b/i.test(input);
    const hasConditionals = /\b(if|unless|depending|based on)\b/i.test(input);
    const mentionsFiles = (input.match(/\b\w+\.\w{1,5}\b/g) || []).length;

    let score = 0;
    if (words > 100) score += 2;
    else if (words > 30) score += 1;
    if (hasMultipleSteps) score += 2;
    if (hasConditionals) score += 1;
    if (mentionsFiles > 3) score += 1;

    if (score >= 4) return 'complex';
    if (score >= 2) return 'medium';
    return 'simple';
  }

  /**
   * Extract required capability tags from task description
   */
  extractCapabilities(input: string): string[] {
    const lower = input.toLowerCase();
    const tags = new Set<string>();
    for (const [keyword, caps] of Object.entries(KEYWORD_MAP)) {
      if (lower.includes(keyword)) caps.forEach(c => tags.add(c));
    }
    if (tags.size === 0) tags.add('coding'); // Default
    return Array.from(tags);
  }

  /**
   * Create a task from user input
   */
  createTask(input: string): Task {
    const complexity = this.analyzeComplexity(input);
    const capabilities = this.extractCapabilities(input);
    return {
      id: uuid(),
      title: input.slice(0, 60) + (input.length > 60 ? '...' : ''),
      description: input,
      status: 'pending',
      priority: 'normal',
      complexity,
      requiredCapabilities: capabilities,
      subtasks: [],
      dependencies: [],
      input,
      createdAt: Date.now(),
      timeout: complexity === 'complex' ? 300000 : complexity === 'medium' ? 120000 : 60000,
    };
  }

  // ─── Routing Strategies ────────────────────────────────

  private capabilityMatch(task: Task): RoutingResult {
    const tags = task.requiredCapabilities;
    let bestAgent: AgentConfig | undefined;
    let bestScore = 0;

    for (const config of this.registry.getConfigs()) {
      let score = 0;
      for (const tag of tags) {
        const cap = config.capabilities.find(c => c.tags.includes(tag));
        if (cap) score += cap.priority;
      }
      if (score > bestScore) { bestScore = score; bestAgent = config; }
    }

    if (!bestAgent) {
      return { agentId: 'claude-code', confidence: 0.3, reason: 'Fallback: no matching capability' };
    }
    return {
      agentId: bestAgent.id,
      confidence: Math.min(bestScore / (tags.length * 100), 1),
      reason: `Best match for [${tags.join(', ')}]`,
    };
  }

  private loadBalance(task: Task): RoutingResult {
    const running = this.registry.getRunningAgents();
    const idle = running.filter(a => a.status === 'idle');
    if (idle.length > 0) {
      const agent = idle.sort((a, b) => a.metrics.messagesProcessed - b.metrics.messagesProcessed)[0];
      return { agentId: agent.configId, confidence: 0.7, reason: 'Least loaded idle agent' };
    }
    return this.capabilityMatch(task); // Fallback
  }

  private preferenceRoute(task: Task): RoutingResult {
    if (task.assignedAgent) {
      return { agentId: task.assignedAgent, confidence: 1, reason: 'User preference' };
    }
    return this.capabilityMatch(task);
  }

  private roundRobin(task: Task): RoutingResult {
    const configs = this.registry.getConfigs();
    const idx = Math.floor(Date.now() / 1000) % configs.length;
    return { agentId: configs[idx].id, confidence: 0.5, reason: 'Round-robin' };
  }
}
