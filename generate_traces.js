const fs = require('fs');

// 1. Setup & Mocking
const dataJs = fs.readFileSync('js/data.js', 'utf8');
const stateJs = fs.readFileSync('js/state.js', 'utf8');

global.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {}
};

// Evaluate the scripts in a modular way to access AppState
const script = dataJs + '\n' + stateJs + '\nmodule.exports = { AppState };';
const m = new module.constructor();
m.paths = module.paths;
m._compile(script, 'virtual-module.js');
const { AppState } = m.exports;

AppState.init();

// Find initial target emails to help scope the action space
const nikeEmails = AppState.emails.filter(e =>
    !e.isTrashed &&
    (e.subject.toLowerCase().includes('nike') || e.body.toLowerCase().includes('nike'))
);
const nikeEmailIds = nikeEmails.map(e => e.id);

// 2. Define the Action Space
// We dynamically generate actions based on the current state to prevent infinite branching.
function getPossibleActions(state) {
    const actions = [];

    // 1. Search action (if not already searched)
    if (state.searchQuery !== 'Nike') {
        actions.push({ type: 'search', payload: 'Nike' });
    }

    // 2. Select email action (for emails visible in search results or current view that might be relevant)
    // To optimize BFS, we only consider selecting emails related to the goal
    // Or if search results are populated, selecting from them
    const visibleEmails = state.searchResults ? state.searchResults : state.emails.filter(e => !e.isTrashed && e.labels.includes('INBOX'));

    // Only allow selecting Nike emails to keep the branching factor manageable,
    // or we could allow selecting any visible email but limit to the target ones for performance.
    for (const email of visibleEmails) {
        if (nikeEmailIds.includes(email.id) && !state.selectedEmailIds.has(email.id)) {
            actions.push({ type: 'select-email', payload: email.id });
        }
    }

    // 3. Delete selected
    if (state.selectedEmailIds.size > 0) {
        actions.push({ type: 'delete-selected' });
    }

    return actions;
}

function applyAction(state, action) {
    switch(action.type) {
        case 'search':
            state.searchQuery = action.payload;
            state.searchResults = state.searchEmails(action.payload);
            break;
        case 'select-email':
            state.selectedEmailIds.add(action.payload);
            break;
        case 'delete-selected':
            state.trashEmails(Array.from(state.selectedEmailIds));
            state.selectedEmailIds.clear();
            break;
    }
}

// 3. Define the Goal Function
function isGoalMet(state) {
    const remainingNike = state.emails.filter(e =>
        !e.isTrashed &&
        (e.subject.toLowerCase().includes('nike') || e.body.toLowerCase().includes('nike'))
    );
    return remainingNike.length === 0;
}

// 4. Implement deep clone of AppState
function cloneState(state) {
    const serialized = state.getSerializableState();

    // Create a new object that inherits from AppState prototype (or just merge it)
    const newAppState = Object.assign({}, AppState);

    newAppState.emails = JSON.parse(JSON.stringify(serialized.emails));
    newAppState.labels = JSON.parse(JSON.stringify(serialized.labels));
    newAppState.filters = JSON.parse(JSON.stringify(serialized.filters));
    newAppState.settings = JSON.parse(JSON.stringify(serialized.settings));
    newAppState.contacts = JSON.parse(JSON.stringify(serialized.contacts));
    newAppState.blockedSenders = JSON.parse(JSON.stringify(serialized.blockedSenders));
    newAppState.currentUser = JSON.parse(JSON.stringify(serialized.currentUser));
    newAppState._nextEmailId = serialized._nextEmailId;
    newAppState._nextLabelId = serialized._nextLabelId;
    newAppState._nextFilterId = serialized._nextFilterId;

    newAppState.currentView = state.currentView;
    newAppState.currentCategory = state.currentCategory;
    newAppState.currentEmailId = state.currentEmailId;
    newAppState.selectedEmailIds = new Set(state.selectedEmailIds);
    newAppState.searchQuery = state.searchQuery;

    if (state.searchResults) {
        newAppState.searchResults = state.searchResults.map(e =>
            newAppState.emails.find(em => em.id === e.id)
        );
    } else {
        newAppState.searchResults = null;
    }

    newAppState.settingsOpen = state.settingsOpen;
    newAppState.settingsTab = state.settingsTab;
    newAppState.composeOpen = state.composeOpen;
    newAppState.composeDraft = state.composeDraft ? JSON.parse(JSON.stringify(state.composeDraft)) : null;
    newAppState.contextMenuOpen = state.contextMenuOpen;
    newAppState.labelPickerOpen = state.labelPickerOpen;
    newAppState.currentPage = state.currentPage;
    newAppState.expandedLabels = state.expandedLabels;

    newAppState._listeners = []; // No UI listeners during BFS

    return newAppState;
}

// 5. The BFS Algorithm
function runBFS() {
    const queue = [{ state: cloneState(AppState), path: [] }];
    const successfulPaths = [];
    const maxDepth = 6;

    // Optional: Seen states optimization (hard to do deep hash of entire state, but can hash selectedIds and trashedIds)
    const seen = new Set();

    function getStateHash(s) {
        const trashed = s.emails.filter(e => e.isTrashed).map(e => e.id).sort().join(',');
        const selected = Array.from(s.selectedEmailIds).sort().join(',');
        return `${s.searchQuery}|${trashed}|${selected}`;
    }

    while (queue.length > 0) {
        const { state, path } = queue.shift();

        if (isGoalMet(state)) {
            successfulPaths.push(path);
            continue; // Can continue to find other paths, but for this node we stop
        }

        if (path.length >= maxDepth) {
            continue;
        }

        const actions = getPossibleActions(state);

        for (const action of actions) {
            const nextState = cloneState(state);
            applyAction(nextState, action);

            const hash = getStateHash(nextState);
            if (!seen.has(hash)) {
                seen.add(hash);
                queue.push({ state: nextState, path: [...path, action] });
            }
        }
    }

    return successfulPaths;
}

const paths = runBFS();
console.log(`Found ${paths.length} successful paths.`);
// Sort paths by length so shortest are first
paths.sort((a, b) => a.length - b.length);

fs.writeFileSync('traces.json', JSON.stringify(paths, null, 2));
console.log('Successfully wrote traces to traces.json');
