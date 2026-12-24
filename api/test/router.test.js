'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localStore } = require('../src/storage');
const { handleRequest } = require('../src/router');
const db = localStore(':memory:');
const userA = { provider: 'test', subject: 'alex', name: 'Alex' };
const userB = { provider: 'test', subject: 'bea', name: 'Bea' };
function call(identity, method, path, body) {
  return handleRequest({ identity, method, pathname: '/api' + path, body, headers: {}, db });
}
let trip;
let participant;
test('Anonymous requests are forbidden', async () => {
  assert.equal((await call(null, 'GET', '/trips')).status, 401);
});
test('First account creates a trip and gains admin rights', async () => {
  const response = await call(userA, 'POST', '/trips', { title: 'Segeln', destination: 'Kroatien', start_date: '2027-06-01', end_date: '2027-06-10' });
  assert.equal(response.status, 201);
  trip = response.jsonBody.id;
  const detail = await call(userA, 'GET', `/trips/${trip}`);
  assert.equal(detail.jsonBody.role, 'admin');
  assert.equal(detail.jsonBody.participants.length, 1);
  assert.equal(detail.jsonBody.participants[0].has_login, 1);
});
test('Trip visibility is scoped to linked accounts', async () => {
  assert.equal((await call(userB, 'GET', '/trips')).jsonBody.length, 0);
  assert.equal((await call(userB, 'GET', `/trips/${trip}`)).status, 403);
  assert.equal((await call(userB, 'POST', `/trips/${trip}/participants`, { display_name: 'Hacker' })).status, 403);
});
test('Admin can add no-login person, edit stay and role', async () => {
  const created = await call(userA, 'POST', `/trips/${trip}/participants`, { display_name: 'Stefan', arrival_date: '2027-06-04', departure_date: '2027-06-07' });
  assert.equal(created.status, 201);
  participant = created.jsonBody.id;
  const edited = await call(userA, 'PATCH', `/trips/${trip}/participants/${participant}`, { role: 'admin', arrival_date: '2027-06-05' });
  assert.equal(edited.status, 200);
  const detail = await call(userA, 'GET', `/trips/${trip}`);
  assert.equal(detail.jsonBody.participants.find(p => p.id === participant).role, 'admin');
  assert.equal(detail.jsonBody.participants.find(p => p.id === participant).has_login, 0);
  // An anonymous admin cannot log in or impersonate anyone.
  assert.equal((await call(userB, 'GET', `/trips/${trip}`)).status, 403);
});
test('Invalid dates and roles rejected', async () => {
  assert.equal((await call(userA, 'POST', `/trips/${trip}/participants`, { display_name: 'X', arrival_date: '2027-06-12' })).status, 400);
  assert.equal((await call(userA, 'PATCH', `/trips/${trip}/participants/${participant}`, { role: 'owner' })).status, 400);
  assert.equal((await call(userA, 'POST', '/trips', { title: 'X', destination: 'Y', start_date: '2027-02-30', end_date: '2027-03-01' })).status, 400);
});
test('Create second trip reuses same authenticated person', async () => {
  assert.equal((await call(userA, 'POST', '/trips', { title: 'Weekend', destination: 'Tessin', start_date: '2027-08-01', end_date: '2027-08-04' })).status, 201);
  assert.equal((await call(userA, 'GET', '/trips')).jsonBody.length, 2);
});
test('Admin cannot remove the last admin', async () => {
  const admins = (await call(userA, 'GET', `/trips/${trip}`)).jsonBody.participants;
  const adminA = admins.find(p => p.has_login === 1);
  assert.equal((await call(userA, 'PATCH', `/trips/${trip}/participants/${adminA.id}`, { role: 'participant' })).status, 409);
  assert.equal((await call(userA, 'DELETE', `/trips/${trip}/participants/${adminA.id}`)).status, 409);
});
test('Trip dates cannot invalidate existing personal dates', async () => {
  assert.equal((await call(userA, 'PATCH', `/trips/${trip}`, { start_date: '2027-06-08' })).status, 409);
});
test('Only administrator can delete a trip, and deleted trip vanishes', async () => {
  assert.equal((await call(userB, 'DELETE', `/trips/${trip}`)).status, 403);
  assert.equal((await call(userA, 'DELETE', `/trips/${trip}`)).status, 200);
  assert.equal((await call(userA, 'GET', '/trips')).jsonBody.length, 1);
});
