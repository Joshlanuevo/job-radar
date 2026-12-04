import { ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { OAuth2Client } from 'google-auth-library';
import { Model, Types } from 'mongoose';
import { User } from './schemas/user.schema.js';

type UserWithId = User & { _id: Types.ObjectId };

const toPublicUser = (user: UserWithId) => ({
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    picture: user.picture,
});

@Injectable()
export class AuthService {
    private readonly google = new OAuth2Client();
    private readonly clientId: string;
    private readonly allowedEmails: string[];

    constructor(
        @InjectModel(User.name) private readonly userModel: Model<User>,
        private readonly jwt: JwtService,
        config: ConfigService,
    ) {
        this.clientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
        this.allowedEmails = (config.get<string>('ALLOWED_EMAILS') ?? '')
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
    }

    async loginWithGoogle(credential: string) {
        // 1. Check that Google really signed this token, for OUR app (audience)
        let payload;
        try {
            const ticket = await this.google.verifyIdToken({ idToken: credential, audience: this.clientId });
            payload = ticket.getPayload();
        } catch {
            throw new UnauthorizedException('Invalid Google token');
        }
        if (!payload?.sub || !payload.email || !payload.email_verified) {
            throw new UnauthorizedException('Google account has no verified email');
        }

        // 2. Invite-only: your Claude key pays for every user
        const email = payload.email.toLowerCase();
        if (this.allowedEmails.length > 0 && !this.allowedEmails.includes(email)) {
            throw new ForbiddenException('JobRadar is invite-only for now');
        }

        // 3. Create the user on first login, refresh name/picture on later logins
        const user = await this.userModel
            .findOneAndUpdate(
                { googleId: payload.sub },
                { email, name: payload.name ?? null, picture: payload.picture ?? null },
                { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
            )
            .lean();
        if (!user) throw new UnauthorizedException(); // can't happen with upsert, but keeps TS happy

        // 4. Our own session token: only the user id inside
        const token = await this.jwt.signAsync({ sub: user._id.toString() });
        return { user: toPublicUser(user), token };
    }

    async getDefaultParser(id: string) {
        const user = await this.userModel.findById(id).lean();
        if (!user) throw new NotFoundException('User not found');
        return toPublicUser(user);
    }
}