// One status list for the leads table, the board and imports. Keep workspace-access.mjs the same.
export const leadStatuses = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won', 'Lost'];
export const earlierStatuses = ['Assigned', 'Qualified', 'Awaiting review', 'Completed'];
export const allStatuses = [...leadStatuses, ...earlierStatuses];
export const closingStatuses = ['Won', 'Lost'];
export const finished = status => ['Won', 'Lost', 'Completed'].includes(status);
// An older value stays in the menu only for the lead that still uses it.
export const statusChoices = current => current && !leadStatuses.includes(current) ? [current, ...leadStatuses] : leadStatuses;
export const statusTone = status => ({ New: 'new', Contacted: 'active', 'In progress': 'active', Assigned: 'active', Qualified: 'active', 'Proposal sent': 'waiting', 'Awaiting review': 'waiting', Won: 'won', Completed: 'won', Lost: 'lost' })[status] || 'new';
