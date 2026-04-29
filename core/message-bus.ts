/**
 * MessageBus — 智能体通信总线
 *
 * 核心通信枢纽，采用 发布-订阅 + 点对点 混合模式。
 * 支持频道类型: broadcast / group / direct / task
 */

import { EventEmitter } from 'events';
import { v4 as uuid } from 'uuid';
import type {
  Message,
  MessageType,
  ChannelType,
  Attachment,
  SystemEvent,
  EventType,
} from './types';

type MessageHandler = (message: Message) => void | Promise<void>;
type EventHandler = (event: SystemEvent) => void | Promise<void>;

interface Subscription {
  id: string;
  channel: string;
  handler: MessageHandler;
  filter?: (msg: Message) => boolean;
}

export class MessageBus {
  private emitter = new EventEmitter();
  private subscriptions = new Map<string, Subscription[]>();
  private messageHistory = new Map<string, Message[]>();
  private eventHandlers = new Map<EventType, EventHandler[]>();
  private maxHistoryPerChannel = 500;

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  // ─── Publish ────────────────────────────────────────────

  /**
   * Send a message to a specific channel
   */
  send(params: {
    type: MessageType;
    channel: string;
    channelType: ChannelType;
    from: string;
    to?: string;
    content: string;
    metadata?: Record<string, unknown>;
    replyTo?: string;
    attachments?: Attachment[];
  }): Message {
    const message: Message = {
      id: uuid(),
      type: params.type,
      channel: params.channel,
      channelType: params.channelType,
      from: params.from,
      to: params.to,
      content: params.content,
      metadata: params.metadata,
      replyTo: params.replyTo,
      attachments: params.attachments,
      timestamp: Date.now(),
    };

    // Store in history
    this.appendHistory(params.channel, message);

    // Emit to channel subscribers
    this.emitter.emit(`channel:${params.channel}`, message);

    // Emit to direct target if applicable
    if (params.to) {
      this.emitter.emit(`direct:${params.to}`, message);
    }

    // Global message event
    this.emitter.emit('message', message);

    // System event
    this.emitEvent('message:sent', message, params.from);

    return message;
  }

  /**
   * Broadcast to all subscribers
   */
  broadcast(from: string, content: string, metadata?: Record<string, unknown>): Message {
    return this.send({
      type: 'system_event',
      channel: 'broadcast',
      channelType: 'broadcast',
      from,
      content,
      metadata,
    });
  }

  /**
   * Send to a specific group
   */
  sendToGroup(groupId: string, from: string, content: string, type: MessageType = 'agent_response'): Message {
    return this.send({
      type,
      channel: `group:${groupId}`,
      channelType: 'group',
      from,
      content,
    });
  }

  /**
   * Direct message between agents
   */
  sendDirect(from: string, to: string, content: string, type: MessageType = 'agent_command'): Message {
    return this.send({
      type,
      channel: `direct:${from}-${to}`,
      channelType: 'direct',
      from,
      to,
      content,
    });
  }

  /**
   * Task-scoped message
   */
  sendToTask(taskId: string, from: string, content: string, type: MessageType = 'task_result'): Message {
    return this.send({
      type,
      channel: `task:${taskId}`,
      channelType: 'task',
      from,
      content,
    });
  }

  // ─── Subscribe ──────────────────────────────────────────

  /**
   * Subscribe to a channel
   */
  subscribe(channel: string, handler: MessageHandler, filter?: (msg: Message) => boolean): string {
    const subId = uuid();
    const sub: Subscription = { id: subId, channel, handler, filter };

    if (!this.subscriptions.has(channel)) {
      this.subscriptions.set(channel, []);
    }
    this.subscriptions.get(channel)!.push(sub);

    const wrappedHandler = (msg: Message) => {
      if (!filter || filter(msg)) {
        handler(msg);
      }
    };

    this.emitter.on(`channel:${channel}`, wrappedHandler);

    // Store reference for cleanup
    (sub as any)._wrappedHandler = wrappedHandler;

    return subId;
  }

  /**
   * Subscribe to direct messages for a specific agent
   */
  subscribeDirect(agentId: string, handler: MessageHandler): string {
    const subId = uuid();
    this.emitter.on(`direct:${agentId}`, handler);
    return subId;
  }

  /**
   * Subscribe to all messages (observer pattern)
   */
  onMessage(handler: MessageHandler): string {
    const subId = uuid();
    this.emitter.on('message', handler);
    return subId;
  }

  /**
   * Unsubscribe
   */
  unsubscribe(subscriptionId: string): void {
    for (const [channel, subs] of this.subscriptions) {
      const idx = subs.findIndex(s => s.id === subscriptionId);
      if (idx !== -1) {
        const sub = subs[idx];
        this.emitter.removeListener(`channel:${channel}`, (sub as any)._wrappedHandler);
        subs.splice(idx, 1);
        return;
      }
    }
  }

  // ─── System Events ──────────────────────────────────────

  emitEvent(type: EventType, payload: unknown, source: string): void {
    const event: SystemEvent = { type, payload, timestamp: Date.now(), source };
    const handlers = this.eventHandlers.get(type) || [];
    handlers.forEach(h => h(event));
    this.emitter.emit('system_event', event);
  }

  onEvent(type: EventType, handler: EventHandler): void {
    if (!this.eventHandlers.has(type)) {
      this.eventHandlers.set(type, []);
    }
    this.eventHandlers.get(type)!.push(handler);
  }

  // ─── History ────────────────────────────────────────────

  getHistory(channel: string, limit = 50): Message[] {
    const history = this.messageHistory.get(channel) || [];
    return history.slice(-limit);
  }

  private appendHistory(channel: string, message: Message): void {
    if (!this.messageHistory.has(channel)) {
      this.messageHistory.set(channel, []);
    }
    const history = this.messageHistory.get(channel)!;
    history.push(message);
    if (history.length > this.maxHistoryPerChannel) {
      history.splice(0, history.length - this.maxHistoryPerChannel);
    }
  }

  // ─── Channels ───────────────────────────────────────────

  getActiveChannels(): string[] {
    return Array.from(this.subscriptions.keys());
  }

  getSubscriberCount(channel: string): number {
    return (this.subscriptions.get(channel) || []).length;
  }

  // ─── Cleanup ────────────────────────────────────────────

  destroy(): void {
    this.emitter.removeAllListeners();
    this.subscriptions.clear();
    this.messageHistory.clear();
    this.eventHandlers.clear();
  }
}
