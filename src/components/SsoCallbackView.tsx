import { HandleSSOCallback, useAuth } from '@clerk/react';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Renders a visible StratView status UI during /sso-callback and delegates
 * OAuth completion (including bot-protection captcha and sign-in <-> sign-up
 * transfers) to Clerk v6's <HandleSSOCallback />.
 */
export function SsoCallbackView() {
  const { isLoaded, isSignedIn } = useAuth();
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace('/');
    }
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    const timer = window.setTimeout(() => setStalled(true), 10000);
    return () => window.clearTimeout(timer);
  }, []);

  const redirectTo = (url: string) => {
    window.location.replace(url);
  };

  return (
    <div className="min-h-screen bg-[#131722] text-[#D1D4DC] flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-[#2A2E39] bg-[#1E222D] p-6 shadow-2xl space-y-4 text-center">
        <div className="mx-auto w-9 h-9 rounded-lg bg-[#2962FF] text-white font-bold text-sm flex items-center justify-center tracking-tight">
          SV
        </div>
        <div className="space-y-1">
          <h1 className="text-[15px] font-semibold text-white">
            Completing authentication
          </h1>
          <p className="text-xs text-[#787B86]">
            Verifying your account with StratView. You will be redirected automatically.
          </p>
        </div>

        <div className="flex items-center justify-center py-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#2962FF]" />
        </div>

        {/* Clerk v6 custom-UI SSO callback handler (includes #clerk-captcha mount) */}
        <HandleSSOCallback
          navigateToApp={({ decorateUrl }) => {
            const url = decorateUrl('/');
            redirectTo(url);
          }}
          navigateToSignIn={() => {
            redirectTo('/?auth=sign-in');
          }}
          navigateToSignUp={() => {
            redirectTo('/?auth=sign-up');
          }}
        />

        {stalled && (
          <div className="pt-2 space-y-2 border-t border-[#2A2E39]">
            <p className="text-[11px] text-[#787B86]">
              Taking longer than expected? You can return to the workspace and try again.
            </p>
            <button
              type="button"
              onClick={() => redirectTo('/')}
              className="w-full h-9 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white text-xs font-semibold transition-colors"
            >
              Return to StratView
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
