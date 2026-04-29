/**
 * TaskOrchestrator — 任务编排器
 * 分析、拆分、调度、聚合任务
 */
import { v4 as uuid } from 'uuid';
import type { Task, TaskDAG } from './types';
import { MessageBus } from './message-bus';
import { AgentRegistry } from './registry';
import { TaskRouter } from './router';

export class TaskOrchestrator {
  private tasks = new Map<string, Task>();
  private router: TaskRouter;

  constructor(private bus: MessageBus, private registry: AgentRegistry) {
    this.router = new TaskRouter(registry);
  }

  /**
   * Submit user input → analyze → route → execute
   */
  async submit(input: string, preferredAgent?: string): Promise<Task> {
    const task = this.router.createTask(input);
    if (preferredAgent) task.assignedAgent = preferredAgent;
    this.tasks.set(task.id, task);
    this.bus.emitEvent('task:created', task, 'orchestrator');

    if (task.complexity === 'complex') {
      return this.executeDAG(task);
    }
    return this.executeSingle(task);
  }

  /**
   * Execute a single task
   */
  private async executeSingle(task: Task): Promise<Task> {
    const route = this.router.route(task, task.assignedAgent ? 'preference' : 'capability-match');
    task.assignedAgent = route.agentId;
    task.status = 'assigned';
    this.bus.emitEvent('task:assigned', { taskId: task.id, agentId: route.agentId, confidence: route.confidence }, 'orchestrator');

    // Ensure agent is running
    const agent = this.registry.getAgent(route.agentId) || await this.registry.startAgent(route.agentId);
    task.status = 'running';
    task.startedAt = Date.now();

    try {
      task.output = await agent.sendPrompt(task.input, task.timeout);
      task.status = 'completed';
      task.completedAt = Date.now();
      this.bus.emitEvent('task:completed', task, 'orchestrator');
      this.bus.sendToTask(task.id, route.agentId, task.output, 'task_result');
    } catch (error) {
      task.status = 'failed';
      task.error = (error as Error).message;
      task.completedAt = Date.now();
      this.bus.emitEvent('task:failed', task, 'orchestrator');
    }

    return task;
  }

  /**
   * Build and execute a task DAG for complex tasks
   */
  private async executeDAG(rootTask: Task): Promise<Task> {
    // Split into subtasks (simplified heuristic)
    const subtasks = this.splitTask(rootTask);

    // Execute subtasks in dependency order
    const results: string[] = [];
    for (const sub of subtasks) {
      this.tasks.set(sub.id, sub);
      rootTask.subtasks.push(sub.id);
      const completed = await this.executeSingle(sub);
      if (completed.output) results.push(completed.output);
    }

    // Aggregate results
    rootTask.output = results.join('\n---\n');
    rootTask.status = 'completed';
    rootTask.completedAt = Date.now();
    this.bus.emitEvent('task:completed', rootTask, 'orchestrator');
    return rootTask;
  }

  /**
   * Split a complex task into subtasks
   */
  private splitTask(task: Task): Task[] {
    const lines = task.input.split(/[.。;；\n]/).filter(l => l.trim().length > 10);
    if (lines.length <= 1) return [task]; // Cannot split further

    return lines.map((line, i) => ({
      id: uuid(),
      title: `Subtask ${i + 1}: ${line.trim().slice(0, 40)}...`,
      description: line.trim(),
      status: 'pending' as const,
      priority: task.priority,
      complexity: 'simple' as const,
      requiredCapabilities: this.router.extractCapabilities(line),
      parentTask: task.id,
      subtasks: [],
      dependencies: i > 0 ? [lines[i - 1]] : [],
      input: line.trim(),
      createdAt: Date.now(),
      timeout: 60000,
    }));
  }

  /**
   * Inter-agent delegation: Agent A asks Agent B to do something
   */
  async delegate(fromAgent: string, toAgent: string, instruction: string): Promise<string> {
    const task = this.router.createTask(instruction);
    task.assignedAgent = toAgent;
    this.tasks.set(task.id, task);

    this.bus.sendDirect(fromAgent, toAgent, instruction, 'agent_command');

    return new Promise((resolve, reject) => {
      const subId = this.bus.subscribeDirect(fromAgent, (msg) => {
        if (msg.from === toAgent && msg.type === 'agent_response') {
          this.bus.unsubscribe(subId);
          resolve(msg.content);
        }
      });
      setTimeout(() => { this.bus.unsubscribe(subId); reject(new Error('Delegation timeout')); }, task.timeout);
    });
  }

  // ─── Query ─────────────────────────────────────────────

  getTask(id: string): Task | undefined { return this.tasks.get(id); }
  getAllTasks(): Task[] { return Array.from(this.tasks.values()); }
  getActiveTasks(): Task[] { return this.getAllTasks().filter(t => t.status === 'running' || t.status === 'assigned'); }
}
