/**
 * MCP Config Manager — Centralized MCP server configuration
 * 
 * Reads and writes MCP server definitions from:
 *   1. SQLite database (persistent)
 *   2. ~/.agenthub/mcp-config.json (user config file)
 *   3. Individual agent MCP configs (e.g., Claude's mcp.json)
 * 
 * Merges all sources into a unified MCP server registry.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

class MCPConfigManager {
  constructor(store) {
    this.store = store; // SessionStore instance (SQLite)
    this.configDir = path.join(os.homedir(), '.agenthub');
    this.configPath = path.join(this.configDir, 'mcp-config.json');
    this._ensureConfigDir();
  }

  _ensureConfigDir() {
    if (!fs.existsSync(this.configDir)) {
      fs.mkdirSync(this.configDir, { recursive: true });
    }
    // Create default config if it doesn't exist
    if (!fs.existsSync(this.configPath)) {
      this._writeConfig(this._defaultConfig());
    }
  }

  _defaultConfig() {
    return {
      "$schema": "https://agenthub.dev/schemas/mcp-config.json",
      "version": "1.0",
      "description": "AgentHub MCP Server Configuration",
      "servers": {}
    };
  }

  _readConfig() {
    try {
      return JSON.parse(fs.readFileSync(this.configPath, 'utf-8'));
    } catch {
      return this._defaultConfig();
    }
  }

  _writeConfig(config) {
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  /**
   * Discover MCP servers from known agent configs
   */
  async discoverFromAgents() {
    const discovered = {};

    // 1. Claude Code MCP config (~/.claude/mcp.json or project-level)
    const claudePaths = [
      path.join(os.homedir(), '.claude', 'mcp.json'),
      path.join(os.homedir(), '.claude.json'),
    ];
    for (const p of claudePaths) {
      try {
        if (fs.existsSync(p)) {
          const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
          if (data.mcpServers) {
            for (const [name, config] of Object.entries(data.mcpServers)) {
              discovered[`claude:${name}`] = {
                name, source: 'claude-code',
                command: config.command,
                args: config.args || [],
                env: config.env || {},
                enabled: !config.disabled,
              };
            }
          }
        }
      } catch {}
    }

    // 2. Gemini CLI MCP config (~/.gemini/settings.json)
    try {
      const geminiPath = path.join(os.homedir(), '.gemini', 'settings.json');
      if (fs.existsSync(geminiPath)) {
        const data = JSON.parse(fs.readFileSync(geminiPath, 'utf-8'));
        if (data.mcpServers) {
          for (const [name, config] of Object.entries(data.mcpServers)) {
            discovered[`gemini:${name}`] = {
              name, source: 'gemini-cli',
              command: config.command,
              args: config.args || [],
              env: config.env || {},
              enabled: true,
            };
          }
        }
      }
    } catch {}

    // 3. VS Code MCP config (.vscode/mcp.json in current workspace)
    try {
      const vscodePath = path.join(process.cwd(), '.vscode', 'mcp.json');
      if (fs.existsSync(vscodePath)) {
        const data = JSON.parse(fs.readFileSync(vscodePath, 'utf-8'));
        const servers = data.servers || data.mcpServers || {};
        for (const [name, config] of Object.entries(servers)) {
          discovered[`vscode:${name}`] = {
            name, source: 'vscode',
            command: config.command,
            args: config.args || [],
            env: config.env || {},
            enabled: true,
          };
        }
      }
    } catch {}

    return discovered;
  }

  /**
   * Get all MCP servers (merged from all sources)
   */
  async getAllServers() {
    const result = {};

    // 1. From config file
    const config = this._readConfig();
    for (const [name, server] of Object.entries(config.servers || {})) {
      result[name] = { ...server, source: 'agenthub-config' };
    }

    // 2. From agent configs
    const discovered = await this.discoverFromAgents();
    for (const [key, server] of Object.entries(discovered)) {
      if (!result[key]) result[key] = server;
    }

    // 3. From SQLite (user additions via UI)
    try {
      const dbServers = this.store.db.prepare('SELECT * FROM mcp_servers WHERE enabled = 1').all();
      for (const s of dbServers) {
        result[`db:${s.id}`] = {
          id: s.id, name: s.name, source: 'database',
          command: s.command,
          args: JSON.parse(s.args || '[]'),
          env: JSON.parse(s.env || '{}'),
          enabled: !!s.enabled,
        };
      }
    } catch {}

    return result;
  }

  /**
   * Add a new MCP server to the config file
   */
  addServer(name, config) {
    const data = this._readConfig();
    data.servers[name] = {
      command: config.command,
      args: config.args || [],
      env: config.env || {},
      enabled: config.enabled !== false,
      addedAt: new Date().toISOString(),
    };
    this._writeConfig(data);
    return data.servers[name];
  }

  /**
   * Remove an MCP server from the config file
   */
  removeServer(name) {
    const data = this._readConfig();
    delete data.servers[name];
    this._writeConfig(data);
  }

  /**
   * Toggle a server on/off
   */
  toggleServer(name, enabled) {
    const data = this._readConfig();
    if (data.servers[name]) {
      data.servers[name].enabled = enabled;
      this._writeConfig(data);
    }
  }

  /**
   * Generate MCP config for a specific agent
   */
  generateAgentConfig(agentId, servers) {
    const mcpConfig = {};
    for (const [key, server] of Object.entries(servers)) {
      if (!server.enabled) continue;
      mcpConfig[server.name || key] = {
        command: server.command,
        args: server.args || [],
        ...(server.env && Object.keys(server.env).length ? { env: server.env } : {}),
      };
    }
    return { mcpServers: mcpConfig };
  }

  /**
   * Get summary for IPC (serializable)
   */
  async getSummary() {
    const servers = await this.getAllServers();
    const entries = Object.entries(servers);
    return {
      total: entries.length,
      enabled: entries.filter(([, s]) => s.enabled !== false).length,
      sources: [...new Set(entries.map(([, s]) => s.source))],
      servers: entries.map(([key, s]) => ({
        key, name: s.name || key, source: s.source,
        command: s.command, enabled: s.enabled !== false,
      })),
    };
  }
}

module.exports = { MCPConfigManager };
