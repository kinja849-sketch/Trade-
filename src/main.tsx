import { Clerk } from '@clerk/clerk-js';
import { ClerkProvider } from '@clerk/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ClerkAuthBridge } from './components/ClerkAuthBridge.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SsoCallbackView } from './components/SsoCallbackView.tsx';
import './index.css';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

if (!PUBLISHABLE_KEY) {
  console.error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env.local.');
}

const isSsoCallback =
  typeof window !== 'undefined' && window.location.pathname.startsWith('/sso-callback');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ClerkProvider
      Clerk={Clerk}
      publishableKey={PUBLISHABLE_KEY || ''}
      afterSignOutUrl="/"
    >
      <ErrorBoundary>
        {isSsoCallback ? (
          <SsoCallbackView />
        ) : (
          <>
            <ClerkAuthBridge />
            <App />
          </>
        )}
      </ErrorBoundary>
    </ClerkProvider>
  </StrictMode>,
);
