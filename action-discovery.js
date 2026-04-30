/**
 * action-discovery.js
 * Dynamically finds possible actions in the current state of the application.
 * Designed for use in BFS-based trajectory generation.
 */

(function() {
    const INPUT_VALUES = {
        'composeTo': 'test@example.com',
        'composeCc': 'cc@example.com',
        'composeBcc': 'bcc@example.com',
        'composeSubject': 'Test Subject',
        'composeBody': 'Test email body.',
        'searchInput': 'test query',
        'labelNameInput': 'Work Project',
        'labelPickerSearch': 'Work',
        'filterFrom': 'sarah.chen@techcorp.io',
        'searchFrom': 'sarah.chen@techcorp.io',
        'searchTo': 'alex.johnson@gmail.com',
        'searchSubject': 'Roadmap',
        'searchHasWords': 'review',
        'filterTo': 'alex.johnson@gmail.com',
        'filterSubject': 'Urgent',
        'filterHasWords': 'immediate',
        'filterDoesntHave': 'spam',
        'filterForward': 'forward@example.com',
        'filterSize': '10',
        'filterActionForward': 'forward@example.com',
        'searchDoesntHave': 'ignore',
        'snoozeDateInput': '2026-03-01',
        'snoozeTimeInput': '08:00',
        'multi-inbox-query-0': 'is:starred',
        'multi-inbox-name-0': 'Starred',
        'multi-inbox-query-1': 'is:unread',
        'multi-inbox-name-1': 'Unread'
    };

    /**
     * Checks if an element is visible and interactable.
     */
    function isVisible(el) {
        if (!el) return false;
        if (el.disabled) return false;

        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;

        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;

        // Basic check if it's within viewport bounds
        if (rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight || rect.left > window.innerWidth) return false;

        // Check if covered by another element (e.g. modal overlay)
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        // If center is outside viewport, it might still be partially visible,
        // but for BFS we prefer clearly visible elements.
        if (centerX < 0 || centerX > window.innerWidth || centerY < 0 || centerY > window.innerHeight) return false;

        const topEl = document.elementFromPoint(centerX, centerY);
        if (!topEl) return true;

        // If the element or one of its descendants/ancestors is the top element, it's visible.
        if (el.contains(topEl) || topEl.contains(el)) return true;

        // Special case: elements inside a modal should be considered visible even if the overlay is technically "on top"
        // in some DOM structures, though usually the modal content is a child of the overlay or a sibling.
        const modal = topEl.closest('.modal, .compose-modal, .search-options-panel, .settings-panel, .context-menu');
        if (modal && modal.contains(el)) return true;

        return false;
    }

    /**
     * Generates a unique-ish selector for an element.
     */
    function getSelector(el) {
        if (el.id) return `#${el.id}`;

        const testId = el.getAttribute('data-testid');
        if (testId) return `[data-testid="${testId}"]`;

        const importantAttrs = [
            'data-action', 'data-route', 'data-dropdown', 'data-category',
            'data-email-id', 'data-settings-tab', 'data-snooze', 'data-value',
            'data-moveto-dest', 'data-moveto-label', 'data-context-action',
            'data-filter-action', 'data-filter-id', 'data-label-id', 'data-message-id',
            'name', 'aria-label', 'title', 'value'
        ];

        for (const attr of importantAttrs) {
            const val = el.getAttribute(attr);
            if (val) {
                const tagName = el.tagName.toLowerCase();
                const escapedVal = val.replace(/"/g, '\\"');
                let selector = `${tagName}[${attr}="${escapedVal}"]`;

                // For inputs and dropdown items, we often need multiple attributes for uniqueness
                if (attr === 'name' || attr === 'data-dropdown' || attr === 'data-dropdown-id') {
                    const value = el.getAttribute('value') || el.getAttribute('data-value');
                    if (value) {
                        selector += `[${el.hasAttribute('value') ? 'value' : 'data-value'}="${value.replace(/"/g, '\\"')}"]`;
                    }
                }
                return selector;
            }
        }

        // Check for specific functional classes
        const functionalClasses = [
            'email-checkbox', 'email-star', 'email-important', 'category-tab',
            'nav-item', 'toolbar-btn', 'btn', 'dropdown-item', 'settings-tab'
        ];
        for (const cls of functionalClasses) {
            if (el.classList.contains(cls)) {
                const allSiblings = Array.from(el.parentElement.children);
                const classSiblings = allSiblings.filter(s => s.classList.contains(cls));
                if (classSiblings.length > 1) {
                    const index = allSiblings.indexOf(el);
                    return `${el.tagName.toLowerCase()}.${cls}:nth-child(${index + 1})`;
                }
                return `${el.tagName.toLowerCase()}.${cls}`;
            }
        }

        return null;
    }

    /**
     * Finds all available actions in the current state.
     */
    window.getAvailableActions = function() {
        if (typeof AppState === 'undefined') {
            console.warn('AppState not found. Is the app initialized?');
            return [];
        }

        const actions = [];
        const seenSelectors = new Set();

        function addAction(actionObj) {
            if (!actionObj.selector || seenSelectors.has(actionObj.selector)) return;
            seenSelectors.add(actionObj.selector);
            actions.push(actionObj);
        }

        // 1. Clickable elements
        const clickableSelectors = [
            '[data-action]',
            '[data-route]',
            '[data-dropdown]',
            '[data-category]',
            '[data-settings-tab]',
            '[data-snooze]',
            '[data-moveto-dest]',
            '[data-moveto-label]',
            '[data-context-action]',
            '[data-filter-action]',
            '.email-checkbox',
            '.email-star',
            '.email-important',
            '.email-item[data-email-id]',
            '.dropdown-item',
            '.settings-tab',
            '.toggle-switch input',
            '.radio-option input',
            '.label-picker-item',
            '.category-tab',
            '.color-swatch',
            '.btn',
            '.toolbar-btn',
            '.menu-toggle',
            '.search-options-btn',
            '#searchOptionsSearchBtn',
            '.compose-close',
            '.compose-minimize',
            '.modal-close'
        ];

        document.querySelectorAll(clickableSelectors.join(',')).forEach(el => {
            if (!isVisible(el)) return;
            if (el.tagName === 'BUTTON' && el.disabled) return;

            // Functional precondition checks
            const action = el.getAttribute('data-action');
            if (action) {
                // Actions that require selection
                const requiresSelection = [
                    'archive-selected', 'delete-selected', 'spam-selected',
                    'mark-read-selected', 'mark-unread-selected', 'label-selected',
                    'move-to-selected', 'more-actions', 'snooze-selected',
                    'mark-important-selected', 'mark-not-important-selected', 'mute-selected'
                ];
                if (requiresSelection.includes(action)) {
                    const hasSelected = AppState.selectedEmailIds && AppState.selectedEmailIds.size > 0;
                    const hasCurrent = AppState.currentEmailId !== null;
                    if (!hasSelected && !hasCurrent) return;
                }

                if (action === 'deselect-all' && (!AppState.selectedEmailIds || AppState.selectedEmailIds.size === 0)) return;
                if (action === 'select-all' && AppState.selectedEmailIds && AppState.selectedEmailIds.size > 0) {
                    // Only allow select-all if some are NOT selected or if we want to toggle?
                    // The app logic says if some are selected, it deselects all.
                }
            }

            const selector = getSelector(el);
            if (!selector) return;

            const rect = el.getBoundingClientRect();
            addAction({
                type: 'click',
                name: action || el.getAttribute('data-route') || el.innerText.trim().substring(0, 30) || selector,
                selector: selector,
                boundingBox: {
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height
                }
            });
        });

        // 2. Input elements
        document.querySelectorAll('input[type="text"], input[type="search"], textarea, input[type="date"], input[type="time"], input[type="number"], select').forEach(el => {
            if (!isVisible(el)) return;

            // Skip hidden inputs or those not meant for typing
            if (el.type === 'checkbox' || el.type === 'radio') return;

            const selector = getSelector(el);
            if (!selector) return;

            const idOrName = el.id || el.name || el.getAttribute('data-testid') || el.getAttribute('data-field');
            let value = INPUT_VALUES[idOrName] || 'test';

            // Special handling for date/time
            if (el.type === 'date') value = '2026-03-01';
            if (el.type === 'time') value = '10:00';

            const rect = el.getBoundingClientRect();
            addAction({
                type: 'input',
                name: idOrName || selector,
                selector: selector,
                value: value,
                boundingBox: {
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height
                }
            });

            // Special case for search: allow Enter key as a separate action
            if (el.id === 'searchInput') {
                addAction({
                    type: 'keypress',
                    name: 'search-enter',
                    selector: selector,
                    key: 'Enter'
                });
            }
        });

        return actions;
    };

    console.log('Action discovery script loaded. Call getAvailableActions() to see possible actions.');
})();
