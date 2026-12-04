import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class User {
    @Prop({ required: true, unique: true })
    googleId: string; // Google's "sub": never changes, unlike email

    @Prop({ required: true })
    email: string;

    @Prop({ type: String, default: null })
    name: string | null;

    @Prop({ type: String, default: null })
    picture: string | null;
}

export const UserSchema = SchemaFactory.createForClass(User);