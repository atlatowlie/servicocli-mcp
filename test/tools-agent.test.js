/**
 * test/tools-agent.test.js — agent access tools (owner 2026-12-16).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { tools } from '../src/tools/agent.js';
import { tools as formTools } from '../src/tools/forms.js';
import { getApiKey, KEY_HELP } from '../src/apiClient.js';
import { assertValidToolSchema, callTool } from './_helpers.js';

const byName = (name) => tools.find((x) => x.name === name) || formTools.find((x) => x.name === name);

test('agent tool schemas are valid', () => {
  for (const t of tools) assertValidToolSchema(t.inputSchema, t.name);
});

test('send_client_message: POST /customers/:id/messages with Idempotency-Key, id not in body', async () => {
  const { recorded } = await callTool(byName('send_client_message'),
    { customer_id: 'c-1', channel: 'email', subject: 'Your quote', body: 'Hi', send_at: '2026-12-20T09:00' });
  assert.equal(recorded.method, 'POST');
  assert.equal(recorded.url, '/api/v1/customers/c-1/messages');
  assert.deepEqual(recorded.body, { channel: 'email', subject: 'Your quote', body: 'Hi', send_at: '2026-12-20T09:00' });
  assert.ok(recorded.headers['idempotency-key']);
});

test('send_client_message: the description warns it sends as the person, counts, and needs a yes for bulk', () => {
  const d = byName('send_client_message').description;
  assert.match(d, /AS your person/);
  assert.match(d, /daily_message_limit_reached/);
  assert.match(d, /recipient_opted_out/);
  assert.match(d, /no_from_number/);
  assert.match(d, /no_active_job/);
  assert.match(d, /more than one client[\s\S]*get a yes/);
});

test('scheduled messages: list and cancel', async () => {
  const list = await callTool(byName('list_scheduled_messages'), { customer_id: 'c-1' });
  assert.equal(list.recorded.url, '/api/v1/customers/c-1/messages/scheduled');
  const cancel = await callTool(byName('cancel_scheduled_message'), { id: 'sm-1' });
  assert.equal(cancel.recorded.method, 'DELETE');
  assert.equal(cancel.recorded.url, '/api/v1/scheduled-messages/sm-1');
});

test('get_client_picture: GET /customers/:id/picture', async () => {
  const { recorded } = await callTool(byName('get_client_picture'), { customer_id: 'c 2' });
  assert.equal(recorded.url, '/api/v1/customers/c%202/picture');
});

test('form answers: get_form_response and include_answers on the list', async () => {
  const one = await callTool(byName('get_form_response'), { id: 'fr-1' });
  assert.equal(one.recorded.url, '/api/v1/form-responses/fr-1');
  const list = await callTool(byName('list_form_responses'), { form_id: 'fm-1', include_answers: true });
  assert.match(list.recorded.url, /^\/api\/v1\/forms\/fm-1\/responses\?.*include=answers/);
  const plain = await callTool(byName('list_form_responses'), { form_id: 'fm-1' });
  assert.doesNotMatch(plain.recorded.url, /include=/);
});

test('where_in_servico: GET /help/where?topic=; needs no scope', async () => {
  const t = byName('where_in_servico');
  assert.equal(t.scope, null);
  const { recorded } = await callTool(t, { topic: 'send quote for signature', id: 'q-1' });
  assert.match(recorded.url, /^\/api\/v1\/help\/where\?/);
  assert.match(recorded.url, /topic=send/);
});

test('report_gap: POST /feedback/gap; the description says no client details', async () => {
  const t = byName('report_gap');
  assert.match(t.description, /Never include\s+client names, phone numbers, emails, addresses/);
  assert.equal(t.inputSchema.properties.summary.maxLength, 200);
  const { recorded } = await callTool(t, { summary: 'attach a photo to a job note', tried_tool: 'create_job_note' });
  assert.equal(recorded.url, '/api/v1/feedback/gap');
  assert.deepEqual(recorded.body, { summary: 'attach a photo to a job note', tried_tool: 'create_job_note' });
});

test('no key: the answer says where to get one (Settings → AI → My agent)', () => {
  assert.match(KEY_HELP, /Settings → AI → My agent/);
  assert.match(KEY_HELP, /https:\/\/app\.servicocrm\.com\/settings\/ai\/my-agent/);
  assert.throws(() => getApiKey({}), (e) => e.code === 'config_error' && e.message.includes(KEY_HELP));
  assert.throws(() => getApiKey({ SERVICO_API_KEY: 'nope' }), (e) => e.message.includes(KEY_HELP));
});
