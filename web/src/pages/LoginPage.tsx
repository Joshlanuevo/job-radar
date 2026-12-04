import { GoogleLogin } from '@react-oauth/google';
import { useState } from 'react';
import { ApiError, loginWithGoogle, type User } from '../api';

export function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
    const [error, setError] = useState<string | null>(null);

    async function handleCredential(credential: string | undefined) {
        if (!credential) {
            setError('Google sign-in failed.');
            return;
        }
        try {
            onLogin(await loginWithGoogle(credential));
        } catch (err) {
            setError(
                err instanceof ApiError && err.status === 403
                    ? 'JobRadar is invite-only for now.'
                    : 'Sign-in failed. Try again.',
            );
        }
    }

    return (
        <div className="grid min-h-screen place-items-center bg-slate-50 px-4 dark:bg-slate-950">
            <div className="grid max-w-sm gap-4 text-center">
                <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">JobRadar</h1>
                <p className="text-slate-500 dark:text-slate-400">
                    Paste a job post. AI extracts the details, your profile decides the score.
                </p>
                <div className="justify-self-center">
                    <GoogleLogin
                        onSuccess={(res) => handleCredential(res.credential)}
                        onError={() => setError('Google sign-in failed.')}
                    />
                </div>
                {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            </div>
        </div>
    );
}