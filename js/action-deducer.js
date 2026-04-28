/**
 * Action Deducer for the Gmail Organize & Manage app.
 * Provides functions to determine the available actions based on the current state.
 */

const ActionDeducer = {
    /**
     * Inspects the current AppState and DOM to return a list of executable actions.
     * @returns {Array} List of action objects with type and parameters.
     */
    getActionSpace() {
        const actions = [];
        const state = window.AppState;
        if (!state) return [];

        const isModalOpen = document.getElementById('modalOverlay').style.display !== 'none';
        const isComposeOpen = document.getElementById('composeModal').style.display !== 'none';
        const isEmailOpen = !!state.currentEmailId;
        const isSettingsOpen = state.currentView === 'settings';
        const hasSelection = state.selectedEmailIds.size > 0;

        // --- Navigation Actions ---
        if (!isModalOpen && !isComposeOpen) {
            const systemViews = ['inbox', 'starred', 'snoozed', 'sent', 'drafts', 'important', 'allmail', 'spam', 'trash'];
            systemViews.forEach(view => {
                if (state.currentView !== view || isEmailOpen) {
                    actions.push({ type: 'navigate', params: { route: view } });
                }
            });

            // Label navigation
            state.labels.filter(l => l.type === 'user').forEach(label => {
                actions.push({ type: 'navigate', params: { route: `label/${label.id}` } });
            });

            if (!isSettingsOpen) {
                actions.push({ type: 'open-settings', params: {} });
            }
        }

        // --- Global / Sidebar Actions ---
        if (!isModalOpen) {
            actions.push({ type: 'toggle-sidebar', params: {} });
            actions.push({ type: 'toggle-labels', params: {} });
            if (!isComposeOpen) {
                actions.push({ type: 'compose', params: {} });
            }
            if (state.expandedLabels) {
                actions.push({ type: 'create-label', params: {} });
            }
        }

        // --- Modal Actions ---
        if (isModalOpen) {
            actions.push({ type: 'close-modal', params: {} });
            // Add specific modal actions if needed (e.g., from modal buttons)
            const footerButtons = document.querySelectorAll('#modalFooter button');
            footerButtons.forEach(btn => {
                if (btn.id === 'confirmActionBtn' || btn.id === 'saveLabelBtn' || btn.id === 'createLabelBtn' || btn.id === 'saveFilterBtn' || btn.id === 'snoozeConfirmBtn') {
                    actions.push({ type: 'modal-confirm', params: { label: btn.textContent.trim() } });
                }
            });
        }

        // --- Compose Actions ---
        if (isComposeOpen) {
            actions.push({ type: 'close-compose', params: {} });
            actions.push({ type: 'minimize-compose', params: {} });
            actions.push({ type: 'discard-draft', params: {} });
            actions.push({ type: 'attach-file', params: {} });

            const ccField = document.getElementById('composeCcField');
            const bccField = document.getElementById('composeBccField');
            if (ccField && ccField.style.display === 'none') actions.push({ type: 'show-cc', params: {} });
            if (bccField && bccField.style.display === 'none') actions.push({ type: 'show-bcc', params: {} });

            actions.push({ type: 'send-email', params: {
                to: document.getElementById('composeTo')?.value,
                subject: document.getElementById('composeSubject')?.value,
                body: document.getElementById('composeBody')?.value
            }});
        }

        // --- List View Actions ---
        if (!isEmailOpen && !isSettingsOpen && !isModalOpen && !isComposeOpen) {
            actions.push({ type: 'refresh', params: {} });
            actions.push({ type: 'select-dropdown', params: {} });

            if (state.currentView === 'trash') actions.push({ type: 'empty-trash', params: {} });
            if (state.currentView === 'spam') actions.push({ type: 'empty-spam', params: {} });

            const visibleEmails = this._getVisibleEmails(state);
            if (visibleEmails.length > 0) {
                actions.push({ type: 'select-all', params: {} });

                // Open Email
                visibleEmails.forEach(email => {
                    actions.push({ type: 'open-email', params: { id: email.id } });
                });

                // Pagination
                const paged = state.getPagedEmails(visibleEmails);
                if (paged.hasPrev) actions.push({ type: 'prev-page', params: {} });
                if (paged.hasNext) actions.push({ type: 'next-page', params: {} });
            }

            if (hasSelection) {
                actions.push({ type: 'deselect-all', params: {} });
                actions.push({ type: 'archive-selected', params: {} });
                actions.push({ type: 'delete-selected', params: {} });
                actions.push({ type: 'mark-read-selected', params: {} });
                actions.push({ type: 'mark-unread-selected', params: {} });
                actions.push({ type: 'spam-selected', params: {} });
                actions.push({ type: 'snooze-selected', params: {} });
                actions.push({ type: 'label-selected', params: {} });
                actions.push({ type: 'move-to-selected', params: {} });
            }
        }

        // --- Search Actions ---
        if (!isModalOpen && !isComposeOpen) {
            const searchInput = document.getElementById('searchInput');
            if (searchInput && searchInput.value.trim()) {
                actions.push({ type: 'search', params: { query: searchInput.value.trim() } });
            }
            actions.push({ type: 'toggle-search-options', params: {} });
            const searchOptionsPanel = document.getElementById('searchOptionsPanel');
            if (searchOptionsPanel && searchOptionsPanel.style.display !== 'none') {
                actions.push({ type: 'advanced-search', params: {} });
            }
        }

        // --- Email Detail Actions ---
        if (isEmailOpen && !isModalOpen && !isComposeOpen) {
            actions.push({ type: 'back-to-list', params: {} });
            actions.push({ type: 'archive-selected', params: {} }); // Acts on current email
            actions.push({ type: 'delete-selected', params: {} });
            actions.push({ type: 'mark-read-selected', params: {} });
            actions.push({ type: 'mark-unread-selected', params: {} });
            actions.push({ type: 'spam-selected', params: {} });
            actions.push({ type: 'snooze-selected', params: {} });
            actions.push({ type: 'label-selected', params: {} });
            actions.push({ type: 'move-to-selected', params: {} });

            actions.push({ type: 'reply', params: { emailId: state.currentEmailId } });
            actions.push({ type: 'reply-all', params: { emailId: state.currentEmailId } });
            actions.push({ type: 'forward', params: { emailId: state.currentEmailId } });
        }

        // --- Settings Actions ---
        if (isSettingsOpen && !isModalOpen) {
            actions.push({ type: 'save-settings', params: {} });
            actions.push({ type: 'cancel-settings', params: {} });

            const tabs = ['general', 'labels', 'inbox', 'filters'];
            tabs.forEach(tab => {
                if (state.settingsTab !== tab) {
                    actions.push({ type: 'change-settings-tab', params: { tab } });
                }
            });
        }

        return actions;
    },

    /**
     * Helper to get visible emails based on current view (mirrors app.js logic)
     */
    _getVisibleEmails(state) {
        if (state.searchResults !== null) {
            return state.searchResults;
        }
        if (state.currentView === 'inbox' && state.settings.inboxType === 'default') {
            const catEnabled = state.settings.categoriesEnabled || {};
            const anyCategory = catEnabled.social || catEnabled.promotions ||
                                catEnabled.updates || catEnabled.forums;
            if (anyCategory) {
                return state.getInboxEmailsByCategory(state.currentCategory);
            }
        }
        return state.getEmailsForView(state.currentView);
    },

    /**
     * Prints current available actions to console and returns them.
     */
    logActionSpace() {
        const actions = this.getActionSpace();
        console.log('--- Current Action Space ---');
        console.table(actions);
        return actions;
    }
};

// Export or attach to window for easy access
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ActionDeducer;
} else {
    window.ActionDeducer = ActionDeducer;
}
