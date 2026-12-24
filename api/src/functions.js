'use strict';
const { app } = require('@azure/functions');
const { handleRequest } = require('./router');
const { openStore } = require('./storage');
let store;
app.http('reiseplaner', {
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  authLevel: 'anonymous',
  route: '{*route}',
  handler: async (request, context) => {
    try {
      if (!store) store = openStore();
      let body = null;
      if (['POST', 'PATCH'].includes(request.method)) {
        try { body = await request.json(); }
        catch { return { status: 400, jsonBody: { error: 'Ungültiges JSON.' } }; }
      }
      return await handleRequest({
        method: request.method, pathname: new URL(request.url).pathname,
        headers: request.headers, body, db: store
      });
    } catch (error) {
      context.error('Reiseplaner API failed', error);
      return { status: 500, jsonBody: { error: 'Serverfehler. Bitte später erneut versuchen.' } };
    }
  }
});
