import { completeCognitoHostedUISignIn, startCognitoHostedUISignIn, startCognitoLogout } from '@/lib/cognito-auth';
import { clearStoredSession, isSessionExpired, loadStoredSession, storeSession, type CognitoSession } from '@/lib/cognito-session';

const EXPIRED = 'Your session has ended. Sign in again to see your logs.';

export class Auth {
  status = $state<'checking' | 'signed-out' | 'signed-in'>('checking');
  error = $state<string | null>(null);
  private session: CognitoSession | null = null;

  /** Finishes a sign-in redirect or restores the stored session. Call once: a sign-in code works only once. */
  async start() {
    try {
      const returned = await completeCognitoHostedUISignIn();
      const session = returned ?? loadStoredSession();
      if (!session) {
        this.status = 'signed-out';
      } else if (isSessionExpired(session)) {
        this.expire();
      } else {
        if (returned) storeSession(returned);
        this.session = session;
        this.status = 'signed-in';
      }
    } catch (cause) {
      this.end(cause instanceof Error ? cause.message : 'Sign-in failed.');
    }
  }

  /** The token for the API, or null after sending the viewer back to sign in. */
  token(): string | null {
    // Another tab may have signed in again since.
    const stored = this.status === 'signed-in' ? loadStoredSession() : null;
    if (stored && !isSessionExpired(stored)) this.session = stored;
    if (this.session && !isSessionExpired(this.session)) return this.session.idToken ?? this.session.accessToken;
    if (this.status === 'signed-in') this.expire();
    return null;
  }

  expire() {
    this.end(EXPIRED);
  }

  async signIn() {
    this.error = null;
    await startCognitoHostedUISignIn('Google');
  }

  signOut() {
    this.end(null);
    startCognitoLogout();
  }

  private end(error: string | null) {
    clearStoredSession();
    this.session = null;
    this.error = error;
    this.status = 'signed-out';
  }
}
