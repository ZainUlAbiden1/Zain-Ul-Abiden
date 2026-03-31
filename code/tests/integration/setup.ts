import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

// We need to mock jose BEFORE any imports that use it
jest.mock('jose', () => ({
  createRemoteJWKSet: jest.fn(),
  jwtVerify: jest.fn().mockResolvedValue({
    payload: {
      sub: 'auth0|test-user-123',
      email: 'test@example.com',
      iss: 'https://test.auth0.com/',
      aud: 'https://api.ggi-backend.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
  }),
  decodeJwt: jest.fn().mockReturnValue({
    sub: 'auth0|test-user-123',
    email: 'test@example.com',
  }),
  errors: {
    JWTExpired: class JWTExpired extends Error { code = 'ERR_JWT_EXPIRED' },
    JWTClaimValidationFailed: class JWTClaimValidationFailed extends Error { code = 'ERR_JWT_CLAIM_VALIDATION_FAILED' },
    JWSSignatureVerificationFailed: class JWSSignatureVerificationFailed extends Error { code = 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED' },
  },
}));

export const TEST_TOKEN = 'test-valid-token-for-integration';
export const TEST_TOKEN_HASH = crypto.createHash('sha256').update(TEST_TOKEN).digest('hex');
export const TEST_USER_EXTERNAL_ID = 'auth0|test-user-123';
export const TEST_NONCE = () => crypto.randomUUID();
export const TEST_TIMESTAMP = () => Date.now().toString();
