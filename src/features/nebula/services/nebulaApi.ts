import { vnocApiRequest } from '@/features/auth/services/vnocAuthApi';
import type { NebulaConversation, NebulaMessage, NebulaRole } from '@/features/nebula/types';

type NebulaConversationAction = 'delete' | 'get' | 'get_all' | 'rename';

type NebulaConversationPayload = {
  newTitle?: string;
  threadID?: string;
  type: NebulaConversationAction;
  userID: string;
};

type UnknownRecord = Record<string, unknown>;

export async function loadNebulaConversationHistory(userID: string, token: string) {
  const result = await nebulaConversationRequest<unknown>({ type: 'get_all', userID }, token);
  const conversations = extractArray(result, ['conversations', 'data', 'result', 'threads', 'items']);

  return conversations
    .map((item: unknown) => mapConversation(item))
    .filter((conversation): conversation is NebulaConversation => Boolean(conversation))
    .sort(
      (a: NebulaConversation, b: NebulaConversation) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    );
}

export async function loadNebulaConversation(userID: string, threadID: string, token: string) {
  const result = await nebulaConversationRequest<unknown>({ threadID, type: 'get', userID }, token);
  const messages = extractMessages(result);

  return messages.map((message: unknown, index: number) => mapMessage(message, `${threadID}-${index}`));
}

export async function renameNebulaConversation(userID: string, threadID: string, newTitle: string, token: string) {
  return nebulaConversationRequest<unknown>({ newTitle, threadID, type: 'rename', userID }, token);
}

export async function deleteNebulaConversation(userID: string, threadID: string, token: string) {
  return nebulaConversationRequest<unknown>({ threadID, type: 'delete', userID }, token);
}

async function nebulaConversationRequest<TResult>(payload: NebulaConversationPayload, token: string) {
  if (!token) {
    throw new Error('Missing vNOC session.');
  }

  return vnocApiRequest<TResult>('nebula.conversation', [payload], token);
}

function mapConversation(item: unknown): NebulaConversation | null {
  if (!isRecord(item)) {
    return null;
  }

  const id = firstString(item, ['conv_id', 'conversation_id', 'id', 'threadID', 'threadId', 'thread_id']);

  if (!id) {
    return null;
  }

  return {
    conv_id: id,
    title: firstString(item, ['title', 'name', 'conversation_title', 'label']) || 'Untitled chat',
    updated_at: normalizeDate(firstString(item, ['updated_at', 'updatedAt', 'modified_at', 'modifiedAt', 'created_at', 'createdAt', 'clock'])),
  };
}

function extractMessages(result: unknown) {
  if (Array.isArray(result)) {
    return result;
  }

  if (!isRecord(result)) {
    return [];
  }

  const directMessages = extractArray(result, ['messages', 'data', 'items', 'history']);
  if (directMessages.length > 0) {
    return directMessages;
  }

  const conversation = firstRecord(result, ['conversation', 'thread']);
  if (conversation) {
    return extractArray(conversation, ['messages', 'data', 'items', 'history']);
  }

  return [];
}

function mapMessage(item: unknown, fallbackId: string): NebulaMessage {
  const record = unwrapMessageRecord(item);
  const role = getMessageRole(record);
  const content = stripDirectAnswerPrefix(getMessageContent(record));

  return {
    content,
    createdAt: normalizeDate(firstString(record, ['createdAt', 'created_at', 'timestamp', 'time', 'clock'])),
    id: firstString(record, ['id', 'message_id', 'messageId']) || fallbackId,
    role,
    status: 'sent',
  };
}

function unwrapMessageRecord(item: unknown): UnknownRecord {
  if (!isRecord(item)) {
    return { content: String(item ?? '') };
  }

  const nested = firstRecord(item, ['message']);
  return nested ?? item;
}

function getMessageRole(record: UnknownRecord): NebulaRole {
  const rawRole = firstString(record, ['role', 'sender', 'type', 'author'])?.toLowerCase() ?? '';

  if (rawRole.includes('user') || rawRole.includes('human')) {
    return 'user';
  }

  return 'assistant';
}

function getMessageContent(record: UnknownRecord): string {
  const direct = firstString(record, ['content', 'contents', 'text', 'message', 'response', 'answer']);
  if (direct) {
    return direct;
  }

  const parts = record.parts;
  if (Array.isArray(parts)) {
    return parts.map((part) => (isRecord(part) ? firstString(part, ['text', 'content']) : String(part ?? ''))).join('\n');
  }

  const contents = record.contents;
  if (Array.isArray(contents)) {
    return contents
      .map((content) => {
        if (!isRecord(content)) {
          return String(content ?? '');
        }

        const nestedParts = content.parts;
        if (Array.isArray(nestedParts)) {
          return nestedParts
            .map((part) => (isRecord(part) ? firstString(part, ['text', 'content']) : String(part ?? '')))
            .join('\n');
        }

        return firstString(content, ['text', 'content']) ?? '';
      })
      .filter(Boolean)
      .join('\n');
  }

  return '';
}

function extractArray(source: unknown, keys: string[]): unknown[] {
  if (Array.isArray(source)) {
    return source;
  }

  if (!isRecord(source)) {
    return [];
  }

  for (const key of keys) {
    const value = source[key];
    if (Array.isArray(value)) {
      return value;
    }

    if (isRecord(value)) {
      const nested: unknown[] = extractArray(value, keys);
      if (nested.length > 0) {
        return nested;
      }
    }
  }

  return [];
}

function firstString(record: UnknownRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }

    if (typeof value === 'number') {
      return String(value);
    }
  }

  return undefined;
}

function firstRecord(record: UnknownRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key];

    if (isRecord(value)) {
      return value;
    }
  }

  return undefined;
}

function normalizeDate(value?: string) {
  if (!value) {
    return new Date().toISOString();
  }

  if (/^\d+$/.test(value)) {
    const timestamp = Number(value);
    return new Date((timestamp > 9999999999 ? timestamp : timestamp * 1000)).toISOString();
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function stripDirectAnswerPrefix(value: string) {
  return value.replace(/^.*\s*direct_answer\s*:\s*/g, '');
}
