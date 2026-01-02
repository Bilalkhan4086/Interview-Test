export interface Translation {
  id: string;
  original: string;
  translated: string;
  timestamp: number;
  success: boolean;
  error?: string;
}

export interface Caption {
  id: string;
  text: string;
  timestamp: number;
}

export interface ConnectionStatus {
  connected: boolean;
  error?: string;
}

export interface RecordingState {
  isRecording: boolean;
  isPaused: boolean;
  hasPermission: boolean;
  error?: string;
}

