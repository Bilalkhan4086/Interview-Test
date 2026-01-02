import React from 'react';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';

export const RecordingControls: React.FC = () => {
  const { recordingState, startRecording, stopRecording, checkMicrophonePermission } = useVoiceRecorder();

  const handleStart = () => {
    if (!recordingState.hasPermission) {
      checkMicrophonePermission().then((hasPermission) => {
        if (hasPermission) {
          startRecording();
        }
      });
    } else {
      startRecording();
    }
  };

  return (
    <div className="recording-controls">
      {recordingState.error && (
        <div className="error-message">{recordingState.error}</div>
      )}
      
      {!recordingState.hasPermission && (
        <div className="permission-warning">
          Microphone permission is required. Please allow access to your microphone.
        </div>
      )}

      <div className="button-group">
        {!recordingState.isRecording ? (
          <button
            className="btn btn-primary"
            onClick={handleStart}
            disabled={!recordingState.hasPermission}
          >
            Start Recording
          </button>
        ) : (
          <button className="btn btn-danger" onClick={stopRecording}>
            Stop Recording
          </button>
        )}
      </div>

      {recordingState.isRecording && (
        <div className="recording-indicator">
          <span className="pulse-dot"></span>
          <span>Recording...</span>
        </div>
      )}
    </div>
  );
};

