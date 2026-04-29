/**
 * SessionStore — SQLite-backed persistent storage for AgentHub
 * 
 * Stores:
 *   - Conversation sessions (group chats, direct chats)
 *   - Messages with agent attribution
 *   - Task history with timing and status
 *   - Agent usage statistics
 */
const Database = require('better-sqlite3');
const path = require('path');
const { app } = require('electron');

class SessionStore {
  constructor(dbPath) {
    const dir = dbPath || path.join(app.getPath('userData'), 'agenthub.db');
    this.db = new Database(dir, { verbose: null });
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this._initSchema();
  }

  _initSchema() {
    this.db.exec(`
      -- Sessions (conversations)
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'group',
        members TEXT, -- JSON array of agent IDs
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
      );

      -- Messages
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        type TEXT NOT NULL,
        channel TEXT,
        sender TEXT NOT NULL,
        content TEXT NOT NULL,
        metadata TEXT, -- JSON
        timestamp INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        FOREIGN KEY (session_id) REFERENCES sessions(id)
      );
      CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender);

      -- Tasks
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        session_id TEXT,
        title TEXT,
        description TEXT,
        input TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        assigned_agent TEXT,
        output TEXT,
        error TEXT,
        capabilities TEXT, -- JSON
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        started_at INTEGER,
        completed_at INTEGER,
        duration_ms INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_agent ON tasks(assigned_agent);

      -- Agent usage stats
      CREATE TABLE IF NOT EXISTS agent_stats (
        agent_id TEXT NOT NULL,
        date TEXT NOT NULL, -- YYYY-MM-DD
        messages_sent INTEGER DEFAULT 0,
        tasks_completed INTEGER DEFAULT 0,
        tasks_failed INTEGER DEFAULT 0,
        total_duration_ms INTEGER DEFAULT 0,
        PRIMARY KEY (agent_id, date)
      );

      -- MCP server configurations
      CREATE TABLE IF NOT EXISTS mcp_servers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        command TEXT NOT NULL,
        args TEXT, -- JSON array
        env TEXT, -- JSON object
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
      );
    `);
  }

  // ─── Sessions ─────────────────────────────────────────────

  createSession(id, name, type = 'group', members = []) {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO sessions (id, name, type, members, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const now = Date.now();
    stmt.run(id, name, type, JSON.stringify(members), now, now);
    return { id, name, type, members, created_at: now };
  }

  getSessions(limit = 20) {
    return this.db.prepare(`
      SELECT * FROM sessions ORDER BY updated_at DESC LIMIT ?
    `).all(limit).map(s => ({ ...s, members: JSON.parse(s.members || '[]') }));
  }

  getSession(id) {
    const s = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    return s ? { ...s, members: JSON.parse(s.members || '[]') } : null;
  }

  // ─── Messages ─────────────────────────────────────────────

  saveMessage(msg) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO messages (id, session_id, type, channel, sender, content, metadata, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      msg.id, msg.sessionId || 'default', msg.type, msg.channel || '',
      msg.from || msg.sender, msg.content,
      msg.metadata ? JSON.stringify(msg.metadata) : null,
      msg.timestamp || Date.now()
    );
    // Update session timestamp
    this.db.prepare('UPDATE sessions SET updated_at = ? WHERE id = ?')
      .run(Date.now(), msg.sessionId || 'default');
  }

  getMessages(sessionId, limit = 100, before) {
    if (before) {
      return this.db.prepare(`
        SELECT * FROM messages WHERE session_id = ? AND timestamp < ?
        ORDER BY timestamp DESC LIMIT ?
      `).all(sessionId, before, limit).reverse();
    }
    return this.db.prepare(`
      SELECT * FROM messages WHERE session_id = ?
      ORDER BY timestamp DESC LIMIT ?
    `).all(sessionId, limit).reverse();
  }

  getMessageCount(sessionId) {
    return this.db.prepare('SELECT COUNT(*) as count FROM messages WHERE session_id = ?')
      .get(sessionId)?.count || 0;
  }

  // ─── Tasks ────────────────────────────────────────────────

  saveTask(task) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO tasks
        (id, session_id, title, description, input, status, assigned_agent,
         output, error, capabilities, created_at, started_at, completed_at, duration_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      task.id, task.sessionId || 'default', task.title, task.description,
      task.input, task.status, task.assignedAgent,
      task.output || null, task.error || null,
      task.requiredCapabilities ? JSON.stringify(task.requiredCapabilities) : null,
      task.createdAt, task.startedAt || null, task.completedAt || null,
      task.completedAt && task.startedAt ? task.completedAt - task.startedAt : null
    );
  }

  getTasks(limit = 50, status) {
    if (status) {
      return this.db.prepare(`
        SELECT * FROM tasks WHERE status = ? ORDER BY created_at DESC LIMIT ?
      `).all(status, limit);
    }
    return this.db.prepare(`
      SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?
    `).all(limit);
  }

  getTaskStats() {
    const row = this.db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        AVG(CASE WHEN duration_ms IS NOT NULL THEN duration_ms END) as avg_duration_ms
      FROM tasks
    `).get();
    return row;
  }

  // ─── Agent Stats ──────────────────────────────────────────

  recordAgentUsage(agentId, type, durationMs = 0) {
    const date = new Date().toISOString().slice(0, 10);
    const stmt = this.db.prepare(`
      INSERT INTO agent_stats (agent_id, date)
      VALUES (?, ?)
      ON CONFLICT(agent_id, date) DO UPDATE SET
        messages_sent = messages_sent + CASE WHEN ? = 'message' THEN 1 ELSE 0 END,
        tasks_completed = tasks_completed + CASE WHEN ? = 'completed' THEN 1 ELSE 0 END,
        tasks_failed = tasks_failed + CASE WHEN ? = 'failed' THEN 1 ELSE 0 END,
        total_duration_ms = total_duration_ms + ?
    `);
    stmt.run(date, date, type, type, type, durationMs);
  }

  getAgentStats(days = 7) {
    const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    return this.db.prepare(`
      SELECT agent_id,
        SUM(messages_sent) as total_messages,
        SUM(tasks_completed) as total_completed,
        SUM(tasks_failed) as total_failed,
        SUM(total_duration_ms) as total_time_ms
      FROM agent_stats WHERE date >= ?
      GROUP BY agent_id ORDER BY total_completed DESC
    `).all(cutoff);
  }

  // ─── Cleanup ──────────────────────────────────────────────

  close() {
    this.db.close();
  }
}

module.exports = { SessionStore };
