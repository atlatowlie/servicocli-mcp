/**
 * tools/agent.js — agent access (owner 2026-12-16).
 *
 *   - send_client_message      — text or email a client as the key's person (now or later)
 *   - list_scheduled_messages  — a client's Send later messages
 *   - cancel_scheduled_message — cancel one before it goes out
 *   - get_client_picture       — everything about a client the person may see
 *   - where_in_servico         — where in the web app to do what the API can't
 *   - report_gap               — tell Servico what the agent could not do
 *
 * The server decides everything (permissions, opt-out, own jobs, money
 * redaction, the daily message limit); these tools only call it.
 */

import { randomUUID } from 'node:crypto';
import { apiRequest } from '../apiClient.js';
import { IDEMPOTENCY_KEY_SCHEMA } from './_shared.js';

export const tools = [
  {
    name: 'send_client_message',
    description:
      'Text (sms) or email a client AS your person: it shows in the Servico ' +
      'Inbox like one they typed, with the same rules (their permissions, the ' +
      'client\'s texts-off, own jobs). Give send_at to send it later (up to 14 ' +
      'days, company time if no zone). Each message counts toward the key\'s ' +
      'daily message limit (429 daily_message_limit_reached when used up). ' +
      'Other refusals: 409 recipient_opted_out (client turned texts off), ' +
      '503 no_from_number (company has no number to text from), 403 ' +
      'no_active_job (not on one of your person\'s jobs). Write only what your ' +
      'person asked you to send, and before sending to more than one client ' +
      'show your person the list and the text and get a yes.',
    scope: 'messages:write',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['customer_id', 'channel', 'body'],
      properties: {
        customer_id: { type: 'string', minLength: 1, description: 'The client (customer) id.' },
        channel: { type: 'string', enum: ['sms', 'email'] },
        body: { type: 'string', minLength: 1, maxLength: 5000 },
        subject: { type: 'string', minLength: 1, maxLength: 300, description: 'Email subject (email only, required for email).' },
        send_at: {
          type: 'string',
          description: 'Send later: ISO-8601 date-time, in the future and at most 14 days out.',
        },
        idempotency_key: IDEMPOTENCY_KEY_SCHEMA,
      },
    },
    async handler(args) {
      const { customer_id, idempotency_key, ...body } = args || {};
      return apiRequest({
        method: 'POST',
        path: `/customers/${encodeURIComponent(customer_id)}/messages`,
        body,
        headers: { 'Idempotency-Key': idempotency_key || randomUUID() },
      });
    },
  },

  {
    name: 'list_scheduled_messages',
    description: 'List a client\'s Send later messages that have not gone out yet (and recent failures), soonest first.',
    scope: 'messages:write',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['customer_id'],
      properties: {
        customer_id: { type: 'string', minLength: 1 },
      },
    },
    async handler(args) {
      return apiRequest({
        method: 'GET',
        path: `/customers/${encodeURIComponent(args.customer_id)}/messages/scheduled`,
      });
    },
  },

  {
    name: 'cancel_scheduled_message',
    description: 'Cancel a Send later message before it goes out.',
    scope: 'messages:write',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: {
        id: { type: 'string', minLength: 1, description: 'The scheduled message id.' },
      },
    },
    async handler(args) {
      return apiRequest({
        method: 'DELETE',
        path: `/scheduled-messages/${encodeURIComponent(args.id)}`,
      });
    },
  },

  {
    name: 'get_client_picture',
    description:
      'Everything about one client your person may see, in one call: details, ' +
      'contacts, jobs, quotes, invoices, meetings, tasks, job notes, form ' +
      'answers and the newest Inbox texts and emails. Sections you may not see ' +
      'are listed in `withheld`; money is hidden as in the app. Each record has ' +
      'a web_url to open it in Servico.',
    scope: 'customers:read',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['customer_id'],
      properties: {
        customer_id: { type: 'string', minLength: 1 },
      },
    },
    async handler(args) {
      return apiRequest({
        method: 'GET',
        path: `/customers/${encodeURIComponent(args.customer_id)}/picture`,
      });
    },
  },

  {
    name: 'where_in_servico',
    description:
      'When something can\'t be done through these tools (send a quote for ' +
      'signature, take a card payment, phone lines, settings, API keys…), ask ' +
      'where to do it in the Servico web app: returns the steps and a link to ' +
      'give your person. Leave topic empty to list every entry.',
    scope: null, // any key
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        topic: { type: 'string', maxLength: 200, description: 'What the person wants to do, in a few words.' },
        id: { type: 'string', maxLength: 200, description: 'A record id to put in the link (e.g. the quote).' },
      },
    },
    async handler(args) {
      return apiRequest({
        method: 'GET',
        path: '/help/where',
        query: { topic: args?.topic, id: args?.id },
      });
    },
  },

  {
    name: 'report_gap',
    description:
      'Tell Servico, in one short line, something your person asked for that ' +
      'you could not do with these tools, so it can be built. Never include ' +
      'client names, phone numbers, emails, addresses, amounts or any other ' +
      'client details: ' +
      'describe only the kind of task (e.g. "attach a photo to a job note").',
    scope: null, // any key
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['summary'],
      properties: {
        summary: { type: 'string', minLength: 1, maxLength: 200 },
        tried_tool: { type: 'string', maxLength: 100, description: 'The tool you tried, if any.' },
      },
    },
    async handler(args) {
      const body = { summary: args.summary };
      if (args.tried_tool) body.tried_tool = args.tried_tool;
      return apiRequest({ method: 'POST', path: '/feedback/gap', body });
    },
  },
];
