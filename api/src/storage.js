'use strict';
const fs = require('node:fs');
const path = require('node:path');

function localStore(filename = path.join(__dirname, '..', '.local', 'reiseplaner.db')) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'sql', 'local.sql'), 'utf8'));
  const adapter = {
    query: async (sql, params = {}) => db.prepare(sql).all(params),
    execute: async (sql, params = {}) => {
      const result = db.prepare(sql).run(params);
      return { affected: result.changes };
    },
    transaction: async (fn) => {
      db.exec('BEGIN IMMEDIATE');
      try { const result = await fn(adapter); db.exec('COMMIT'); return result; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    close: () => db.close()
  };
  return adapter;
}

function azureStore(connectionString) {
  if (!connectionString) throw new Error('SQL_CONNECTION_STRING ist nicht konfiguriert.');
  // Lazily loaded only in the Azure runtime. Pool is shared across warm requests.
  const sql = require('mssql');
  const poolPromise = new sql.ConnectionPool(connectionString).connect();
  function requestOf(owner, params) {
    const req = new sql.Request(owner);
    for (const [key, value] of Object.entries(params)) {
      if (!/^[a-z][a-z0-9_]*$/i.test(key)) throw new Error('Invalid SQL parameter');
      req.input(key, value === undefined ? null : value);
    }
    return req;
  }
  function adapterFor(owner) {
    return {
      query: async (text, params = {}) => (await requestOf(owner, params).query(text)).recordset,
      execute: async (text, params = {}) => {
        const result = await requestOf(owner, params).query(text);
        return { affected: result.rowsAffected.reduce((a, b) => a + b, 0) };
      }
    };
  }
  return {
    query: async (text, params) => adapterFor(await poolPromise).query(text, params),
    execute: async (text, params) => adapterFor(await poolPromise).execute(text, params),
    transaction: async (fn) => {
      const transaction = new sql.Transaction(await poolPromise);
      await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      try { const value = await fn(adapterFor(transaction)); await transaction.commit(); return value; }
      catch (err) { try { await transaction.rollback(); } catch { /* transaction may have aborted */ } throw err; }
    }
  };
}

function openStore() {
  if (process.env.LOCAL_DEV === '1') return localStore();
  return azureStore(process.env.SQL_CONNECTION_STRING);
}
module.exports = { localStore, azureStore, openStore };
