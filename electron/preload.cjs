/**
 * Electron Preload — Secure IPC Bridge (M4)
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('agentHub', {
  agents: {
    list: () => ipcRenderer.invoke('agents:list'),
    running: () => ipcRenderer.invoke('agents:running'),
    detect: () => ipcRenderer.invoke('agents:detect'),
    start: (id) => ipcRenderer.invoke('agents:start', id),
    stop: (id) => ipcRenderer.invoke('agents:stop', id),
  },
  tasks: {
    submit: (input, agent) => ipcRenderer.invoke('task:submit', input, agent),
    delegate: (from, to, inst) => ipcRenderer.invoke('task:delegate', from, to, inst),
    list: () => ipcRenderer.invoke('task:list'),
    active: () => ipcRenderer.invoke('task:active'),
  },
  messages: {
    sendToGroup: (gid, content) => ipcRenderer.invoke('message:send-group', gid, content),
    getHistory: (channel, limit) => ipcRenderer.invoke('message:history', channel, limit),
  },
  // M4: Sessions
  sessions: {
    list: () => ipcRenderer.invoke('session:list'),
    create: (id, name, type, members) => ipcRenderer.invoke('session:create', id, name, type, members),
    get: (id) => ipcRenderer.invoke('session:get', id),
    messages: (sessionId, limit) => ipcRenderer.invoke('session:messages', sessionId, limit),
  },
  // M4: MCP
  mcp: {
    discover: () => ipcRenderer.invoke('mcp:discover'),
    list: () => ipcRenderer.invoke('mcp:list'),
    add: (name, config) => ipcRenderer.invoke('mcp:add', name, config),
    remove: (name) => ipcRenderer.invoke('mcp:remove', name),
    toggle: (name, enabled) => ipcRenderer.invoke('mcp:toggle', name, enabled),
  },
  // M4: Stats
  stats: {
    tasks: () => ipcRenderer.invoke('stats:tasks'),
    agents: (days) => ipcRenderer.invoke('stats:agents', days),
    history: (limit) => ipcRenderer.invoke('stats:tasks-history', limit),
  },
  on: (channel, callback) => {
    const valid = [
      'message:received', 'agent:output', 'agent:status',
      'task:completed', 'task:failed', 'agents:detected',
      'agent:stream-start', 'agent:stream-chunk', 'agent:stream-end',
    ];
    if (valid.includes(channel)) {
      const handler = (_, ...args) => callback(...args);
      ipcRenderer.on(channel, handler);
      return handler;
    }
  },
  off: (channel, handler) => {
    if (handler) ipcRenderer.removeListener(channel, handler);
  },
});
