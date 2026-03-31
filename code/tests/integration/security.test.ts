import './setup';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { Express } from 'express';

let app: Express;

beforeAll(() => {
  app = createApp();
});

describe('Security Middleware', () => {
  it('should return security headers', async () => {
    const res = await request(app).get('/health');
    // Helmet headers
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('should return 404 for unknown endpoints', async () => {
    const res = await request(app).get('/api/v1/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('health endpoint should be publicly accessible', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
  });

  it('should reject protected endpoints without auth', async () => {
    const res = await request(app).get('/api/v1/chat');
    expect(res.status).toBe(401);
  });

  it('should reject requests with expired timestamp', async () => {
    const res = await request(app)
      .post('/api/v1/chat')
      .set('Authorization', 'Bearer test-token')
      .set('Content-Type', 'application/json')
      .set('X-Request-Nonce', 'some-nonce')
      .set('X-Request-Timestamp', '1000000000000') // Very old timestamp
      .send({ question: 'Hello?' });
    // Should fail at auth or nonce validation
    expect([401, 403]).toContain(res.status);
  });

  it('should include structured error responses', async () => {
    const res = await request(app).get('/api/v1/chat');
    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBeDefined();
    expect(res.body.error.message).toBeDefined();
  });
});
