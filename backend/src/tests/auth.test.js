import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000/api';

test('auth flow: register, login, and protected route', async () => {
    const email = `authtest_${Date.now()}@example.com`;

    const missingFields = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test' })
    });
    assert.equal(missingFields.status, 400);

    const shortPassword = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test', email, password: '123' })
    });
    assert.equal(shortPassword.status, 400);

    const validRegister = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test', email, password: 'password123' })
    });
    assert.equal(validRegister.status, 201);

    const wrongLogin = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'wrongpass' })
    });
    assert.equal(wrongLogin.status, 401);

    const validLogin = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'password123' })
    });
    assert.equal(validLogin.status, 200);
    const loginData = await validLogin.json();
    assert.ok(loginData.token);

    const noToken = await fetch(`${BASE_URL}/tasks`);
    assert.equal(noToken.status, 401);

    const withToken = await fetch(`${BASE_URL}/tasks`, {
        headers: { Authorization: `Bearer ${loginData.token}` }
    });
    assert.equal(withToken.status, 200);
});
