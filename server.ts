import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ConstraintError, relationalStore } from './src/db/relationalStore.ts';
import { runReadOnlySql } from './src/db/sqlEvaluator.ts';
import { SQL_SCRIPT_FILES } from './src/db/sqlScripts.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

function parseIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ConstraintError(`Invalid primary key identifier "${raw}"`, 'invalid_pk', 400);
  }
  return id;
}

function handleError(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ConstraintError) {
    res.status(err.status).json({ error: err.message, constraint: err.constraint });
    return;
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  console.error('API Error:', err);
  res.status(500).json({ error: message });
}

// ==================== SNAPSHOT & SEED RESET ====================
app.get('/api/snapshot', (_req, res) => {
  res.json({
    data: relationalStore.getSnapshot(),
    aggregates: relationalStore.getAggregateMetrics(),
  });
});

app.post('/api/reset', (_req, res) => {
  const data = relationalStore.resetToSeed();
  res.json({
    data,
    aggregates: relationalStore.getAggregateMetrics(),
  });
});

// ==================== STUDENTS ====================
app.get('/api/students', (_req, res) => {
  res.json(relationalStore.listStudents());
});

app.post('/api/students', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createStudent(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/students/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateStudent(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/students/:id', (req, res, next) => {
  try {
    relationalStore.deleteStudent(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== CLUBS ====================
app.get('/api/clubs', (_req, res) => {
  res.json(relationalStore.listClubs());
});

app.post('/api/clubs', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createClub(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/clubs/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateClub(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/clubs/:id', (req, res, next) => {
  try {
    relationalStore.deleteClub(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== CLUB MEMBERSHIPS ====================
app.post('/api/memberships', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createMembership(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/memberships/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateMembership(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/memberships/:id', (req, res, next) => {
  try {
    relationalStore.deleteMembership(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== EVENTS ====================
app.post('/api/events', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createEvent(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/events/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateEvent(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/events/:id', (req, res, next) => {
  try {
    relationalStore.deleteEvent(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== EVENT REGISTRATIONS ====================
app.post('/api/registrations', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createRegistration(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/registrations/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateRegistration(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/registrations/:id', (req, res, next) => {
  try {
    relationalStore.deleteRegistration(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== EQUIPMENT INVENTORY ====================
app.post('/api/equipment', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createEquipment(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/equipment/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateEquipment(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/equipment/:id', (req, res, next) => {
  try {
    relationalStore.deleteEquipment(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== EQUIPMENT CHECKOUTS ====================
app.post('/api/checkouts', (req, res, next) => {
  try {
    res.status(201).json(relationalStore.createCheckout(req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.put('/api/checkouts/:id', (req, res, next) => {
  try {
    res.json(relationalStore.updateCheckout(parseIdParam(req.params.id), req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/checkouts/:id', (req, res, next) => {
  try {
    relationalStore.deleteCheckout(parseIdParam(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ==================== REPORTS & SQL RUNNER ====================
app.get('/api/reports/club-fees', (_req, res) => {
  res.json(relationalStore.getClubFeeBudgetReport());
});

app.get('/api/reports/equipment-overdue', (_req, res) => {
  res.json(relationalStore.getEquipmentOverdueReport());
});

app.get('/api/reports/student-participation', (_req, res) => {
  res.json(relationalStore.getStudentParticipationReport());
});

app.get('/api/reports/aggregates', (_req, res) => {
  res.json(relationalStore.getAggregateMetrics());
});

app.post('/api/sql/query', (req, res) => {
  const sql = typeof req.body?.sql === 'string' ? req.body.sql : '';
  if (!sql.trim()) {
    res.status(400).json({ error: 'SQL query cannot be empty.' });
    return;
  }
  try {
    const result = runReadOnlySql(sql, relationalStore);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Query execution error';
    res.status(400).json({ error: message });
  }
});

app.get('/api/sql/scripts', (_req, res) => {
  const sqlDir = path.resolve(__dirname, 'sql');
  const scripts = SQL_SCRIPT_FILES.map((meta) => {
    const resolved = path.resolve(sqlDir, meta.filename);
    if (!resolved.startsWith(sqlDir + path.sep)) {
      return { ...meta, content: '-- Unavailable' };
    }
    const content = fs.existsSync(resolved) ? fs.readFileSync(resolved, 'utf-8') : '-- Script not found';
    return { ...meta, content };
  });
  res.json(scripts);
});

app.use(handleError);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusLedger server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
