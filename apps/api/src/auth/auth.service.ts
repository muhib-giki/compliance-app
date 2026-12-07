import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import * as argon2 from "argon2";
import { randomBytes, createHash } from 'crypto';
import { UsersService } from '../users/users.service';
import { SignupDto } from './dto/signup.dto';
import { JwtService } from "@nestjs/jwt";
import { LoginDto } from "./dto/login.dto";
import { PrismaService } from '../prisma/prisma.service';


@Injectable()
export class AuthService {
    constructor(
        private readonly usersService: UsersService,
        private readonly jwtService: JwtService,
        private readonly prisma: PrismaService,
    ) { }

    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    private async issueRefreshToken(userId: string): Promise<string> {
        const refreshToken = randomBytes(32).toString('hex');   // the opaque random token
        const hashedToken = this.hashToken(refreshToken);        // what we store

        const REFRESH_TTL_DAYS = 7;
        const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

        await this.prisma.refreshToken.create({
            data: { hashedToken, userId, expiresAt },
        });

        return refreshToken;   // return the RAW token (the hash stays in the DB)
    }

    async signup(dto: SignupDto) {
        const existing = await this.usersService.findByEmail(dto.email);
        if (existing) {
            throw new ConflictException('Email already registered');
        }

        const hashedPassword = await argon2.hash(dto.password, {
            type: argon2.argon2id,
        });
        const user = await this.usersService.create({
            email: dto.email,
            password: hashedPassword,
            firstName: dto.firstName,
            lastName: dto.lastName,
        });

        const { password, ...safeUser } = user; // drop the hash before returning
        return safeUser;
    }

    async login(dto: LoginDto) {
        const user = await this.usersService.findByEmail(dto.email);
        if (!user) throw new UnauthorizedException('Invalid credentials');

        const passwordValid = await argon2.verify(user.password, dto.password);
        if (!passwordValid) throw new UnauthorizedException('Invalid credentials');

        const accessToken = await this.jwtService.signAsync({
            sub: user.id,
            email: user.email,
        });
        const refreshToken = await this.issueRefreshToken(user.id);

        const { password, ...safeUser } = user;
        return { accessToken, refreshToken, user: safeUser };
    }

    async refresh(rawRefreshToken: string) {
        const hashedToken = this.hashToken(rawRefreshToken);

        const stored = await this.prisma.refreshToken.findUnique({
            where: { hashedToken },
        });

        // unknown token (garbage, or already cleaned up) → reject
        if (!stored) {
            throw new UnauthorizedException('Invalid refresh token');
        }

        // REUSE DETECTED: a token we issued, but already revoked, is being replayed.
        // A legit client never reuses a rotated-away token → treat as theft.
        if (stored.revokedAt) {
            await this.prisma.refreshToken.updateMany({
                where: { userId: stored.userId, revokedAt: null },
                data: { revokedAt: new Date() },          // nuke the whole active family
            });
            throw new UnauthorizedException('Refresh token reuse detected');
        }

        // expired → reject
        if (stored.expiresAt < new Date()) {
            throw new UnauthorizedException('Invalid refresh token');
        }

        // valid → rotate
        await this.prisma.refreshToken.update({
            where: { id: stored.id },
            data: { revokedAt: new Date() },
        });

        const user = await this.usersService.findById(stored.userId);
        if (!user) throw new UnauthorizedException('Invalid refresh token');

        const newRefreshToken = await this.issueRefreshToken(stored.userId);
        const accessToken = await this.jwtService.signAsync({ sub: user.id, email: user.email });

        return { accessToken, refreshToken: newRefreshToken };
    }

    async logout(rawRefreshToken: string) {
        const hashedToken = this.hashToken(rawRefreshToken);
        await this.prisma.refreshToken.updateMany({
            where: { hashedToken, revokedAt: null },
            data: { revokedAt: new Date() },
        });
    }
}


