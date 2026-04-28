/**
 * ActionDeducer
 * Deduce possible actions based on the current state of the Gmail app.
 */
class ActionDeducer {
    /**
     * Helper to get currently visible emails (same logic as App.render)
     */
    static getVisibleEmails() {
        if (typeof AppState === 'undefined') return [];
        if (AppState.searchResults !== null) {
            return AppState.searchResults;
        }
        if (AppState.currentView === 'inbox' && AppState.settings.inboxType === 'default') {
            const catEnabled = AppState.settings.categoriesEnabled || {};
            const anyCategory = catEnabled.social || catEnabled.promotions ||
                                catEnabled.updates || catEnabled.forums;
            if (anyCategory) {
                return AppState.getInboxEmailsByCategory(AppState.currentCategory);
            }
        }
        return AppState.getEmailsForView(AppState.currentView);
    }

    static getActionSpace() {
        const actions = [];
        if (typeof AppState === 'undefined') return actions;

        const state = AppState;
        const visibleEmails = this.getVisibleEmails();

        // 1. Navigation Actions (Sidebar)
        const sidebarRoutes = [
            'inbox', 'starred', 'snoozed', 'sent', 'drafts',
            'important', 'allmail', 'spam', 'trash'
        ];
        sidebarRoutes.forEach(route => {
            if (state.currentView !== route) {
                actions.push({ type: 'navigate', params: { route } });
            }
        });

        // Inbox Categories
        if (state.currentView === 'inbox' && state.settings.inboxType === 'default') {
            const catEnabled = state.settings.categoriesEnabled || {};
            ['primary', 'social', 'promotions', 'updates', 'forums'].forEach(cat => {
                if (cat === 'primary' || catEnabled[cat]) {
                    if (state.currentCategory !== cat) {
                        actions.push({ type: 'switch-category', params: { category: cat } });
                    }
                }
            });
        }

        // Labels
        state.labels.filter(l => l.type === 'user').forEach(label => {
            if (state.currentView !== label.id) {
                actions.push({ type: 'navigate', params: { route: 'label/' + label.id } });
            }
        });

        // 2. Global Actions
        actions.push({ type: 'compose', params: {} });

        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            const currentQuery = searchInput.value;
            // Even if empty, an agent should know it CAN search
            actions.push({ type: 'search', params: { query: currentQuery || '' } });
            if (currentQuery) {
                actions.push({ type: 'clear-search', params: {} });
            }
        }

        // 3. Selection Actions (only in list view)
        if (!state.currentEmailId && !state.settingsOpen && !state.composeOpen) {
            if (visibleEmails.length > 0) {
                if (state.selectedEmailIds.size < visibleEmails.length) {
                    actions.push({ type: 'select-all', params: {} });
                }
                if (state.selectedEmailIds.size > 0) {
                    actions.push({ type: 'deselect-all', params: {} });
                }
            }
        }

        // 4. Batch/Selected Actions
        if (state.selectedEmailIds.size > 0) {
            const selectedIds = Array.from(state.selectedEmailIds);
            actions.push({ type: 'archive-selected', params: { ids: selectedIds } });
            actions.push({ type: 'delete-selected', params: { ids: selectedIds } });
            actions.push({ type: 'mark-read-selected', params: { ids: selectedIds } });
            actions.push({ type: 'mark-unread-selected', params: { ids: selectedIds } });
            actions.push({ type: 'spam-selected', params: { ids: selectedIds } });
            actions.push({ type: 'snooze-email', params: { ids: selectedIds } });
            actions.push({ type: 'label-email', params: { ids: selectedIds } });
            actions.push({ type: 'move-to', params: { ids: selectedIds } });
            actions.push({ type: 'mute-email', params: { ids: selectedIds } });
        }

        // 5. Individual Email Actions (in list view)
        if (!state.currentEmailId) {
            visibleEmails.forEach(email => {
                actions.push({ type: 'open-email', params: { id: email.id } });
                actions.push({ type: 'toggle-star', params: { id: email.id } });
                actions.push({ type: 'toggle-important', params: { id: email.id } });
                // Hover actions if enabled
                if (state.settings.hoverActions) {
                    actions.push({ type: 'archive-email', params: { id: email.id } });
                    actions.push({ type: 'delete-email', params: { id: email.id } });
                    actions.push({ type: 'mark-read-email', params: { id: email.id } });
                    actions.push({ type: 'snooze-email', params: { id: email.id } });
                }
            });
        }

        // 6. Detail View Actions
        if (state.currentEmailId) {
            const emailId = state.currentEmailId;
            actions.push({ type: 'back-to-list', params: {} });
            actions.push({ type: 'archive-email', params: { id: emailId } });
            actions.push({ type: 'delete-email', params: { id: emailId } });
            actions.push({ type: 'spam-email', params: { id: emailId } });
            actions.push({ type: 'mark-unread-email', params: { id: emailId } });
            actions.push({ type: 'reply', params: { id: emailId } });
            actions.push({ type: 'reply-all', params: { id: emailId } });
            actions.push({ type: 'forward', params: { id: emailId } });
        }

        // 7. Compose Actions
        if (state.composeOpen) {
            const to = document.getElementById('composeTo')?.value || '';
            const subject = document.getElementById('composeSubject')?.value || '';
            const body = document.getElementById('composeBody')?.value || '';
            actions.push({ type: 'send-email', params: { to, subject, body } });
            actions.push({ type: 'close-compose', params: {} });
            actions.push({ type: 'discard-draft', params: {} });

            // CC/BCC discovery
            if (document.getElementById('showCcBtn')?.style.display !== 'none') {
                actions.push({ type: 'show-cc', params: {} });
            }
            if (document.getElementById('showBccBtn')?.style.display !== 'none') {
                actions.push({ type: 'show-bcc', params: {} });
            }
        }

        // 8. Modal Actions
        if (document.getElementById('modalOverlay') && document.getElementById('modalOverlay').style.display !== 'none') {
            actions.push({ type: 'close-modal', params: {} });
            // If it's a snooze picker
            if (document.querySelector('[data-snooze]')) {
                const snoozeOptions = document.querySelectorAll('[data-snooze]');
                snoozeOptions.forEach(opt => {
                    actions.push({ type: 'modal-confirm', params: { value: opt.dataset.snooze, label: opt.textContent.trim() } });
                });
            }
        }

        return actions;
    }
}

if (typeof module !== 'undefined') {
    module.exports = ActionDeducer;
}
