import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000/api';

test('users flow: list, validate, create, update, and delete', async () => {
    const listRes = await fetch(`${BASE_URL}/users`);
    assert.equal(listRes.status, 200);
    const initialUsers = await listRes.json();
    assert.ok(Array.isArray(initialUsers));

    const notFoundRes = await fetch(`${BASE_URL}/users/999999`);
    assert.equal(notFoundRes.status, 404);

    const missingFieldsRes = await fetch(`${BASE_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'OnlyName' })
    });
    assert.equal(missingFieldsRes.status, 400);

    const createRes = await fetch(`${BASE_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            username: 'TestUser',
            email: 'testuser@example.com',
            phonenumber: '9876543210'
        })
    });
    assert.equal(createRes.status, 201);
    const afterCreate = await createRes.json();
    const created = afterCreate.find((u) => u.email === 'testuser@example.com');
    assert.ok(created);

    const updateRes = await fetch(`${BASE_URL}/users/${created.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'UpdatedUser' })
    });
    assert.equal(updateRes.status, 200);
    const updatedData = await updateRes.json();
    assert.equal(updatedData.Updateduser.username, 'UpdatedUser');

    const deleteRes = await fetch(`${BASE_URL}/users/${created.id}`, {
        method: 'DELETE'
    });
    assert.equal(deleteRes.status, 200);

    const afterDeleteRes = await fetch(`${BASE_URL}/users/${created.id}`);
    assert.equal(afterDeleteRes.status, 404);
});
