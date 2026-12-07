import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { User } from "../generated/prisma/client";

@Injectable()
export class UsersService {
    // constructor(private readonly prisma: PrismaService) { }

    private readonly prisma: PrismaService;
    constructor(prisma: PrismaService) {
        this.prisma = prisma;
    }

    findByEmail(email: string): Promise<User | null> {
        return this.prisma.user.findUnique({ where: { email } });
    }

    findById(id: string): Promise<User | null> {
        return this.prisma.user.findUnique({ where: { id } });
    }

    create(data: {
        email: string;
        password: string; // already hashed — AuthService hashes before calling this
        firstName?: string;
        lastName?: string;
    }): Promise<User> {
        return this.prisma.user.create({ data });
    }
}