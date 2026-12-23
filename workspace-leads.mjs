import { closingStatuses } from './workspace-access.mjs';

// A lead has one status. It lives in the table's first Status column, or in the follow-up when the table has none.
export const statusColumn = data => data.columns.find(column => column.type === 'status');

const blank = () => ({ stage: 'New', assignee: '', due: '', nextAction: '', complete: false, version: 0, unified: true });

export function leadStatus(data, row, workflow) {
  const column = statusColumn(data);
  return column && row.values[column.id] || workflow.stage || 'New';
}

export async function workflowsFor(db, projectId) {
  const saved = await db.all('SELECT row_id, payload FROM lead_workflows WHERE project_id=?', projectId);
  return new Map(saved.map(entry => [entry.row_id, JSON.parse(entry.payload)]));
}

export async function workflowFor(db, projectId, rowId) {
  const saved = await db.get('SELECT payload FROM lead_workflows WHERE project_id=? AND row_id=?', projectId, rowId);
  return saved ? JSON.parse(saved.payload) : blank();
}
export const emptyWorkflow = blank;

/*
 * Earlier versions kept a table status and a separate pipeline stage. This runs once per lead:
 * a stage fills a blank or New status; Won and Lost also win over an open status.
 * Otherwise, when both were set and differ, the table status wins. The value not used is kept as a note.
 */
export async function unifyStatuses(db, project) {
  const saved = await db.all(`SELECT row_id, payload FROM lead_workflows WHERE project_id=? AND payload NOT LIKE '%"unified":true%'`, project.id);
  if (!saved.length) return project;
  const data = JSON.parse(project.data), column = statusColumn(data);
  let changed = false;
  for (const entry of saved) {
    const workflow = JSON.parse(entry.payload), row = data.rows.find(item => item.id === entry.row_id);
    if (row && column && workflow.stage !== 'New') {
      const status = row.values[column.id] || '';
      const closed = closingStatuses.includes(workflow.stage) && ![...closingStatuses, 'Completed'].includes(status);
      if (closed && status && status !== 'New') workflow.earlierStage = status;
      if (!status || status === 'New' || closed) { row.values[column.id] = workflow.stage; changed = true; }
      else if (status !== workflow.stage) workflow.earlierStage = workflow.stage;
    }
    await db.run('UPDATE lead_workflows SET payload=? WHERE project_id=? AND row_id=?', JSON.stringify({ ...workflow, unified: true }), project.id, entry.row_id);
  }
  if (!changed) return project;
  const serialized = JSON.stringify(data);
  await db.run('UPDATE projects SET data=? WHERE id=?', serialized, project.id);
  return { ...project, data: serialized };
}
