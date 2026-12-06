import type { DatabaseState, SqlQueryResult } from '../types/database.ts';
import type { RelationalStore } from './relationalStore.ts';

type Row = Record<string, unknown>;

function stripSqlComments(sql: string): string {
  return sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let buf = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && input[i - 1] !== '\\') {
      inSingle = !inSingle;
      buf += ch;
    } else if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        parts.push(buf.trim());
        buf = '';
        continue;
      }
      buf += ch;
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

function splitTopLevelKeyword(input: string, keyword: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let lastIdx = 0;
  const upper = input.toUpperCase();
  const kw = keyword.toUpperCase();

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && input[i - 1] !== '\\') {
      inSingle = !inSingle;
    } else if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && upper.startsWith(kw, i)) {
        const before = i === 0 ? ' ' : input[i - 1];
        const after = i + kw.length >= input.length ? ' ' : input[i + kw.length];
        if (/\s/.test(before) && /\s/.test(after)) {
          parts.push(input.slice(lastIdx, i).trim());
          lastIdx = i + kw.length;
          i += kw.length - 1;
        }
      }
    }
  }
  parts.push(input.slice(lastIdx).trim());
  return parts;
}

function findTopLevelClausePositions(sql: string, keywords: string[]): Array<{ keyword: string; index: number }> {
  const positions: Array<{ keyword: string; index: number }> = [];
  let depth = 0;
  let inSingle = false;
  const upper = sql.toUpperCase();

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingle = !inSingle;
    } else if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0) {
        for (const kw of keywords) {
          if (upper.startsWith(kw, i)) {
            const prev = i === 0 ? ' ' : sql[i - 1];
            const next = i + kw.length >= sql.length ? ' ' : sql[i + kw.length];
            if (/\s/.test(prev) && /\s/.test(next)) {
              positions.push({ keyword: kw, index: i });
              i += kw.length - 1;
              break;
            }
          }
        }
      }
    }
  }
  return positions;
}

function getFieldValue(row: Row, token: string): unknown {
  const clean = token.trim();
  if (clean in row) return row[clean];
  if (clean.includes('.')) {
    return undefined;
  }
  const suffix = `.${clean}`;
  for (const k of Object.keys(row)) {
    if (k === clean || k.endsWith(suffix)) return row[k];
  }
  return undefined;
}

function buildViewTables(store: RelationalStore, snapshot: DatabaseState): Record<string, Row[]> {
  const clubReport = store.getClubFeeBudgetReport().map((r) => ({ ...r }));
  const equipReport = store.getEquipmentOverdueReport().map((r) => ({ ...r }));
  const studentReport = store.getStudentParticipationReport().map((r) => ({ ...r }));
  const clubsById = new Map(snapshot.clubs.map((c) => [c.club_id, c]));

  const eventUtilization = snapshot.events.map((e) => {
    const club = clubsById.get(e.club_id);
    const regs = snapshot.event_registrations.filter((r) => r.event_id === e.event_id);
    const active_registrations = regs.filter((r) => r.attendance_status !== 'cancelled').length;
    const total_attended = regs.filter((r) => r.attendance_status === 'attended').length;
    const registration_revenue = Number(regs.reduce((s, r) => s + r.fee_paid, 0).toFixed(2));
    return {
      event_id: e.event_id,
      event_title: e.event_title,
      club_name: club?.club_name ?? '',
      event_type: e.event_type,
      event_date: e.event_date,
      event_status: e.status,
      max_capacity: e.max_capacity,
      active_registrations,
      total_attended,
      allocated_budget: e.allocated_budget,
      registration_revenue,
    };
  });

  return {
    students: snapshot.students.map((r) => ({ ...r })),
    clubs: snapshot.clubs.map((r) => ({ ...r })),
    club_memberships: snapshot.club_memberships.map((r) => ({ ...r })),
    events: snapshot.events.map((r) => ({ ...r })),
    event_registrations: snapshot.event_registrations.map((r) => ({ ...r })),
    equipment_inventory: snapshot.equipment_inventory.map((r) => ({ ...r })),
    equipment_checkouts: snapshot.equipment_checkouts.map((r) => ({ ...r })),
    v_club_fee_budget_summary: clubReport,
    v_equipment_overdue_ledger: equipReport,
    v_student_participation_matrix: studentReport,
    v_event_capacity_utilization: eventUtilization,
  };
}

function resolveExpression(expr: string, row: Row, allTables: Record<string, Row[]>, outerRow?: Row): unknown {
  const trimmed = expr.trim();
  if (!trimmed) return null;

  // String literal
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (/^NULL$/i.test(trimmed)) return null;
  if (/^TRUE$/i.test(trimmed)) return true;
  if (/^FALSE$/i.test(trimmed)) return false;

  // Parenthesized scalar subquery or grouped expression
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    const inner = trimmed.slice(1, -1).trim();
    if (/^SELECT\s+/i.test(inner)) {
      const subRes = executeSelect(inner, allTables, outerRow ?? row);
      if (subRes.rows.length === 0) return null;
      const firstKey = subRes.columns[0];
      return subRes.rows[0][firstKey] ?? null;
    }
    return resolveExpression(inner, row, allTables, outerRow);
  }

  // CASE WHEN ... THEN ... ELSE ... END
  if (/^CASE\b/i.test(trimmed) && /\bEND$/i.test(trimmed)) {
    const body = trimmed.replace(/^CASE\s+/i, '').replace(/\s+END$/i, '').trim();
    const elseParts = splitTopLevelKeyword(body, 'ELSE');
    const whenBlock = elseParts[0];
    const elseExpr = elseParts.length > 1 ? elseParts[1] : 'NULL';
    const whenSegments = splitTopLevelKeyword(whenBlock, 'WHEN').filter(Boolean);
    for (const seg of whenSegments) {
      const thenParts = splitTopLevelKeyword(seg, 'THEN');
      if (thenParts.length === 2) {
        if (evaluateCondition(thenParts[0], row, allTables, outerRow)) {
          return resolveExpression(thenParts[1], row, allTables, outerRow);
        }
      }
    }
    return resolveExpression(elseExpr, row, allTables, outerRow);
  }

  // COALESCE(a, b, ...)
  const coalesceMatch = trimmed.match(/^COALESCE\s*\(([\s\S]*)\)$/i);
  if (coalesceMatch) {
    const args = splitTopLevelCommas(coalesceMatch[1]);
    for (const arg of args) {
      const val = resolveExpression(arg, row, allTables, outerRow);
      if (val !== null && val !== undefined) return val;
    }
    return null;
  }

  // ROUND(expr, decimals)
  const roundMatch = trimmed.match(/^ROUND\s*\(([\s\S]*)\)$/i);
  if (roundMatch) {
    const args = splitTopLevelCommas(roundMatch[1]);
    const val = Number(resolveExpression(args[0], row, allTables, outerRow) ?? 0);
    const dec = args[1] ? Number(resolveExpression(args[1], row, allTables, outerRow) ?? 0) : 0;
    return Number(val.toFixed(dec));
  }

  // Binary arithmetic (+, -, *, /) at top level (respecting parens)
  for (const ops of [['+', '-'], ['*', '/']]) {
    let depth = 0;
    let inSingle = false;
    for (let i = trimmed.length - 1; i >= 0; i--) {
      const ch = trimmed[i];
      if (ch === "'" && trimmed[i - 1] !== '\\') inSingle = !inSingle;
      else if (!inSingle) {
        if (ch === ')') depth++;
        else if (ch === '(') depth--;
        else if (depth === 0 && ops.includes(ch) && i > 0) {
          const left = trimmed.slice(0, i).trim();
          const right = trimmed.slice(i + 1).trim();
          if (left && right) {
            const lv = Number(resolveExpression(left, row, allTables, outerRow) ?? 0);
            const rv = Number(resolveExpression(right, row, allTables, outerRow) ?? 0);
            if (ch === '+') return Number((lv + rv).toFixed(4));
            if (ch === '-') return Number((lv - rv).toFixed(4));
            if (ch === '*') return Number((lv * rv).toFixed(4));
            if (ch === '/') return rv === 0 ? 0 : Number((lv / rv).toFixed(4));
          }
        }
      }
    }
  }

  const val = getFieldValue(row, trimmed);
  if (val !== undefined) return val;
  if (outerRow) {
    const outerVal = getFieldValue(outerRow, trimmed);
    if (outerVal !== undefined) return outerVal;
  }
  return undefined;
}

function evaluateCondition(cond: string, row: Row, allTables: Record<string, Row[]>, outerRow?: Row): boolean {
  let clean = cond.trim();
  if (!clean) return true;

  if (clean.startsWith('(') && clean.endsWith(')')) {
    // Check if outer parens wrap the whole expression
    let depth = 0;
    let inSingle = false;
    let wrapsAll = true;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === "'" && clean[i - 1] !== '\\') inSingle = !inSingle;
      else if (!inSingle) {
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0 && i < clean.length - 1) {
            wrapsAll = false;
            break;
          }
        }
      }
    }
    if (wrapsAll) clean = clean.slice(1, -1).trim();
  }

  const orParts = splitTopLevelKeyword(clean, 'OR');
  if (orParts.length > 1) {
    return orParts.some((p) => evaluateCondition(p, row, allTables, outerRow));
  }

  const andParts = splitTopLevelKeyword(clean, 'AND');
  if (andParts.length > 1) {
    return andParts.every((p) => evaluateCondition(p, row, allTables, outerRow));
  }

  // EXISTS (SELECT ...)
  const existsMatch = clean.match(/^(NOT\s+)?EXISTS\s*\(([\s\S]+)\)$/i);
  if (existsMatch) {
    const isNot = Boolean(existsMatch[1]);
    const subRes = executeSelect(existsMatch[2].trim(), allTables, row);
    const hasRows = subRes.rows.length > 0;
    return isNot ? !hasRows : hasRows;
  }

  // IS NULL / IS NOT NULL
  const isNullMatch = clean.match(/^([\s\S]+?)\s+IS\s+(NOT\s+)?NULL$/i);
  if (isNullMatch) {
    const val = resolveExpression(isNullMatch[1], row, allTables, outerRow);
    const isNot = Boolean(isNullMatch[2]);
    return isNot ? val !== null && val !== undefined : val === null || val === undefined;
  }

  // IN (...) / NOT IN (...)
  const inMatch = clean.match(/^([\s\S]+?)\s+(NOT\s+)?IN\s*\(([\s\S]+)\)$/i);
  if (inMatch) {
    const leftVal = resolveExpression(inMatch[1], row, allTables, outerRow);
    const isNot = Boolean(inMatch[2]);
    const inner = inMatch[3].trim();
    let listVals: unknown[] = [];
    if (/^SELECT\s+/i.test(inner)) {
      const subRes = executeSelect(inner, allTables, row);
      const col = subRes.columns[0];
      listVals = subRes.rows.map((r) => r[col]);
    } else {
      listVals = splitTopLevelCommas(inner).map((item) => resolveExpression(item, row, allTables, outerRow));
    }
    const found = listVals.some((v) => v === leftVal);
    return isNot ? !found : found;
  }

  // Comparison operators: <=, >=, <>, !=, =, <, >
  const compOps = ['<=', '>=', '<>', '!=', '=', '<', '>'];
  let depth = 0;
  let inSingle = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === "'" && clean[i - 1] !== '\\') inSingle = !inSingle;
    else if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0) {
        for (const op of compOps) {
          if (clean.startsWith(op, i)) {
            const left = clean.slice(0, i).trim();
            const right = clean.slice(i + op.length).trim();
            const lv = resolveExpression(left, row, allTables, outerRow);
            const rv = resolveExpression(right, row, allTables, outerRow);
            if (lv === null || lv === undefined || rv === null || rv === undefined) return false;
            if (op === '=') return lv == rv;
            if (op === '<>' || op === '!=') return lv != rv;
            if (op === '<') return (lv as number | string) < (rv as number | string);
            if (op === '<=') return (lv as number | string) <= (rv as number | string);
            if (op === '>') return (lv as number | string) > (rv as number | string);
            if (op === '>=') return (lv as number | string) >= (rv as number | string);
          }
        }
      }
    }
  }

  return Boolean(resolveExpression(clean, row, allTables, outerRow));
}

function evaluateAggregateExpr(
  expr: string,
  groupRows: Row[],
  allTables: Record<string, Row[]>,
  outerRow?: Row
): unknown {
  const trimmed = expr.trim();

  // Handle ROUND(aggregate, dec)
  const roundMatch = trimmed.match(/^ROUND\s*\(([\s\S]*)\)$/i);
  if (roundMatch) {
    const args = splitTopLevelCommas(roundMatch[1]);
    const val = Number(evaluateAggregateExpr(args[0], groupRows, allTables, outerRow) ?? 0);
    const dec = args[1] ? Number(args[1].trim()) : 0;
    return Number(val.toFixed(dec));
  }

  // Handle COALESCE(aggregate, fallback)
  const coalMatch = trimmed.match(/^COALESCE\s*\(([\s\S]*)\)$/i);
  if (coalMatch) {
    const args = splitTopLevelCommas(coalMatch[1]);
    for (const arg of args) {
      const val = evaluateAggregateExpr(arg, groupRows, allTables, outerRow);
      if (val !== null && val !== undefined) return val;
    }
    return null;
  }

  // Handle CASE inside aggregate or aggregate arithmetic like SUM(a) / SUM(b)
  const countMatch = trimmed.match(/^COUNT\s*\(([\s\S]*)\)$/i);
  if (countMatch) {
    const inner = countMatch[1].trim();
    if (inner === '*') return groupRows.length;
    if (/^DISTINCT\s+/i.test(inner)) {
      const subExpr = inner.replace(/^DISTINCT\s+/i, '').trim();
      const set = new Set<unknown>();
      for (const r of groupRows) {
        const v = resolveExpression(subExpr, r, allTables, outerRow);
        if (v !== null && v !== undefined) set.add(v);
      }
      return set.size;
    }
    if (/^CASE\b/i.test(inner)) {
      let c = 0;
      for (const r of groupRows) {
        const v = resolveExpression(inner, r, allTables, outerRow);
        if (v !== null && v !== undefined) c++;
      }
      return c;
    }
    return groupRows.filter((r) => {
      const v = resolveExpression(inner, r, allTables, outerRow);
      return v !== null && v !== undefined;
    }).length;
  }

  const aggMatch = trimmed.match(/^(SUM|AVG|MIN|MAX)\s*\(([\s\S]*)\)$/i);
  if (aggMatch) {
    const fn = aggMatch[1].toUpperCase();
    const inner = aggMatch[2].trim();
    const vals = groupRows
      .map((r) => resolveExpression(inner, r, allTables, outerRow))
      .filter((v): v is number | string => v !== null && v !== undefined);
    if (vals.length === 0) return fn === 'SUM' ? 0 : null;
    if (fn === 'SUM') return Number(vals.reduce<number>((s, v) => s + Number(v), 0).toFixed(2));
    if (fn === 'AVG') return Number((vals.reduce<number>((s, v) => s + Number(v), 0) / vals.length).toFixed(4));
    if (fn === 'MIN') return vals.reduce((m, v) => (v < m ? v : m));
    if (fn === 'MAX') return vals.reduce((m, v) => (v > m ? v : m));
  }

  return resolveExpression(trimmed, groupRows[0] ?? {}, allTables, outerRow);
}

function prefixRow(row: Row, alias: string): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    out[`${alias}.${k}`] = v;
    if (!(k in out)) out[k] = v;
  }
  return out;
}

function executeSelect(rawSql: string, allTables: Record<string, Row[]>, outerRow?: Row): SqlQueryResult {
  const t0 = performance.now();
  const sql = stripSqlComments(rawSql).replace(/;+\s*$/, '').trim();
  if (!/^SELECT\s+/i.test(sql)) {
    throw new Error('Read-only SQL console supports SELECT statements only. Use the CRUD screens for INSERT, UPDATE, or DELETE.');
  }

  const clauses = findTopLevelClausePositions(sql, ['FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT']);
  const fromClause = clauses.find((c) => c.keyword === 'FROM');
  if (!fromClause) throw new Error('Invalid SQL: missing FROM clause.');

  const selectRaw = sql.slice(6, fromClause.index).trim();
  const afterFrom = (kw: string) => {
    const idx = clauses.findIndex((c) => c.keyword === kw);
    if (idx === -1) return null;
    const start = clauses[idx].index + kw.length;
    const end = idx + 1 < clauses.length ? clauses[idx + 1].index : sql.length;
    return sql.slice(start, end).trim();
  };

  const fromStr = afterFrom('FROM')!;
  const whereStr = afterFrom('WHERE');
  const groupByStr = afterFrom('GROUP BY');
  const havingStr = afterFrom('HAVING');
  const orderByStr = afterFrom('ORDER BY');
  const limitStr = afterFrom('LIMIT');

  // Parse FROM + JOINs
  const joinPositions = findTopLevelClausePositions(fromStr, ['INNER JOIN', 'LEFT JOIN', 'JOIN']);
  const baseTablePart = (joinPositions.length > 0 ? fromStr.slice(0, joinPositions[0].index) : fromStr).trim();
  const [baseTableName, baseAliasRaw] = baseTablePart.split(/\s+(?:AS\s+)?/i);
  const baseKey = baseTableName.toLowerCase();
  const baseRows = allTables[baseKey];
  if (!baseRows) throw new Error(`Unknown table or view "${baseTableName}".`);
  const baseAlias = (baseAliasRaw || baseTableName).trim();

  let workingRows: Row[] = baseRows.map((r) => prefixRow(r, baseAlias));

  for (let i = 0; i < joinPositions.length; i++) {
    const jp = joinPositions[i];
    const start = jp.index + jp.keyword.length;
    const end = i + 1 < joinPositions.length ? joinPositions[i + 1].index : fromStr.length;
    const joinBody = fromStr.slice(start, end).trim();
    const onParts = splitTopLevelKeyword(joinBody, 'ON');
    if (onParts.length !== 2) throw new Error(`Invalid JOIN syntax near "${joinBody}". Expected ON clause.`);
    const [joinTableName, joinAliasRaw] = onParts[0].trim().split(/\s+(?:AS\s+)?/i);
    const joinRows = allTables[joinTableName.toLowerCase()];
    if (!joinRows) throw new Error(`Unknown joined table "${joinTableName}".`);
    const joinAlias = (joinAliasRaw || joinTableName).trim();
    const isLeft = jp.keyword.toUpperCase() === 'LEFT JOIN';
    const onCond = onParts[1].trim();

    const nextRows: Row[] = [];
    for (const leftRow of workingRows) {
      let matched = false;
      for (const rightRaw of joinRows) {
        const rightPrefixed = prefixRow(rightRaw, joinAlias);
        const combined: Row = { ...leftRow };
        for (const [k, v] of Object.entries(rightPrefixed)) {
          if (k.includes('.')) combined[k] = v;
          else if (!(k in combined)) combined[k] = v;
        }
        if (evaluateCondition(onCond, combined, allTables, outerRow)) {
          nextRows.push(combined);
          matched = true;
        }
      }
      if (!matched && isLeft) {
        const nullRight: Row = { ...leftRow };
        const sampleCols = Object.keys(joinRows[0] ?? {});
        for (const col of sampleCols) {
          nullRight[`${joinAlias}.${col}`] = null;
        }
        nextRows.push(nullRight);
      }
    }
    workingRows = nextRows;
  }

  // Apply WHERE
  if (whereStr) {
    workingRows = workingRows.filter((r) => evaluateCondition(whereStr, r, allTables, outerRow));
  }

  // Parse SELECT list
  const selectItems = splitTopLevelCommas(selectRaw).map((item) => {
    const asMatch = item.match(/^([\s\S]+?)\s+AS\s+("?[\w]+"?)$/i);
    if (asMatch) {
      return { expr: asMatch[1].trim(), alias: asMatch[2].replace(/"/g, '').trim() };
    }
    const colFallback = item.includes('.') ? item.split('.').pop()!.trim() : item.replace(/[^a-zA-Z0-9_]/g, '_');
    return { expr: item.trim(), alias: colFallback };
  });

  const hasAggregates =
    Boolean(groupByStr) ||
    selectItems.some((s) => /\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(s.expr));

  let projectedRows: Row[] = [];

  if (selectRaw.trim() === '*') {
    projectedRows = workingRows.map((r) => {
      const clean: Row = {};
      for (const [k, v] of Object.entries(r)) {
        if (!k.includes('.')) clean[k] = v;
      }
      return Object.keys(clean).length > 0 ? clean : r;
    });
  } else if (hasAggregates) {
    const groups = new Map<string, Row[]>();
    if (groupByStr) {
      const groupCols = splitTopLevelCommas(groupByStr);
      for (const row of workingRows) {
        const keyVals = groupCols.map((gc) => resolveExpression(gc, row, allTables, outerRow));
        const key = JSON.stringify(keyVals);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(row);
      }
    } else {
      groups.set('__all__', workingRows);
    }

    for (const groupRows of groups.values()) {
      const outRow: Row = {};
      for (const item of selectItems) {
        outRow[item.alias] = evaluateAggregateExpr(item.expr, groupRows, allTables, outerRow);
      }
      if (havingStr) {
        if (!evaluateCondition(havingStr, outRow, allTables, outerRow)) continue;
      }
      projectedRows.push(outRow);
    }
  } else {
    projectedRows = workingRows.map((r) => {
      const outRow: Row = {};
      for (const item of selectItems) {
        const val = resolveExpression(item.expr, r, allTables, outerRow);
        outRow[item.alias] = val === undefined ? null : val;
      }
      return outRow;
    });
  }

  // Apply DISTINCT
  if (/^DISTINCT\s+/i.test(selectRaw)) {
    const seen = new Set<string>();
    projectedRows = projectedRows.filter((r) => {
      const sig = JSON.stringify(r);
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
  }

  // Apply ORDER BY
  if (orderByStr) {
    const orderSpecs = splitTopLevelCommas(orderByStr).map((spec) => {
      const parts = spec.trim().split(/\s+/);
      const dir = parts[parts.length - 1]?.toUpperCase() === 'DESC' ? -1 : 1;
      const expr = parts[parts.length - 1]?.toUpperCase() === 'DESC' || parts[parts.length - 1]?.toUpperCase() === 'ASC'
        ? parts.slice(0, -1).join(' ')
        : spec.trim();
      return { expr, dir };
    });

    projectedRows.sort((a, b) => {
      for (const { expr, dir } of orderSpecs) {
        const av = resolveExpression(expr, a, allTables, outerRow);
        const bv = resolveExpression(expr, b, allTables, outerRow);
        if (av === bv) continue;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        if (typeof av === 'number' && typeof bv === 'number') {
          return (av - bv) * dir;
        }
        return String(av).localeCompare(String(bv)) * dir;
      }
      return 0;
    });
  }

  if (limitStr) {
    const lim = parseInt(limitStr, 10);
    if (!Number.isNaN(lim) && lim >= 0) {
      projectedRows = projectedRows.slice(0, lim);
    }
  }

  const columns =
    projectedRows.length > 0
      ? Object.keys(projectedRows[0])
      : selectRaw.trim() === '*'
        ? Object.keys(baseRows[0] ?? {})
        : selectItems.map((s) => s.alias);

  const executionMs = Number((performance.now() - t0).toFixed(2));
  return {
    columns,
    rows: projectedRows,
    rowCount: projectedRows.length,
    executionMs,
  };
}

export function runReadOnlySql(sql: string, store: RelationalStore): SqlQueryResult {
  const snapshot = store.getSnapshot();
  const tables = buildViewTables(store, snapshot);
  return executeSelect(sql, tables);
}
