/**
 * Electron Preload Script — 安全的 IPC 桥接
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('agentHub', {
  // Agent management
  agents: {
    list: () => ipcRenderer.invoke('agents:list'),
    running: () => ipcRenderer.invoke('agents:running'),
    detect: () => ipcRenderer.invoke('agents:detect'),
    start: (id: string) => ipcRenderer.invoke('agents:start', id),
    stop: (id: string) => ipcRenderer.invoke('agents:stop', id),
  },
  // Task management
  tasks: {
    submit: (input: string, agent?: string) => ipcRenderer.invoke('task:submit', input, agent),
    delegate: (from: string, to: string, inst: string) => ipcRenderer.invoke('task:delegate', from, to, inst),
    list: () => ipcRenderer.invoke('task:list'),
    active: () => ipcRenderer.invoke('task:active'),
  },
  // Messaging
  messages: {
    sendToGroup: (groupId: string, content: string) => ipcRenderer.invoke('message:send-group', groupId, content),
    getHistory: (channel: string, limit?: number) => ipcRenderer.invoke('message:history', channel, limit),
  },
  // Events from main process
  on: (channel: string, callback: (...args: any[]) => void) => {
    const validChannels = ['message:received', 'agent:output', 'task:completed', 'task:failed', 'agents:detected'];
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, (_, ...args) => callback(...args));
    }
  },
  removeListener: (channel: string, callback: (...args: any[]) => void) => {
    ipcRenderer.removeListener(channel, callback);
  },
});
