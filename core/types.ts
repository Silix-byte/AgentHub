/**
 * AgentHub Core Type Definitions
 * 多智能体协作平台 — 核心类型系统
 */

// ======================== Agent Types ========================

export type AgentStatus = 'idle' | 'busy' | 'error' | 'offline' | 'starting';

export interface AgentCapability {
  name: string;
  description: string;
  tags: string[];          // e.g. ['coding', 'reasoning', 'search']
  priority: number;        // 0-100, higher = better at this capability
}

export interface AgentConfig {
  id: string;
  name: string;
  displayName: string;
  command: string;         // CLI command, e.g. 'claude', 'codex'
  args: string[];          // Default arguments
  env?: Record<string, string>;
  cwd?: string;
  capabilities: AgentCapability[];
  autoDetect?: {           // Auto-detection config
    command: string;       // e.g. 'which claude'
    versionFlag: string;   // e.g. '--version'
  };
  maxConcurrent: number;   // Max concurrent sessions
  timeout: number;         // Response timeout (ms)
  usePty: boolean;         // Use pseudo-terminal
}

export interface AgentInstance {
  id: string;
  configId: string;
  status: AgentStatus;
  pid?: number;
  startedAt: number;
  lastActivity: number;
  currentTask?: string;
  metrics: AgentMetrics;
}

export interface AgentMetrics {
  messagesProcessed: number;
  tasksCompleted: number;
  averageResponseTime: number;
  errorCount: number;
  uptime: number;
}

// ======================== Message Types ========================

export type MessageType =
  | 'user_input'       // User message
  | 'agent_response'   // Agent output
  | 'agent_thinking'   // Agent intermediate thinking
  | 'system_event'     // System notification
  | 'task_assign'      // Task assignment
  | 'task_result'      // Task completion result
  | 'agent_command'    // Inter-agent command
  | 'error';           // Error message

export type ChannelType = 'broadcast' | 'group' | 'direct' | 'task';

export interface Message {
  id: string;
  type: MessageType;
  channel: string;        // Channel identifier
  channelType: ChannelType;
  from: string;           // Sender ID ('user' | agentId | 'system')
  to?: string;            // Target ID (for direct messages)
  content: string;
  metadata?: Record<string, unknown>;
  timestamp: number;
  replyTo?: string;       // Parent message ID
  attachments?: Attachment[];
}

export interface Attachment {
  type: 'file' | 'image' | 'code' | 'json';
  name: string;
  content: string;
  mimeType?: string;
}

// ======================== Task Types ========================

export type TaskStatus = 'pending' | 'assigned' | 'running' | 'completed' | 'failed' | 'cancelled';
export type TaskPriority = 'low' | 'normal' | 'high' | 'critical';
export type TaskComplexity = 'simple' | 'medium' | 'complex';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  complexity: TaskComplexity;
  assignedAgent?: string;
  requiredCapabilities: string[];
  parentTask?: string;      // For sub-tasks
  subtasks: string[];
  dependencies: string[];   // Task IDs this depends on
  input: string;
  output?: string;
  error?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  timeout: number;
}

export interface TaskDAG {
  id: string;
  rootTask: string;
  tasks: Map<string, Task>;
  edges: Array<{ from: string; to: string }>;
}

// ======================== Group / Session Types ========================

export interface AgentGroup {
  id: string;
  name: string;
  description?: string;
  members: string[];       // Agent IDs
  leader?: string;         // Leader agent ID
  channel: string;         // Associated message channel
  createdAt: number;
  context: GroupContext;
}

export interface GroupContext {
  sharedFiles: string[];
  workingDirectory: string;
  objective: string;
  history: Message[];
}

export interface Session {
  id: string;
  name: string;
  agents: string[];
  group?: string;
  messages: Message[];
  tasks: string[];
  createdAt: number;
  updatedAt: number;
}

// ======================== Event Types ========================

export type EventType =
  | 'agent:registered'
  | 'agent:started'
  | 'agent:stopped'
  | 'agent:error'
  | 'agent:output'
  | 'task:created'
  | 'task:assigned'
  | 'task:completed'
  | 'task:failed'
  | 'group:created'
  | 'group:member_joined'
  | 'group:member_left'
  | 'message:sent'
  | 'message:received';

export interface SystemEvent {
  type: EventType;
  payload: unknown;
  timestamp: number;
  source: string;
}

// ======================== Router Types ========================

export type RoutingStrategy = 'capability-match' | 'load-balance' | 'preference' | 'chain' | 'round-robin';

export interface RoutingRule {
  id: string;
  name: string;
  strategy: RoutingStrategy;
  conditions: RoutingCondition[];
  targetAgent?: string;       // For preference strategy
  chainOrder?: string[];      // For chain strategy
}

export interface RoutingCondition {
  field: string;              // e.g. 'complexity', 'tags', 'content'
  operator: 'eq' | 'contains' | 'gt' | 'lt' | 'regex';
  value: string | number;
}

// ======================== MCP Types ========================

export type McpTransport = 'stdio' | 'sse' | 'http';

export interface McpServerConfig {
  name: string;
  transport: McpTransport;
  command?: string;           // For stdio
  url?: string;               // For sse/http
  args?: string[];
  env?: Record<string, string>;
  enabled: boolean;
}
