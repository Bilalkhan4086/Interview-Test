export interface AudioData {
  audio: string; // base64 encoded audio
  mimeType: string;
}

export interface TranscriptionResponse {
  text: string;
  success: boolean;
  error?: string;
}

export interface TranslationResponse {
  original: string;
  translated: string;
  success: boolean;
  error?: string;
}

export interface SocketEvents {
  'audio-chunk': AudioData;
  'transcribe-audio': AudioData;
  'translate-text': { text: string };
  'transcription-result': TranscriptionResponse;
  'translation-result': TranslationResponse;
  'connection-status': { connected: boolean };
  'error': { message: string };
}

