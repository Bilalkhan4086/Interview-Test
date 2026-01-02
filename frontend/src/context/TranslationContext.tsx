import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { socketService } from '../services/socketService';
import { Translation, Caption, ConnectionStatus } from '../types';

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

interface TranslationContextType {
  translations: Translation[];
  captions: Caption[];
  fullTranscript: string;
  connectionStatus: ConnectionStatus;
  addCaption: (text: string) => void;
  addTranslation: (translation: TranslationResponse) => void;
  clearAll: () => void;
  clearCaptions: () => void;
  translateFullTranscript: () => void;
}

const TranslationContext = createContext<TranslationContextType | undefined>(undefined);

export const useTranslation = () => {
  const context = useContext(TranslationContext);
  if (!context) {
    throw new Error('useTranslation must be used within TranslationProvider');
  }
  return context;
};

interface TranslationProviderProps {
  children: ReactNode;
}

export const TranslationProvider: React.FC<TranslationProviderProps> = ({ children }) => {
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [fullTranscript, setFullTranscript] = useState<string>('');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    connected: false,
  });

  const addCaption = useCallback((text: string) => {
    const newCaption: Caption = {
      id: Date.now().toString(),
      text,
      timestamp: Date.now(),
    };
    setCaptions((prev) => [...prev, newCaption]);
    setFullTranscript((prev) => {
      const updated = prev ? `${prev} ${text}` : text;
      return updated.trim();
    });
  }, []);

  const addTranslation = useCallback((response: TranslationResponse) => {
    if (response.success && response.original && response.translated) {
      const newTranslation: Translation = {
        id: Date.now().toString(),
        original: response.original,
        translated: response.translated,
        timestamp: Date.now(),
        success: true,
      };
      setTranslations((prev) => [...prev, newTranslation]);
    } else if (response.error) {
      setTranslations((prev) => {
        const errorTranslation: Translation = {
          id: Date.now().toString(),
          original: fullTranscript,
          translated: '',
          timestamp: Date.now(),
          success: false,
          error: response.error,
        };
        return [...prev, errorTranslation];
      });
    }
  }, [fullTranscript]);

  const translateFullTranscript = useCallback(() => {
    if (fullTranscript.trim()) {
      socketService.sendTextForTranslation(fullTranscript);
    }
  }, [fullTranscript]);

  const clearAll = useCallback(() => {
    setTranslations([]);
    setCaptions([]);
    setFullTranscript('');
  }, []);

  const clearCaptions = useCallback(() => {
    setCaptions([]);
    setFullTranscript('');
  }, []);

  useEffect(() => {
    socketService.connect();

    const handleConnectionStatus = (data: unknown) => {
      const status = data as { connected: boolean };
      setConnectionStatus({ connected: status.connected });
    };

    const handleTranscriptionResult = (data: unknown) => {
      const result = data as TranscriptionResponse;
      if (result.success && result.text) {
        addCaption(result.text);
      }
    };

    const handleTranslationResult = (data: unknown) => {
      const result = data as TranslationResponse;
      addTranslation(result);
    };

    const handleError = (data: unknown) => {
      const error = data as { message: string };
      setConnectionStatus({ connected: false, error: error.message });
    };

    socketService.on('connection-status', handleConnectionStatus);
    socketService.on('transcription-result', handleTranscriptionResult);
    socketService.on('translation-result', handleTranslationResult);
    socketService.on('error', handleError);

    return () => {
      socketService.off('connection-status', handleConnectionStatus);
      socketService.off('transcription-result', handleTranscriptionResult);
      socketService.off('translation-result', handleTranslationResult);
      socketService.off('error', handleError);
      socketService.disconnect();
    };
  }, [addCaption, addTranslation]);

  return (
    <TranslationContext.Provider
      value={{
        translations,
        captions,
        fullTranscript,
        connectionStatus,
        addCaption,
        addTranslation,
        clearAll,
        clearCaptions,
        translateFullTranscript,
      }}
    >
      {children}
    </TranslationContext.Provider>
  );
};

