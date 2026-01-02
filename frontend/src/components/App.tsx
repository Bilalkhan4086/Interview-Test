import React from 'react';
import { TranslationProvider } from '../context/TranslationContext';
import { ConnectionStatus } from './ConnectionStatus';
import { RecordingControls } from './RecordingControls';
import { Captions } from './Captions';
import { TranslationList } from './TranslationList';
import './App.css';

export const App: React.FC = () => {
  return (
    <TranslationProvider>
      <div className="app">
        <header className="app-header">
          <h1>Voice Translation App</h1>
          <p>Record your voice and see real-time captions, then get the translation</p>
        </header>
        
        <main className="app-main">
          <ConnectionStatus />
          <RecordingControls />
          <Captions />
          <TranslationList />
        </main>
      </div>
    </TranslationProvider>
  );
};

