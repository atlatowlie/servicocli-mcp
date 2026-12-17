/**
 * tools/users.js — staff roster.
 *
 * Scope: users:read. Every person sees the team; phone is null unless the
 * key's person may see contact phones.
 */

import { apiRequest } from '../apiClient.js';

export const tools = [
  {
    name: 'list_users',
    description:
      'List the active staff of the company (not paginated): id, name, email, phone and role. ' +
      'Phone is null when the key\'s person may not see contact phones. ' +
      'Use the ids for rep, assignee and availability arguments.',
    scope: 'users:read',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    handler() {
      return apiRequest({ method: 'GET', path: '/users' });
    },
  },
];
