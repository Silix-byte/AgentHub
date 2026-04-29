/**
 * Electron Main Process — AgentHub 入口
 */
import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { MessageBus } from '../core/message-bus';
import { AgentRegistry } from '../core/registry';
import { TaskOrchestrator } from '../core/orchestrator';

let mainWindow: BrowserWindow | null = null;

// Core singletons
const bus = new MessageBus();
const registry = new AgentRegistry(bus);
const orchestrator = new TaskOrchestrator(bus, registry);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 700,
    title: 'AgentHub',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0a0a0f',
  });
  // Load Next.js dev server or production build
  const isDev = process.env.NODE_ENV === 'development';
  mainWindow.loadURL(isDev ? 'http://localhost:3000' : `file://${path.join(__dirname, '../out/index.html')}`);
}

// ─── IPC Handlers ──────────────────────────────────────

// Agent management
ipcMain.handle('agents:list', () => registry.getConfigs());
ipcMain.handle('agents:running', () => registry.getRunningAgents());
ipcMain.handle('agents:detect', () => registry.autoDetect());
ipcMain.handle('agents:start', (_, id: string) => registry.startAgent(id).then(a => a.getInstance()));
ipcMain.handle('agents:stop', (_, id: string) => registry.stopAgent(id));

// Task submission
ipcMain.handle('task:submit', async (_, input: string, agent?: string) => {
  const task = await orchestrator.submit(input, agent);
  return task;
});
ipcMain.handle('task:delegate', (_, from: string, to: string, instruction: string) =>
  orchestrator.delegate(from, to, instruction));
ipcMain.handle('task:list', () => orchestrator.getAllTasks());
ipcMain.handle('task:active', () => orchestrator.getActiveTasks());

// Messaging
ipcMain.handle('message:send-group', (_, groupId: string, content: string) =>
  bus.sendToGroup(groupId, 'user', content, 'user_input'));
ipcMain.handle('message:history', (_, channel: string, limit?: number) =>
  bus.getHistory(channel, limit));

// Forward agent output events to renderer
bus.onMessage((msg) => mainWindow?.webContents.send('message:received', msg));
bus.onEvent('agent:output', (evt) => mainWindow?.webContents.send('agent:output', evt));
bus.onEvent('task:completed', (evt) => mainWindow?.webContents.send('task:completed', evt));
bus.onEvent('task:failed', (evt) => mainWindow?.webContents.send('task:failed', evt));

// ─── App Lifecycle ─────────────────────────────────────

app.whenReady().then(async () => {
  createWindow();
  // Auto-detect agents on startup
  const detected = await registry.autoDetect();
  mainWindow?.webContents.send('agents:detected', detected);
});

app.on('window-all-closed', async () => {
  await registry.shutdown();
  bus.destroy();
  app.quit();
});
