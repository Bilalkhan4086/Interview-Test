import express, { Request, Response } from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import { config } from './config/env';
import { translationService } from './services/translationService';
import { AudioData } from './types';

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: config.corsOrigin,
    methods: ['GET', 'POST'],
  },
});

app.use(cors({
  origin: config.corsOrigin,
}));

app.use(express.json());

app.get('/health', (req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    mode: translationService.getMode(),
    port: config.port 
  });
});

io.on('connection', (socket: Socket) => {
  console.log('Client connected:', socket.id);

  socket.emit('connection-status', { connected: true });

  // Handle transcription-only requests (for real-time captions)
  socket.on('transcribe-audio', async (data: AudioData) => {
    try {
      console.log('Received transcription request from', socket.id);
      
      const result = await translationService.transcribeAudio(data.audio, data.mimeType);
      
      socket.emit('transcription-result', result);
    } catch (error) {
      console.error('Error transcribing audio:', error);
      socket.emit('transcription-result', {
        text: '',
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  // Handle text translation requests
  socket.on('translate-text', async (data: { text: string }) => {
    try {
      console.log('Received translation request from', socket.id);
      
      const result = await translationService.translateText(data.text);
      
      socket.emit('translation-result', result);
    } catch (error) {
      console.error('Error translating text:', error);
      socket.emit('translation-result', {
        original: data.text,
        translated: '',
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  // Legacy support: audio-chunk for backward compatibility
  socket.on('audio-chunk', async (data: AudioData) => {
    try {
      console.log('Received audio chunk from', socket.id);
      
      const result = await translationService.translateAudio(data.audio, data.mimeType);
      
      socket.emit('translation-result', result);
    } catch (error) {
      console.error('Error processing audio:', error);
      socket.emit('translation-result', {
        original: '',
        translated: '',
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

httpServer.listen(config.port, () => {
  console.log(`Server running on port ${config.port}`);
  console.log(`Mode: ${translationService.getMode()}`);
  console.log(`CORS origin: ${config.corsOrigin}`);
});

