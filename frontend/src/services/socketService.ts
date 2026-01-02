import { io, Socket } from 'socket.io-client';
import { TranslationResponse, TranscriptionResponse } from '../context/TranslationContext';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

class SocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<(data: unknown) => void>> = new Map();

  connect(): void {
    if (this.socket?.connected) {
      return;
    }

    this.socket = io(SOCKET_URL, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      console.log('Connected to server');
      this.emit('connection-status', { connected: true });
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from server');
      this.emit('connection-status', { connected: false });
    });

    this.socket.on('connection-status', (data: { connected: boolean }) => {
      this.emit('connection-status', data);
    });

    this.socket.on('transcription-result', (data: TranscriptionResponse) => {
      this.emit('transcription-result', data);
    });

    this.socket.on('translation-result', (data: TranslationResponse) => {
      this.emit('translation-result', data);
    });

    this.socket.on('error', (data: { message: string }) => {
      this.emit('error', data);
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.listeners.clear();
  }

  sendAudioForTranscription(audioBase64: string, mimeType: string): void {
    if (this.socket?.connected) {
      this.socket.emit('transcribe-audio', {
        audio: audioBase64,
        mimeType,
      });
    } else {
      console.error('Socket not connected');
    }
  }

  sendTextForTranslation(text: string): void {
    if (this.socket?.connected) {
      this.socket.emit('translate-text', { text });
    } else {
      console.error('Socket not connected');
    }
  }

  sendAudio(audioBase64: string, mimeType: string): void {
    if (this.socket?.connected) {
      this.socket.emit('audio-chunk', {
        audio: audioBase64,
        mimeType,
      });
    } else {
      console.error('Socket not connected');
    }
  }

  on(event: string, callback: (data: unknown) => void): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)?.add(callback);
  }

  off(event: string, callback: (data: unknown) => void): void {
    this.listeners.get(event)?.delete(callback);
  }

  private emit(event: string, data: unknown): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((callback) => callback(data));
    }
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}

export const socketService = new SocketService();

