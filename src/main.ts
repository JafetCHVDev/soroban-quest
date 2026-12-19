import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { LanguageProvider } from './i18n';
import { UpdatePrompt } from './components/UpdatePrompt';
import './index.css';

/**
 * Redirect path routes to hash routes for SPA compatibility
 */
function redirectPathToHashRoute(): void {
  if (window.location.hash || window.location.pathname === '/') return;

  const hashRoute = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', `/#${hashRoute}`);
}

redirectPathToHashRoute();

// Mount React application
const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    React.createElement(
      React.StrictMode,
      null,
      React.createElement(
        HashRouter,
        null,
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(App),
          React.createElement(UpdatePrompt)
        )
      )
    )
  );
}
