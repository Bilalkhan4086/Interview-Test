import React from 'react';
import { useTranslation } from '../context/TranslationContext';

export const TranslationList: React.FC = () => {
  const { translations, clearAll } = useTranslation();

  if (translations.length === 0) {
    return (
      <div className="translation-list empty">
        <p>No translations yet. Record your voice and stop recording to see the translation here.</p>
      </div>
    );
  }

  return (
    <div className="translation-list">
      <div className="translation-header">
        <h2>Translation</h2>
        <button className="btn btn-secondary" onClick={clearAll}>
          Clear
        </button>
      </div>
      <div className="translations">
        {translations.map((translation) => (
          <div key={translation.id} className="translation-item">
            {translation.success ? (
              <>
                <div className="translation-original">
                  <strong>Original Text:</strong> {translation.original}
                </div>
                <div className="translation-translated">
                  <strong>Translated Text:</strong> {translation.translated}
                </div>
              </>
            ) : (
              <div className="translation-error">
                <strong>Error:</strong> {translation.error || 'Translation failed'}
              </div>
            )}
            <div className="translation-timestamp">
              {new Date(translation.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

