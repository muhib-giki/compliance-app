import { Test } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
    let authService: AuthService;

    // fakes we can program and inspect
    const usersService = {
        findByEmail: jest.fn(),
        findById: jest.fn(),
        create: jest.fn(),
    };
    const jwtService = { signAsync: jest.fn().mockResolvedValue('fake-token') };
    const prisma = {}; // signup doesn't touch Prisma, so an empty stub satisfies the constructor

    beforeEach(async () => {
        jest.clearAllMocks();

        const moduleRef = await Test.createTestingModule({
            providers: [
                AuthService,
                { provide: UsersService, useValue: usersService },
                { provide: JwtService, useValue: jwtService },
                { provide: PrismaService, useValue: prisma },
            ],
        }).compile();

        authService = moduleRef.get(AuthService);
    });

    describe('signup', () => {
        it('throws ConflictException when the email already exists', async () => {
            usersService.findByEmail.mockResolvedValue({ id: '1', email: 'taken@example.com' });

            await expect(authService.signup(
                { email: 'taken@example.com', password: 'password123' }
            )).rejects.toThrow(ConflictException);

            expect(usersService.create).not.toHaveBeenCalled();
        });

        it('hashes the password and returns the user without it', async () => {
            usersService.findByEmail.mockResolvedValue(null);
            usersService.create.mockResolvedValue({
                id: '1',
                email: 'new@example.com',
                password: 'stored-hash',
                firstName: 'New',
                lastName: null,
            });

            const result = await authService.signup({
                email: 'new@example.com',
                password: 'password123',
                firstName: 'New',
            });

            // create was called with a HASHED password, not the plaintext
            expect(usersService.create).toHaveBeenCalledTimes(1);
            const createArg = usersService.create.mock.calls[0][0];
            expect(createArg.email).toBe('new@example.com');
            expect(createArg.password).not.toBe('password123');
            expect(createArg.password).toContain('$argon2');   // real argon2 hash format

            // the returned object never carries the password
            expect(result).not.toHaveProperty('password');
            expect(result.email).toBe('new@example.com');
        });
    });
});