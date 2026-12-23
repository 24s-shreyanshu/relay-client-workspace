// One status list for the leads table, the board and imports. Keep workspace-access.mjs the same.
export const leadStatuses = ['New', 'Contacted', 'In progress', 'Proposal sent', 'Won', 'Lost'];
export const earlierStatuses = ['Assigned', 'Qualified', 'Awaiting review', 'Completed'];
export const allStatuses = [...leadStatuses, ...earlierStatuses];
export const closingStatuses = ['Won', 'Lost'];
export const finished = status => ['Won', 'Lost', 'Completed'].includes(status);
// An older value stays in the menu only for the lead that still uses it.
export const statusChoices = current => current && !leadStatuses.includes(current) ? [current, ...leadStatuses] : leadStatuses;
// The colour of a status is the same in the table, on the board, on Home and on the front page.
export const statusColour = status => 'status-' + ({ New: 'new', Assigned: 'new', Contacted: 'contacted', Qualified: 'contacted', 'In progress': 'progress', 'Awaiting review': 'progress', 'Proposal sent': 'proposal', Won: 'won', Completed: 'won', Lost: 'lost' }[status] || 'none');
