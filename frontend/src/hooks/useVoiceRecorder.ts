import { useState, useRef, useCallback, useEffect } from 'react';
import { socketService } from '../services/socketService';
import { useTranslation } from '../context/TranslationContext';
import { RecordingState } from '../types';

const TRANSCRIPTION_INTERVAL = 2000; // Send audio for transcription every 2 seconds

// Type definitions for Web Speech API
interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message: string;
}

declare global {
  interface Window {
    SpeechRecognition: SpeechRecognitionConstructor;
    webkitSpeechRecognition: SpeechRecognitionConstructor;
  }
}

export const useVoiceRecorder = () => {
  const { translateFullTranscript, addCaption, clearCaptions } = useTranslation();
  const [recordingState, setRecordingState] = useState<RecordingState>({
    isRecording: false,
    isPaused: false,
    hasPermission: false,
  });
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const transcriptionTimerRef = useRef<number | null>(null);
  const lastChunkTimeRef = useRef<number>(0);
  const lastTranscriptionTimeRef = useRef<number>(0);
  const transcribedChunkCountRef = useRef<number>(0);
  const speechRecognitionRef = useRef<SpeechRecognition | null>(null);
  const isManuallyStoppedRef = useRef<boolean>(false);

  const checkMicrophonePermission = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setRecordingState((prev) => ({ ...prev, hasPermission: true, error: undefined }));
      return true;
    } catch (error) {
      setRecordingState((prev) => ({
        ...prev,
        hasPermission: false,
        error: error instanceof Error ? error.message : 'Microphone permission denied',
      }));
      return false;
    }
  }, []);

  useEffect(() => {
    checkMicrophonePermission();
  }, [checkMicrophonePermission]);

  const sendAudioForTranscription = useCallback(async (audioBlob: Blob) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Audio = reader.result as string;
        const base64Data = base64Audio.split(',')[1];
        socketService.sendAudioForTranscription(base64Data, audioBlob.type);
      };
      reader.readAsDataURL(audioBlob);
    } catch (error) {
      console.error('Error sending audio for transcription:', error);
    }
  }, []);

  const handleTranscription = useCallback(async () => {
    // Check if MediaRecorder is still recording
    if (!mediaRecorderRef.current) {
      return;
    }

    // Verify MediaRecorder is still in recording state
    if (mediaRecorderRef.current.state !== 'recording') {
      console.warn('MediaRecorder is not in recording state:', mediaRecorderRef.current.state);
      return;
    }

    if (audioChunksRef.current.length === 0) {
      return;
    }

    // Only send new chunks that haven't been transcribed yet
    const totalChunks = audioChunksRef.current.length;
    const alreadyTranscribed = transcribedChunkCountRef.current;
    
    if (totalChunks <= alreadyTranscribed) {
      return; // No new chunks to transcribe
    }

    // Get only the new chunks for transcription
    const newChunks = audioChunksRef.current.slice(alreadyTranscribed);
    
    // Update the count of transcribed chunks (but keep all chunks in the array for final translation)
    transcribedChunkCountRef.current = totalChunks;
    lastTranscriptionTimeRef.current = Date.now();

    // Create blob from new chunks only
    const audioBlob = new Blob(newChunks, { type: 'audio/webm' });
    
    // Send asynchronously without blocking
    sendAudioForTranscription(audioBlob).catch((error) => {
      console.error('Error in transcription:', error);
    });
  }, [sendAudioForTranscription]);

  const startRecording = useCallback(async () => {
    try {
      // Reset manual stop flag
      isManuallyStoppedRef.current = false;
      
      // Clear previous captions when starting a new recording
      clearCaptions();
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
      });

      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      transcribedChunkCountRef.current = 0;
      lastChunkTimeRef.current = Date.now();

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
          lastChunkTimeRef.current = Date.now();
        }
      };

      const handleMediaRecorderStop = () => {
        // If MediaRecorder stops but user didn't manually stop, restart it
        if (!isManuallyStoppedRef.current && streamRef.current) {
          console.warn('MediaRecorder stopped unexpectedly, attempting to restart...');
          // Try to restart recording if stream is still active
          setTimeout(() => {
            if (!isManuallyStoppedRef.current && streamRef.current && streamRef.current.active) {
              try {
                const newMediaRecorder = new MediaRecorder(streamRef.current, {
                  mimeType: 'audio/webm;codecs=opus',
                });
                
                newMediaRecorder.ondataavailable = (event) => {
                  if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                    lastChunkTimeRef.current = Date.now();
                  }
                };
                
                newMediaRecorder.onstop = handleMediaRecorderStop;
                
                newMediaRecorder.onerror = (event) => {
                  console.error('MediaRecorder error on restart:', event);
                };
                
                mediaRecorderRef.current = newMediaRecorder;
                newMediaRecorder.start(100);
                console.log('MediaRecorder restarted successfully');
              } catch (error) {
                console.error('Failed to restart MediaRecorder:', error);
              }
            }
          }, 500);
        }
      };

      mediaRecorder.onstop = handleMediaRecorderStop;

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        // Don't stop recording on error - just log it
        // Recording should only stop when user clicks stop button
        setRecordingState((prev) => ({
          ...prev,
          error: 'MediaRecorder error occurred (recording continues)',
        }));
      };

      // Start recording with timeslice to get regular data chunks
      mediaRecorder.start(100); // Collect data every 100ms

      // Initialize Web Speech API for real-time transcription
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event: SpeechRecognitionEvent) => {
          let finalTranscript = '';
          let interimTranscript = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += transcript + ' ';
            } else {
              interimTranscript += transcript;
            }
          }

          // Dispatch interim results for live display
          if (interimTranscript) {
            const interimEvent = new CustomEvent('speech-interim-result', {
              detail: interimTranscript
            });
            window.dispatchEvent(interimEvent);
          }

          // Add final transcript as caption
          if (finalTranscript.trim()) {
            addCaption(finalTranscript.trim());
            // Clear interim text when final is added
            const clearInterimEvent = new CustomEvent('speech-interim-result', {
              detail: ''
            });
            window.dispatchEvent(clearInterimEvent);
          }
        };

        recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
          console.error('Speech recognition error:', event.error, event.message);
          // Never stop recording on speech recognition errors - always try to recover
          // All errors are recoverable - just restart recognition
          if (!isManuallyStoppedRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            setTimeout(() => {
              if (!isManuallyStoppedRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                try {
                  recognition.start();
                } catch (error) {
                  console.error('Error restarting speech recognition after error:', error);
                  // Try again after a longer delay
                  setTimeout(() => {
                    if (!isManuallyStoppedRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                      try {
                        recognition.start();
                      } catch (retryError) {
                        console.error('Error on second retry of speech recognition:', retryError);
                      }
                    }
                  }, 2000);
                }
              }
            }, 1000);
          }
        };

        recognition.onend = () => {
          // Always restart recognition if still recording - NEVER stop automatically
          // Recording should ONLY stop when user clicks the stop button
          if (!isManuallyStoppedRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            try {
              recognition.start();
            } catch (error) {
              // If start fails, try again with increasing delays
              setTimeout(() => {
                if (!isManuallyStoppedRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                  try {
                    recognition.start();
                  } catch (retryError) {
                    console.error('Error restarting speech recognition (first retry):', retryError);
                    // Second retry with longer delay
                    setTimeout(() => {
                      if (!isManuallyStoppedRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                        try {
                          recognition.start();
                        } catch (secondRetryError) {
                          console.error('Error restarting speech recognition (second retry):', secondRetryError);
                        }
                      }
                    }, 2000);
                  }
                }
              }, 500);
            }
          }
        };

        speechRecognitionRef.current = recognition;
        recognition.start();
      } else {
        console.warn('Web Speech API not supported, falling back to backend transcription');
        // Fallback to backend transcription if Web Speech API is not available
        lastTranscriptionTimeRef.current = Date.now();
        transcriptionTimerRef.current = window.setInterval(() => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            const timeSinceLastTranscription = Date.now() - lastTranscriptionTimeRef.current;
            if (timeSinceLastTranscription >= TRANSCRIPTION_INTERVAL && audioChunksRef.current.length > 0) {
              handleTranscription();
            }
          }
        }, 1000);
      }

      setRecordingState({
        isRecording: true,
        isPaused: false,
        hasPermission: true,
      });
    } catch (error) {
      setRecordingState((prev) => ({
        ...prev,
        isRecording: false,
        error: error instanceof Error ? error.message : 'Failed to start recording',
      }));
    }
  }, [handleTranscription, addCaption, clearCaptions]);

  const stopRecording = useCallback(async () => {
    // Mark as manually stopped to prevent automatic restarts
    isManuallyStoppedRef.current = true;
    
    // Check if Web Speech API was used before stopping
    const wasUsingSpeechRecognition = !!speechRecognitionRef.current;
    
    // Stop speech recognition first
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch (error) {
        console.error('Error stopping speech recognition:', error);
      }
      speechRecognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }

    if (pauseTimerRef.current) {
      clearInterval(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }

    if (transcriptionTimerRef.current) {
      clearInterval(transcriptionTimerRef.current);
      transcriptionTimerRef.current = null;
    }

    // Only send remaining audio if Web Speech API was not used (fallback to backend transcription)
    if (!wasUsingSpeechRecognition) {
      const totalChunks = audioChunksRef.current.length;
      const alreadyTranscribed = transcribedChunkCountRef.current;
      
      if (totalChunks > alreadyTranscribed) {
        const remainingChunks = audioChunksRef.current.slice(alreadyTranscribed);
        const finalAudioBlob = new Blob(remainingChunks, { type: 'audio/webm' });
        await sendAudioForTranscription(finalAudioBlob);
      }
    }
    
    // Clear chunks after stopping
    audioChunksRef.current = [];
    transcribedChunkCountRef.current = 0;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setRecordingState((prev) => ({
      ...prev,
      isRecording: false,
      isPaused: false,
    }));

    // Translate the full transcript after a short delay to ensure all transcriptions are processed
    setTimeout(() => {
      translateFullTranscript();
      // Clear captions after translation is sent (but keep translations)
      setTimeout(() => {
        clearCaptions();
      }, 2000);
    }, 1000);
  }, [sendAudioForTranscription, translateFullTranscript, clearCaptions]);

  // Remove the useEffect cleanup that auto-stops recording
  // Recording should ONLY stop when user clicks stop button
  // useEffect(() => {
  //   return () => {
  //     stopRecording();
  //   };
  // }, [stopRecording]);

  return {
    recordingState,
    startRecording,
    stopRecording,
    checkMicrophonePermission,
  };
};

