/**
 * Electron Main Process — AgentHub
 * 
 * This is the compiled-ready main process that:
 * 1. Creates the BrowserWindow pointing at Next.js dev or static export
 * 2. Registers IPC handlers for agent management, task submission, messaging
 * 3. Initializes the core engine (MessageBus, Registry, Orchestrator)
 * 4. Bridges agent output events to the renderer
 */
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { SessionStore } = require('./session-store.cjs');
const { MCPConfigManager } = require('./mcp-config.cjs');

// ═══════════════════════════════════════════════════════════
// Inline Core Engine (simplified for direct Electron use)
// Full TypeScript versions live in core/ for future build
// ═══════════════════════════════════════════════════════════

let crypto;
try { crypto = require('crypto'); } catch {}
function uid() { return crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }

// ─── MessageBus ───────────────────────────────────────────
class MessageBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(100);
    this._history = new Map();
  }

  send({ type, channel, channelType, from, to, content, metadata }) {
    const msg = { id: uid(), type, channel, channelType, from, to, content, metadata, timestamp: Date.now() };
    // History
    if (!this._history.has(channel)) this._history.set(channel, []);
    const h = this._history.get(channel);
    h.push(msg);
    if (h.length > 500) h.splice(0, h.length - 500);
    // Emit
    this.emit(`ch:${channel}`, msg);
    if (to) this.emit(`direct:${to}`, msg);
    this.emit('message', msg);
    return msg;
  }

  sendToGroup(gid, from, content, type = 'agent_response') {
    return this.send({ type, channel: `group:${gid}`, channelType: 'group', from, content });
  }
  sendDirect(from, to, content, type = 'agent_command') {
    return this.send({ type, channel: `direct:${from}-${to}`, channelType: 'direct', from, to, content });
  }
  sendToTask(tid, from, content, type = 'task_result') {
    return this.send({ type, channel: `task:${tid}`, channelType: 'task', from, content });
  }
  broadcast(from, content) {
    return this.send({ type: 'system_event', channel: 'broadcast', channelType: 'broadcast', from, content });
  }
  getHistory(channel, limit = 50) {
    return (this._history.get(channel) || []).slice(-limit);
  }
}

// ─── AgentWrapper ─────────────────────────────────────────
class AgentWrapper extends EventEmitter {
  constructor(config, bus) {
    super();
    this.id = uid();
    this.config = config;
    this.bus = bus;
    this.process = null;
    this.status = 'offline';
    this.outputBuffer = '';
    this.startTime = 0;
    this.metrics = { messagesProcessed: 0, tasksCompleted: 0, errorCount: 0 };

    // Listen for direct commands
    bus.on(`direct:${config.id}`, (msg) => {
      if (msg.type === 'agent_command') {
        this.sendPrompt(msg.content)
          .then(r => bus.sendDirect(config.id, msg.from, r, 'agent_response'))
          .catch(e => bus.sendDirect(config.id, msg.from, `Error: ${e.message}`, 'error'));
      }
    });
  }

  async start() {
    if (this.status === 'idle' || this.status === 'busy') return;
    this.status = 'starting';
    this.emit('status', this.status);

    try {
      this.process = spawn(this.config.command, this.config.args || [], {
        cwd: this.config.cwd || process.cwd(),
        env: { ...process.env, ...(this.config.env || {}) },
        shell: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      this.startTime = Date.now();

      this.process.stdout.on('data', (data) => {
        const text = data.toString();
        this.outputBuffer += text;
        this.emit('output', { type: 'text', content: text });
        this.bus.emit('agent:output', { agentId: this.config.id, output: text });

        // Heuristic: response complete when we see prompt indicators
        if (/\n>\s*$|\$\s*$|\n\n$|❯\s*$/.test(text)) {
          const full = this.outputBuffer.trim();
          this.outputBuffer = '';
          this.emit('response', full);
          this.status = 'idle';
          this.emit('status', this.status);
        }
      });

      this.process.stderr.on('data', (data) => {
        this.emit('stderr', data.toString());
        this.metrics.errorCount++;
      });

      this.process.on('exit', (code) => {
        this.status = 'offline';
        this.emit('status', this.status);
        this.emit('exit', code);
      });

      this.process.on('error', (err) => {
        this.status = 'error';
        this.emit('status', this.status);
        this.metrics.errorCount++;
      });

      this.status = 'idle';
      this.emit('status', this.status);
    } catch (e) {
      this.status = 'error';
      this.emit('status', this.status);
      throw e;
    }
  }

  async stop() {
    if (this.process) {
      try { this.process.stdin.write('/exit\n'); } catch {}
      await new Promise(r => {
        const t = setTimeout(() => { try { this.process.kill('SIGKILL'); } catch {} r(); }, 3000);
        this.process.on('exit', () => { clearTimeout(t); r(); });
      });
      this.process = null;
    }
    this.status = 'offline';
    this.emit('status', this.status);
  }

  sendPrompt(prompt, timeout = 120000) {
    if (!this.process?.stdin || this.status === 'offline')
      return Promise.reject(new Error(`Agent ${this.config.id} not running`));
    
    this.status = 'busy';
    this.emit('status', this.status);
    this.metrics.messagesProcessed++;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.removeAllListeners('response');
        this.status = 'idle';
        reject(new Error('Timeout'));
      }, timeout);

      this.once('response', (text) => {
        clearTimeout(timer);
        this.metrics.tasksCompleted++;
        resolve(text);
      });

      this.process.stdin.write(prompt + '\n');
    });
  }

  getInstance() {
    return {
      id: this.id, configId: this.config.id, status: this.status,
      pid: this.process?.pid, startedAt: this.startTime,
      metrics: { ...this.metrics, uptime: Date.now() - this.startTime },
    };
  }

  static async detect(config) {
    if (!config.autoDetect) return false;
    return new Promise(r => {
      const p = spawn(config.autoDetect.command, [], { shell: true, stdio: 'pipe' });
      p.on('exit', c => r(c === 0));
      p.on('error', () => r(false));
      setTimeout(() => { try { p.kill(); } catch {} r(false); }, 5000);
    });
  }
}

// ─── Agent Configs ────────────────────────────────────────
// Each agent defines how to run a one-shot prompt:
//   command + promptArgs(prompt) → spawns a process that outputs and exits
const AGENT_CONFIGS = [
  {
    id: 'claude-code', displayName: 'Claude Code',
    command: 'claude', args: ['-p'],
    // One-shot: claude -p "prompt"
    promptArgs: (prompt) => ['-p', prompt],
    capabilities: [
      { name: 'coding', tags: ['coding', 'refactoring'], priority: 95 },
      { name: 'reasoning', tags: ['reasoning', 'planning'], priority: 98 },
    ],
    autoDetect: { command: 'claude --version' },
    timeout: 180000,
  },
  {
    id: 'codex', displayName: 'OpenAI Codex',
    command: 'codex', args: [],
    promptArgs: (prompt) => ['--quiet', '--prompt', prompt],
    capabilities: [
      { name: 'coding', tags: ['coding'], priority: 85 },
      { name: 'execution', tags: ['execution', 'sandbox'], priority: 90 },
    ],
    autoDetect: { command: 'codex --version' },
    timeout: 120000,
  },
  {
    id: 'gemini-cli', displayName: 'Gemini CLI',
    command: 'gemini', args: [],
    promptArgs: (prompt) => ['-p', prompt],
    capabilities: [
      { name: 'coding', tags: ['coding'], priority: 88 },
      { name: 'multimodal', tags: ['vision', 'multimodal'], priority: 95 },
      { name: 'search', tags: ['search', 'research'], priority: 92 },
    ],
    autoDetect: { command: 'gemini --version' },
    timeout: 120000,
  },
  {
    id: 'opencode', displayName: 'OpenCode',
    command: 'opencode', args: [],
    promptArgs: (prompt) => ['-p', prompt],
    capabilities: [{ name: 'coding', tags: ['coding'], priority: 80 }],
    autoDetect: { command: 'opencode --version' },
    timeout: 120000,
  },
  {
    id: 'hermes', displayName: 'Hermes Agent',
    command: 'hermes', args: [],
    promptArgs: (prompt) => [prompt],
    capabilities: [{ name: 'automation', tags: ['automation'], priority: 85 }],
    autoDetect: { command: 'hermes --version' },
    timeout: 60000,
  },
];

// ─── Registry ─────────────────────────────────────────────
class AgentRegistry {
  constructor(bus) {
    this.bus = bus;
    this.configs = new Map();
    this.agents = new Map();
    AGENT_CONFIGS.forEach(c => this.configs.set(c.id, c));
  }

  async autoDetect() {
    const detected = [];
    for (const [id, config] of this.configs) {
      if (await AgentWrapper.detect(config)) detected.push(id);
    }
    return detected;
  }

  async startAgent(id) {
    const config = this.configs.get(id);
    if (!config) throw new Error(`Unknown: ${id}`);
    if (this.agents.has(id)) return this.agents.get(id);
    const w = new AgentWrapper(config, this.bus);
    await w.start();
    this.agents.set(id, w);
    return w;
  }

  async stopAgent(id) {
    const w = this.agents.get(id);
    if (w) { await w.stop(); this.agents.delete(id); }
  }

  getAgent(id) { return this.agents.get(id); }
  getRunning() { return Array.from(this.agents.values()).map(a => a.getInstance()); }
  getConfigs() { return Array.from(this.configs.values()); }
  /** IPC-safe configs (strip functions that can't be cloned) */
  getSerializableConfigs() {
    return this.getConfigs().map(c => {
      const { promptArgs, autoDetect, ...rest } = c;
      return rest;
    });
  }
  findByCapability(tag) {
    return this.getConfigs().filter(c => c.capabilities.some(cap => cap.tags.includes(tag)));
  }

  async shutdown() {
    await Promise.all(Array.from(this.agents.keys()).map(id => this.stopAgent(id)));
  }
}

// ─── Router ───────────────────────────────────────────────
const KEYWORDS = {
  code: ['coding'], implement: ['coding'], fix: ['coding'], debug: ['coding'],
  refactor: ['coding'], analyze: ['reasoning'], design: ['reasoning'],
  search: ['search'], find: ['search'], research: ['search'],
  review: ['review'], run: ['execution'], image: ['vision'],
};

class TaskRouter {
  constructor(registry) { this.registry = registry; }

  extractCaps(input) {
    const lower = input.toLowerCase();
    const tags = new Set();
    for (const [kw, caps] of Object.entries(KEYWORDS)) {
      if (lower.includes(kw)) caps.forEach(c => tags.add(c));
    }
    if (tags.size === 0) tags.add('coding');
    return [...tags];
  }

  route(task) {
    const tags = task.requiredCapabilities || this.extractCaps(task.input);
    let best = null, bestScore = 0;
    for (const c of this.registry.getConfigs()) {
      let score = 0;
      for (const t of tags) {
        const cap = c.capabilities.find(x => x.tags.includes(t));
        if (cap) score += cap.priority;
      }
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best
      ? { agentId: best.id, confidence: Math.min(bestScore / (tags.length * 100), 1) }
      : { agentId: 'claude-code', confidence: 0.3 };
  }
}

// ─── Orchestrator (M3: One-shot streaming) ───────────────
class TaskOrchestrator {
  constructor(bus, registry) {
    this.bus = bus;
    this.registry = registry;
    this.router = new TaskRouter(registry);
    this.tasks = new Map();
  }

  /**
   * Submit a prompt — spawns a one-shot CLI process, streams output,
   * and sends chunks to the renderer via onChunk callback.
   */
  async submit(input, preferredAgent, onChunk) {
    const caps = this.router.extractCaps(input);
    const task = {
      id: uid(), title: input.slice(0, 60), description: input,
      status: 'pending', input, requiredCapabilities: caps,
      assignedAgent: preferredAgent, createdAt: Date.now(),
    };
    this.tasks.set(task.id, task);

    // Route to best agent
    const route = preferredAgent
      ? { agentId: preferredAgent, confidence: 1 }
      : this.router.route(task);
    task.assignedAgent = route.agentId;
    task.status = 'running';
    task.startedAt = Date.now();

    const config = this.registry.configs.get(route.agentId);
    if (!config) {
      task.status = 'failed'; task.error = `Unknown agent: ${route.agentId}`;
      return task;
    }

    // Build one-shot command args
    const args = config.promptArgs ? config.promptArgs(input) : [input];
    console.log(`[AgentHub] Spawning: ${config.command} ${args.join(' ').slice(0, 80)}...`);

    return new Promise((resolve) => {
      let output = '';
      let proc;
      try {
        proc = spawn(config.command, args, {
          cwd: process.cwd(),
          env: { ...process.env, ...(config.env || {}) },
          shell: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (e) {
        task.status = 'failed'; task.error = e.message;
        resolve(task);
        return;
      }

      // Stream stdout chunks
      proc.stdout.on('data', (data) => {
        const chunk = data.toString();
        output += chunk;
        if (onChunk) onChunk(chunk, route.agentId);
      });

      // Capture stderr (don't treat as fatal)
      proc.stderr.on('data', (data) => {
        const errText = data.toString();
        // Filter out progress/spinner noise
        if (!/^[\s⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]*$/.test(errText.trim())) {
          console.log(`[${route.agentId}] stderr:`, errText.slice(0, 200));
        }
      });

      // Timeout
      const timer = setTimeout(() => {
        try { proc.kill(); } catch {}
        task.status = 'failed'; task.error = 'Timeout';
        task.completedAt = Date.now();
        resolve(task);
      }, config.timeout || 120000);

      // Process exit
      proc.on('exit', (code) => {
        clearTimeout(timer);
        task.output = output.trim();
        task.status = code === 0 || output.trim() ? 'completed' : 'failed';
        if (!task.output && code !== 0) task.error = `Exited with code ${code}`;
        task.completedAt = Date.now();
        console.log(`[AgentHub] ${route.agentId} finished (${Date.now() - task.startedAt}ms, ${output.length} chars)`);
        resolve(task);
      });

      proc.on('error', (err) => {
        clearTimeout(timer);
        task.status = 'failed'; task.error = err.message;
        task.completedAt = Date.now();
        resolve(task);
      });
    });
  }

  async delegate(fromId, toId, instruction, onChunk) {
    return this.submit(instruction, toId, onChunk);
  }

  getTasks() { return [...this.tasks.values()]; }
  getActive() { return this.getTasks().filter(t => t.status === 'running' || t.status === 'assigned'); }
}


// ═══════════════════════════════════════════════════════════
// Electron Application
// ═══════════════════════════════════════════════════════════

let mainWindow = null;
const bus = new MessageBus();
const registry = new AgentRegistry(bus);
const orchestrator = new TaskOrchestrator(bus, registry);
let store = null;  // initialized after app.whenReady
let mcpManager = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920,
    minWidth: 1000, minHeight: 700,
    title: 'AgentHub',
    backgroundColor: '#08081a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    frame: true,
    show: false,
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Dev or production
  const isDev = !app.isPackaged;
  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    // mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../out/index.html'));
  }
}

// ─── IPC Handlers ─────────────────────────────────────────

// Agents
ipcMain.handle('agents:list', () => registry.getSerializableConfigs());
ipcMain.handle('agents:running', () => registry.getRunning());
ipcMain.handle('agents:detect', () => registry.autoDetect());
ipcMain.handle('agents:start', async (_, id) => {
  const w = await registry.startAgent(id);
  // Forward output to renderer
  w.on('output', (o) => mainWindow?.webContents.send('agent:output', { agentId: id, ...o }));
  w.on('status', (s) => mainWindow?.webContents.send('agent:status', { agentId: id, status: s }));
  return w.getInstance();
});
ipcMain.handle('agents:stop', (_, id) => registry.stopAgent(id));

// Tasks — M3: streaming output
ipcMain.handle('task:submit', async (_, input, agent) => {
  // Notify renderer that agent is thinking
  const thinkingMsg = bus.sendToGroup('default', 'system',
    `⏳ 正在路由到最优 Agent...`, 'agent_thinking');
  mainWindow?.webContents.send('message:received', thinkingMsg);

  // Stream chunks to renderer in real-time
  let streamMsgId = null;
  const onChunk = (chunk, agentId) => {
    if (!streamMsgId) {
      // First chunk — create a new streaming message
      streamMsgId = uid();
      mainWindow?.webContents.send('agent:stream-start', {
        id: streamMsgId, agentId, timestamp: Date.now()
      });
    }
    mainWindow?.webContents.send('agent:stream-chunk', {
      id: streamMsgId, agentId, chunk
    });
  };

  const task = await orchestrator.submit(input, agent, onChunk);

  // Signal stream end
  if (streamMsgId) {
    mainWindow?.webContents.send('agent:stream-end', {
      id: streamMsgId, agentId: task.assignedAgent
    });
  }

  // Send final complete message to group
  if (task.output) {
    const msg = bus.sendToGroup('default', task.assignedAgent, task.output, 'agent_response');
    mainWindow?.webContents.send('message:received', msg);
    // M4: Persist message and task
    if (store) {
      store.saveMessage({ ...msg, sessionId: 'default', sender: msg.from });
      store.saveTask(task);
      store.recordAgentUsage(task.assignedAgent, 'completed', task.completedAt - task.startedAt);
    }
  } else if (task.error) {
    const msg = bus.sendToGroup('default', 'system', `❌ ${task.error}`, 'error');
    mainWindow?.webContents.send('message:received', msg);
    if (store) {
      store.saveMessage({ ...msg, sessionId: 'default', sender: msg.from });
      store.saveTask(task);
      store.recordAgentUsage(task.assignedAgent, 'failed', 0);
    }
  }
  return task;
});
ipcMain.handle('task:delegate', (_, from, to, inst) => orchestrator.delegate(from, to, inst));
ipcMain.handle('task:list', () => orchestrator.getTasks());
ipcMain.handle('task:active', () => orchestrator.getActive());

// Messages — M4: persist to SQLite
ipcMain.handle('message:send-group', (_, gid, content) => {
  const msg = bus.sendToGroup(gid, 'user', content, 'user_input');
  if (store) store.saveMessage({ ...msg, sessionId: gid, sender: msg.from });
  return msg;
});
ipcMain.handle('message:history', (_, channel, limit) => {
  // Try SQLite first, fall back to in-memory
  if (store) {
    const sessionId = channel.replace('group:', '');
    const msgs = store.getMessages(sessionId, limit);
    if (msgs.length > 0) return msgs;
  }
  return bus.getHistory(channel, limit);
});

// ─── M4: Sessions ────────────────────────────────────────
ipcMain.handle('session:list', () => store?.getSessions() || []);
ipcMain.handle('session:create', (_, id, name, type, members) => {
  return store?.createSession(id, name, type, members);
});
ipcMain.handle('session:get', (_, id) => store?.getSession(id));
ipcMain.handle('session:messages', (_, sessionId, limit) => {
  return store?.getMessages(sessionId, limit) || [];
});

// ─── M4: MCP Config ─────────────────────────────────────
ipcMain.handle('mcp:discover', async () => {
  if (!mcpManager) return { total: 0, servers: [] };
  return mcpManager.getSummary();
});
ipcMain.handle('mcp:list', async () => {
  if (!mcpManager) return {};
  return mcpManager.getAllServers();
});
ipcMain.handle('mcp:add', (_, name, config) => {
  return mcpManager?.addServer(name, config);
});
ipcMain.handle('mcp:remove', (_, name) => {
  mcpManager?.removeServer(name);
});
ipcMain.handle('mcp:toggle', (_, name, enabled) => {
  mcpManager?.toggleServer(name, enabled);
});

// ─── M4: Stats ──────────────────────────────────────────
ipcMain.handle('stats:tasks', () => store?.getTaskStats() || {});
ipcMain.handle('stats:agents', (_, days) => store?.getAgentStats(days) || []);
ipcMain.handle('stats:tasks-history', (_, limit) => store?.getTasks(limit) || []);

// ─── App lifecycle ────────────────────────────────────────
app.whenReady().then(async () => {
  // Initialize SQLite store
  try {
    store = new SessionStore();
    store.createSession('default', '协作空间', 'group', []);
    console.log('[AgentHub] SQLite store initialized');
  } catch (e) {
    console.error('[AgentHub] SQLite init failed:', e.message);
  }

  // Initialize MCP config manager
  try {
    mcpManager = new MCPConfigManager(store);
    const mcpSummary = await mcpManager.getSummary();
    console.log(`[AgentHub] MCP servers discovered: ${mcpSummary.total} (${mcpSummary.sources.join(', ')})`);
  } catch (e) {
    console.error('[AgentHub] MCP init failed:', e.message);
  }

  createWindow();
  const detected = await registry.autoDetect();
  console.log('[AgentHub] Detected agents:', detected);
  mainWindow?.webContents.once('did-finish-load', () => {
    mainWindow?.webContents.send('agents:detected', detected);
  });
});

app.on('window-all-closed', async () => {
  await registry.shutdown();
  store?.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
