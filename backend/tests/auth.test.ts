import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { User } from '../src/models/user.model.js';
import { api, app, createUser } from './helpers.js';

const registration = { name: 'Jane Doe', email: 'Jane.Doe@Example.com', password: 'Secret123' };

function authCookie(res: request.Response): string {
  const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  return cookies?.find((cookie) => cookie.startsWith('access_token=')) ?? '';
}

describe('POST /api/auth/register', () => {
  it('creates a user, returns a JWT and sets an httpOnly cookie', async () => {
    const res = await api().post('/api/auth/register').send(registration).expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({ name: 'Jane Doe', email: 'jane.doe@example.com', role: 'user' });
    expect(res.body.data.user.id).toEqual(expect.any(String));
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.user).not.toHaveProperty('_id');
    expect(res.body.data.token).toEqual(expect.any(String));

    const cookie = authCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('stores the password as a bcrypt hash', async () => {
    await api().post('/api/auth/register').send(registration).expect(201);
    const stored = await User.findOne({ email: 'jane.doe@example.com' }).select('+password');
    expect(stored?.password).not.toBe(registration.password);
    expect(stored?.password).toMatch(/^\$2[aby]\$/);
  });

  it('never lets a client self-assign the admin role', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ ...registration, role: 'admin' })
      .expect(201);
    expect(res.body.data.user.role).toBe('user');
  });

  it('validates the payload and reports every invalid field', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'J', email: 'not-an-email', password: 'short' })
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('requires passwords to contain letters and numbers', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ ...registration, password: 'onlyletters' })
      .expect(400);
    expect(res.body.error.details[0].message).toMatch(/number/);
  });

  it('rejects duplicate emails (case-insensitive)', async () => {
    await api().post('/api/auth/register').send(registration).expect(201);
    const res = await api()
      .post('/api/auth/register')
      .send({ ...registration, email: 'JANE.DOE@example.com' })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with valid credentials', async () => {
    await createUser({ email: 'login@example.com', password: 'Password123' });
    const res = await api()
      .post('/api/auth/login')
      .send({ email: 'LOGIN@example.com', password: 'Password123' })
      .expect(200);

    expect(res.body.data.user.email).toBe('login@example.com');
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(authCookie(res)).toMatch(/^access_token=/);
  });

  it('returns the same generic error for a wrong password and an unknown email', async () => {
    await createUser({ email: 'login@example.com', password: 'Password123' });

    const wrongPassword = await api()
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'WrongPass1' })
      .expect(401);
    const unknownEmail = await api()
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123' })
      .expect(401);

    expect(wrongPassword.body.error).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    expect(unknownEmail.body.error).toEqual(wrongPassword.body.error);
  });

  it('validates the payload', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'x' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user with a Bearer token', async () => {
    const { auth, user } = await createUser();
    const res = await api().get('/api/auth/me').set(auth).expect(200);
    expect(res.body.data.user).toMatchObject({ id: user.id, email: user.email, role: 'user' });
  });

  it('returns the current user with the auth cookie (browser flow)', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(registration).expect(201);
    const res = await agent.get('/api/auth/me').expect(200);
    expect(res.body.data.user.email).toBe('jane.doe@example.com');
  });

  it('rejects requests without a token', async () => {
    const res = await api().get('/api/auth/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects malformed, expired and foreign-signed tokens', async () => {
    const { user } = await createUser();
    const expired = jwt.sign(
      { sub: user.id, role: 'user', exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET as string,
    );
    const foreign = jwt.sign({ sub: user.id, role: 'admin' }, 'some-other-secret-that-is-long-enough-123');

    for (const token of ['garbage', expired, foreign]) {
      const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    }
  });

  it('rejects tokens of users that no longer exist', async () => {
    const { auth, user } = await createUser();
    await User.deleteOne({ _id: user._id });
    const res = await api().get('/api/auth/me').set(auth).expect(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('uses the role stored in the database, not the one in the token', async () => {
    const { user } = await createUser();
    // Token claims admin, but the account is a regular user.
    const forged = jwt.sign({ sub: user.id, role: 'admin' }, process.env.JWT_SECRET as string);
    await api().get('/api/users').set('Authorization', `Bearer ${forged}`).expect(403);
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the auth cookie', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(registration).expect(201);

    const res = await agent.post('/api/auth/logout').expect(200);
    expect(authCookie(res)).toMatch(/access_token=;/);
    await agent.get('/api/auth/me').expect(401);
  });
});
