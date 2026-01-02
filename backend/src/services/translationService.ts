import OpenAI from 'openai';
import { config } from '../config/env';
import { TranslationResponse, TranscriptionResponse } from '../types';

class TranslationService {
  private openai: OpenAI | null = null;
  private isMockMode: boolean;

  constructor() {
    this.isMockMode = !config.openaiApiKey;
    
    if (!this.isMockMode) {
      this.openai = new OpenAI({
        apiKey: config.openaiApiKey,
      });
    }
  }

  async transcribeAudio(audioBase64: string, mimeType: string): Promise<TranscriptionResponse> {
    if (this.isMockMode) {
      return await this.mockTranscription();
    }

    try {
      const audioBuffer = Buffer.from(audioBase64, 'base64');
      
      let audioFile: File;
      try {
        audioFile = new File([audioBuffer], 'audio.webm', { type: mimeType });
      } catch (error) {
        console.warn('File API not available, falling back to mock mode');
        return await this.mockTranscription();
      }

      const transcription = await this.openai!.audio.transcriptions.create({
        file: audioFile,
        model: 'whisper-1',
        language: 'en',
      });

      const text = transcription.text.trim();

      if (!text || text.length === 0) {
        return {
          text: '',
          success: false,
          error: 'No speech detected in audio',
        };
      }

      return {
        text,
        success: true,
      };
    } catch (error) {
      console.error('Transcription error:', error);
      return {
        text: '',
        success: false,
        error: error instanceof Error ? error.message : 'Transcription failed',
      };
    }
  }

  async translateText(text: string): Promise<TranslationResponse> {
    if (this.isMockMode) {
      return await this.mockTranslationFromText(text);
    }

    try {
      if (!text || text.trim().length === 0) {
        return {
          original: '',
          translated: '',
          success: false,
          error: 'No text to translate',
        };
      }

      const translation = await this.openai!.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: `You are a translation assistant. Translate the following text to ${config.translationTargetLanguage}. Only return the translation, nothing else.`,
          },
          {
            role: 'user',
            content: text,
          },
        ],
        max_tokens: 500,
        temperature: 0.3,
      });

      const translatedText = translation.choices[0]?.message?.content?.trim() || '';

      return {
        original: text,
        translated: translatedText,
        success: true,
      };
    } catch (error) {
      console.error('Translation error:', error);
      return {
        original: text,
        translated: '',
        success: false,
        error: error instanceof Error ? error.message : 'Translation failed',
      };
    }
  }

  async translateAudio(audioBase64: string, mimeType: string): Promise<TranslationResponse> {
    // First transcribe, then translate
    const transcription = await this.transcribeAudio(audioBase64, mimeType);
    
    if (!transcription.success || !transcription.text) {
      return {
        original: '',
        translated: '',
        success: false,
        error: transcription.error || 'Transcription failed',
      };
    }

    return await this.translateText(transcription.text);
  }

  private async mockTranscription(): Promise<TranscriptionResponse> {
    const mockSentences = [
      'Hello, how are you today?',
      'The weather is beautiful today.',
      'I love programming and building applications.',
      'Can you help me with this task?',
      'Thank you for your assistance.',
      'This is a voice translation application.',
      'The technology is amazing.',
      'I am learning new things every day.',
    ];

    const randomSentence = mockSentences[Math.floor(Math.random() * mockSentences.length)];

    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          text: randomSentence,
          success: true,
        });
      }, 300);
    });
  }

  private async mockTranslationFromText(text: string): Promise<TranslationResponse> {
    // Simple mock translation mapping
    const mockTranslations: Record<string, string> = {
      'Hello, how are you today?': 'Hola, ¿cómo estás hoy?',
      'The weather is beautiful today.': 'El clima está hermoso hoy.',
      'I love programming and building applications.': 'Me encanta programar y construir aplicaciones.',
      'Can you help me with this task?': '¿Puedes ayudarme con esta tarea?',
      'Thank you for your assistance.': 'Gracias por tu ayuda.',
      'This is a voice translation application.': 'Esta es una aplicación de traducción de voz.',
      'The technology is amazing.': 'La tecnología es increíble.',
      'I am learning new things every day.': 'Estoy aprendiendo cosas nuevas todos los días.',
    };

    // Try to find exact match, otherwise generate a simple mock
    const translated = mockTranslations[text] || `[Translated: ${text}]`;

    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          original: text,
          translated,
          success: true,
        });
      }, 500);
    });
  }

  getMode(): 'openai' | 'mock' {
    return this.isMockMode ? 'mock' : 'openai';
  }
}

export const translationService = new TranslationService();

