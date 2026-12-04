import type { CookieOptions, Request } from "express";

export const SESSION_COOKIE = 'jr_session';

export const sessionCookieOptions = (isProd: boolean): CookieOptions => ({
    httpOnly: true, // JS can't read it
    secure: isProd, // HTTPS only in production
    sameSite: 'lax',
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days, same as the JWT
});

export interface AuthedRequest extends Request {
    userId: string;
}