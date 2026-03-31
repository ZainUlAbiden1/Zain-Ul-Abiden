import './setup';
import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/shared/infrastructure/database/prisma-client';
import { TEST_TOKEN, TEST_TOKEN_HASH, TEST_USER_EXTERNAL_ID, TEST_NONCE, TEST_TIMESTAMP } from './setup';
import type { Express } from 'express';

let app: Express;
let testUserId: string;

beforeAll(async () => {
  app = createApp();

  // Clean test data
  await prisma.usedNonce.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.monthlyUsage.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.user.deleteMany();

  // Create test user
  const user = await prisma.user.create({
    data: {
      externalId: TEST_USER_EXTERNAL_ID,
      email: 'test@example.com',
      role: 'user',
    },
  });
  testUserId = user.id;

  // Create session for the test token
  await prisma.userSession.create({
    data: {
      userId: user.id,
      tokenHash: TEST_TOKEN_HASH,
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
});

afterAll(async () => {
  await prisma.usedNonce.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.monthlyUsage.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.user.deleteMany();
  await prisma.$disconnect();
});

describe('Chat API - Authenticated Access', () => {
  it('should reject requests without authorization header', async () => {
    const res = await request(app)
      .post('/api/v1/chat')
      .send({ question: 'Hello?' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('should reject requests without nonce headers', async () => {
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .send({ question: 'Hello?' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NONCE_INVALID');
  });

  it('should accept valid authenticated request with nonce', async () => {
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Nonce', TEST_NONCE())
      .set('X-Request-Timestamp', TEST_TIMESTAMP())
      .send({ question: 'What is DDD?' });
    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.question).toBe('What is DDD?');
    expect(res.body.data.answer).toBeDefined();
    expect(res.body.data.tokenUsage).toBeDefined();
  });

  it('should reject reused nonce', async () => {
    const nonce = TEST_NONCE();
    // First request - should succeed
    await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Nonce', nonce)
      .set('X-Request-Timestamp', TEST_TIMESTAMP())
      .send({ question: 'First?' });

    // Second request with same nonce - should fail
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Nonce', nonce)
      .set('X-Request-Timestamp', TEST_TIMESTAMP())
      .send({ question: 'Reuse?' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NONCE_INVALID');
  });

  it('should respect free quota limit (3 messages)', async () => {
    // Reset usage
    await prisma.monthlyUsage.deleteMany({ where: { userId: testUserId } });

    // Send 3 free messages (we already sent some above, reset quota to be sure)
    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post('/api/v1/chat')
        .set('Authorization', `Bearer ${TEST_TOKEN}`)
        .set('Content-Type', 'application/json')
        .set('X-Request-Nonce', TEST_NONCE())
        .set('X-Request-Timestamp', TEST_TIMESTAMP())
        .send({ question: `Message ${i + 1}` });
      expect(res.status).toBe(201);
    }

    // 4th message without subscription should fail
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Nonce', TEST_NONCE())
      .set('X-Request-Timestamp', TEST_TIMESTAMP())
      .send({ question: 'Fourth message' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('QUOTA_EXCEEDED');
  });

  it('should validate request body schema', async () => {
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Nonce', TEST_NONCE())
      .set('X-Request-Timestamp', TEST_TIMESTAMP())
      .send({ question: '', extra_field: 'bad' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('should reject request without content-type', async () => {
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('X-Request-Nonce', TEST_NONCE())
      .set('X-Request-Timestamp', TEST_TIMESTAMP())
      .send('not json');
    expect([400, 415]).toContain(res.status);
  });
});

describe('Chat API - GET endpoints', () => {
  it('should list user messages', async () => {
    const res = await request(app)
      .get('/api/v1/chat')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('X-Request-Nonce', TEST_NONCE())
      .set('X-Request-Timestamp', TEST_TIMESTAMP());
    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.pagination).toBeDefined();
  });
});
