import { io, type Socket } from 'socket.io-client';

import { getVnocBaseUrl, NEBULA_SOCKET_PATH } from '@/config/env';
import type { NebulaSocketPayload } from '@/features/nebula/types';

export type NebulaSocketHandlers = {
  onBotResponse: (response: string) => void;
  onConnect: () => void;
  onConnectError: (error: Error) => void;
  onDisconnect: () => void;
  onNotification: (message: string) => void;
};

export function createNebulaSocket(handlers: NebulaSocketHandlers) {
  const socket: Socket = io(getVnocBaseUrl(), {
    path: NEBULA_SOCKET_PATH,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', handlers.onConnect);
  socket.on('disconnect', handlers.onDisconnect);
  socket.on('connect_error', handlers.onConnectError);
  socket.on('bot_response', (data: { response?: string }) => {
    handlers.onBotResponse(data.response ?? '');
  });
  socket.on('notification', (data: { message?: string }) => {
    handlers.onNotification(data.message ?? 'Nebula is processing your request.');
  });

  return {
    disconnect: () => socket.disconnect(),
    emitUserMessage: (payload: NebulaSocketPayload) => socket.emit('user_message', payload),
  };
}

export type NebulaSocketClient = ReturnType<typeof createNebulaSocket>;
