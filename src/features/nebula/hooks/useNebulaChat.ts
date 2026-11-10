import { useCallback, useEffect, useState } from 'react';

import { hasVnocBaseUrl } from '@/config/env';
import {
  deleteNebulaConversation,
  loadNebulaConversation,
  loadNebulaConversationHistory,
  renameNebulaConversation,
  stripDirectAnswerPrefix,
} from '@/features/nebula/services/nebulaApi';
import { createNebulaSocket, type NebulaSocketClient } from '@/features/nebula/services/nebulaSocket';
import type {
  NebulaConnectionState,
  NebulaConversation,
  NebulaMessage,
  NebulaSocketPayload,
} from '@/features/nebula/types';

let messageCounter = 0;

type UseNebulaChatOptions = {
  token: string;
  userID: string;
};

export function useNebulaChat({ token, userID }: UseNebulaChatOptions) {
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<NebulaConnectionState>('idle');
  const [conversationError, setConversationError] = useState('');
  const [conversations, setConversations] = useState<NebulaConversation[]>([]);
  const [input, setInput] = useState('');
  const [isAssistantThinking, setAssistantThinking] = useState(false);
  const [isLoadingConversation, setLoadingConversation] = useState(false);
  const [messages, setMessages] = useState<NebulaMessage[]>([]);
  const [socketClient, setSocketClient] = useState<NebulaSocketClient | null>(null);
  const [socketError, setSocketError] = useState('');

  const refreshConversationHistory = useCallback(async () => {
    if (!token) {
      setConversations([]);
      setConversationError('Missing vNOC session. Please sign in again.');
      return;
    }

    try {
      setConversationError('');
      const nextConversations = await loadNebulaConversationHistory(userID, token);
      setConversations(nextConversations);
    } catch {
      setConversations([]);
      setConversationError("Couldn't connect to vNOC conversations. Sign in to vNOC and try again.");
    }
  }, [token, userID]);

  useEffect(() => {
    if (!hasVnocBaseUrl()) {
      setConnectionState('error');
      setSocketError('Missing vNOC server URL.');
      return;
    }

    setConnectionState('connecting');

    try {
      const nextSocketClient = createNebulaSocket({
        onBotResponse: (response) => {
          const responseText = stripDirectAnswerPrefix(response);
          setAssistantThinking(false);
          setMessages((currentMessages) => replaceProcessingMessage(currentMessages, responseText));
          void refreshConversationHistory();
        },
        onConnect: () => {
          setConnectionState('connected');
          setSocketError('');
        },
        onConnectError: (error) => {
          setConnectionState('error');
          setSocketError(error.message || 'Unable to connect to Nebula.');
          setAssistantThinking(false);
          setMessages((currentMessages) => failProcessingMessage(currentMessages));
        },
        onDisconnect: () => {
          setConnectionState('disconnected');
          setAssistantThinking(false);
          setMessages((currentMessages) => failProcessingMessage(currentMessages));
        },
        onNotification: (message) => {
          setMessages((currentMessages) => updateProcessingNotification(currentMessages, message));
        },
      });

      setSocketClient(nextSocketClient);

      return () => {
        nextSocketClient.disconnect();
      };
    } catch (error) {
      setConnectionState('error');
      setSocketError(error instanceof Error ? error.message : 'Unable to connect to Nebula.');
    }
  }, [refreshConversationHistory]);

  useEffect(() => {
    void refreshConversationHistory();
  }, [refreshConversationHistory]);

  const startNewChat = useCallback(() => {
    setActiveConversationId(generateConversationId());
    setMessages([]);
    setInput('');
  }, []);

  const selectConversation = useCallback(
    async (conversation: NebulaConversation) => {
      setLoadingConversation(true);
      setConversationError('');

      try {
        const nextMessages = await loadNebulaConversation(userID, conversation.conv_id, token);
        setActiveConversationId(conversation.conv_id);
        setMessages(nextMessages);
      } catch {
        setConversationError("Couldn't load this conversation. vNOC session may be required.");
      } finally {
        setLoadingConversation(false);
      }
    },
    [token, userID],
  );

  const renameConversation = useCallback(
    async (conversation: NebulaConversation, title: string) => {
      const trimmedTitle = title.trim();

      if (!trimmedTitle) {
        return;
      }

      const previousConversations = conversations;
      setConversations((currentConversations) =>
        currentConversations.map((item) =>
          item.conv_id === conversation.conv_id ? { ...item, title: trimmedTitle } : item,
        ),
      );

      try {
        await renameNebulaConversation(userID, conversation.conv_id, trimmedTitle, token);
        await refreshConversationHistory();
      } catch {
        setConversations(previousConversations);
        setConversationError("Couldn't rename conversation. vNOC session may be required.");
      }
    },
    [conversations, refreshConversationHistory, token, userID],
  );

  const deleteConversation = useCallback(
    async (conversation: NebulaConversation) => {
      const previousConversations = conversations;
      setConversations((currentConversations) =>
        currentConversations.filter((item) => item.conv_id !== conversation.conv_id),
      );

      if (activeConversationId === conversation.conv_id) {
        setActiveConversationId(null);
        setMessages([]);
      }

      try {
        await deleteNebulaConversation(userID, conversation.conv_id, token);
        await refreshConversationHistory();
      } catch {
        setConversations(previousConversations);
        setConversationError("Couldn't delete conversation. vNOC session may be required.");
      }
    },
    [activeConversationId, conversations, refreshConversationHistory, token, userID],
  );

  const sendMessage = useCallback(
    (nextPrompt = input) => {
      const trimmedPrompt = nextPrompt.trim();

      if (!trimmedPrompt || !socketClient || isAssistantThinking) {
        return;
      }

      const threadID = activeConversationId ?? generateConversationId();
      const now = new Date().toISOString();
      setActiveConversationId(threadID);
      setAssistantThinking(true);
      setSocketError('');
      setMessages((currentMessages) => [
        ...currentMessages,
        {
          content: trimmedPrompt,
          createdAt: now,
          id: createMessageId('user'),
          role: 'user',
          status: 'sent',
        },
        {
          content: '',
          createdAt: now,
          id: createMessageId('assistant-processing'),
          notification: 'Nebula is processing your request.',
          role: 'assistant',
          status: 'processing',
        },
      ]);
      setInput('');

      const payload: NebulaSocketPayload = {
        contents: [
          {
            parts: [{ text: trimmedPrompt }],
            role: 'user',
          },
        ],
        message: {
          content: trimmedPrompt,
          contents: trimmedPrompt,
          role: 'user',
        },
        meta_data: {
          threadID,
          title: 'No title',
          userID,
        },
      };

      socketClient.emitUserMessage(payload);
    },
    [activeConversationId, input, isAssistantThinking, socketClient, userID],
  );

  return {
    activeConversationId,
    connectionState,
    conversationError,
    conversations,
    deleteConversation,
    input,
    isAssistantThinking,
    isLoadingConversation,
    messages,
    refreshConversationHistory,
    renameConversation,
    selectConversation,
    sendMessage,
    setInput,
    socketError,
    startNewChat,
  };
}

function createMessageId(prefix: string) {
  messageCounter += 1;
  return `${prefix}-${messageCounter}`;
}

function generateConversationId() {
  messageCounter += 1;
  const timestamp = new Date().getTime().toString(16);
  const random = Math.round(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');

  return `nebula_convo_${timestamp}-${random}-${messageCounter}`;
}

function replaceProcessingMessage(messages: NebulaMessage[], responseText: string) {
  const processingIndex = findLastProcessingMessageIndex(messages);

  if (processingIndex === -1) {
    return [
      ...messages,
      {
        content: responseText,
        createdAt: new Date().toISOString(),
        id: createMessageId('assistant'),
        role: 'assistant' as const,
        status: 'sent' as const,
      },
    ];
  }

  return messages.map((message, index) =>
    index === processingIndex
      ? {
          ...message,
          content: responseText,
          notification: undefined,
          status: 'sent' as const,
        }
      : message,
  );
}

function updateProcessingNotification(messages: NebulaMessage[], notification: string) {
  const processingIndex = findLastProcessingMessageIndex(messages);

  if (processingIndex === -1) {
    return messages;
  }

  return messages.map((message, index) =>
    index === processingIndex
      ? {
          ...message,
          notification,
        }
      : message,
  );
}

function failProcessingMessage(messages: NebulaMessage[]) {
  return messages.map((message) =>
    message.status === 'processing'
      ? {
          ...message,
          content: "Couldn't connect to Nebula. Please try again.",
          notification: undefined,
          status: 'failed' as const,
        }
      : message,
  );
}

function findLastProcessingMessageIndex(messages: NebulaMessage[]) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.status === 'processing') {
      return index;
    }
  }

  return -1;
}
