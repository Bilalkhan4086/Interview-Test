import React, { useState, useEffect } from 'react';
import { useTranslation } from '../context/TranslationContext';

export const Captions: React.FC = () => {
  const { captions, fullTranscript } = useTranslation();
  const [interimText, setInterimText] = useState<string>('');

  // Listen for interim results from speech recognition
  useEffect(() => {
    const handleInterimResult = (event: CustomEvent<string>) => {
      setInterimText(event.detail);
    };

    window.addEventListener('speech-interim-result' as any, handleInterimResult as EventListener);
    
    return () => {
      window.removeEventListener('speech-interim-result' as any, handleInterimResult as EventListener);
    };
  }, []);

  // Clear interim text when a final caption is added
  useEffect(() => {
    if (captions.length > 0) {
      setInterimText('');
    }
  }, [captions.length]);

  const displayText = fullTranscript || captions.map(c => c.text).join(' ');

  return (
    <div className="captions-container">
      <h3>Live Captions</h3>
      <div className="captions-display">
        {displayText || interimText ? (
          <div className="full-transcript">
            {displayText}
            {interimText && (
              <span className="interim-text">{interimText}</span>
            )}
          </div>
        ) : (
          <div className="captions-placeholder">
            Start speaking to see live captions...
          </div>
        )}
      </div>
    </div>
  );
};

