import React from 'react';
import { useTranslation } from '../context/TranslationContext';

export const ConnectionStatus: React.FC = () => {
  const { connectionStatus } = useTranslation();

  return (
    <div className="connection-status">
      <div className={`status-indicator ${connectionStatus.connected ? 'connected' : 'disconnected'}`}>
        <span className="status-dot"></span>
        <span className="status-text">
          {connectionStatus.connected ? 'Connected' : 'Disconnected'}
        </span>
      </div>
      {connectionStatus.error && (
        <div className="error-message">{connectionStatus.error}</div>
      )}
    </div>
  );
};

