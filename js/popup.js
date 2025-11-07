// InvoiceCloud BIF Generator Chrome Extension - Popup Script
// May 2025 - Modern ES6+ Module

import { INVOICE_HEADER_FIELDS, CUSTOMER_FIELDS, FieldUtils } from './field-definitions.js';

class InvoiceCloudBIFGenerator {
    constructor() {
        this.currentTab = 'config';
        this.settings = {};
        this.generatedFile = null;
        this.customerFields = {};
        this.invoiceHeaderFields = {};
        this.currentInvoiceIndex = 0;
        this.invoiceData = [];
        this.billerData = {};
        this.recentGuids = [];
        this.billerNames = {};
        
        // Track BIF generation state
        this.lastGeneratedSettings = null;
        this.bifNeedsRegeneration = false;
        
        // Track individual invoice modifications
        this.invoiceModifications = {};
        
        // Track unsaved changes for current invoice being edited
        this.hasUnsavedChanges = false;
        this.originalEditValues = {};

        // Invoice table pagination
        this.currentInvoicePage = 1;
        this.invoicesPerPage = 500;
        this.totalInvoiceRecords = 0;
        this.totalInvoiceCount = 0; // Total invoices requested (may differ from preview count)

        // Add storage key for persistent invoice data
        this.STORAGE_KEYS = {
            INVOICE_DATA: 'invoiceData',
            INVOICE_MODIFICATIONS: 'invoiceModifications',
            GENERATED_FILE: 'generatedFile'
        };
        
        this.init();
    }

    // Date formatting utilities
    formatDateForDisplay(dateString) {
        if (!dateString) return '';
        
        // If it's already in MM/DD/YYYY format, return as is
        if (dateString.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
            return dateString;
        }
        
        // If it's in YYYY-MM-DD format (from date input), convert
        if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
            const [year, month, day] = dateString.split('-');
            return `${month}/${day}/${year}`;
        }
        
        // Try to parse as Date object and format
        try {
            const date = new Date(dateString);
            if (!isNaN(date.getTime())) {
                const month = String(date.getMonth() + 1).padStart(2, '0');
                const day = String(date.getDate()).padStart(2, '0');
                const year = date.getFullYear();
                return `${month}/${day}/${year}`;
            }
        } catch (e) {
            console.warn('Could not parse date:', dateString);
        }
        
        return dateString;
    }

    formatDateForInput(dateString) {
        if (!dateString) return '';
        
        // If it's in MM/DD/YYYY format, convert to YYYY-MM-DD for input
        if (dateString.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
            const [month, day, year] = dateString.split('/');
            return `${year}-${month}-${day}`;
        }
        
        // If it's already in YYYY-MM-DD format, return as is
        if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
            return dateString;
        }
        
        // Try to parse and format
        try {
            const date = new Date(dateString);
            if (!isNaN(date.getTime())) {
                const year = date.getFullYear();
                const month = String(date.getMonth() + 1).padStart(2, '0');
                const day = String(date.getDate()).padStart(2, '0');
                return `${year}-${month}-${day}`;
            }
        } catch (e) {
            console.warn('Could not parse date for input:', dateString);
        }
        
        return dateString;
    }

    formatDateForBIF(dateString) {
        if (!dateString) return '';
        
        // Always return in MM/DD/YYYY format for BIF file
        const displayDate = this.formatDateForDisplay(dateString);
        return displayDate;
    }

    // Validate if biller name is allowed (test/demo/dev/testing with proper word boundaries)
    validateBillerNameForTesting(billerName, billerGuid = '') {
        if (!billerName) {
            return {
                isValid: false,
                error: 'Biller name is required for validation'
            };
        }
        
        // Check if this is a test/demo/dev/testing biller (requires space or hyphen before/after the word)
        const isTestOrDemo = /(\s|^|-)(test|demo|dev|testing)(\s|$|-)/i.test(billerName);
        
        if (!isTestOrDemo) {
            return {
                isValid: false,
                error: `This biller "${billerName}" does not appear to be a test, demo, dev, or testing biller. Only billers with names containing "test", "demo", "dev", or "testing" (with proper word boundaries) are allowed.`,
                billerName,
                billerGuid
            };
        }
        
        return {
            isValid: true,
            billerName,
            billerGuid
        };
    }

    async init() {
        try {
            // Check if current page is a CRM page
            await this.checkCrmPageStatus();
            
            // Load settings and data
            await this.loadSettings();
            await this.loadBillerData();
            
            // Initialize UI (this will handle all event listeners)
            this.initializeUI();
            
            // Update initial navigation button states
            this.updateNavigationButtonStates();
            
            // If we have restored invoice data, update the preview tab display
            if (this.invoiceData.length > 0) {
                this.updatePreviewTabDisplay();
                console.log('Restored and displayed', this.invoiceData.length, 'invoices with', Object.keys(this.invoiceModifications).length, 'modifications');
            }
            
            console.log('InvoiceCloud BIF Generator initialized');
        } catch (error) {
            console.error('Initialization error:', error);
            this.showError('Failed to initialize extension');
        }
    }

    // Check if current page is a CRM page
    async checkCrmPageStatus() {
        try {
            const response = await this.sendMessage({ action: 'getCurrentTabUrl' });
            if (response.success && response.data.url) {
                const url = response.data.url;
                const isCrmPage = url.includes('invoicecloud.com/crm/');
                
                // Show/hide CRM integration section based on current page
                const crmIntegration = document.querySelector('.crm-integration');
                if (crmIntegration) {
                    crmIntegration.style.display = isCrmPage ? 'block' : 'none';
                }
            }
        } catch (error) {
            console.warn('Could not check CRM page status:', error);
            // Hide CRM section if we can't determine the page
            const crmIntegration = document.querySelector('.crm-integration');
            if (crmIntegration) {
                crmIntegration.style.display = 'none';
            }
        }
    }

    // Initialize UI elements and event listeners
    initializeUI() {
        // Setup tab switching
        document.querySelectorAll('.tab-button').forEach(button => {
            button.addEventListener('click', () => {
                const tabName = button.dataset.tab;
                this.switchTab(tabName);
                this.scrollToTop(); // Ensure we scroll to top when clicking tab buttons
            });
        });
        
        // Setup all other event listeners
        this.setupNavigationButtons();
        this.setupFormButtons();
        this.setupFieldManagement();
        this.setupAutoSave();
        
        // Initialize other functionality
        this.updateClearButtonVisibility();
        this.populateFieldSelectors();
        this.populateEnhancedBillerSelector();
        this.setDefaultDates();
        
        // Set up initial tab
        this.switchTab('config');
        
        // Set up status indicator with proper initial state
        const billerGuid = document.getElementById('billerGuid').value.trim();
        if (billerGuid) {
            // If there's already a biller GUID, load its data
            this.loadApiKeyForBiller(billerGuid);
        } else {
            this.updateStatusIndicator('No biller selected', 'neutral');
        }
    }

    // Load settings from storage
    async loadSettings() {
        try {
            const response = await this.sendMessage({ action: 'loadSettings' });
            if (response.success) {
                const data = response.data;
                this.settings = data.settings || {};
                this.customerFields = data.customerFields || {};
                this.invoiceHeaderFields = data.invoiceHeaderFields || {};
                this.generatedFile = data.lastGeneratedFile || null;
                this.recentGuids = data.recentGuids || [];
                this.billerNames = data.billerNames || {};
                
                // Load persistent invoice data and modifications
                this.invoiceData = data[this.STORAGE_KEYS.INVOICE_DATA] || [];
                this.invoiceModifications = data[this.STORAGE_KEYS.INVOICE_MODIFICATIONS] || {};
                
                // If we have stored invoice data, restore it
                if (this.invoiceData.length > 0) {
                    console.log('Restored invoice data:', this.invoiceData.length, 'invoices');
                    console.log('Restored modifications:', Object.keys(this.invoiceModifications).length, 'modified invoices');
                }
                
                // Apply settings to form
                this.applySettingsToForm();
            }
        } catch (error) {
            console.error('Failed to load settings:', error);
        }
    }

    // Apply loaded settings to form elements
    applySettingsToForm() {
        const elements = {
            'billerGuid': this.settings.billerGuid || '',
            'apiKey': this.settings.apiKey || '',
            'fileReference': this.settings.fileReference || '',
            'invoicePrefix': this.settings.invoicePrefix || '',
            'invoiceTypeId': this.settings.invoiceTypeId || 42,
            'invoiceFormatGuid': this.settings.invoiceFormatGuid || '5DBA6AE2-D8EE-419C-B9F2-380C939ACD0F',
            'numInvoices': this.settings.numInvoices || 10,
            'minAmount': this.settings.minAmount || 1000.00,
            'maxAmount': this.settings.maxAmount || 1000.00,
            'invoiceDate': this.settings.invoiceDate || '',
            'dueDate': this.settings.dueDate || ''
        };

        Object.entries(elements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) {
                // Handle date inputs specially
                if (element.type === 'date' && value) {
                    element.value = this.formatDateForInput(value);
                } else {
                    element.value = value;
                }
            }
        });
        
        // Restore custom fields
        this.customerFields = this.settings.customerFields || {};
        this.invoiceHeaderFields = this.settings.invoiceHeaderFields || {};
        
        // Restore invoice data and modifications from loaded settings
        if (this.settings[this.STORAGE_KEYS.INVOICE_DATA]) {
            this.invoiceData = this.settings[this.STORAGE_KEYS.INVOICE_DATA];
            console.log('Restored invoice data:', this.invoiceData.length, 'invoices');
        }
        
        if (this.settings[this.STORAGE_KEYS.INVOICE_MODIFICATIONS]) {
            this.invoiceModifications = this.settings[this.STORAGE_KEYS.INVOICE_MODIFICATIONS];
            console.log('Restored invoice modifications:', Object.keys(this.invoiceModifications).length, 'modified invoices');
        }
        
        if (this.settings[this.STORAGE_KEYS.GENERATED_FILE]) {
            this.generatedFile = this.settings[this.STORAGE_KEYS.GENERATED_FILE];
            console.log('Restored generated file:', this.generatedFile?.filename);
        }
        
        // Update field displays
        this.updateFieldDisplays();
        
        // Update clear button visibility
        this.updateClearButtonVisibility();
        
        // Set default dates if not loaded
        if (!this.settings.invoiceDate || !this.settings.dueDate) {
            this.setDefaultDates();
        }
    }

    // Set default dates
    setDefaultDates() {
        const today = new Date();
        const dueDate = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
        
        // Set input values (YYYY-MM-DD format for HTML date inputs)
        document.getElementById('invoiceDate').value = this.formatDateForInput(today.toISOString().split('T')[0]);
        document.getElementById('dueDate').value = this.formatDateForInput(dueDate.toISOString().split('T')[0]);
    }

    // Setup navigation buttons
    setupNavigationButtons() {
        // Config tab
        document.getElementById('configNextBtn')?.addEventListener('click', () => {
            this.switchTab('details');
            this.scrollToTop();
        });
        
        // Details tab
        document.getElementById('detailsPrevBtn')?.addEventListener('click', () => {
            this.switchTab('config');
            this.scrollToTop();
        });
        document.getElementById('detailsNextBtn')?.addEventListener('click', () => {
            this.switchTab('preview');
            this.scrollToTop();
        });
        
        // Preview tab
        document.getElementById('previewPrevBtn')?.addEventListener('click', () => {
            this.switchTab('details');
            this.scrollToTop();
        });
        document.getElementById('previewNextBtn')?.addEventListener('click', () => {
            this.switchTab('generate');
            this.scrollToTop();
        });
        
        // Generate tab
        document.getElementById('generatePrevBtn')?.addEventListener('click', () => {
            this.switchTab('preview');
            this.scrollToTop();
        });
        document.getElementById('generateNextBtn')?.addEventListener('click', () => {
            this.switchTab('upload');
            this.scrollToTop();
        });
        
        // Upload tab
        document.getElementById('uploadPrevBtn')?.addEventListener('click', () => {
            this.switchTab('generate');
            this.scrollToTop();
        });
        
        // Invoice navigation buttons in preview tab
        document.getElementById('prevInvoiceBtn')?.addEventListener('click', () => this.navigateInvoice(-1));
        document.getElementById('nextInvoiceBtn')?.addEventListener('click', () => this.navigateInvoice(1));

        // Invoice table pagination buttons
        document.getElementById('invoicePrevPage')?.addEventListener('click', () => this.prevInvoicePage());
        document.getElementById('invoiceNextPage')?.addEventListener('click', () => this.nextInvoicePage());
    }

    // Scroll to top function - more reliable
    scrollToTop() {
        // Try multiple containers to ensure we get to the top
        const containers = [
            document.querySelector('.extension-container'),
            document.querySelector('.tab-content-container'),
            document.body,
            document.documentElement
        ];
        
        containers.forEach(container => {
            if (container) {
                container.scrollTop = 0;
                container.scrollLeft = 0;
            }
        });
        
        // Also use requestAnimationFrame for more reliable scrolling
        requestAnimationFrame(() => {
            containers.forEach(container => {
                if (container) {
                    container.scrollTop = 0;
                    container.scrollLeft = 0;
                }
            });
        });
        
        // Backup with setTimeout
        setTimeout(() => {
            containers.forEach(container => {
                if (container) {
                    container.scrollTop = 0;
                    container.scrollLeft = 0;
                }
            });
        }, 50);
    }

    // Update upload tab with current file information
    updateUploadTab() {
        const uploadFileDetails = document.getElementById('uploadFileDetails');
        const uploadApiStatus = document.getElementById('uploadApiStatus');
        const uploadBtn = document.getElementById('uploadBtn');
        
        if (!uploadFileDetails || !uploadApiStatus || !uploadBtn) return;
        
        if (!this.generatedFile) {
            uploadFileDetails.innerHTML = '<div class="no-data">No file available for upload. Please generate a file first.</div>';
            uploadApiStatus.innerHTML = '<span class="material-icons">warning</span> No file to upload';
            uploadBtn.disabled = true;
            return;
        }
        
        // Check if settings have changed since last generation
        const currentSettings = this.collectFormData();
        const settingsChanged = this.hasSettingsChanged(currentSettings);
        
        if (settingsChanged) {
            // Warn that file is outdated
            const fileInfo = `
                <div class="upload-file-info" style="border: 2px solid #ff9800; background-color: #fff3e0; padding: 16px; border-radius: 8px;">
                    <h4 style="color: #e65100; margin-top: 0;">⚠️ File May Be Outdated</h4>
                    <p style="color: #e65100; font-weight: 500;">Settings have changed since this file was generated. Consider regenerating the file first.</p>
                    <p><strong>Filename:</strong> ${this.generatedFile.filename}</p>
                    <p><strong>Invoices:</strong> ${this.generatedFile.totalCount.toLocaleString()}</p>
                    <p><strong>Total Amount:</strong> $${this.generatedFile.totalAmount.toFixed(2)}</p>
                    <p><strong>Generated:</strong> ${new Date(this.generatedFile.timestamp).toLocaleString()}</p>
                    <div style="margin-top: 12px;">
                        <button id="uploadRegenerateBtn" class="material-button secondary" style="margin-right: 8px;">
                            <span class="material-icons">refresh</span> Regenerate File
                        </button>
                    </div>
                </div>
            `;
            uploadFileDetails.innerHTML = fileInfo;
            
            // Add event listener for regenerate button (avoiding CSP violation)
            const regenerateBtn = document.getElementById('uploadRegenerateBtn');
            if (regenerateBtn) {
                regenerateBtn.addEventListener('click', () => {
                    this.switchTab('generate');
                });
            }
        } else {
            // Show file details
            const fileInfo = `
                <div class="upload-file-info">
                    <h4>📄 Ready to Upload</h4>
                    <p><strong>Filename:</strong> ${this.generatedFile.filename}</p>
                    <p><strong>Invoices:</strong> ${this.generatedFile.totalCount.toLocaleString()}</p>
                    <p><strong>Total Amount:</strong> $${this.generatedFile.totalAmount.toFixed(2)}</p>
                    <p><strong>Generated:</strong> ${new Date(this.generatedFile.timestamp).toLocaleString()}</p>
                </div>
            `;
            uploadFileDetails.innerHTML = fileInfo;
        }
        
        // Check API key status
        const apiKey = document.getElementById('apiKey').value.trim();
        const billerGuid = document.getElementById('billerGuid').value.trim();
        
        if (!apiKey) {
            uploadApiStatus.innerHTML = '<span class="material-icons">warning</span> API Key required for upload';
            uploadApiStatus.className = 'api-status warning';
            uploadBtn.disabled = true;
        } else if (!billerGuid) {
            uploadApiStatus.innerHTML = '<span class="material-icons">warning</span> BillerGUID required for upload';
            uploadApiStatus.className = 'api-status warning';
            uploadBtn.disabled = true;
        } else {
            uploadApiStatus.innerHTML = '<span class="material-icons">cloud_upload</span> Ready to upload to InvoiceCloud';
            uploadApiStatus.className = 'api-status success';
            uploadBtn.disabled = false;
        }
    }

    // Validate biller with API
    async validateBiller() {
        const billerGuid = document.getElementById('billerGuid').value.trim();
        const apiKeyInput = document.getElementById('apiKey');
        let apiKey = apiKeyInput.value.trim();
        
        // Get biller name for validation
        const currentBillerName = this.billerNames[billerGuid] || 
                          (this.billerData && this.billerData[billerGuid] ? this.billerData[billerGuid].billerName : null) ||
                          'Unknown Biller';
        
        // Validate biller name first
        const validation = this.validateBillerNameForTesting(currentBillerName, billerGuid);
        if (!validation.isValid) {
            this.showError(validation.error);
            return;
        }
        
        // Check if this is a masked API key and we need to get the real one
        const hasSavedKey = apiKeyInput.getAttribute('data-has-saved-key') === 'true';
        const savedGuid = apiKeyInput.getAttribute('data-biller-guid');
        
        if (hasSavedKey && savedGuid === billerGuid && apiKey.includes('*')) {
            console.log('Detected masked API key, retrieving actual key for validation...');
            try {
                const response = await this.sendMessage({
                    action: 'getApiKey',
                    data: { billerGuid }
                });
                
                if (response.success && response.data.apiKey) {
                    apiKey = response.data.apiKey;
                    console.log('Retrieved actual API key for validation:', apiKey.substring(0, 4) + '...' + apiKey.substring(apiKey.length - 4));
                } else {
                    console.error('Failed to retrieve actual API key:', response.error);
                }
            } catch (error) {
                console.error('Error retrieving actual API key:', error);
            }
        }
        
        if (!apiKey || apiKey.includes('*')) {
            this.showError('Please enter a valid API key to validate');
            return;
        }
        
        this.showLoading('Validating biller...');
        
        try {
            const response = await this.sendMessage({
                action: 'validateBiller',
                data: { apiKey, billerGuid }
            });
            
            if (response.success) {
                const { billerName, isActive } = response.data;
                const status = isActive ? 'Active' : 'Inactive';
                const statusType = isActive ? 'success' : 'warning';
                
                this.updateStatusIndicator(`${billerName} (${status})`, statusType);
                
                // Save API key with biller if validation successful
                if (billerGuid) {
                    await this.sendMessage({
                        action: 'saveBillerWithApiKey',
                        data: { billerGuid, apiKey }
                    });
                    
                    await this.addRecentGuid(billerGuid, billerName);
                }
                
                this.showSuccess('✅ Biller validated successfully! API key has been securely saved.');
            } else {
                this.updateStatusIndicator('Invalid API key', 'error');
                this.showError(response.error || 'Validation failed');
            }
        } catch (error) {
            this.updateStatusIndicator('Validation failed', 'error');
            this.showError('Network error during validation');
        } finally {
            this.hideLoading();
        }
    }

    // Generate preview
    async generatePreview() {
        try {
            // If we have existing data, confirm regeneration
            if (this.invoiceData.length > 0) {
                const modificationCount = Object.keys(this.invoiceModifications).length;
                const invoiceCount = this.totalInvoiceCount || this.invoiceData.length;
                let confirmMessage = `This will regenerate all ${invoiceCount.toLocaleString()} invoices and you will lose any modifications you've made.`;
                
                if (modificationCount > 0) {
                    confirmMessage += `\n\nYou have ${modificationCount} modified invoice${modificationCount > 1 ? 's' : ''} that will be lost.`;
                }
                
                confirmMessage += '\n\nAre you sure you want to continue?';
                
                if (!confirm(confirmMessage)) {
                    return;
                }
                
                // Clear existing data
                this.invoiceData = [];
                this.invoiceModifications = {};
                this.currentInvoiceIndex = 0;
            }
            
            this.showLoading('Creating test invoice data...');
            
            const formData = this.collectFormData();
            
            const response = await this.sendMessage({
                action: 'generateBIF',
                data: formData // No modifications since we're starting fresh
            });
            
            if (response.success) {
                this.displayPreview(response.data, formData.numInvoices);
                // Store the data for the invoices tab
                this.invoiceData = response.data.records || [];
                this.totalInvoiceCount = response.data.totalCount || response.data.records.length;

                // Save the data
                this.saveSettings();
                
                // Show success message
                const previewIndicator = (response.data.hasAllRecords === false && response.data.previewRecordCount)
                    ? ` (Showing preview of first ${response.data.previewRecordCount.toLocaleString()})`
                    : '';
                this.showSuccess(`✅ Created ${this.totalInvoiceCount.toLocaleString()} test invoices!${previewIndicator}\n\nEach invoice has a unique name, address, email, phone number, and other customer details.`);
                
                // Update the preview tab display
                this.updatePreviewTabDisplay();
                
                // Update navigation button states
                this.updateNavigationButtonStates();
                
                // If we're not already on the preview tab, switch to it
                if (this.currentTab !== 'preview') {
                    this.switchTab('preview');
                }
            } else {
                this.showError(`Invoice generation failed: ${response.error}`);
                
                // Update status to show error
                const statusElement = document.getElementById('previewGenerationStatus');
                if (statusElement) {
                    statusElement.innerHTML = `
                        <div class="error-status">
                            <span class="material-icons">error</span>
                            Failed to generate invoices: ${response.error}
                        </div>
                    `;
                }
            }
        } catch (error) {
            this.showError(`Invoice generation error: ${error.message}`);
            
            // Update status to show error
            const statusElement = document.getElementById('previewGenerationStatus');
            if (statusElement) {
                statusElement.innerHTML = `
                    <div class="error-status">
                        <span class="material-icons">error</span>
                        Generation error: ${error.message}
                    </div>
                `;
            }
        } finally {
            this.hideLoading();
        }
    }

    // Display preview data
    displayPreview(data, totalInvoices) {
        // Update file info for both preview tab and generate tab
        const fileInfo = document.getElementById('fileInfo');
        if (fileInfo) {
            const previewNote = (data.hasAllRecords === false && data.previewRecordCount)
                ? `<p style="color: #ff9800; font-weight: bold;">⚠️ Preview shows first ${data.previewRecordCount.toLocaleString()} invoices. Full file will contain all ${totalInvoices.toLocaleString()} invoices.</p>`
                : '';

            fileInfo.innerHTML = `
                <div class="file-summary">
                    <h4>📄 File Details</h4>
                    <p><strong>Filename:</strong> ${data.filename || 'Generated BIF File'}</p>
                    <p><strong>Total Invoices:</strong> ${totalInvoices.toLocaleString()}</p>
                    <p><strong>Preview Showing:</strong> ${data.records.length.toLocaleString()} invoices</p>
                    <p><strong>Total Amount:</strong> $${data.totalAmount.toFixed(2)}</p>
                    <p><strong>Invoice Header Fields:</strong> ${Object.keys(this.invoiceHeaderFields).length}</p>
                    <p><strong>Customer Fields:</strong> ${Object.keys(this.customerFields).length}</p>
                    <p><strong>Generated:</strong> ${new Date().toLocaleString()}</p>
                    ${previewNote}
                </div>
            `;
        }
        
        // If we have generated file content, show it in the raw BIF data section (limited preview)
        const rawBifData = document.getElementById('rawBifData');
        if (rawBifData) {
            if (data.content) {
                const lines = data.content.split('\n');
                const previewLineLimit = 100;

                if (lines.length > previewLineLimit) {
                    const previewContent = lines.slice(0, previewLineLimit).join('\n');
                    const remainingLines = lines.length - previewLineLimit;
                    rawBifData.textContent = previewContent +
                        `\n\n... (${remainingLines.toLocaleString()} more lines. Download file to see complete content)`;
                } else {
                    rawBifData.textContent = data.content;
                }
            } else {
                // No content preview for large files - generated on-demand at download
                const totalInvoices = data.totalCount || data.records.length;
                rawBifData.textContent = `BIF preview not available for large files.\n\nFile will be generated when you click the download button.\n\nEstimated size: ${this.formatFileSize(data.estimatedSize || 0)}\nTotal invoices: ${totalInvoices.toLocaleString()}`;
            }
        }
        
        // Update invoice table for preview tab
        this.populateInvoiceTable(data.records);

        // Store invoice data for details view
        this.invoiceData = data.records;
        this.currentInvoiceIndex = 0;
        this.currentInvoicePage = 1; // Reset to first page for new invoices
        
        // Show first invoice details if on preview tab
        if (data.records.length > 0 && this.currentTab === 'preview') {
            this.showInvoiceDetails(0);
        }
    }

    // Get paginated slice of invoice records
    getPaginatedRecords(records) {
        this.totalInvoiceRecords = records.length;
        const totalPages = Math.ceil(records.length / this.invoicesPerPage);

        // Ensure current page is valid
        if (this.currentInvoicePage < 1) {
            this.currentInvoicePage = 1;
        }
        if (this.currentInvoicePage > totalPages && totalPages > 0) {
            this.currentInvoicePage = totalPages;
        }

        const startIndex = (this.currentInvoicePage - 1) * this.invoicesPerPage;
        const endIndex = startIndex + this.invoicesPerPage;

        return {
            records: records.slice(startIndex, endIndex),
            startIndex: startIndex,
            endIndex: Math.min(endIndex, records.length),
            totalPages: totalPages,
            totalRecords: records.length
        };
    }

    // Update pagination controls display
    updatePaginationControls() {
        const paginationInfo = document.getElementById('invoicePaginationInfo');
        const prevBtn = document.getElementById('invoicePrevPage');
        const nextBtn = document.getElementById('invoiceNextPage');

        if (!paginationInfo) return;

        const totalPages = Math.ceil(this.totalInvoiceRecords / this.invoicesPerPage);
        const startRecord = ((this.currentInvoicePage - 1) * this.invoicesPerPage) + 1;
        const endRecord = Math.min(this.currentInvoicePage * this.invoicesPerPage, this.totalInvoiceRecords);

        if (this.totalInvoiceRecords === 0) {
            paginationInfo.textContent = 'No invoices';
        } else {
            paginationInfo.textContent = `Page ${this.currentInvoicePage} of ${totalPages} (Showing ${startRecord.toLocaleString()}-${endRecord.toLocaleString()} of ${this.totalInvoiceRecords.toLocaleString()} invoices)`;
        }

        // Update button states
        if (prevBtn) {
            prevBtn.disabled = this.currentInvoicePage <= 1;
        }
        if (nextBtn) {
            nextBtn.disabled = this.currentInvoicePage >= totalPages;
        }
    }

    // Navigate to next page of invoices
    nextInvoicePage() {
        const totalPages = Math.ceil(this.totalInvoiceRecords / this.invoicesPerPage);
        if (this.currentInvoicePage < totalPages) {
            this.currentInvoicePage++;
            this.populateInvoiceTable(this.invoiceData);
        }
    }

    // Navigate to previous page of invoices
    prevInvoicePage() {
        if (this.currentInvoicePage > 1) {
            this.currentInvoicePage--;
            this.populateInvoiceTable(this.invoiceData);
        }
    }

    // Populate invoice table
    populateInvoiceTable(records) {
        const tbody = document.getElementById('invoiceTableBody');
        const table = document.getElementById('invoiceTable');
        if (!tbody || !table) return;

        // Make sure the table has the proper class for styling
        table.className = 'invoice-table';

        // Get the header row to update columns
        const thead = table.querySelector('thead');
        if (thead) {
            const headerRow = thead.querySelector('tr');
            if (headerRow) {
                // Build dynamic header columns
                const baseColumns = ['Invoice #', 'Account #', 'Customer', 'Amount', 'Due Date'];
                const headerColumns = [...baseColumns];

                // Add columns for invoice header fields
                if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {
                    Object.keys(this.invoiceHeaderFields).forEach(fieldName => {
                        const filespecId = this.getInvoiceHeaderFieldId(fieldName);
                        const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
                        headerColumns.push(displayName);
                    });
                }

                // Update header row
                headerRow.innerHTML = headerColumns.map(col => `<th>${col}</th>`).join('');
            }
        }

        tbody.innerHTML = '';

        if (records.length === 0) {
            const colspan = thead ? thead.querySelectorAll('th').length : 5;
            tbody.innerHTML = `<tr><td colspan="${colspan}" class="no-data">No invoices generated</td></tr>`;
            this.updatePaginationControls();
            return;
        }

        // Get paginated records for current page
        const paginatedData = this.getPaginatedRecords(records);
        const { records: pageRecords, startIndex } = paginatedData;

        pageRecords.forEach((record, index) => {
            // Calculate global index for this record
            const globalIndex = startIndex + index;
            const invoiceKey = `${globalIndex}`;
            const modifications = this.invoiceModifications[invoiceKey] || {};
            
            // Use modified values if they exist, otherwise use original
            const displayRecord = {
                ...record,
                ...modifications
            };
            
            const isModified = Object.keys(modifications).length > 0;
            
            // Create individual modification indicators for each field
            const invoiceNumberModified = modifications.invoiceNumber ? ' <span style="color: #ff9800; font-size: 12px;">✏️</span>' : '';
            const accountNumberModified = modifications.accountNumber ? ' <span style="color: #ff9800; font-size: 12px;">✏️</span>' : '';
            const customerNameModified = modifications.customerName ? ' <span style="color: #ff9800; font-size: 12px;">✏️</span>' : '';
            const amountModified = modifications.amount ? ' <span style="color: #ff9800; font-size: 12px;">✏️</span>' : '';
            const dueDateModified = modifications.dueDate ? ' <span style="color: #ff9800; font-size: 12px;">✏️</span>' : '';
            
            const row = document.createElement('tr');
            row.className = isModified ? 'modified-invoice' : '';
            
            // Base columns with individual modification indicators
            const baseCells = [
                `${displayRecord.invoiceNumber}${invoiceNumberModified}`,
                `${displayRecord.accountNumber}${accountNumberModified}`,
                `${displayRecord.customerName}${customerNameModified}`,
                `$${displayRecord.amount.toFixed(2)}${amountModified}`,
                `${this.formatDateForDisplay(displayRecord.dueDate)}${dueDateModified}`
            ];
            
            // Add cells for invoice header fields
            const headerFieldCells = [];
            if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {
                Object.entries(this.invoiceHeaderFields).forEach(([fieldName, defaultValue]) => {
                    let cellValue = defaultValue;
                    
                    // Check if this field was modified for this specific invoice
                    if (modifications.invoiceHeaderFields && modifications.invoiceHeaderFields[fieldName]) {
                        cellValue = modifications.invoiceHeaderFields[fieldName];
                    }
                    // Check if this field was added individually to this invoice
                    else if (modifications.additionalHeaderFields && modifications.additionalHeaderFields[fieldName]) {
                        cellValue = modifications.additionalHeaderFields[fieldName];
                    }
                    
                    headerFieldCells.push(cellValue);
                });
            }
            
            const allCells = [...baseCells, ...headerFieldCells];
            row.innerHTML = allCells.map(cell => `<td>${cell}</td>`).join('');

            row.addEventListener('click', () => {
                this.selectInvoice(globalIndex);
            });

            tbody.appendChild(row);
        });

        // Add notice if we have partial records (for large BIF files)
        if (this.generatedFile && this.generatedFile.hasAllRecords === false && this.generatedFile.previewRecordCount && this.generatedFile.totalCount) {
            const noticeRow = document.createElement('tr');
            noticeRow.className = 'partial-records-notice';
            const colspan = thead ? thead.querySelectorAll('th').length : 5;
            noticeRow.innerHTML = `
                <td colspan="${colspan}" style="background-color: #fff3cd; padding: 12px; text-align: center; border: 2px solid #ffc107;">
                    ℹ️ <strong>Preview Mode:</strong> Showing ${this.generatedFile.previewRecordCount.toLocaleString()} of ${this.generatedFile.totalCount.toLocaleString()} invoices.
                    The full BIF file with all ${this.generatedFile.totalCount.toLocaleString()} invoices will be generated when you download.
                </td>
            `;
            tbody.appendChild(noticeRow);
        }

        // Update pagination controls
        this.updatePaginationControls();

        // Select first row if no current selection
        if (records.length > 0 && this.currentInvoiceIndex >= records.length) {
            this.currentInvoiceIndex = 0;
        }
        if (records.length > 0) {
            this.selectInvoice(this.currentInvoiceIndex);
        }
    }

    // Select invoice in table
    selectInvoice(index) {
        // Update table selection
        document.querySelectorAll('#invoiceTableBody tr').forEach((row, i) => {
            row.classList.toggle('selected', i === index);
        });
        
        this.currentInvoiceIndex = index;
        this.showInvoiceDetails(index);
        this.updateNavigationButtons();
    }

    // Show invoice details
    showInvoiceDetails(index) {
        if (!this.invoiceData[index]) return;
        
        const invoice = this.invoiceData[index];
        const invoiceKey = `${index}`;
        const modifiedInvoice = this.invoiceModifications[invoiceKey] || {};
        
        // Use modified values if they exist, otherwise use original
        const displayInvoice = {
            ...invoice,
            ...modifiedInvoice
        };
        
        // Update general details
        const detailsHtml = `
            <div class="invoice-summary">
                <h4>Invoice #${index + 1} of ${this.invoiceData.length}</h4>
                <p><strong>Invoice Number:</strong> ${displayInvoice.invoiceNumber} ${modifiedInvoice.invoiceNumber ? '<span style="color: #ff9800;">✏️ Modified</span>' : ''}</p>
                <p><strong>Account Number:</strong> ${displayInvoice.accountNumber} ${modifiedInvoice.accountNumber ? '<span style="color: #ff9800;">✏️ Modified</span>' : ''}</p>
                <p><strong>Customer Name:</strong> ${displayInvoice.customerName} ${modifiedInvoice.customerName ? '<span style="color: #ff9800;">✏️ Modified</span>' : ''}</p>
                <p><strong>Amount:</strong> $${displayInvoice.amount.toFixed(2)} ${modifiedInvoice.amount ? '<span style="color: #ff9800;">✏️ Modified</span>' : ''}</p>
                <p><strong>Invoice Date:</strong> ${this.formatDateForDisplay(displayInvoice.invoiceDate)} ${modifiedInvoice.invoiceDate ? '<span style="color: #ff9800;">✏️ Modified</span>' : ''}</p>
                <p><strong>Due Date:</strong> ${this.formatDateForDisplay(displayInvoice.dueDate)} ${modifiedInvoice.dueDate ? '<span style="color: #ff9800;">✏️ Modified</span>' : ''}</p>
            </div>
        `;
        
        document.getElementById('invoiceDetails').innerHTML = detailsHtml;
        
        // Show invoice editing section
        const editSection = document.getElementById('invoiceEditSection');
        if (editSection) {
            editSection.style.display = 'block';
            
            // Populate edit form with current values (convert to input format)
            document.getElementById('editInvoiceNumber').value = displayInvoice.invoiceNumber;
            document.getElementById('editAccountNumber').value = displayInvoice.accountNumber;
            document.getElementById('editInvoiceDate').value = this.formatDateForInput(displayInvoice.invoiceDate);
            document.getElementById('editDueDate').value = this.formatDateForInput(displayInvoice.dueDate);
            document.getElementById('editAmount').value = displayInvoice.amount;
            document.getElementById('editCustomerName').value = displayInvoice.customerName;
            
            // Store original values for change tracking
            this.originalEditValues = {
                invoiceNumber: displayInvoice.invoiceNumber,
                accountNumber: displayInvoice.accountNumber,
                invoiceDate: this.formatDateForInput(displayInvoice.invoiceDate),
                dueDate: this.formatDateForInput(displayInvoice.dueDate),
                amount: displayInvoice.amount,
                customerName: displayInvoice.customerName,
                // Customer record original values from generated data
                cr_address1: displayInvoice.generatedCustomerData?.address1 || '',
                cr_address2: displayInvoice.generatedCustomerData?.address2 || '',
                cr_city: displayInvoice.generatedCustomerData?.city || '',
                cr_state: displayInvoice.generatedCustomerData?.state || '',
                cr_zip: displayInvoice.generatedCustomerData?.zipcode || '',
                cr_phone: displayInvoice.generatedCustomerData?.phone || '',
                cr_emailaddress: displayInvoice.generatedCustomerData?.email || '',
                cr_customervatnumber: '',
                cr_registrationvalue: '',
                cr_blockpaymentscc: '',
                cr_blockpaymentseft: '',
                cr_customername2: '',
                cr_pin: '',
                cr_displayaccountnumber: '',
                cr_emailaddresscc: '',
                cr_active: ''
            };
            
            // Add inherited header field original values
            if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {
                Object.entries(this.invoiceHeaderFields).forEach(([fieldName, defaultValue]) => {
                    // Use modified value if it exists, otherwise use default
                    const currentValue = (modifiedInvoice.invoiceHeaderFields && modifiedInvoice.invoiceHeaderFields[fieldName]) || defaultValue;
                    
                    // For date fields, ensure consistent MM/DD/YYYY format
                    const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
                    let valueToStore = currentValue;
                    if (fieldInfo && FieldUtils.isDateField(fieldInfo.type)) {
                        valueToStore = this.formatDateForDisplay(currentValue);
                    }
                    
                    this.originalEditValues[`inherited_${fieldName}`] = valueToStore;
                });
            }
            
            // Add inherited customer field original values
            if (this.customerFields && Object.keys(this.customerFields).length > 0) {
                Object.entries(this.customerFields).forEach(([fieldName, defaultValue]) => {
                    // Use modified value if it exists, otherwise use default
                    const currentValue = (modifiedInvoice.customerFields && modifiedInvoice.customerFields[fieldName]) || defaultValue;
                    this.originalEditValues[`inherited_customer_${fieldName}`] = currentValue;
                });
            }
            
            // Reset unsaved changes state
            this.hasUnsavedChanges = false;
            this.updateUnsavedChangesUI();
            
            // Set up change listeners for edit fields
            this.setupEditFieldListeners();
            
            // Populate custom fields for editing
            this.populateCustomFieldsEdit(displayInvoice, modifiedInvoice);
            
            // Set up change listeners again after inherited fields are created
            this.setupEditFieldListeners();
            
            // Populate individual header fields display
            this.displayIndividualHeaderFields();
        }
        
        // Show invoice actions (upload button)
        const invoiceActions = document.getElementById('invoiceActions');
        const uploadBtn = document.getElementById('uploadSingleInvoiceBtn');
        
        if (invoiceActions && uploadBtn) {
            invoiceActions.style.display = 'block';
            
            // Check if we have API key to enable/disable the button
            const apiKey = document.getElementById('apiKey').value.trim();
            const billerGuid = document.getElementById('billerGuid').value.trim();
            
            if (!apiKey || !billerGuid) {
                uploadBtn.disabled = true;
                uploadBtn.title = 'API key and BillerGUID required';
            } else {
                uploadBtn.disabled = false;
                uploadBtn.title = `Upload ${displayInvoice.invoiceNumber} to InvoiceCloud`;
            }
        }
        
        // Update raw BIF data with modified values
        const updatedLines = this.generateInvoiceLines(displayInvoice, index);
        const rawData = updatedLines.join('\n');
        document.getElementById('rawInvoiceData').textContent = rawData;
        
        // Update position indicator
        document.getElementById('invoicePosition').textContent = `${index + 1} of ${this.invoiceData.length}`;
    }

    // Update navigation buttons
    updateNavigationButtons() {
        const prevBtn = document.getElementById('prevInvoiceBtn');
        const nextBtn = document.getElementById('nextInvoiceBtn');
        
        if (prevBtn) prevBtn.disabled = this.currentInvoiceIndex === 0;
        if (nextBtn) nextBtn.disabled = this.currentInvoiceIndex === this.invoiceData.length - 1;
    }

    // Navigate through invoices in preview
    navigateInvoice(direction) {
        const newIndex = this.currentInvoiceIndex + direction;
        if (newIndex >= 0 && newIndex < this.invoiceData.length) {
            this.selectInvoice(newIndex);
        }
    }

    // Generate BIF file
    async generateBIF() {
        try {
            const formData = this.collectFormData();
            
            // Only clear individual modifications if the number of invoices has been reduced
            // below the position of any modified invoice
            if (this.invoiceModifications && Object.keys(this.invoiceModifications).length > 0) {
                const currentNumInvoices = formData.numInvoices;
                const modifiedInvoiceIndexes = Object.keys(this.invoiceModifications).map(key => parseInt(key));
                const maxModifiedIndex = Math.max(...modifiedInvoiceIndexes);
                
                if (maxModifiedIndex >= currentNumInvoices) {
                    // Remove modifications for invoices that no longer exist
                    Object.keys(this.invoiceModifications).forEach(key => {
                        const index = parseInt(key);
                        if (index >= currentNumInvoices) {
                            delete this.invoiceModifications[key];
                            console.log(`Removed modifications for invoice ${index} as it's beyond the new invoice count of ${currentNumInvoices}`);
                        }
                    });
                }
                
                console.log('Preserving individual invoice modifications:', Object.keys(this.invoiceModifications).length, 'modified invoices');
            }
            
            // Include invoice modifications in the data
            formData.invoiceModifications = this.invoiceModifications;
            
            console.log('Generating BIF with', formData.numInvoices, 'invoices');
            console.log('Individual modifications being included:', this.invoiceModifications);
            
            this.showLoading('Preparing your download...');
            
            const response = await this.sendMessage({
                action: 'generateBIF',
                data: formData
            });
            
            if (response.success) {
                this.generatedFile = response.data;
                this.invoiceData = response.data.records || [];
                this.lastGeneratedSettings = { ...formData }; // Store settings used for this generation
                this.bifNeedsRegeneration = false;
                this.showGenerateSuccess();
                this.saveSettings();

                // Auto-download the file immediately
                await this.downloadFile();

                // Update indicators and current tab display
                this.updateTabIndicators();
                if (this.currentTab === 'generate') {
                    this.checkBifGenerationStatus();
                }
            } else {
                this.showError(response.error || 'Generation failed');
            }
        } catch (error) {
            this.showError('Generation error: ' + error.message);
        } finally {
            this.hideLoading();
        }
    }

    // Show generation success
    showGenerateSuccess() {
        const fileStatus = document.getElementById('fileStatus');
        const fileStatusText = document.getElementById('fileStatusText');
        const filePreviewCard = document.getElementById('filePreviewCard');
        
        if (fileStatus && fileStatusText) {
            fileStatusText.textContent = `File: ${this.generatedFile.filename} | Invoices: ${this.generatedFile.totalCount.toLocaleString()} | Total: $${this.generatedFile.totalAmount.toFixed(2)}`;
            fileStatus.style.display = 'block';
        }
        
        // Show file preview card with proper content
        if (filePreviewCard) {
            filePreviewCard.style.display = 'block';
            
            // Update file info section
            const fileInfo = document.getElementById('fileInfo');
            if (fileInfo) {
                const fileSize = this.generatedFile.content
                    ? this.formatFileSize(this.generatedFile.content.length)
                    : this.formatFileSize(this.generatedFile.estimatedSize);

                const previewNote = (this.generatedFile.hasAllRecords === false && this.generatedFile.previewRecordCount && this.generatedFile.totalCount)
                    ? `<p style="color: #ff9800; font-weight: bold;">⚠️ Preview shows first ${this.generatedFile.previewRecordCount.toLocaleString()} invoices. Full file will contain all ${this.generatedFile.totalCount.toLocaleString()} invoices.</p>`
                    : '';

                fileInfo.innerHTML = `
                    <div class="file-summary">
                        <h4>📄 Generated File Details</h4>
                        <p><strong>Filename:</strong> ${this.generatedFile.filename}</p>
                        <p><strong>Total Invoices:</strong> ${this.generatedFile.totalCount.toLocaleString()}</p>
                        <p><strong>Total Amount:</strong> $${this.generatedFile.totalAmount.toFixed(2)}</p>
                        <p><strong>Estimated File Size:</strong> ${fileSize}</p>
                        <p><strong>Generated:</strong> ${new Date(this.generatedFile.timestamp).toLocaleString()}</p>
                        <p><strong>Invoice Header Fields:</strong> ${Object.keys(this.invoiceHeaderFields).length}</p>
                        <p><strong>Customer Fields:</strong> ${Object.keys(this.customerFields).length}</p>
                        <p><strong>Individual Modifications:</strong> ${Object.keys(this.invoiceModifications).length} invoices modified</p>
                        ${previewNote}
                    </div>
                `;
            }
            
            // Show limited BIF content preview to prevent UI hanging with large files
            const rawBifData = document.getElementById('rawBifData');
            if (rawBifData) {
                if (this.generatedFile.content) {
                    const lines = this.generatedFile.content.split('\n');
                    const previewLineLimit = 100;

                    if (lines.length > previewLineLimit) {
                        const previewContent = lines.slice(0, previewLineLimit).join('\n');
                        const remainingLines = lines.length - previewLineLimit;
                        rawBifData.textContent = previewContent +
                            `\n\n... (${remainingLines.toLocaleString()} more lines. Download file to see complete content)`;
                    } else {
                        rawBifData.textContent = this.generatedFile.content;
                    }
                } else {
                    // No content preview for large files - generated on-demand at download
                    rawBifData.textContent = `BIF preview not available for large files.\n\nFile will be generated when you click the download button.\n\nEstimated size: ${this.formatFileSize(this.generatedFile.estimatedSize)}\nTotal invoices: ${this.generatedFile.totalCount.toLocaleString()}`;
                }
            }
        }
        
        // Show success message
        this.showSuccess(`✅ BIF file generated successfully with ${this.generatedFile.totalCount.toLocaleString()} invoices!`);
    }
    
    // Format file size for display
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Download the generated file
    async downloadFile() {
        if (!this.generatedFile) return;

        try {
            // Use on-demand generation to avoid passing large content through messages
            const response = await this.sendMessage({
                action: 'generateBIFForDownload',
                data: {
                    generationParams: this.generatedFile.generationParams,
                    filename: this.generatedFile.filename
                }
            });

            if (response.success) {
                console.log('File download initiated:', response.data);
                this.showSuccess(`✅ File downloaded successfully! (${this.formatFileSize(response.data.size)})`);
            } else {
                console.error('Download failed:', response.error);
                this.showError(`Download failed: ${response.error}`);
            }
        } catch (error) {
            console.error('Download error:', error);
            this.showError(`Download error: ${error.message}`);
        }
    }

    // Collect form data
    collectFormData() {
        const invoiceDate = document.getElementById('invoiceDate').value;
        const dueDate = document.getElementById('dueDate').value;
        
        return {
            billerGuid: document.getElementById('billerGuid').value.trim(),
            fileReference: document.getElementById('fileReference').value.trim(),
            invoicePrefix: document.getElementById('invoicePrefix').value.trim(),
            invoiceTypeId: parseInt(document.getElementById('invoiceTypeId').value) || 42,
            invoiceFormatGuid: document.getElementById('invoiceFormatGuid').value.trim(),
            numInvoices: parseInt(document.getElementById('numInvoices').value) || 10,
            minAmount: parseFloat(document.getElementById('minAmount').value) || 1000,
            maxAmount: parseFloat(document.getElementById('maxAmount').value) || 1000,
            invoiceDate: this.formatDateForBIF(invoiceDate) || this.formatDateForBIF(new Date().toISOString().split('T')[0]),
            dueDate: this.formatDateForBIF(dueDate) || this.formatDateForBIF(new Date(Date.now() + 30*24*60*60*1000).toISOString().split('T')[0]),
            customerFields: this.customerFields,
            invoiceHeaderFields: this.invoiceHeaderFields
        };
    }

    // Send message to background script
    async sendMessage(message) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage(message, response => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else {
                    resolve(response);
                }
            });
        });
    }

    // Update status indicator
    updateStatusIndicator(text, type = 'neutral') {
        const indicator = document.getElementById('statusIndicator');
        const statusText = document.getElementById('statusText');
        
        if (indicator && statusText) {
            statusText.textContent = text;
            indicator.className = `status-indicator ${type}`;
        }
    }

    // Show loading overlay
    showLoading(text = 'Processing...') {
        const overlay = document.getElementById('loadingOverlay');
        const loadingText = document.getElementById('loadingText');
        
        if (overlay && loadingText) {
            loadingText.textContent = text;
            overlay.style.display = 'flex';
        }
    }

    // Hide loading overlay
    hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            overlay.style.display = 'none';
        }
    }

    // Show error message
    showError(message) {
        // Create or update error notification in UI instead of alert
        this.showNotification(message, 'error');
    }

    // Show success message
    showSuccess(message) {
        // Create or update success notification in UI instead of console.log
        this.showNotification(message, 'success');
    }

    // Show notification in UI
    showNotification(message, type = 'info') {
        // Remove existing notifications
        const existingNotifications = document.querySelectorAll('.notification');
        existingNotifications.forEach(n => n.remove());
        
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <span class="material-icons">${type === 'error' ? 'error' : type === 'success' ? 'check_circle' : 'info'}</span>
            <span class="notification-text">${message}</span>
            <button class="close-notification">×</button>
        `;
        
        // Add event listener for close button
        const closeBtn = notification.querySelector('.close-notification');
        closeBtn.addEventListener('click', () => {
            notification.remove();
        });
        
        // Add to document
        document.body.appendChild(notification);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 5000);
    }

    // Save settings to storage
    async saveSettings() {
        try {
            const formData = this.collectFormData();
            const settingsData = {
                ...formData,
                customerFields: this.customerFields,
                invoiceHeaderFields: this.invoiceHeaderFields,
                // Save invoice data and modifications for persistence
                [this.STORAGE_KEYS.INVOICE_DATA]: this.invoiceData,
                [this.STORAGE_KEYS.INVOICE_MODIFICATIONS]: this.invoiceModifications,
                [this.STORAGE_KEYS.GENERATED_FILE]: this.generatedFile
            };
            
            const response = await this.sendMessage({
                action: 'saveSettings',
                data: settingsData
            });
            
            if (response.success) {
                this.settings = { ...settingsData };
                console.log('Settings saved successfully');
            } else {
                console.error('Failed to save settings:', response.error);
            }
        } catch (error) {
            console.error('Save settings error:', error);
        }
    }

    // Populate field selectors with available fields
    populateFieldSelectors() {
        // Populate invoice header fields
        const headerSelect = document.getElementById('headerFieldSelect');
        if (headerSelect) {
            headerSelect.innerHTML = '<option value="">Select field...</option>';
            Object.entries(INVOICE_HEADER_FIELDS).forEach(([fieldName, fieldInfo]) => {
                const option = document.createElement('option');
                option.value = fieldName;
                // Include filespec ID in the display name
                const filespecId = this.getInvoiceHeaderFieldId(fieldName);
                const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
                option.textContent = `${displayName} (${fieldInfo.type}) - ${fieldInfo.desc}`;
                headerSelect.appendChild(option);
            });
        }

        // Populate customer fields
        const customerSelect = document.getElementById('customerFieldSelect');
        if (customerSelect) {
            customerSelect.innerHTML = '<option value="">Select field...</option>';
            Object.entries(CUSTOMER_FIELDS).forEach(([fieldName, fieldInfo]) => {
                const option = document.createElement('option');
                option.value = fieldName;
                // Include filespec ID in the display name
                const filespecId = this.getCustomerFieldId(fieldName);
                const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
                option.textContent = `${displayName} (${fieldInfo.type}) - ${fieldInfo.desc}`;
                customerSelect.appendChild(option);
            });
        }
    }

    // Populate enhanced biller selector with saved billers
    populateEnhancedBillerSelector() {
        const input = document.getElementById('billerGuid');
        
        if (!input) return;
        
        console.log('Populating biller selector with data:', this.billerData);
        console.log('Recent GUIDs:', this.recentGuids);
        console.log('Biller names:', this.billerNames);
        
        // Completely disable browser autocomplete and datalist
        input.setAttribute('autocomplete', 'off');
        input.setAttribute('list', ''); // Remove datalist association
        
        // Remove existing datalist if it exists
        const existingDatalist = document.getElementById('billerGuidList');
        if (existingDatalist) {
            existingDatalist.remove();
        }
        
        // Remove existing enhanced dropdown and button
        const existingDropdown = document.querySelector('.enhanced-biller-dropdown');
        const existingButton = document.querySelector('.biller-dropdown-btn');
        if (existingDropdown) existingDropdown.remove();
        if (existingButton) existingButton.remove();
        
        // Track all billers to avoid duplicates
        const billerOptions = new Map();
        
        // Add recent GUIDs first
        if (this.recentGuids && this.recentGuids.length > 0) {
            this.recentGuids.forEach(guid => {
                const billerName = this.billerNames[guid] || 'Unknown Biller';
                const hasApiKey = this.billerData && this.billerData[guid] && this.billerData[guid].hasApiKey;
                billerOptions.set(guid, { billerName, hasApiKey, isRecent: true });
                console.log('Added recent GUID:', billerName, `(${guid})`);
            });
        }
        
        // Add saved biller data if available and not already added
        if (this.billerData) {
            Object.entries(this.billerData).forEach(([guid, data]) => {
                if (!billerOptions.has(guid)) {
                    billerOptions.set(guid, { 
                        billerName: data.billerName, 
                        hasApiKey: data.hasApiKey, 
                        isRecent: false 
                    });
                    console.log('Added biller data:', data.billerName, `(${guid})`);
                }
            });
        }
        
        console.log('Total biller options:', billerOptions.size);
        
        // Create enhanced dropdown and button if we have saved billers
        if (billerOptions.size > 0) {
            this.createCustomDropdown(input, billerOptions);
        }
        
        // Remove existing change listener to avoid duplicates
        if (this.handleBillerGuidChange) {
            input.removeEventListener('input', this.handleBillerGuidChange);
            input.removeEventListener('change', this.handleBillerGuidChange);
        }
        
        // Add change listener to load API key when biller is selected
        this.handleBillerGuidChange = (event) => {
            const selectedGuid = event.target.value.trim();
            console.log('Biller GUID changed to:', selectedGuid);
            if (selectedGuid && this.billerData && this.billerData[selectedGuid]) {
                this.loadApiKeyForBiller(selectedGuid);
            }
        };
        
        input.addEventListener('input', this.handleBillerGuidChange);
        input.addEventListener('change', this.handleBillerGuidChange);
    }

    // Create custom dropdown with a visible button (replaces createEnhancedDropdownButton)
    createCustomDropdown(input, billerOptions) {
        const inputContainer = input.parentNode; // This is the .input-with-action div
        
        console.log('Creating custom dropdown with container:', inputContainer);
        console.log('Input container classes:', inputContainer.className);
        
        // Add dropdown button next to the input (before the clear button)
        const dropdownBtn = document.createElement('button');
        dropdownBtn.className = 'biller-dropdown-btn material-button secondary small';
        dropdownBtn.type = 'button';
        dropdownBtn.innerHTML = `<span class="material-icons">arrow_drop_down</span>`;
        dropdownBtn.title = `Show saved billers (${billerOptions.size} saved)`;
        
        // Insert the dropdown button before the clear button
        const clearBtn = document.getElementById('clearGuidBtn');
        if (clearBtn) {
            inputContainer.insertBefore(dropdownBtn, clearBtn);
        } else {
            inputContainer.appendChild(dropdownBtn);
        }
        
        console.log('Dropdown button created and added:', dropdownBtn);
        
        // Create custom dropdown
        const dropdown = document.createElement('div');
        dropdown.className = 'enhanced-biller-dropdown';
        dropdown.style.display = 'none';
        dropdown.style.position = 'absolute';
        dropdown.style.top = '100%';
        dropdown.style.left = '0';
        dropdown.style.right = '0';
        dropdown.style.zIndex = '1000';
        dropdown.style.backgroundColor = 'white';
        dropdown.style.border = '1px solid #ccc';
        dropdown.style.borderRadius = '4px';
        dropdown.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
        dropdown.style.maxHeight = '250px';
        dropdown.style.overflowY = 'auto';
        
        // Make sure the input container has relative positioning
        if (inputContainer.style.position !== 'relative') {
            inputContainer.style.position = 'relative';
        }
        
        inputContainer.appendChild(dropdown);
        
        console.log('Dropdown element created:', dropdown);
        console.log('Dropdown styles applied:', dropdown.style);
        
        // Add options to custom dropdown
        billerOptions.forEach((data, guid) => {
            console.log('Adding option:', data.billerName, guid);
            this.addCustomOption(dropdown, guid, data.billerName, data.hasApiKey);
        });
        
        console.log('Dropdown children after adding options:', dropdown.children.length);
        console.log('Dropdown innerHTML:', dropdown.innerHTML);
        
        // Setup dropdown behavior
        this.setupCustomDropdownBehavior(input, dropdown, dropdownBtn);
    }

    // Setup custom dropdown behavior (replaces setupEnhancedDropdownBehavior)
    setupCustomDropdownBehavior(input, dropdown, dropdownBtn) {
        // Remove existing handlers to avoid duplicates
        if (this.handleBillerDropdownToggle) {
            dropdownBtn.removeEventListener('click', this.handleBillerDropdownToggle);
        }
        if (this.handleDocumentClick) {
            document.removeEventListener('click', this.handleDocumentClick);
        }
        
        this.handleBillerDropdownToggle = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const isVisible = dropdown.style.display === 'block';
            dropdown.style.display = isVisible ? 'none' : 'block';
            
            if (!isVisible) {
                // Force visibility check
                console.log('Dropdown is now supposed to be visible');
                console.log('Dropdown bounding rect:', dropdown.getBoundingClientRect());
            }
        };
        
        // Close dropdown when clicking outside
        this.handleDocumentClick = (event) => {
            if (!input.contains(event.target) && 
                !dropdown.contains(event.target) && 
                !dropdownBtn.contains(event.target)) {
                dropdown.style.display = 'none';
            }
        };
        
        dropdownBtn.addEventListener('click', this.handleBillerDropdownToggle);
        document.addEventListener('click', this.handleDocumentClick);
        
        // Also show dropdown when input is focused (but not if it has content)
        input.addEventListener('focus', () => {
            if (dropdown.children.length > 0 && input.value.trim().length === 0) {
                dropdown.style.display = 'block';
                console.log('Dropdown shown on input focus');
            }
        });
    }

    // Add custom option with delete button (replaces addEnhancedOption)
    addCustomOption(container, guid, billerName, hasApiKey) {
        console.log('Creating option for:', billerName, guid);
        
        const optionDiv = document.createElement('div');
        optionDiv.className = 'enhanced-option';
        optionDiv.style.padding = '8px 12px';
        optionDiv.style.borderBottom = '1px solid #eee';
        optionDiv.style.cursor = 'pointer';
        optionDiv.innerHTML = `
            <div class="option-content" data-guid="${guid}" style="display: flex; align-items: center; justify-content: space-between;">
                <div class="option-text" style="flex: 1; min-width: 0;">
                    <strong style="display: block; font-weight: 500; color: #333;">${billerName}</strong>
                    <small style="display: block; font-size: 11px; color: #666; margin-top: 2px;">${guid}${hasApiKey ? ' 🔑' : ''}</small>
                </div>
                <button class="delete-biller-btn" data-guid="${guid}" title="Delete this biller" style="background: none; border: none; color: #f44336; cursor: pointer; padding: 4px; border-radius: 2px; display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; flex-shrink: 0; margin-left: 8px;">
                    <span class="material-icons" style="font-size: 16px;">delete</span>
                </button>
            </div>
        `;
        
        // Add click handler for option selection
        const optionContent = optionDiv.querySelector('.option-content');
        optionContent.addEventListener('click', (e) => {
            e.stopPropagation();
            console.log('Selected biller:', billerName, `(${guid})`);
            document.getElementById('billerGuid').value = guid;
            container.style.display = 'none';
            
            // Load API key and update status
            this.loadApiKeyForBiller(guid);
            this.updateClearButtonVisibility();
            
            // Trigger settings change check
            this.checkIfBifNeedsUpdate();
        });
        
        // Add click handler for delete button
        const deleteBtn = optionDiv.querySelector('.delete-biller-btn');
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            console.log('Delete button clicked for:', billerName);
            this.deleteBiller(guid);
        });
        
        container.appendChild(optionDiv);
        console.log('Option added to container. Container children count:', container.children.length);
    }

    // Delete biller from saved data
    async deleteBiller(guid) {
        const billerName = this.billerNames[guid] || 'Unknown Biller';
        
        if (!confirm(`Are you sure you want to delete "${billerName}" from your saved billers?\n\nThis will remove:\n- The biller from your dropdown\n- Any saved API key\n- The biller from recent history\n\nThis action cannot be undone.`)) {
            return;
        }
        
        try {
            await this.sendMessage({
                action: 'deleteBiller',
                data: { guid }
            });
            
            // Update local data
            this.recentGuids = this.recentGuids.filter(g => g !== guid);
            delete this.billerNames[guid];
            if (this.billerData) {
                delete this.billerData[guid];
            }
            
            // Clear current form if this biller was selected
            const currentGuid = document.getElementById('billerGuid').value;
            if (currentGuid === guid) {
                document.getElementById('billerGuid').value = '';
                document.getElementById('apiKey').value = '';
                this.updateStatusIndicator('No biller selected', 'neutral');
            }
            
            // Refresh dropdown
            this.populateEnhancedBillerSelector();
            
            this.showSuccess(`✅ Deleted "${billerName}" from saved billers`);
        } catch (error) {
            this.showError(`Failed to delete biller: ${error.message}`);
        }
    }

    // Populate recent GUIDs dropdown (legacy method, enhanced by populateEnhancedBillerSelector)
    populateRecentGuids() {
        // Call the enhanced version instead
        this.populateEnhancedBillerSelector();
    }

    // Clear biller GUID
    clearBillerGuid() {
        const input = document.getElementById('billerGuid');
        const apiKeyInput = document.getElementById('apiKey');
        
        if (input) {
            input.value = '';
            this.updateStatusIndicator('No biller selected', 'neutral');
        }
        
        if (apiKeyInput) {
            apiKeyInput.value = '';
            apiKeyInput.removeAttribute('data-has-saved-key');
            apiKeyInput.removeAttribute('data-biller-guid');
        }
        
        this.updateClearButtonVisibility();
    }

    // Reset configuration to defaults
    resetConfig() {
        document.getElementById('billerGuid').value = '';
        document.getElementById('apiKey').value = '';
        document.getElementById('fileReference').value = '';
        document.getElementById('invoicePrefix').value = '';
        document.getElementById('invoiceTypeId').value = '42';
        document.getElementById('invoiceFormatGuid').value = '5DBA6AE2-D8EE-419C-B9F2-380C939ACD0F';
        
        this.updateClearButtonVisibility();
        this.saveSettings();
    }

    // Reset fields
    resetFields() {
        this.customerFields = {};
        this.invoiceHeaderFields = {};
        this.updateFieldDisplays();
        
        // Reset form values
        document.getElementById('numInvoices').value = '10';
        document.getElementById('minAmount').value = '1000.00';
        document.getElementById('maxAmount').value = '1000.00';
        this.setDefaultDates();
    }

    // Add invoice header field
    addInvoiceHeaderField() {
        const fieldSelect = document.getElementById('headerFieldSelect');
        const fieldValueInput = document.getElementById('headerFieldValue');
        
        const fieldName = fieldSelect.value;
        let fieldValue = fieldValueInput.value.trim();
        
        if (!fieldName) {
            this.showNotification('Please select a field', 'warning');
            return;
        }
        
        if (!fieldValue) {
            this.showNotification('Please enter a value', 'warning');
            return;
        }
        
        // Validate and format field value based on field type
        const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
        if (fieldInfo) {
            if (FieldUtils.isDateField(fieldInfo.type)) {
                // Ensure date is in MM/DD/YYYY format
                fieldValue = this.formatDateForDisplay(fieldValue);
                if (!fieldValue || !fieldValue.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
                    this.showNotification('Please enter a valid date in MM/DD/YYYY format', 'error');
                    return;
                }
            } else if (fieldInfo.type.toLowerCase().includes('money')) {
                const numValue = parseFloat(fieldValue);
                if (isNaN(numValue) || numValue < 0) {
                    this.showNotification('Please enter a valid positive number for money field', 'error');
                    return;
                }
                fieldValue = numValue.toFixed(2);
            } else if (fieldInfo.type.toLowerCase().includes('int')) {
                const intValue = parseInt(fieldValue);
                if (isNaN(intValue) || intValue < 0) {
                    this.showNotification('Please enter a valid positive integer', 'error');
                    return;
                }
                fieldValue = intValue.toString();
            } else if (fieldInfo.type.toLowerCase().includes('bit')) {
                if (fieldValue !== '0' && fieldValue !== '1') {
                    this.showNotification('Please enter 0 (No) or 1 (Yes) for bit field', 'error');
                    return;
                }
            }
        }
        
        // Add the field
        this.invoiceHeaderFields[fieldName] = fieldValue;
                
        // Clear the form
        fieldSelect.value = '';
        fieldValueInput.value = '';
        fieldValueInput.type = 'text';
        fieldValueInput.placeholder = 'Enter value...';
        fieldValueInput.removeAttribute('step');
        fieldValueInput.removeAttribute('min');
        fieldValueInput.removeAttribute('max');
        
        // Hide date button
        const dateBtn = document.getElementById('headerDateBtn');
        if (dateBtn) {
            dateBtn.style.display = 'none';
        }
        
        // Clear highlighting
        this.highlightDetailsAddButtons();
        
        // Update display and save
        this.updateHeaderFieldsDisplay();
        this.saveSettings();
        
        // Mark that BIF needs regeneration since field structure changed
        this.bifNeedsRegeneration = true;
        this.checkIfBifNeedsUpdate();
        
        this.showSuccess(`Added ${fieldName} field with value: ${fieldValue}`);
    }

    // Handle header field change
    onHeaderFieldChange() {
        const select = document.getElementById('headerFieldSelect');
        const dateBtn = document.getElementById('headerDateBtn');
        const input = document.getElementById('headerFieldValue');
        
        const fieldName = select.value;
        if (fieldName && INVOICE_HEADER_FIELDS[fieldName]) {
            const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
            const isDateField = FieldUtils.isDateField(fieldInfo.type);
            
            if (dateBtn) {
                dateBtn.style.display = isDateField ? 'block' : 'none';
            }
            
            if (input) {
                input.placeholder = FieldUtils.getPlaceholderForField(fieldName, fieldInfo.type);
                
                // Reset all input properties first
                input.type = 'text';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
                
                // Set appropriate input type and attributes based on field type
                if (isDateField) {
                    input.type = 'text'; // Keep as text for MM/DD/YYYY format
                    input.placeholder = 'MM/DD/YYYY';
                } else if (fieldInfo.type.toLowerCase().includes('money')) {
                    input.type = 'number';
                    input.step = '0.01';
                    input.min = '0';
                    input.placeholder = 'Enter amount (e.g., 100.50)';
                } else if (fieldInfo.type.toLowerCase().includes('int')) {
                    input.type = 'number';
                    input.step = '1';
                    input.min = '0';
                    input.placeholder = 'Enter whole number';
                } else if (fieldInfo.type.toLowerCase().includes('bit')) {
                    input.type = 'text';
                    input.placeholder = 'Enter 1 for Yes, 0 for No';
                } else {
                    input.type = 'text';
                }
            }
        } else {
            // Reset to defaults when no field selected
            if (dateBtn) {
                dateBtn.style.display = 'none';
            }
            if (input) {
                input.type = 'text';
                input.placeholder = 'Enter value...';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
            }
        }
    }

    // Add customer field
    addCustomerField() {
        const fieldSelect = document.getElementById('customerFieldSelect');
        const fieldValueInput = document.getElementById('customerFieldValue');
        
        const fieldName = fieldSelect.value;
        let fieldValue = fieldValueInput.value.trim();
        
        if (!fieldName) {
            this.showNotification('Please select a field', 'warning');
            return;
        }
        
        if (!fieldValue) {
            this.showNotification('Please enter a value', 'warning');
            return;
        }
        
        // Validate field value based on field type
        const fieldInfo = CUSTOMER_FIELDS[fieldName];
        if (fieldInfo) {
            if (fieldInfo.type.toLowerCase().includes('money')) {
                const numValue = parseFloat(fieldValue);
                if (isNaN(numValue) || numValue < 0) {
                    this.showNotification('Please enter a valid positive number for money field', 'error');
                    return;
                }
                fieldValue = numValue.toFixed(2);
            } else if (fieldInfo.type.toLowerCase().includes('int')) {
                const intValue = parseInt(fieldValue);
                if (isNaN(intValue) || intValue < 0) {
                    this.showNotification('Please enter a valid positive integer', 'error');
                    return;
                }
                fieldValue = intValue.toString();
            } else if (fieldInfo.type.toLowerCase().includes('bit')) {
                if (fieldValue !== '0' && fieldValue !== '1') {
                    this.showNotification('Please enter 0 (No) or 1 (Yes) for bit field', 'error');
                    return;
                }
            }
        }
        
        // Add the field
        this.customerFields[fieldName] = fieldValue;
        
        // Clear the form
        fieldSelect.value = '';
        fieldValueInput.value = '';
        fieldValueInput.type = 'text';
        fieldValueInput.placeholder = 'Enter value...';
        fieldValueInput.removeAttribute('step');
        fieldValueInput.removeAttribute('min');
        fieldValueInput.removeAttribute('max');
        
        // Clear highlighting
        this.highlightDetailsAddButtons();
        
        // Update display and save
        this.updateCustomerFieldsDisplay();
        this.saveSettings();
        
        // Mark that BIF needs regeneration since field structure changed
        this.bifNeedsRegeneration = true;
        this.checkIfBifNeedsUpdate();
        
        this.showSuccess(`Added ${fieldName} field with value: ${fieldValue}`);
    }

    // Handle customer field change
    onCustomerFieldChange() {
        const select = document.getElementById('customerFieldSelect');
        const input = document.getElementById('customerFieldValue');
        
        const fieldName = select.value;
        if (fieldName && CUSTOMER_FIELDS[fieldName]) {
            const fieldInfo = CUSTOMER_FIELDS[fieldName];
            
            if (input) {
                // Reset all input properties first
                input.type = 'text';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
                
                // Set placeholder and input type based on field type
                input.placeholder = FieldUtils.getPlaceholderForField(fieldName, fieldInfo.type);
                
                if (fieldInfo.type.toLowerCase().includes('money')) {
                    input.type = 'number';
                    input.step = '0.01';
                    input.min = '0';
                    input.placeholder = 'Enter amount (e.g., 100.50)';
                } else if (fieldInfo.type.toLowerCase().includes('int')) {
                    input.type = 'number';
                    input.step = '1';
                    input.min = '0';
                    input.placeholder = 'Enter whole number';
                } else if (fieldInfo.type.toLowerCase().includes('bit')) {
                    input.type = 'text';
                    input.placeholder = 'Enter 1 for Yes, 0 for No';
                } else if (fieldName.toLowerCase().includes('email')) {
                    input.type = 'email';
                    input.placeholder = 'Enter email address';
                } else if (fieldName.toLowerCase().includes('phone')) {
                    input.type = 'tel';
                    input.placeholder = 'Enter phone number';
                } else {
                    input.type = 'text';
                }
            }
        } else {
            // Reset to defaults when no field selected
            if (input) {
                input.type = 'text';
                input.placeholder = 'Enter value...';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
            }
        }
    }

    // Update field displays
    updateFieldDisplays() {
        this.updateHeaderFieldsDisplay();
        this.updateCustomerFieldsDisplay();
        
        // Update inherited fields sections on preview tab if currently viewing an invoice
        if (this.currentTab === 'preview' && this.invoiceData.length > 0 && this.currentInvoiceIndex >= 0) {
            this.refreshInheritedFieldsSections();
        }
    }

    // Update header fields display
    updateHeaderFieldsDisplay() {
        const container = document.getElementById('headerFieldsDisplay');
        if (!container) return;
        
        if (Object.keys(this.invoiceHeaderFields).length === 0) {
            container.innerHTML = '<div class="no-fields">No invoice header fields added</div>';
            return;
        }
        
        container.innerHTML = '';
        Object.entries(this.invoiceHeaderFields).forEach(([fieldName, fieldValue]) => {
            const fieldRow = this.createFieldRow(fieldName, fieldValue, 'header');
            container.appendChild(fieldRow);
        });
        
        // Update inherited fields sections if we're on the preview tab
        if (this.currentTab === 'preview' && this.invoiceData.length > 0) {
            this.refreshInheritedFieldsSections();
        }
    }

    // Update customer fields display
    updateCustomerFieldsDisplay() {
        const container = document.getElementById('customerFieldsDisplay');
        if (!container) return;
        
        if (Object.keys(this.customerFields).length === 0) {
            container.innerHTML = '<div class="no-fields">No customer fields added</div>';
            return;
        }
        
        container.innerHTML = '';
        Object.entries(this.customerFields).forEach(([fieldName, fieldValue]) => {
            const fieldRow = this.createFieldRow(fieldName, fieldValue, 'customer');
            container.appendChild(fieldRow);
        });
        
        // Update inherited fields sections if we're on the preview tab
        if (this.currentTab === 'preview' && this.invoiceData.length > 0) {
            this.refreshInheritedFieldsSections();
        }
    }

    // Create field row element
    createFieldRow(fieldName, fieldValue, type) {
        const row = document.createElement('div');
        row.className = 'field-row';
        
        const fieldInfo = document.createElement('div');
        fieldInfo.className = 'field-info';
        
        const nameDiv = document.createElement('div');
        nameDiv.className = 'field-name';
        
        // Add filespec ID to field name display
        let displayName = fieldName;
        if (type === 'header') {
            const filespecId = this.getInvoiceHeaderFieldId(fieldName);
            displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
        } else if (type === 'customer') {
            const filespecId = this.getCustomerFieldId(fieldName);
            displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
        }
        nameDiv.textContent = displayName;
        
        const valueDiv = document.createElement('div');
        valueDiv.className = 'field-value';
        valueDiv.textContent = fieldValue;
        
        fieldInfo.appendChild(nameDiv);
        fieldInfo.appendChild(valueDiv);
        
        const removeBtn = document.createElement('button');
        removeBtn.className = 'material-button remove-field-btn';
        removeBtn.innerHTML = '<span class="material-icons">delete</span>';
        removeBtn.addEventListener('click', () => {
            if (type === 'header') {
                delete this.invoiceHeaderFields[fieldName];
                this.updateHeaderFieldsDisplay();
                
                // Clean up any individual invoice modifications that reference this field
                Object.keys(this.invoiceModifications).forEach(invoiceKey => {
                    const modifications = this.invoiceModifications[invoiceKey];
                    if (modifications.invoiceHeaderFields && modifications.invoiceHeaderFields[fieldName]) {
                        delete modifications.invoiceHeaderFields[fieldName];
                        if (Object.keys(modifications.invoiceHeaderFields).length === 0) {
                            delete modifications.invoiceHeaderFields;
                        }
                    }
                });
                
            } else {
                delete this.customerFields[fieldName];
                this.updateCustomerFieldsDisplay();
                
                // Clean up any individual invoice modifications that reference this field
                Object.keys(this.invoiceModifications).forEach(invoiceKey => {
                    const modifications = this.invoiceModifications[invoiceKey];
                    if (modifications.customerFields && modifications.customerFields[fieldName]) {
                        delete modifications.customerFields[fieldName];
                        if (Object.keys(modifications.customerFields).length === 0) {
                            delete modifications.customerFields;
                        }
                    }
                });
            }
            
            // Save settings and trigger BIF update check
            this.saveSettings();
            this.checkIfBifNeedsUpdate();
            
            // Mark that BIF needs regeneration since field structure changed
            this.bifNeedsRegeneration = true;
            
            // Show success message
            this.showSuccess(`✅ Removed ${fieldName} field`);
        });
        
        row.appendChild(fieldInfo);
        row.appendChild(removeBtn);
        
        return row;
    }

    // Show date picker
    showDatePicker(inputId) {
        const input = document.getElementById(inputId);
        if (input) {
            input.type = 'date';
            input.showPicker?.();
        }
    }

    // Upload BIF file
    async uploadBIF() {
        if (!this.generatedFile) {
            this.showError('No file to upload. Please generate a file first.');
            return;
        }
        
        const billerGuid = document.getElementById('billerGuid').value.trim();
        const apiKeyInput = document.getElementById('apiKey');
        let apiKey = apiKeyInput.value.trim();
        
        // Get biller name for validation
        const currentBillerName = this.billerNames[billerGuid] || 
                          (this.billerData && this.billerData[billerGuid] ? this.billerData[billerGuid].billerName : null) ||
                          'Unknown Biller';
        
        // Validate biller name first
        const validation = this.validateBillerNameForTesting(currentBillerName, billerGuid);
        if (!validation.isValid) {
            this.showError(validation.error);
            return;
        }
        
        // Check if this is a masked API key and we need to get the real one
        const hasSavedKey = apiKeyInput.getAttribute('data-has-saved-key') === 'true';
        const savedGuid = apiKeyInput.getAttribute('data-biller-guid');
        
        if (hasSavedKey && savedGuid === billerGuid && apiKey.includes('*')) {
            console.log('Detected masked API key for upload, retrieving actual key...');
            try {
                const response = await this.sendMessage({
                    action: 'getApiKey',
                    data: { billerGuid }
                });
                
                if (response.success && response.data.apiKey) {
                    apiKey = response.data.apiKey;
                    console.log('Retrieved actual API key for upload');
                } else {
                    console.error('Failed to retrieve actual API key for upload:', response.error);
                }
            } catch (error) {
                console.error('Error retrieving actual API key for upload:', error);
            }
        }
        
        if (!apiKey || apiKey.includes('*')) {
            this.showError('API key is required for upload');
            return;
        }
        
        if (!billerGuid) {
            this.showError('BillerGUID is required for upload');
            return;
        }
        
        // Get biller name from stored data
        const billerName = this.billerNames[billerGuid] || 
                          (this.billerData && this.billerData[billerGuid] ? this.billerData[billerGuid].billerName : null) ||
                          'Unknown Biller';
        
        // Show confirmation dialog with biller name
        const confirmMessage = `
            Are you sure you want to upload this file to InvoiceCloud?
            
            🏢 Biller: ${billerName}
            🆔 BillerGUID: ${billerGuid}
            📄 File: ${this.generatedFile.filename}
            📊 Invoices: ${this.generatedFile.totalCount.toLocaleString()}
            💰 Total Amount: $${this.generatedFile.totalAmount.toFixed(2)}
            📅 Generated: ${new Date(this.generatedFile.timestamp).toLocaleString()}
            
            This action cannot be undone.
        `;
        
        if (!confirm(confirmMessage)) {
            return;
        }
        
        try {
            this.showLoading('Generating and uploading to InvoiceCloud...');

            // Use on-demand generation to avoid passing large content through messages
            const response = await this.sendMessage({
                action: 'generateBIFForUpload',
                data: {
                    generationParams: this.generatedFile.generationParams,
                    apiKey: apiKey
                }
            });
            
            if (response.success) {
                this.showSuccess(`✅ File uploaded successfully to InvoiceCloud!\n\nBiller: ${billerName}\nFile: ${this.generatedFile.filename}\nInvoices: ${this.generatedFile.totalCount.toLocaleString()}\nTotal: $${this.generatedFile.totalAmount.toFixed(2)}`);
                
                // Update upload button to show success
                const uploadBtn = document.getElementById('uploadBtn');
                if (uploadBtn) {
                    uploadBtn.textContent = '✅ Uploaded Successfully';
                    uploadBtn.disabled = true;
                    uploadBtn.style.backgroundColor = '#4CAF50';
                }
            } else {
                this.showError(`Upload failed: ${response.error || 'Unknown error'}`);
            }
        } catch (error) {
            this.showError('Upload error: ' + error.message);
        } finally {
            this.hideLoading();
        }
    }

    // Open generated file
    openFile() {
        this.downloadFile();
    }

    // Open file location
    openLocation() {
        // For Chrome extension, this would open the downloads folder
        chrome.tabs.create({ url: 'chrome://downloads/' });
    }

    // Add recent GUID to storage
    async addRecentGuid(guid, billerName) {
        try {
            await this.sendMessage({
                action: 'addRecentGuid',
                data: { guid, billerName }
            });
            
            // Update local data
            this.recentGuids = this.recentGuids.filter(g => g !== guid);
            this.recentGuids.unshift(guid);
            this.recentGuids = this.recentGuids.slice(0, 10);
            this.billerNames[guid] = billerName;
            
            // Refresh the dropdown display
            this.populateEnhancedBillerSelector();
        } catch (error) {
            console.error('Failed to add recent GUID:', error);
        }
    }

    // Extract biller data from CRM page
    async extractFromCRM() {
        try {
            this.showLoading('Extracting biller data from CRM...');
            
            // Clear only CRM-specific cached data, not all biller data
            await this.sendMessage({
                action: 'clearAllCacheForExtraction'
            });
            
            const response = await this.sendMessage({
                action: 'extractFromCRM'
            });
            
            if (response.success) {
                const { billerName, billerGuid } = response.data;
                
                console.log('✅ Fresh extraction successful:', response.data);
                
                // Set the form values
                document.getElementById('billerGuid').value = billerGuid;
                
                // Update internal data properly
                if (!this.recentGuids.includes(billerGuid)) {
                    this.recentGuids.unshift(billerGuid);
                    this.recentGuids = this.recentGuids.slice(0, 10);
                }
                this.billerNames[billerGuid] = billerName;
                
                // Add to biller data as well
                if (!this.billerData) this.billerData = {};
                this.billerData[billerGuid] = {
                    billerName,
                    billerGuid,
                    addedAt: new Date().toISOString(),
                    hasApiKey: false
                };
                
                // Show success message
                this.showSuccess(`✅ Successfully extracted from CRM!\n\nBiller: ${billerName}\nGUID: ${billerGuid}\n\nThis test/demo biller has been added to your saved billers.`);
                
                // Update the form display
                this.updateClearButtonVisibility();
                
                // Save the updated data
                await this.saveSettings();
                
                // Refresh biller data and dropdown
                await this.loadBillerData();
                this.populateEnhancedBillerSelector();
                
                // Try to load API key for this biller
                await this.loadApiKeyForBiller(billerGuid);
                
            } else {
                this.showError(`Failed to extract from CRM: ${response.error}`);
            }
        } catch (error) {
            this.showError(`CRM extraction error: ${error.message}`);
        } finally {
            this.hideLoading();
        }
    }

    // Load API key for selected biller
    async loadApiKeyForBiller(billerGuid) {
        try {
            const response = await this.sendMessage({
                action: 'getBillerData'
            });
            
            if (response.success && response.data[billerGuid]) {
                const billerData = response.data[billerGuid];
                if (billerData.hasApiKey) {
                    // Show masked API key
                    const apiKeyInput = document.getElementById('apiKey');
                    apiKeyInput.value = billerData.apiKeyMasked;
                    apiKeyInput.setAttribute('data-has-saved-key', 'true');
                    apiKeyInput.setAttribute('data-biller-guid', billerGuid);
                    
                    // Add focus event to clear masked key for editing
                    this.setupApiKeyMasking(apiKeyInput, billerGuid);
                    
                    // Update validation status - if it has a saved API key, consider it validated
                    this.updateStatusIndicator(`${billerData.billerName} (Validated)`, 'success');
                    
                    this.showNotification(`Using saved API key for ${billerData.billerName}`, 'info');
                } else {
                    // Clear API key if no saved key
                    const apiKeyInput = document.getElementById('apiKey');
                    apiKeyInput.value = '';
                    apiKeyInput.removeAttribute('data-has-saved-key');
                    apiKeyInput.removeAttribute('data-biller-guid');
                    
                    // Update status to show biller is selected but not validated
                    this.updateStatusIndicator(`${billerData.billerName} (Not validated)`, 'warning');
                }
            } else {
                // Biller not found in saved data, check if we have biller name from billerNames
                const billerName = this.billerNames[billerGuid] || 'Unknown Biller';
                this.updateStatusIndicator(`${billerName} (Not validated)`, 'warning');
                
                // Clear any existing API key attributes
                const apiKeyInput = document.getElementById('apiKey');
                apiKeyInput.removeAttribute('data-has-saved-key');
                apiKeyInput.removeAttribute('data-biller-guid');
            }
        } catch (error) {
            console.error('Failed to load API key for biller:', error);
            // Still update status even if there's an error
            const billerName = this.billerNames[billerGuid] || 'Unknown Biller';
            this.updateStatusIndicator(`${billerName} (Error loading)`, 'error');
        }
    }

    // Setup API key masking behavior
    setupApiKeyMasking(apiKeyInput, billerGuid) {
        // Remove existing listeners
        apiKeyInput.removeEventListener('focus', this.handleApiKeyFocus);
        apiKeyInput.removeEventListener('blur', this.handleApiKeyBlur);
        apiKeyInput.removeEventListener('input', this.handleApiKeyInput);
        
        this.handleApiKeyFocus = async () => {
            const hasSavedKey = apiKeyInput.getAttribute('data-has-saved-key') === 'true';
            const savedGuid = apiKeyInput.getAttribute('data-biller-guid');
            
            if (hasSavedKey && savedGuid === billerGuid) {
                // Get the actual API key for editing
                try {
                    const response = await this.sendMessage({
                        action: 'getApiKey',
                        data: { billerGuid }
                    });
                    
                    if (response.success && response.data.apiKey) {
                        apiKeyInput.value = response.data.apiKey;
                    }
                } catch (error) {
                    console.error('Failed to load actual API key:', error);
                    // Clear the masked value so user can enter new key
                    apiKeyInput.value = '';
                }
            }
        };
        
        this.handleApiKeyBlur = () => {
            const hasSavedKey = apiKeyInput.getAttribute('data-has-saved-key') === 'true';
            const currentGuid = document.getElementById('billerGuid').value.trim();
            
            if (hasSavedKey && apiKeyInput.getAttribute('data-biller-guid') === currentGuid) {
                // Re-mask the API key if it's the saved one
                this.loadApiKeyForBiller(currentGuid);
            }
        };
        
        this.handleApiKeyInput = () => {
            // If user starts typing, clear the saved key attributes
            const hasSavedKey = apiKeyInput.getAttribute('data-has-saved-key') === 'true';
            if (hasSavedKey && apiKeyInput.value) {
                // User is typing a new key, clear saved key attributes
                apiKeyInput.removeAttribute('data-has-saved-key');
                apiKeyInput.removeAttribute('data-biller-guid');
            }
        };
        
        apiKeyInput.addEventListener('focus', this.handleApiKeyFocus);
        apiKeyInput.addEventListener('blur', this.handleApiKeyBlur);
        apiKeyInput.addEventListener('input', this.handleApiKeyInput);
    }

    // Load and populate biller data for dropdown
    async loadBillerData() {
        try {
            const response = await this.sendMessage({
                action: 'getBillerData'
            });
            
            if (response.success) {
                this.billerData = response.data;
                this.populateEnhancedBillerSelector();
            }
        } catch (error) {
            console.error('Failed to load biller data:', error);
        }
    }

    // Check if BIF needs regeneration
    checkBifGenerationStatus() {
        const generateBtn = document.getElementById('generateBtn');
        const generateDescription = document.getElementById('generateDescription');
        
        if (!generateBtn || !generateDescription) return;
        
        // Check if settings have changed since last generation
        const currentSettings = this.collectFormData();
        const settingsChanged = this.hasSettingsChanged(currentSettings);
        
        if (!this.generatedFile) {
            // No file generated yet
            generateDescription.textContent = 'Click the button below to generate and automatically download your BIF file.';
            generateBtn.innerHTML = '<span class="material-icons">bolt</span>Generate & Download File';
            generateBtn.disabled = false;
            generateBtn.style.backgroundColor = '';
            generateBtn.onclick = () => this.generateBIF();
        } else if (settingsChanged) {
            // Settings changed, need regeneration
            generateDescription.innerHTML = `
                <div style="color: #ff9800; margin-bottom: 12px;">
                    ⚠️ Settings have changed since the last file was generated.
                </div>
                <div style="margin-bottom: 12px;">
                    Last generated: ${new Date(this.generatedFile.timestamp).toLocaleString()}<br>
                    File: ${this.generatedFile.filename} (${this.generatedFile.totalCount.toLocaleString()} invoices)
                </div>
                <div style="color: #666;">
                    Click below to regenerate with new settings and automatically download.
                </div>
            `;
            generateBtn.innerHTML = '<span class="material-icons">refresh</span>Regenerate & Download File';
            generateBtn.disabled = false;
            generateBtn.style.backgroundColor = '#ff9800';
            generateBtn.onclick = () => this.generateBIF();
            this.bifNeedsRegeneration = true;
        } else {
            // File is current
            generateDescription.innerHTML = `
                <div style="color: #4caf50; margin-bottom: 12px;">
                    ✅ File is up to date with current settings.
                </div>
                <div>
                    Generated: ${new Date(this.generatedFile.timestamp).toLocaleString()}<br>
                    File: ${this.generatedFile.filename} (${this.generatedFile.totalCount.toLocaleString()} invoices)
                </div>
            `;
            generateBtn.innerHTML = '<span class="material-icons">download</span>Download File';
            generateBtn.disabled = false;
            generateBtn.style.backgroundColor = '#4caf50';
            generateBtn.onclick = () => this.downloadFile();
            this.bifNeedsRegeneration = false;
        }
    }

    // Check if settings have changed since last generation
    hasSettingsChanged(currentSettings) {
        if (!this.lastGeneratedSettings) return true;
        
        // Compare key settings that affect BIF generation (excluding individual modifications)
        const compareKeys = [
            'billerGuid', 'fileReference', 'invoicePrefix', 'invoiceTypeId', 
            'invoiceFormatGuid', 'numInvoices', 'minAmount', 'maxAmount', 
            'invoiceDate', 'dueDate'
        ];
        
        for (const key of compareKeys) {
            if (currentSettings[key] !== this.lastGeneratedSettings[key]) {
                console.log(`Setting changed: ${key} from "${this.lastGeneratedSettings[key]}" to "${currentSettings[key]}"`);
                return true;
            }
        }
        
        // Compare custom fields that affect ALL invoices (individual modifications are preserved separately)
        if (JSON.stringify(currentSettings.customerFields) !== JSON.stringify(this.lastGeneratedSettings.customerFields)) {
            console.log('Customer fields changed');
            return true;
        }
        
        if (JSON.stringify(currentSettings.invoiceHeaderFields) !== JSON.stringify(this.lastGeneratedSettings.invoiceHeaderFields)) {
            console.log('Invoice header fields changed');
            return true;
        }
        
        return false;
    }

    // Upload single invoice
    async uploadSingleInvoice() {
        if (!this.invoiceData || this.currentInvoiceIndex < 0 || this.currentInvoiceIndex >= this.invoiceData.length) {
            this.showError('No invoice selected for upload');
            return;
        }
        
        const baseInvoice = this.invoiceData[this.currentInvoiceIndex];
        const invoiceKey = `${this.currentInvoiceIndex}`;
        const modifications = this.invoiceModifications[invoiceKey] || {};
        
        // Use modified values if they exist, otherwise use original
        const invoice = {
            ...baseInvoice,
            ...modifications
        };
        
        const billerGuid = document.getElementById('billerGuid').value.trim();
        const apiKeyInput = document.getElementById('apiKey');
        let apiKey = apiKeyInput.value.trim();
        
        // Get biller name for validation
        const currentBillerName = this.billerNames[billerGuid] || 
                          (this.billerData && this.billerData[billerGuid] ? this.billerData[billerGuid].billerName : null) ||
                          'Unknown Biller';
        
        // Validate biller name first
        const validation = this.validateBillerNameForTesting(currentBillerName, billerGuid);
        if (!validation.isValid) {
            this.showError(validation.error);
            return;
        }
        
        // Check if this is a masked API key and we need to get the real one
        const hasSavedKey = apiKeyInput.getAttribute('data-has-saved-key') === 'true';
        const savedGuid = apiKeyInput.getAttribute('data-biller-guid');
        
        if (hasSavedKey && savedGuid === billerGuid && apiKey.includes('*')) {
            console.log('Detected masked API key for single invoice upload, retrieving actual key...');
            try {
                const response = await this.sendMessage({
                    action: 'getApiKey',
                    data: { billerGuid }
                });
                
                if (response.success && response.data.apiKey) {
                    apiKey = response.data.apiKey;
                    console.log('Retrieved actual API key for single invoice upload');
                } else {
                    console.error('Failed to retrieve actual API key for single invoice upload:', response.error);
                }
            } catch (error) {
                console.error('Error retrieving actual API key for single invoice upload:', error);
            }
        }
        
        if (!apiKey || apiKey.includes('*')) {
            this.showError('API key is required for upload');
            return;
        }
        
        if (!billerGuid) {
            this.showError('BillerGUID is required for upload');
            return;
        }
        
        // Get biller name for confirmation
        const billerName = this.billerNames[billerGuid] || 
                          (this.billerData && this.billerData[billerGuid] ? this.billerData[billerGuid].billerName : null) ||
                          'Unknown Biller';
        
        // Show confirmation dialog
        const confirmMessage = `
            Are you sure you want to upload this individual invoice to InvoiceCloud?
            
            🏢 Biller: ${billerName}
            🆔 BillerGUID: ${billerGuid}
            📄 Invoice: ${invoice.invoiceNumber}
            👤 Customer: ${invoice.customerName}
            💰 Amount: $${invoice.amount.toFixed(2)}
            📅 Due Date: ${invoice.dueDate}
            
            This action cannot be undone.
        `;
        
        if (!confirm(confirmMessage)) {
            return;
        }
        
        try {
            this.showLoading('Uploading invoice to InvoiceCloud...');
            
            // Format the invoice data for the API (using modified invoice)
            const invoiceApiData = this.formatInvoiceForUpload(invoice, modifications);
            
            const response = await this.sendMessage({
                action: 'uploadSingleInvoice',
                data: {
                    apiKey: apiKey,
                    customerRecord: invoiceApiData.customerRecord,
                    invoiceHeaderRecord: invoiceApiData.invoiceHeaderRecord,
                    invoiceDetailRecords: invoiceApiData.invoiceDetailRecords
                }
            });
            
            if (response.success) {
                this.showSuccess(`✅ Invoice uploaded successfully to InvoiceCloud!

Invoice: ${invoice.invoiceNumber}
Customer: ${invoice.customerName}
Amount: $${invoice.amount.toFixed(2)}
Response: ${response.data.message || 'Upload successful'}
GUID: ${response.data.Guid || 'Not provided'}`);
                
                // Update the upload button to show success for this invoice
                const uploadBtn = document.getElementById('uploadSingleInvoiceBtn');
                if (uploadBtn) {
                    uploadBtn.innerHTML = '<span class="material-icons">check_circle</span>Uploaded Successfully';
                    uploadBtn.disabled = true;
                    uploadBtn.style.backgroundColor = '#4CAF50';
                    
                    // Re-enable the button after 3 seconds
                    setTimeout(() => {
                        uploadBtn.innerHTML = '<span class="material-icons">cloud_upload</span>Upload This Invoice';
                        uploadBtn.disabled = false;
                        uploadBtn.style.backgroundColor = '';
                    }, 3000);
                }
            } else {
                this.showError(`Upload failed: ${response.error || 'Unknown error'}`);
            }
        } catch (error) {
            this.showError('Upload error: ' + error.message);
        } finally {
            this.hideLoading();
        }
    }

    // Format invoice data for single invoice upload API
    formatInvoiceForUpload(invoice, modifications = {}) {
        // Get current form settings to match BIF generation exactly
        const billerGuid = document.getElementById('billerGuid').value.trim();
        const invoiceTypeId = document.getElementById('invoiceTypeId').value || '42';
        const invoiceFormatGuid = document.getElementById('invoiceFormatGuid').value.trim() || '5DBA6AE2-D8EE-419C-B9F2-380C939ACD0F';
        
        // Apply modifications to create the final invoice data
        const finalInvoice = {
            ...invoice,
            ...modifications
        };
        
        // Format InvoiceHeaderRecord exactly like BIF generation
        const ihParts = [
            '7~IH',
            '8~N',
            `9~${invoiceFormatGuid}`,
            `10~${finalInvoice.invoiceNumber}`,
            `11~${this.formatDateForBIF(finalInvoice.invoiceDate)}`,
            `12~${this.formatDateForBIF(finalInvoice.dueDate)}`,
            `13~${finalInvoice.amount.toFixed(2)}`,
            `252~${invoiceTypeId}`
        ];
        
        // Add invoice header fields - use modified values if they exist
        const finalHeaderFields = {
            ...this.invoiceHeaderFields,
            ...(modifications.invoiceHeaderFields || {})
        };
        
        if (finalHeaderFields && Object.keys(finalHeaderFields).length > 0) {
            Object.entries(finalHeaderFields).forEach(([fieldName, fieldValue]) => {
                const fieldId = this.getInvoiceHeaderFieldId(fieldName);
                if (fieldId) {
                    ihParts.push(`${fieldId}~${fieldValue}`);
                }
            });
        }
        
        // Add additional header fields that were added individually
        const additionalHeaderFields = modifications.additionalHeaderFields || {};
        Object.entries(additionalHeaderFields).forEach(([fieldName, fieldValue]) => {
            const fieldId = this.getInvoiceHeaderFieldId(fieldName);
            if (fieldId) {
                ihParts.push(`${fieldId}~${fieldValue}`);
            }
        });
        
        const invoiceHeaderRecord = ihParts.join('|');
        
        // Format CustomerRecord exactly like BIF generation
        const crParts = [
            '58~CR',
            `59~${finalInvoice.accountNumber}`,
            `60~${finalInvoice.customerName}`
        ];
        
        // Add generated customer data if available, but allow modifications to override
        const generatedData = invoice.generatedCustomerData || {};
        const customerRecordFields = modifications.customerRecordFields || {};
        
        // Build customer record with generated data first, then apply modifications
        const customerFieldMappings = [
            { fieldId: 61, generatedKey: 'address1', fieldName: 'Address1' },
            { fieldId: 62, generatedKey: 'address2', fieldName: 'Address2' },
            { fieldId: 63, generatedKey: 'city', fieldName: 'City' },
            { fieldId: 64, generatedKey: 'state', fieldName: 'State' },
            { fieldId: 65, generatedKey: 'zipcode', fieldName: 'Zip' },
            { fieldId: 66, generatedKey: 'phone', fieldName: 'Phone' },
            { fieldId: 67, generatedKey: 'email', fieldName: 'EmailAddress' }
        ];
        
        customerFieldMappings.forEach(({ fieldId, generatedKey, fieldName }) => {
            let value = '';
            
            // Priority: 1. User modifications, 2. Generated data, 3. Empty
            if (customerRecordFields[fieldName]) {
                value = customerRecordFields[fieldName];
            } else if (generatedData[generatedKey]) {
                value = generatedData[generatedKey];
            }
            
            if (value) {
                crParts.push(`${fieldId}~${value}`);
            }
        });
        
        // Add modified customer fields from form configuration
        const finalCustomerFields = {
            ...this.customerFields,
            ...(modifications.customerFields || {})
        };
        
        Object.entries(finalCustomerFields).forEach(([fieldName, fieldValue]) => {
            const fieldId = this.getCustomerFieldId(fieldName);
            if (fieldId) {
                // Remove any existing entry for this field and add the new one
                const existingIndex = crParts.findIndex(part => part.startsWith(`${fieldId}~`));
                if (existingIndex >= 0) {
                    crParts[existingIndex] = `${fieldId}~${fieldValue}`;
                } else {
                    crParts.push(`${fieldId}~${fieldValue}`);
                }
            }
        });
        
        // Add any additional customer record fields that don't have generated equivalents
        const additionalCustomerFields = [
            { fieldName: 'CustomerVATNumber', fieldId: 68 },
            { fieldName: 'RegistrationValue', fieldId: 69 },
            { fieldName: 'BlockPaymentsCC', fieldId: 356 },
            { fieldName: 'BlockPaymentsEFT', fieldId: 357 },
            { fieldName: 'CustomerName2', fieldId: 371 },
            { fieldName: 'Pin', fieldId: 372 },
            { fieldName: 'DisplayAccountNumber', fieldId: 373 },
            { fieldName: 'EmailAddressCC', fieldId: 408 },
            { fieldName: 'Active', fieldId: 409 }
        ];
        
        additionalCustomerFields.forEach(({ fieldName, fieldId }) => {
            if (customerRecordFields[fieldName]) {
                const existingIndex = crParts.findIndex(part => part.startsWith(`${fieldId}~`));
                if (existingIndex >= 0) {
                    crParts[existingIndex] = `${fieldId}~${customerRecordFields[fieldName]}`;
                } else {
                    crParts.push(`${fieldId}~${customerRecordFields[fieldName]}`);
                }
            }
        });
        
        const customerRecord = crParts.join('|');
        
        // Format InvoiceDetailRecords according to API specification
        const invoiceDetailRecords = '70~ID|71~|72~Invoice Detail';
                
        return {
            customerRecord,
            invoiceHeaderRecord,
            invoiceDetailRecords
        };
    }

    // Get invoice header field ID (copied from background.js logic)
    getInvoiceHeaderFieldId(fieldName) {
        const fieldMap = {
            'TotalTaxAmount': 14,
            'TotalDiscountAmount': 15,
            'AllowPartialPayments': 20,
            'MinimumAmountDue': 21,
            'FirstNotifyRequestedDate': 23,
            'SecondNotifyRequestedDate': 24,
            'ThirdNotifyRequestedDate': 25,
            'SalesRep': 27,
            'ShipDate': 28,
            'TrackingNumber': 29,
            'ShippingCompanyID': 30,
            'CustomerShipName': 31,
            'CustomerShipAddress1': 32,
            'CustomerShipAddress2': 33,
            'CustomerShipCity': 34,
            'CustomerShipState': 35,
            'CustomerShipZip': 36,
            'CustomerShipPhone': 37,
            'Custom1': 38,
            'Custom2': 39,
            'Custom3': 40,
            'Custom4': 41,
            'Custom5': 42,
            'Custom6': 43,
            'Custom7': 44,
            'Custom8': 45,
            'Custom9': 46,
            'Custom10': 47,
            'BalanceDue': 93,
            'Custom99': 182,
            'LocationReference': 183,
            'LateFeeAmount': 186,
            'LateFeeDate': 187,
            'LateFeeDetailRecord': 188,
            'LateFeeDesc': 189,
            'EmailLateFeeNotice': 190,
            'ApplyLateFeeIfNoPaymentsOnly': 191,
            'CreditCardServiceFee': 192,
            'AchServiceFee': 193,
            'BalanceForward': 194,
            'AutoPayCollectionDate': 248,
            'PromptPayDiscountAmount': 249,
            'PromptPayExpirationDate': 250,
            'PromptPayDesc': 251,
            'PaymentExpirationDate': 317,
            'PaymentExpirationMessage': 318,
            'PDFToken': 339,
            'PDFFileName': 340,
            'InvoiceGroupGUID': 342,
            'BillerInstallmentNumber': 345,
            'BillerBillYear': 346,
            'BillerInvoiceNumber': 347,
            'Active': 375,
            'PastDue': 407,
            'PaymentArrangementAmount': 412
        };
        return fieldMap[fieldName];
    }

    // Get customer field ID (copied from background.js logic)
    getCustomerFieldId(fieldName) {
        const fieldMap = {
            'Address1': 61,
            'Address2': 62,
            'City': 63,
            'State': 64,
            'Zip': 65,
            'Phone': 66,
            'EmailAddress': 67,
            'CustomerVATNumber': 68,
            'RegistrationValue': 69,
            'BlockPaymentsCC': 356,
            'BlockPaymentsEFT': 357,
            'CustomerName2': 371,
            'Pin': 372,
            'DisplayAccountNumber': 373,
            'EmailAddressCC': 408,
            'Active': 409
        };
        return fieldMap[fieldName];
    }

    // Populate custom fields for editing
    populateCustomFieldsEdit(invoice, modifications) {
        // First, setup the individual header fields section
        this.setupIndividualHeaderFieldsSection();
        this.displayIndividualHeaderFields();
        
        const container = document.getElementById('customFieldsEdit');
        if (!container) return;
                
        container.innerHTML = '';
        
        // Create prominent inherited customer fields section OUTSIDE the expandable section
        if (this.customerFields && Object.keys(this.customerFields).length > 0) {
            // Clean up any existing inherited customer sections first
            const existingInheritedCustomerSections = document.querySelectorAll('.inherited-customer-fields-section');
            existingInheritedCustomerSections.forEach(section => section.remove());
            
            // Find the customer record toggle button to insert the inherited section before it
            const customerRecordToggle = document.getElementById('customerRecordToggle');
            
            if (customerRecordToggle) {
                const inheritedCustomerSection = document.createElement('div');
                inheritedCustomerSection.className = 'inherited-customer-fields-section';
                inheritedCustomerSection.style.marginBottom = '24px';
                inheritedCustomerSection.style.padding = '16px';
                inheritedCustomerSection.style.backgroundColor = '#f8f9fa';
                inheritedCustomerSection.style.border = '1px solid #e9ecef';
                inheritedCustomerSection.style.borderRadius = '8px';
                inheritedCustomerSection.innerHTML = `
                    <h4 style="margin-top: 0; color: #495057;">
                        <span class="material-icons" style="vertical-align: middle; margin-right: 8px; font-size: 20px;">person</span>
                        Customer Fields (inherited from Details tab):
                    </h4>
                    <p style="margin: 8px 0 16px; color: #6c757d; font-size: 14px;">
                        These fields apply to all invoices and were configured in the Details tab. You can modify them for this specific invoice only.
                    </p>
                `;
                
                const customerFieldsContainer = document.createElement('div');
                customerFieldsContainer.className = 'inherited-customer-fields-container';
                
                Object.entries(this.customerFields).forEach(([fieldName, defaultValue]) => {
                    const currentValue = (modifications.customerFields && modifications.customerFields[fieldName]) || defaultValue;
                    const isModified = modifications.customerFields && modifications.customerFields[fieldName];
                    
                    const fieldInfo = CUSTOMER_FIELDS[fieldName];
                    const filespecId = this.getCustomerFieldId(fieldName);
                    const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
                    
                    const fieldGroup = document.createElement('div');
                    fieldGroup.className = 'form-group';
                    fieldGroup.innerHTML = `
                        <label for="edit_inherited_customer_${fieldName}" style="font-weight: 500;">
                            ${displayName}
                            ${isModified ? '<span style="color: #ff9800; margin-left: 8px;">✏️ Modified for this invoice</span>' : '<span style="color: #28a745; margin-left: 8px;">📋 From Details tab</span>'}
                        </label>
                        <input type="text" id="edit_inherited_customer_${fieldName}" class="material-input" value="${currentValue}" data-field-type="inheritedCustomer" data-field-name="${fieldName}">
                    `;
                    customerFieldsContainer.appendChild(fieldGroup);
                });
                
                inheritedCustomerSection.appendChild(customerFieldsContainer);
                
                // Insert the inherited customer section BEFORE the customer record toggle button
                customerRecordToggle.parentNode.insertBefore(inheritedCustomerSection, customerRecordToggle);
            }
        }
        
        // Add comprehensive customer record editing section (this goes inside the expandable section)
        const customerRecordSection = document.createElement('div');
        customerRecordSection.className = 'edit-section';
        customerRecordSection.style.marginBottom = '32px';
        customerRecordSection.innerHTML = `
            <h4>Customer Record Fields:</h4>
            <div class="customer-record-edit">
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_address1">61 Address1:</label>
                        <input type="text" id="edit_cr_address1" class="material-input" placeholder="Street address" maxlength="50" data-field-type="customerRecord" data-field-name="Address1">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_address2">62 Address2:</label>
                        <input type="text" id="edit_cr_address2" class="material-input" placeholder="Apt, suite, etc." maxlength="50" data-field-type="customerRecord" data-field-name="Address2">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_city">63 City:</label>
                        <input type="text" id="edit_cr_city" class="material-input" placeholder="City" maxlength="50" data-field-type="customerRecord" data-field-name="City">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_state">64 State:</label>
                        <input type="text" id="edit_cr_state" class="material-input" placeholder="ST" maxlength="2" data-field-type="customerRecord" data-field-name="State">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_zip">65 Zip:</label>
                        <input type="text" id="edit_cr_zip" class="material-input" placeholder="ZIP code" maxlength="50" data-field-type="customerRecord" data-field-name="Zip">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_phone">66 Phone:</label>
                        <input type="tel" id="edit_cr_phone" class="material-input" placeholder="Phone number" maxlength="15" data-field-type="customerRecord" data-field-name="Phone">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_emailaddress">67 EmailAddress:</label>
                        <input type="email" id="edit_cr_emailaddress" class="material-input" placeholder="Email address" maxlength="100" data-field-type="customerRecord" data-field-name="EmailAddress">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_customervatnumber">68 CustomerVATNumber:</label>
                        <input type="text" id="edit_cr_customervatnumber" class="material-input" placeholder="VAT number" maxlength="9" data-field-type="customerRecord" data-field-name="CustomerVATNumber">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_registrationvalue">69 RegistrationValue:</label>
                        <input type="text" id="edit_cr_registrationvalue" class="material-input" placeholder="Last 4 digits SSN, etc." maxlength="50" data-field-type="customerRecord" data-field-name="RegistrationValue">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_blockpaymentscc">356 BlockPaymentsCC:</label>
                        <select id="edit_cr_blockpaymentscc" class="material-select" data-field-type="customerRecord" data-field-name="BlockPaymentsCC">
                            <option value="">Not set</option>
                            <option value="0">0 - Allow Credit Cards</option>
                            <option value="1">1 - Block Credit Cards</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_blockpaymentseft">357 BlockPaymentsEFT:</label>
                        <select id="edit_cr_blockpaymentseft" class="material-select" data-field-type="customerRecord" data-field-name="BlockPaymentsEFT">
                            <option value="">Not set</option>
                            <option value="0">0 - Allow EFT</option>
                            <option value="1">1 - Block EFT</option>
                        </select>
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_customername2">371 CustomerName2:</label>
                        <input type="text" id="edit_cr_customername2" class="material-input" placeholder="Second customer name" maxlength="50" data-field-type="customerRecord" data-field-name="CustomerName2">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_pin">372 Pin:</label>
                        <input type="text" id="edit_cr_pin" class="material-input" placeholder="Personal PIN" maxlength="15" data-field-type="customerRecord" data-field-name="Pin">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_displayaccountnumber">373 DisplayAccountNumber:</label>
                        <input type="text" id="edit_cr_displayaccountnumber" class="material-input" placeholder="Display account number" maxlength="50" data-field-type="customerRecord" data-field-name="DisplayAccountNumber">
                    </div>
                    <div class="form-group">
                        <label for="edit_cr_emailaddresscc">408 EmailAddressCC:</label>
                        <input type="email" id="edit_cr_emailaddresscc" class="material-input" placeholder="CC email address" maxlength="100" data-field-type="customerRecord" data-field-name="EmailAddressCC">
                    </div>
                </div>
                
                <div class="form-row">
                    <div class="form-group">
                        <label for="edit_cr_active">409 Active:</label>
                        <select id="edit_cr_active" class="material-select" data-field-type="customerRecord" data-field-name="Active">
                            <option value="">Not set</option>
                            <option value="1">1 - Active</option>
                            <option value="0">0 - Inactive</option>
                        </select>
                    </div>
                </div>
            </div>
        `;
        container.appendChild(customerRecordSection);
        
        // Populate existing customer record values
        this.populateCustomerRecordValues(modifications);
                
        if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {            
            // Clean up any existing inherited header sections first
            const existingInheritedSections = document.querySelectorAll('.inherited-header-fields-section');
            existingInheritedSections.forEach(section => section.remove());
            
            // Find the customer record expandable section to insert after it
            const customerRecordExpandable = document.getElementById('customerRecordExpandable');
            const invoiceHeaderToggle = document.getElementById('invoiceHeaderToggle');
            
            if (customerRecordExpandable && invoiceHeaderToggle) {
                // Create the inherited header section as a separate element
                const inheritedHeaderSection = document.createElement('div');
                inheritedHeaderSection.className = 'inherited-header-fields-section';
                inheritedHeaderSection.style.marginTop = '24px';
                inheritedHeaderSection.style.marginBottom = '16px';
                inheritedHeaderSection.style.padding = '16px';
                inheritedHeaderSection.style.backgroundColor = '#f8f9fa';
                inheritedHeaderSection.style.border = '1px solid #e9ecef';
                inheritedHeaderSection.style.borderRadius = '8px';
                inheritedHeaderSection.innerHTML = `
                    <h4 style="margin-top: 0; color: #495057;">
                        <span class="material-icons" style="vertical-align: middle; margin-right: 8px; font-size: 20px;">settings</span>
                        Invoice Header Fields (inherited from Details tab):
                    </h4>
                    <p style="margin: 8px 0 16px; color: #6c757d; font-size: 14px;">
                        These fields apply to all invoices and were configured in the Details tab. You can modify them for this specific invoice only.
                    </p>
                `;
                
                const fieldsContainer = document.createElement('div');
                fieldsContainer.className = 'inherited-fields-container';
                console.log('📦 Created fieldsContainer for inherited section');
                
                Object.entries(this.invoiceHeaderFields).forEach(([fieldName, defaultValue]) => {
                    console.log('🔨 Processing inherited field:', fieldName, '=', defaultValue);
                    
                    const currentValue = (modifications.invoiceHeaderFields && modifications.invoiceHeaderFields[fieldName]) || defaultValue;
                    const isModified = modifications.invoiceHeaderFields && modifications.invoiceHeaderFields[fieldName];
                    
                    const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
                    const filespecId = this.getInvoiceHeaderFieldId(fieldName);
                    const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
                    
                    // Determine input type and format value based on field type
                    let inputType = 'text';
                    let inputValue = currentValue;
                    let additionalAttrs = '';
                    
                    if (fieldInfo) {
                        if (FieldUtils.isDateField(fieldInfo.type)) {
                            inputType = 'date';
                            inputValue = this.formatDateForInput(currentValue);
                        } else if (fieldInfo.type.toLowerCase().includes('money')) {
                            inputType = 'number';
                            additionalAttrs = 'step="0.01" min="0"';
                        } else if (fieldInfo.type.toLowerCase().includes('int')) {
                            inputType = 'number';
                            additionalAttrs = 'step="1" min="0"';
                        }
                    }
                    
                    const fieldGroup = document.createElement('div');
                    fieldGroup.className = 'form-group';
                    fieldGroup.innerHTML = `
                        <label for="edit_inherited_${fieldName}" style="font-weight: 500;">
                            ${displayName}
                            ${isModified ? '<span style="color: #ff9800; margin-left: 8px;">✏️ Modified for this invoice</span>' : '<span style="color: #28a745; margin-left: 8px;">📋 From Details tab</span>'}
                        </label>
                        <input type="${inputType}" id="edit_inherited_${fieldName}" class="material-input" value="${inputValue}" ${additionalAttrs} data-field-type="header" data-field-name="${fieldName}">
                    `;
                    fieldsContainer.appendChild(fieldGroup);
                    console.log('✅ Added inherited field to container:', fieldName);
                });
                
                inheritedHeaderSection.appendChild(fieldsContainer);
                
                // Insert the inherited header section between customer record and invoice header toggle
                customerRecordExpandable.parentNode.insertBefore(inheritedHeaderSection, invoiceHeaderToggle);                
            } else {
                console.log('❌ Could not find customer record expandable or invoice header toggle elements');
            }
        } else {
            console.log('❌ NOT displaying inherited header fields - condition failed');
        }
        
        // Add section for adding additional invoice header fields with proper spacing
        const addHeaderSection = document.createElement('div');
        addHeaderSection.className = 'edit-section add-header-section';
        addHeaderSection.style.marginTop = '32px';
        addHeaderSection.style.padding = '16px';
        addHeaderSection.style.backgroundColor = '#fff';
        addHeaderSection.style.border = '1px solid #dee2e6';
        addHeaderSection.style.borderRadius = '8px';
        addHeaderSection.innerHTML = `
            <h4 style="margin-top: 0; color: #495057;">
                <span class="material-icons" style="vertical-align: middle; margin-right: 8px; font-size: 20px;">add_circle</span>
                Add Additional Header Fields (for this invoice only):
            </h4>
            <p style="margin: 8px 0 16px; color: #6c757d; font-size: 14px;">
                Add extra invoice header fields that apply only to this specific invoice.
            </p>
            <div class="add-field-section">
                <div class="form-row">
                    <div class="form-group">                    
                        <label for="editHeaderFieldSelect">Field:</label>
                        <select id="editHeaderFieldSelect" class="material-select">
                            <option value="">Select field...</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="editHeaderFieldValue">Value:</label>
                        <div class="input-with-action">
                            <input type="text" id="editHeaderFieldValue" class="material-input" placeholder="Enter value...">
                            <button id="editHeaderDateBtn" class="material-button secondary small" type="button" style="display: none;">
                                <span class="material-icons">calendar_today</span>
                            </button>
                        </div>
                    </div>
                    <div class="form-group">
                        <button id="addEditHeaderFieldBtn" class="material-button secondary">Add Field</button>
                    </div>
                </div>
            </div>
            <div class="added-fields-display" id="addedHeaderFieldsDisplay" style="margin-top: 16px;"></div>
        `;
        container.appendChild(addHeaderSection);
        
        // Populate the select with available fields (excluding already used ones)
        const editHeaderSelect = document.getElementById('editHeaderFieldSelect');
        if (editHeaderSelect) {
            Object.entries(INVOICE_HEADER_FIELDS).forEach(([fieldName, fieldInfo]) => {
                if (!this.invoiceHeaderFields[fieldName]) {
                    const option = document.createElement('option');
                    option.value = fieldName;
                    const filespecId = this.getInvoiceHeaderFieldId(fieldName);
                    const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
                    option.textContent = `${displayName} (${fieldInfo.type}) - ${fieldInfo.desc}`;
                    editHeaderSelect.appendChild(option);
                }
            });
            
            // Add field type handling
            editHeaderSelect.addEventListener('change', () => this.onEditHeaderFieldChange());
        }
        
        // Show any additional fields that have been added for this invoice
        this.displayAddedHeaderFields(modifications);
        
        // Set up event handlers
        const addBtn = document.getElementById('addEditHeaderFieldBtn');
        const editHeaderDateBtn = document.getElementById('editHeaderDateBtn');
        
        if (addBtn) {
            addBtn.addEventListener('click', () => this.addInvoiceHeaderFieldToEdit());
        }
        
        if (editHeaderDateBtn) {
            editHeaderDateBtn.addEventListener('click', () => this.showDatePicker('editHeaderFieldValue'));
        }
        
        // Re-setup edit field listeners after all inherited sections are created
        setTimeout(() => {
            this.setupEditFieldListeners();
        }, 50);
    }

    // Populate customer record values from existing modifications
    populateCustomerRecordValues(modifications) {
        const customerRecordData = modifications.customerRecordFields || {};
        
        // Get the current invoice data to access generated customer data
        const currentInvoice = this.invoiceData[this.currentInvoiceIndex];
        const generatedData = currentInvoice?.generatedCustomerData || {};
        
        // List of all customer record fields with their mapping to generated data
        const customerRecordFields = [
            { fieldName: 'Address1', generatedKey: 'address1' },
            { fieldName: 'Address2', generatedKey: 'address2' },
            { fieldName: 'City', generatedKey: 'city' },
            { fieldName: 'State', generatedKey: 'state' },
            { fieldName: 'Zip', generatedKey: 'zipcode' },
            { fieldName: 'Phone', generatedKey: 'phone' },
            { fieldName: 'EmailAddress', generatedKey: 'email' },
            { fieldName: 'CustomerVATNumber', generatedKey: null },
            { fieldName: 'RegistrationValue', generatedKey: null },
            { fieldName: 'BlockPaymentsCC', generatedKey: null },
            { fieldName: 'BlockPaymentsEFT', generatedKey: null },
            { fieldName: 'CustomerName2', generatedKey: null },
            { fieldName: 'Pin', generatedKey: null },
            { fieldName: 'DisplayAccountNumber', generatedKey: null },
            { fieldName: 'EmailAddressCC', generatedKey: null },
            { fieldName: 'Active', generatedKey: null }
        ];
        
        customerRecordFields.forEach(({ fieldName, generatedKey }) => {
            const input = document.getElementById(`edit_cr_${fieldName.toLowerCase()}`);
            if (input) {
                let value = '';
                let isModified = false;
                
                // Priority: 1. User modifications, 2. Generated data, 3. Empty
                if (customerRecordData[fieldName]) {
                    value = customerRecordData[fieldName];
                    isModified = true;
                } else if (generatedKey && generatedData[generatedKey]) {
                    value = generatedData[generatedKey];
                }
                
                input.value = value;
                
                // Add modified indicator to label if modified by user
                const label = input.previousElementSibling;
                if (label) {
                    // Remove existing modified indicator
                    label.innerHTML = label.innerHTML.replace(/ <span style="color: #ff9800;">✏️ Modified<\/span>/g, '');
                    
                    // Add modified indicator if user has modified this field
                    if (isModified) {
                        label.innerHTML += ' <span style="color: #ff9800;">✏️ Modified</span>';
                    }
                }
            }
        });
    }

    // Handle edit header field change for individual invoice editing
    onEditHeaderFieldChange() {
        const select = document.getElementById('editHeaderFieldSelect');
        const dateBtn = document.getElementById('editHeaderDateBtn');
        const input = document.getElementById('editHeaderFieldValue');
        
        const fieldName = select.value;
        if (fieldName && INVOICE_HEADER_FIELDS[fieldName]) {
            const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
            const isDateField = FieldUtils.isDateField(fieldInfo.type);
            
            if (dateBtn) {
                dateBtn.style.display = isDateField ? 'block' : 'none';
            }
            
            if (input) {
                // Reset all input properties first
                input.type = 'text';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
                
                input.placeholder = FieldUtils.getPlaceholderForField(fieldName, fieldInfo.type);
                
                // Set input type based on field type
                if (isDateField) {
                    input.type = 'text'; // Keep as text for MM/DD/YYYY format
                    input.placeholder = 'MM/DD/YYYY';
                } else if (fieldInfo.type.toLowerCase().includes('money')) {
                    input.type = 'number';
                    input.step = '0.01';
                    input.min = '0';
                    input.placeholder = 'Enter amount (e.g., 100.50)';
                } else if (fieldInfo.type.toLowerCase().includes('int')) {
                    input.type = 'number';
                    input.step = '1';
                    input.min = '0';
                    input.placeholder = 'Enter whole number';
                } else if (fieldInfo.type.toLowerCase().includes('bit')) {
                    input.type = 'text';
                    input.placeholder = 'Enter 1 for Yes, 0 for No';
                } else {
                    input.type = 'text';
                }
            }
        } else {
            // Reset to defaults when no field selected
            if (dateBtn) {
                dateBtn.style.display = 'none';
            }
            if (input) {
                input.type = 'text';
                input.placeholder = 'Enter value...';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
            }
        }
    }

    // Apply invoice changes
    applyInvoiceChanges() {
        const invoiceKey = `${this.currentInvoiceIndex}`;
        
        // Start with existing modifications and merge changes
        const existingModifications = this.invoiceModifications[invoiceKey] || {};
        const modifications = { ...existingModifications };
        
        // Get basic field changes
        const editInvoiceNumber = document.getElementById('editInvoiceNumber').value.trim();
        const editAccountNumber = document.getElementById('editAccountNumber').value.trim();
        const editInvoiceDate = document.getElementById('editInvoiceDate').value;
        const editDueDate = document.getElementById('editDueDate').value;
        const editAmount = parseFloat(document.getElementById('editAmount').value);
        const editCustomerName = document.getElementById('editCustomerName').value.trim();
        
        const originalInvoice = this.invoiceData[this.currentInvoiceIndex];
        
        // Only store changes if values are different from original (format dates consistently)
        if (editInvoiceNumber !== originalInvoice.invoiceNumber) {
            modifications.invoiceNumber = editInvoiceNumber;
        } else {
            delete modifications.invoiceNumber;
        }
        if (editAccountNumber !== originalInvoice.accountNumber) {
            modifications.accountNumber = editAccountNumber;
        } else {
            delete modifications.accountNumber;
        }
        const newInvoiceDate = this.formatDateForBIF(editInvoiceDate);
        const newDueDate = this.formatDateForBIF(editDueDate);
        const originalInvoiceDate = this.formatDateForBIF(originalInvoice.invoiceDate);
        const originalDueDate = this.formatDateForBIF(originalInvoice.dueDate);
        
        if (newInvoiceDate !== originalInvoiceDate) {
            modifications.invoiceDate = newInvoiceDate;
        } else {
            delete modifications.invoiceDate;
        }
        if (newDueDate !== originalDueDate) {
            modifications.dueDate = newDueDate;
        } else {
            delete modifications.dueDate;
        }
        if (editAmount !== originalInvoice.amount) {
            modifications.amount = editAmount;
        } else {
            delete modifications.amount;
        }
        if (editCustomerName !== originalInvoice.customerName) {
            modifications.customerName = editCustomerName;
        } else {
            delete modifications.customerName;
        }
        
        // Get custom field changes - merge with existing
        const customerFieldChanges = { ...(modifications.customerFields || {}) };
        const headerFieldChanges = { ...(modifications.invoiceHeaderFields || {}) };
        const customerRecordFieldChanges = { ...(modifications.customerRecordFields || {}) };
        
        // Check customer fields
        if (this.customerFields) {
            Object.keys(this.customerFields).forEach(fieldName => {
                const input = document.getElementById(`edit_customer_${fieldName}`);
                if (input) {
                    const newValue = input.value.trim();
                    const originalValue = this.customerFields[fieldName];
                    if (newValue !== originalValue) {
                        customerFieldChanges[fieldName] = newValue;
                    } else {
                        delete customerFieldChanges[fieldName];
                    }
                }
            });
        }
        
        // Check customer record fields
        const customerRecordFields = [
            { fieldName: 'Address1', generatedKey: 'address1' },
            { fieldName: 'Address2', generatedKey: 'address2' },
            { fieldName: 'City', generatedKey: 'city' },
            { fieldName: 'State', generatedKey: 'state' },
            { fieldName: 'Zip', generatedKey: 'zipcode' },
            { fieldName: 'Phone', generatedKey: 'phone' },
            { fieldName: 'EmailAddress', generatedKey: 'email' },
            { fieldName: 'CustomerVATNumber', generatedKey: null },
            { fieldName: 'RegistrationValue', generatedKey: null },
            { fieldName: 'BlockPaymentsCC', generatedKey: null },
            { fieldName: 'BlockPaymentsEFT', generatedKey: null },
            { fieldName: 'CustomerName2', generatedKey: null },
            { fieldName: 'Pin', generatedKey: null },
            { fieldName: 'DisplayAccountNumber', generatedKey: null },
            { fieldName: 'EmailAddressCC', generatedKey: null },
            { fieldName: 'Active', generatedKey: null }
        ];
        
        const generatedData = originalInvoice.generatedCustomerData || {};
        
        customerRecordFields.forEach(({ fieldName, generatedKey }) => {
            const input = document.getElementById(`edit_cr_${fieldName.toLowerCase()}`);
            if (input) {
                const newValue = input.value.trim();
                
                // Determine the original value (generated or empty)
                let originalValue = '';
                if (generatedKey && generatedData[generatedKey]) {
                    originalValue = generatedData[generatedKey];
                }
                
                // Only store if the value has changed from the original
                if (newValue !== originalValue) {
                    customerRecordFieldChanges[fieldName] = newValue;
                } else {
                    delete customerRecordFieldChanges[fieldName];
                }
            }
        });
        
        // Check header fields
        if (this.invoiceHeaderFields) {
            Object.keys(this.invoiceHeaderFields).forEach(fieldName => {
                const input = document.getElementById(`edit_header_${fieldName}`);
                if (input) {
                    let newValue = input.value.trim();
                    const originalValue = this.invoiceHeaderFields[fieldName];
                    
                    // Format date fields properly
                    const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
                    if (fieldInfo && FieldUtils.isDateField(fieldInfo.type) && newValue) {
                        newValue = this.formatDateForBIF(newValue);
                    }
                    
                    if (newValue !== originalValue) {
                        headerFieldChanges[fieldName] = newValue;
                    } else {
                        delete headerFieldChanges[fieldName];
                    }
                }
            });
        }
        
        // Check inherited header fields (those from Details tab)
        if (this.invoiceHeaderFields) {
            Object.entries(this.invoiceHeaderFields).forEach(([fieldName, defaultValue]) => {
                const input = document.getElementById(`edit_inherited_${fieldName}`);
                if (input) {
                    let newValue = input.value.trim();
                    
                    // For date fields, ensure consistent MM/DD/YYYY format
                    const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
                    if (fieldInfo && FieldUtils.isDateField(fieldInfo.type) && newValue) {
                        newValue = this.formatDateForDisplay(newValue);
                    }
                    
                    if (newValue !== defaultValue) {
                        headerFieldChanges[fieldName] = newValue;
                    } else {
                        delete headerFieldChanges[fieldName];
                    }
                }
            });
        }
        
        // Check inherited customer fields (those from Details tab)
        if (this.customerFields) {
            Object.entries(this.customerFields).forEach(([fieldName, defaultValue]) => {
                const input = document.getElementById(`edit_inherited_customer_${fieldName}`);
                if (input) {
                    const newValue = input.value.trim();
                    
                    if (newValue !== defaultValue) {
                        customerFieldChanges[fieldName] = newValue;
                    } else {
                        delete customerFieldChanges[fieldName];
                    }
                }
            });
        }
        
        // Update the modifications object with the changes (or remove empty objects)
        if (Object.keys(customerFieldChanges).length > 0) {
            modifications.customerFields = customerFieldChanges;
        } else {
            delete modifications.customerFields;
        }
        if (Object.keys(headerFieldChanges).length > 0) {
            modifications.invoiceHeaderFields = headerFieldChanges;
        } else {
            delete modifications.invoiceHeaderFields;
        }
        if (Object.keys(customerRecordFieldChanges).length > 0) {
            modifications.customerRecordFields = customerRecordFieldChanges;
        } else {
            delete modifications.customerRecordFields;
        }
        
        // Keep any additional header fields that were added (already preserved in modifications)
        // No need to explicitly handle additionalHeaderFields as we started with existing modifications
        
        // Store modifications
        if (Object.keys(modifications).length > 0) {
            this.invoiceModifications[invoiceKey] = modifications;
        } else {
            // Remove modifications if no changes
            delete this.invoiceModifications[invoiceKey];
        }
        
        // Reset unsaved changes state and update original values
        this.hasUnsavedChanges = false;
        this.updateUnsavedChangesUI();
        this.showChangesSavedConfirmation();
        
        // Update original values to current values for future change tracking
        this.originalEditValues = {
            invoiceNumber: editInvoiceNumber,
            accountNumber: editAccountNumber,
            invoiceDate: editInvoiceDate,
            dueDate: editDueDate,
            amount: editAmount,
            customerName: editCustomerName,
            // Customer record current values for future change tracking
            cr_address1: document.getElementById('edit_cr_address1')?.value.trim() || '',
            cr_address2: document.getElementById('edit_cr_address2')?.value.trim() || '',
            cr_city: document.getElementById('edit_cr_city')?.value.trim() || '',
            cr_state: document.getElementById('edit_cr_state')?.value.trim() || '',
            cr_zip: document.getElementById('edit_cr_zip')?.value.trim() || '',
            cr_phone: document.getElementById('edit_cr_phone')?.value.trim() || '',
            cr_emailaddress: document.getElementById('edit_cr_emailaddress')?.value.trim() || '',
            cr_customervatnumber: document.getElementById('edit_cr_customervatnumber')?.value.trim() || '',
            cr_registrationvalue: document.getElementById('edit_cr_registrationvalue')?.value.trim() || '',
            cr_blockpaymentscc: document.getElementById('edit_cr_blockpaymentscc')?.value.trim() || '',
            cr_blockpaymentseft: document.getElementById('edit_cr_blockpaymentseft')?.value.trim() || '',
            cr_customername2: document.getElementById('edit_cr_customername2')?.value.trim() || '',
            cr_pin: document.getElementById('edit_cr_pin')?.value.trim() || '',
            cr_displayaccountnumber: document.getElementById('edit_cr_displayaccountnumber')?.value.trim() || '',
            cr_emailaddresscc: document.getElementById('edit_cr_emailaddresscc')?.value.trim() || '',
            cr_active: document.getElementById('edit_cr_active')?.value.trim() || ''
        };
        
        // Add current inherited header field values for future change tracking
        if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {
            Object.keys(this.invoiceHeaderFields).forEach(fieldName => {
                const fieldElement = document.getElementById(`edit_inherited_${fieldName}`);
                if (fieldElement) {
                    let currentValue = fieldElement.value.trim();
                    
                    // For date fields, ensure consistent MM/DD/YYYY format for comparison
                    const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
                    if (fieldInfo && FieldUtils.isDateField(fieldInfo.type) && currentValue) {
                        currentValue = this.formatDateForDisplay(currentValue);
                    }
                    
                    this.originalEditValues[`inherited_${fieldName}`] = currentValue;
                }
            });
        }
        
        // Add current inherited customer field values for future change tracking
        if (this.customerFields && Object.keys(this.customerFields).length > 0) {
            Object.keys(this.customerFields).forEach(fieldName => {
                const fieldElement = document.getElementById(`edit_inherited_customer_${fieldName}`);
                if (fieldElement) {
                    this.originalEditValues[`inherited_customer_${fieldName}`] = fieldElement.value.trim();
                }
            });
        }
        
        // Refresh the display and update table
        this.populateInvoiceTable(this.invoiceData);
        this.showInvoiceDetails(this.currentInvoiceIndex);
        this.updateTabIndicators();
        
        // Auto-save changes
        this.saveSettings();
    }

    // Reset invoice changes
    resetInvoiceChanges() {
        const invoiceKey = `${this.currentInvoiceIndex}`;
        
        if (this.invoiceModifications[invoiceKey]) {
            delete this.invoiceModifications[invoiceKey];
            this.showSuccess('✅ Invoice reset to default values');
        } else {
            this.showNotification('No modifications to reset', 'info');
        }
        
        // Refresh the display and update table
        this.populateInvoiceTable(this.invoiceData);
        this.showInvoiceDetails(this.currentInvoiceIndex);
        this.updateTabIndicators();
        
        // Auto-save changes
        this.saveSettings();
    }

    // Generate invoice lines with modifications
    generateInvoiceLines(invoice, index) {
        const invoiceKey = `${index}`;
        const modifications = this.invoiceModifications[invoiceKey] || {};
        
        // Use modified values or fall back to original
        const finalInvoice = {
            ...invoice,
            ...modifications
        };
        
        // Generate the BIF lines using the same logic as the background script
        const lines = [];
        
        // Customer Record
        const crParts = [
            '58~CR',
            `59~${finalInvoice.accountNumber}`,
            `60~${finalInvoice.customerName}`
        ];
        
        // Add generated customer data if available
        const generatedData = finalInvoice.generatedCustomerData || {};
        if (generatedData.address1) crParts.push(`61~${generatedData.address1}`);
        if (generatedData.address2) crParts.push(`62~${generatedData.address2}`);
        if (generatedData.city) crParts.push(`63~${generatedData.city}`);
        if (generatedData.state) crParts.push(`64~${generatedData.state}`);
        if (generatedData.zipcode) crParts.push(`65~${generatedData.zipcode}`);
        if (generatedData.phone) crParts.push(`66~${generatedData.phone}`);
        if (generatedData.email) crParts.push(`67~${generatedData.email}`);
        
        // Add modified customer fields
        const customerFields = modifications.customerFields || {};
        Object.entries(this.customerFields).forEach(([fieldName, defaultValue]) => {
            const fieldValue = customerFields[fieldName] || defaultValue;
            const fieldId = this.getCustomerFieldId(fieldName);
            if (fieldId) {
                crParts.push(`${fieldId}~${fieldValue}`);
            }
        });
        
        // Add customer record fields (new fields added for this specific invoice)
        const customerRecordFields = modifications.customerRecordFields || {};
        Object.entries(customerRecordFields).forEach(([fieldName, fieldValue]) => {
            const fieldId = this.getCustomerFieldId(fieldName);
            if (fieldId) {
                // Remove any existing entry for this field and add the new one
                const existingIndex = crParts.findIndex(part => part.startsWith(`${fieldId}~`));
                if (existingIndex >= 0) {
                    crParts[existingIndex] = `${fieldId}~${fieldValue}`;
                } else {
                    crParts.push(`${fieldId}~${fieldValue}`);
                }
            }
        });
        
        lines.push(crParts.join('|'));
        
        // Invoice Header Record
        const invoiceFormatGuid = document.getElementById('invoiceFormatGuid').value.trim() || '5DBA6AE2-D8EE-419C-B9F2-380C939ACD0F';
        const invoiceTypeId = document.getElementById('invoiceTypeId').value || '42';
        
        const ihParts = [
            '7~IH',
            '8~N',
            `9~${invoiceFormatGuid}`,
            `10~${finalInvoice.invoiceNumber}`,
            `11~${this.formatDateForBIF(finalInvoice.invoiceDate)}`,
            `12~${this.formatDateForBIF(finalInvoice.dueDate)}`,
            `13~${finalInvoice.amount.toFixed(2)}`,
            `252~${invoiceTypeId}`
        ];
        
        // Add modified header fields
        const headerFields = modifications.invoiceHeaderFields || {};
        Object.entries(this.invoiceHeaderFields).forEach(([fieldName, defaultValue]) => {
            const fieldValue = headerFields[fieldName] || defaultValue;
            const fieldId = this.getInvoiceHeaderFieldId(fieldName);
            if (fieldId) {
                ihParts.push(`${fieldId}~${fieldValue}`);
            }
        });
        
        // Add any additional header fields that were added for this specific invoice
        const additionalHeaderFields = modifications.additionalHeaderFields || {};
        Object.entries(additionalHeaderFields).forEach(([fieldName, fieldValue]) => {
            const fieldId = this.getInvoiceHeaderFieldId(fieldName);
            if (fieldId) {
                ihParts.push(`${fieldId}~${fieldValue}`);
            }
        });
        
        lines.push(ihParts.join('|'));
        
        // Invoice Detail Record
        lines.push('70~ID');
        
        return lines;
    }

    // Add invoice header field during individual invoice edit
    addInvoiceHeaderFieldToEdit() {
        const fieldSelect = document.getElementById('editHeaderFieldSelect');
        const fieldValueInput = document.getElementById('editHeaderFieldValue');
        
        if (!fieldSelect || !fieldValueInput) return;
        
        const fieldName = fieldSelect.value;
        let fieldValue = fieldValueInput.value.trim();
        
        if (!fieldName) {
            this.showNotification('Please select a field', 'warning');
            return;
        }
        
        if (!fieldValue) {
            this.showNotification('Please enter a value', 'warning');
            return;
        }
        
        // Validate and format the field value based on field type
        const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
        if (fieldInfo) {
            try {
                fieldValue = this.validateAndFormatFieldValue(fieldValue, fieldInfo, fieldName);
            } catch (error) {
                this.showNotification(`Invalid value for ${fieldName}: ${error.message}`, 'error');
                return;
            }
        }
        
        const invoiceKey = `${this.currentInvoiceIndex}`;
        if (!this.invoiceModifications[invoiceKey]) {
            this.invoiceModifications[invoiceKey] = {};
        }
        if (!this.invoiceModifications[invoiceKey].additionalHeaderFields) {
            this.invoiceModifications[invoiceKey].additionalHeaderFields = {};
        }
        
        // Add the field
        this.invoiceModifications[invoiceKey].additionalHeaderFields[fieldName] = fieldValue;
        
        // Clear the inputs
        fieldSelect.value = '';
        fieldValueInput.value = '';
        fieldValueInput.type = 'text';
        fieldValueInput.placeholder = 'Enter value...';
        
        // Hide date button
        const dateBtn = document.getElementById('editHeaderDateBtn');
        if (dateBtn) {
            dateBtn.style.display = 'none';
        }
        
        // Remove the option from the select
        const optionToRemove = fieldSelect.querySelector(`option[value="${fieldName}"]`);
        if (optionToRemove) {
            optionToRemove.remove();
        }
        
        // Refresh the display
        this.displayAddedHeaderFields(this.invoiceModifications[invoiceKey]);
        
        this.showSuccess(`✅ Added ${fieldName} field with value: ${fieldValue}`);
    }
    
    // Validate and format field value based on field type
    validateAndFormatFieldValue(value, fieldInfo, fieldName) {
        const type = fieldInfo.type.toLowerCase();
        
        if (type.includes('datetime') || type.includes('date')) {
            // For date fields, ensure MM/DD/YYYY format
            return this.formatDateForBIF(value);
        } else if (type.includes('money')) {
            const num = parseFloat(value);
            if (isNaN(num) || num < 0) {
                throw new Error('must be a valid positive number');
            }
            return num.toFixed(2);
        } else if (type.includes('int')) {
            const num = parseInt(value);
            if (isNaN(num) || num < 0) {
                throw new Error('must be a valid positive integer');
            }
            return num.toString();
        } else if (type.includes('bit')) {
            if (value !== '0' && value !== '1') {
                throw new Error('must be 0 (No) or 1 (Yes)');
            }
            return value;
        } else {
            // varchar and other text fields
            if (value.includes('|')) {
                throw new Error('cannot contain pipe (|) characters');
            }
            return value;
        }
    }
    
    // Display added header fields for this invoice
    displayAddedHeaderFields(modifications) {
        const container = document.getElementById('addedHeaderFieldsDisplay');
        if (!container) return;
        
        container.innerHTML = '';
        
        const additionalFields = modifications.additionalHeaderFields || {};
        
        if (Object.keys(additionalFields).length === 0) {
            container.innerHTML = '<div class="no-fields">No additional fields added</div>';
            return;
        }
        
        Object.entries(additionalFields).forEach(([fieldName, fieldValue]) => {
            const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
            const fieldTypeDisplay = fieldInfo ? ` (${fieldInfo.type})` : '';
            
            const fieldRow = document.createElement('div');
            fieldRow.className = 'field-row added-field';
            fieldRow.innerHTML = `
                <div class="field-info">
                    <strong>${fieldName}${fieldTypeDisplay}:</strong> ${fieldValue}
                    <span style="color: #ff9800; font-size: 12px;">✏️ Added</span>
                </div>
                <button class="material-button secondary small remove-field-btn" data-field-name="${fieldName}">
                    <span class="material-icons">delete</span>
                </button>
            `;
            
            // Add event listener for remove button
            const removeBtn = fieldRow.querySelector('.remove-field-btn');
            if (removeBtn) {
                removeBtn.addEventListener('click', () => this.removeAddedHeaderField(fieldName));
            }
            
            container.appendChild(fieldRow);
        });
    }
    
    // Remove an added header field from individual invoice
    removeAddedHeaderField(fieldName) {
        const invoiceKey = `${this.currentInvoiceIndex}`;
        
        if (this.invoiceModifications[invoiceKey] && 
            this.invoiceModifications[invoiceKey].additionalHeaderFields && 
            this.invoiceModifications[invoiceKey].additionalHeaderFields[fieldName]) {
            
            delete this.invoiceModifications[invoiceKey].additionalHeaderFields[fieldName];
            
            // If no additional fields left, remove the property
            if (Object.keys(this.invoiceModifications[invoiceKey].additionalHeaderFields).length === 0) {
                delete this.invoiceModifications[invoiceKey].additionalHeaderFields;
            }
            
            // Add the option back to the select
            const fieldSelect = document.getElementById('editHeaderFieldSelect');
            if (fieldSelect) {
                const option = document.createElement('option');
                option.value = fieldName;
                option.textContent = fieldName;
                fieldSelect.appendChild(option);
                
                // Sort the options alphabetically
                const options = Array.from(fieldSelect.options).slice(1); // Skip the first "Select field..." option
                options.sort((a, b) => a.textContent.localeCompare(b.textContent));
                fieldSelect.innerHTML = '<option value="">Select field...</option>';
                options.forEach(option => fieldSelect.appendChild(option));
            }
            
            // Refresh the display
            this.displayAddedHeaderFields(this.invoiceModifications[invoiceKey]);
            
            this.showSuccess(`✅ Removed ${fieldName} field`);
        }
    }

    // Update preview tab display based on current state
    updatePreviewTabDisplay() {
        const statusElement = document.getElementById('previewGenerationStatus');
        const invoiceTableCard = document.getElementById('invoiceTableCard');
        const invoiceNavigationHeader = document.getElementById('invoiceNavigationHeader');
        const generateBtn = document.getElementById('generatePreviewBtn');
        
        if (this.invoiceData.length > 0) {
            // We have invoice data - show it and change button to "Regenerate"
            if (generateBtn) {
                generateBtn.innerHTML = '<span class="material-icons">refresh</span> Regenerate Test Data';
                generateBtn.title = 'This will clear all current test invoices and modifications';
            }
            
            const invoiceCount = this.totalInvoiceCount || this.invoiceData.length;
            const previewNote = (this.totalInvoiceCount > this.invoiceData.length)
                ? ` (Showing preview of first ${this.invoiceData.length.toLocaleString()})`
                : '';
            statusElement.innerHTML = `
                <div class="success-status">
                    <span class="material-icons">check_circle</span>
                    Created ${invoiceCount.toLocaleString()} test invoices${previewNote}.
                    You can modify individual invoices below.
                </div>
            `;
            invoiceTableCard.style.display = 'block';
            if (invoiceNavigationHeader) invoiceNavigationHeader.style.display = 'flex';
            
            // Populate the table and show details
            this.populateInvoiceTable(this.invoiceData);
            if (this.invoiceData.length > 0) {
                this.showInvoiceDetails(this.currentInvoiceIndex);
                this.updateNavigationButtons();
            }
        } else {
            // No invoice data - show generate button
            if (generateBtn) {
                generateBtn.innerHTML = '<span class="material-icons">add_circle</span> Create Test Data';
                generateBtn.title = 'Create test invoices with fake customer data';
            }
            
            statusElement.innerHTML = `
                <div class="no-data">
                    <span class="material-icons">info</span>
                    Click "Create Test Data" above to create test invoices with your configured settings.
                </div>
            `;
            invoiceTableCard.style.display = 'none';
            if (invoiceNavigationHeader) invoiceNavigationHeader.style.display = 'none';
        }
    }

    // Clear and regenerate preview data
    clearAndRegeneratePreview() {
        if (this.invoiceData.length > 0) {
            const invoiceCount = this.totalInvoiceCount || this.invoiceData.length;
            const confirmMessage = `This will clear all ${invoiceCount.toLocaleString()} invoices and any modifications you've made. Are you sure?`;
            if (!confirm(confirmMessage)) {
                return;
            }
        }
        
        // Clear existing data
        this.invoiceData = [];
        this.invoiceModifications = {};
        this.currentInvoiceIndex = 0;
        
        // Save the cleared state
        this.saveSettings();
        
        // Update navigation states after clearing
        this.updateNavigationButtonStates();
        
        // Generate new preview
        this.generatePreview();
    }

    // Update navigation button states based on current data
    updateNavigationButtonStates() {
        // Update the "Generate" button on the Invoices tab based on whether invoices exist
        const previewNextBtn = document.getElementById('previewNextBtn');
        if (previewNextBtn) {
            if (this.invoiceData.length > 0) {
                previewNextBtn.disabled = false;
                previewNextBtn.style.opacity = '1';
                previewNextBtn.style.cursor = 'pointer';
            } else {
                previewNextBtn.disabled = true;
                previewNextBtn.style.opacity = '0.5';
                previewNextBtn.style.cursor = 'not-allowed';
            }
        }
    }

    // Toggle customer record fields visibility
    toggleCustomerRecordFields() {
        const toggle = document.getElementById('customerRecordToggle');
        const expandable = document.getElementById('customerRecordExpandable');
        
        if (!toggle || !expandable) return;
        
        const isExpanded = expandable.classList.contains('expanded');
        
        if (isExpanded) {
            // Collapse
            expandable.classList.remove('expanded');
            toggle.classList.remove('expanded');
            toggle.innerHTML = '<span class="material-icons">expand_more</span>Show more customer record fields';
        } else {
            // Expand
            expandable.classList.add('expanded');
            toggle.classList.add('expanded');
            toggle.innerHTML = '<span class="material-icons">expand_less</span>Hide customer record fields';
        }
    }

    // Toggle invoice header fields visibility
    toggleInvoiceHeaderFields() {
        const toggle = document.getElementById('invoiceHeaderToggle');
        const expandable = document.getElementById('invoiceHeaderExpandable');
        
        if (!toggle || !expandable) return;
        
        const isExpanded = expandable.classList.contains('expanded');
        
        if (isExpanded) {
            // Collapse
            expandable.classList.remove('expanded');
            toggle.classList.remove('expanded');
            toggle.innerHTML = '<span class="material-icons">expand_more</span>Show more invoice header fields';
        } else {
            // Expand
            expandable.classList.add('expanded');
            toggle.classList.add('expanded');
            toggle.innerHTML = '<span class="material-icons">expand_less</span>Hide invoice header fields';
        }
    }

    // Highlight add button when value is entered
    highlightAddButton() {
        const input = document.getElementById('individualHeaderFieldValue');
        const button = document.getElementById('addIndividualHeaderFieldBtn');
        const select = document.getElementById('individualHeaderFieldSelect');
        
        if (!input || !button || !select) return;
        
        const hasValue = input.value.trim().length > 0;
        const hasSelection = select.value.length > 0;
        
        if (hasValue && hasSelection) {
            button.classList.add('highlighted');
            button.style.backgroundColor = '#4caf50';
            button.style.color = 'white';
            button.style.transform = 'scale(1.05)';
        } else {
            button.classList.remove('highlighted');
            button.style.backgroundColor = '';
            button.style.color = '';
            button.style.transform = '';
        }
    }

    // Setup change listeners for edit fields
    setupEditFieldListeners() {
        const editFields = [
            'editInvoiceNumber',
            'editAccountNumber', 
            'editInvoiceDate',
            'editDueDate',
            'editAmount',
            'editCustomerName'
        ];
        
        // Add customer record fields
        const customerRecordFields = [
            'edit_cr_address1',
            'edit_cr_address2',
            'edit_cr_city',
            'edit_cr_state',
            'edit_cr_zip',
            'edit_cr_phone',
            'edit_cr_emailaddress',
            'edit_cr_customervatnumber',
            'edit_cr_registrationvalue',
            'edit_cr_blockpaymentscc',
            'edit_cr_blockpaymentseft',
            'edit_cr_customername2',
            'edit_cr_pin',
            'edit_cr_displayaccountnumber',
            'edit_cr_emailaddresscc',
            'edit_cr_active'
        ];
        
        // Add inherited header fields dynamically
        const inheritedHeaderFields = [];
        if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {
            Object.keys(this.invoiceHeaderFields).forEach(fieldName => {
                inheritedHeaderFields.push(`edit_inherited_${fieldName}`);
            });
        }
        
        // Add inherited customer fields dynamically
        const inheritedCustomerFields = [];
        if (this.customerFields && Object.keys(this.customerFields).length > 0) {
            Object.keys(this.customerFields).forEach(fieldName => {
                inheritedCustomerFields.push(`edit_inherited_customer_${fieldName}`);
            });
        }
        
        const allFields = [...editFields, ...customerRecordFields, ...inheritedHeaderFields, ...inheritedCustomerFields];
        
        // Clear any existing listeners first by removing the bound method reference
        if (this.boundHandleEditFieldChange) {
            allFields.forEach(fieldId => {
                const field = document.getElementById(fieldId);
                if (field) {
                    field.removeEventListener('input', this.boundHandleEditFieldChange);
                    field.removeEventListener('change', this.boundHandleEditFieldChange);
                }
            });
        }
        
        // Create bound method reference for proper removal later
        this.boundHandleEditFieldChange = this.handleEditFieldChange.bind(this);
        
        allFields.forEach(fieldId => {
            const field = document.getElementById(fieldId);
            if (field) {
                // Add new listeners
                field.addEventListener('input', this.boundHandleEditFieldChange);
                field.addEventListener('change', this.boundHandleEditFieldChange);
            }
        });
        
        console.log('Setup edit field listeners for', allFields.length, 'fields:', allFields);
    }
    
    // Handle edit field changes
    handleEditFieldChange() {
        this.checkForUnsavedChanges();
    }
    
    // Check if there are unsaved changes
    checkForUnsavedChanges() {
        const currentValues = {
            invoiceNumber: document.getElementById('editInvoiceNumber').value.trim(),
            accountNumber: document.getElementById('editAccountNumber').value.trim(),
            invoiceDate: document.getElementById('editInvoiceDate').value,
            dueDate: document.getElementById('editDueDate').value,
            amount: parseFloat(document.getElementById('editAmount').value) || 0,
            customerName: document.getElementById('editCustomerName').value.trim(),
            // Customer record fields
            cr_address1: document.getElementById('edit_cr_address1')?.value.trim() || '',
            cr_address2: document.getElementById('edit_cr_address2')?.value.trim() || '',
            cr_city: document.getElementById('edit_cr_city')?.value.trim() || '',
            cr_state: document.getElementById('edit_cr_state')?.value.trim() || '',
            cr_zip: document.getElementById('edit_cr_zip')?.value.trim() || '',
            cr_phone: document.getElementById('edit_cr_phone')?.value.trim() || '',
            cr_emailaddress: document.getElementById('edit_cr_emailaddress')?.value.trim() || '',
            cr_customervatnumber: document.getElementById('edit_cr_customervatnumber')?.value.trim() || '',
            cr_registrationvalue: document.getElementById('edit_cr_registrationvalue')?.value.trim() || '',
            cr_blockpaymentscc: document.getElementById('edit_cr_blockpaymentscc')?.value.trim() || '',
            cr_blockpaymentseft: document.getElementById('edit_cr_blockpaymentseft')?.value.trim() || '',
            cr_customername2: document.getElementById('edit_cr_customername2')?.value.trim() || '',
            cr_pin: document.getElementById('edit_cr_pin')?.value.trim() || '',
            cr_displayaccountnumber: document.getElementById('edit_cr_displayaccountnumber')?.value.trim() || '',
            cr_emailaddresscc: document.getElementById('edit_cr_emailaddresscc')?.value.trim() || '',
            cr_active: document.getElementById('edit_cr_active')?.value.trim() || ''
        };
        
        // Add inherited header fields dynamically with proper date formatting
        if (this.invoiceHeaderFields && Object.keys(this.invoiceHeaderFields).length > 0) {
            Object.keys(this.invoiceHeaderFields).forEach(fieldName => {
                const fieldElement = document.getElementById(`edit_inherited_${fieldName}`);
                if (fieldElement) {
                    let currentValue = fieldElement.value.trim();
                    
                    // For date fields, ensure consistent MM/DD/YYYY format for comparison
                    const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
                    if (fieldInfo && FieldUtils.isDateField(fieldInfo.type) && currentValue) {
                        currentValue = this.formatDateForDisplay(currentValue);
                    }
                    
                    currentValues[`inherited_${fieldName}`] = currentValue;
                }
            });
        }
        
        // Add inherited customer fields dynamically
        if (this.customerFields && Object.keys(this.customerFields).length > 0) {
            Object.keys(this.customerFields).forEach(fieldName => {
                const fieldElement = document.getElementById(`edit_inherited_customer_${fieldName}`);
                if (fieldElement) {
                    currentValues[`inherited_customer_${fieldName}`] = fieldElement.value.trim();
                }
            });
        }
        
        // Compare with original values - be more thorough about the comparison
        const hasChanges = Object.keys(currentValues).some(key => {
            const currentVal = currentValues[key];
            const originalVal = this.originalEditValues[key] || '';
            
            if (key === 'amount') {
                return Math.abs(currentVal - (originalVal || 0)) > 0.01;
            }
            
            // For all other fields, compare as strings
            return String(currentVal) !== String(originalVal);
        });
        
        if (hasChanges !== this.hasUnsavedChanges) {
            this.hasUnsavedChanges = hasChanges;
            this.updateUnsavedChangesUI();
            
            console.log('Unsaved changes detected:', hasChanges);
            if (hasChanges) {
                console.log('Changed fields:', Object.keys(currentValues).filter(key => {
                    const currentVal = currentValues[key];
                    const originalVal = this.originalEditValues[key] || '';
                    if (key === 'amount') {
                        return Math.abs(currentVal - (originalVal || 0)) > 0.01;
                    }
                    return String(currentVal) !== String(originalVal);
                }));
            }
        }
    }
    
    // Update UI to reflect unsaved changes state
    updateUnsavedChangesUI() {
        const editSection = document.getElementById('invoiceEditSection');
        const unsavedIndicator = document.getElementById('unsavedChangesIndicator');
        const applyBtn = document.getElementById('applyInvoiceChangesBtn');
        const savedIndicator = document.getElementById('changesSavedIndicator');
        
        if (this.hasUnsavedChanges) {
            editSection?.classList.add('has-unsaved-changes');
            if (unsavedIndicator) unsavedIndicator.style.display = 'flex';
            if (applyBtn) applyBtn.disabled = false;
            if (savedIndicator) savedIndicator.style.display = 'none';
        } else {
            editSection?.classList.remove('has-unsaved-changes');
            if (unsavedIndicator) unsavedIndicator.style.display = 'none';
            if (applyBtn) applyBtn.disabled = true;
            if (savedIndicator) savedIndicator.style.display = 'none';
        }
    }
    
    // Show changes saved confirmation
    showChangesSavedConfirmation() {
        const savedIndicator = document.getElementById('changesSavedIndicator');
        if (savedIndicator) {
            savedIndicator.style.display = 'flex';
            
            // Hide after 3 seconds
            setTimeout(() => {
                if (savedIndicator) {
                    savedIndicator.style.display = 'none';
                }
            }, 3000);
        }
    }

    // Handle individual header field change
    onIndividualHeaderFieldChange() {
        const select = document.getElementById('individualHeaderFieldSelect');
        const dateBtn = document.getElementById('individualHeaderDateBtn');
        const input = document.getElementById('individualHeaderFieldValue');
        
        const fieldName = select.value;
        if (fieldName && INVOICE_HEADER_FIELDS[fieldName]) {
            const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
            const isDateField = FieldUtils.isDateField(fieldInfo.type);
            
            if (dateBtn) {
                dateBtn.style.display = isDateField ? 'block' : 'none';
            }
            
            if (input) {
                // Reset all input properties first
                input.type = 'text';
                input.removeAttribute('step');
                input.removeAttribute('min');
                input.removeAttribute('max');
                
                input.placeholder = FieldUtils.getPlaceholderForField(fieldName, fieldInfo.type);
                
                // Set input type based on field type
                if (isDateField) {
                    input.type = 'text'; // Keep as text for MM/DD/YYYY format
                    input.placeholder = 'MM/DD/YYYY';
                } else if (fieldInfo.type.toLowerCase().includes('money')) {
                    input.type = 'number';
                    input.step = '0.01';
                    input.min = '0';
                    input.placeholder = 'Enter amount (e.g., 100.50)';
                } else if (fieldInfo.type.toLowerCase().includes('int')) {
                    input.type = 'number';
                    input.step = '1';
                    input.min = '0';
                    input.placeholder = 'Enter whole number';
                } else if (fieldInfo.type.toLowerCase().includes('bit')) {
                    input.type = 'text';
                    input.placeholder = 'Enter 1 for Yes, 0 for No';
                } else {
                    input.type = 'text';
                }
            }
        } else {
            if (dateBtn) {
                dateBtn.style.display = 'none';
            }
            if (input) {
                input.placeholder = 'Enter value...';
                input.type = 'text';
            }
        }
        
        // Check if button should be highlighted
        this.highlightAddButton();
    }

    // Add individual header field for specific invoice
    addIndividualHeaderField() {
        const fieldSelect = document.getElementById('individualHeaderFieldSelect');
        const fieldValueInput = document.getElementById('individualHeaderFieldValue');
        
        if (!fieldSelect || !fieldValueInput) return;
        
        const fieldName = fieldSelect.value;
        let fieldValue = fieldValueInput.value.trim();
        
        if (!fieldName) {
            this.showNotification('Please select a field', 'warning');
            return;
        }
        
        if (!fieldValue) {
            this.showNotification('Please enter a value', 'warning');
            return;
        }
        
        // Validate and format the field value based on field type
        const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
        if (fieldInfo) {
            try {
                fieldValue = this.validateAndFormatFieldValue(fieldValue, fieldInfo, fieldName);
            } catch (error) {
                this.showNotification(`Invalid value for ${fieldName}: ${error.message}`, 'error');
                return;
            }
        }
        
        const invoiceKey = `${this.currentInvoiceIndex}`;
        if (!this.invoiceModifications[invoiceKey]) {
            this.invoiceModifications[invoiceKey] = {};
        }
        if (!this.invoiceModifications[invoiceKey].additionalHeaderFields) {
            this.invoiceModifications[invoiceKey].additionalHeaderFields = {};
        }
        
        // Add the field
        this.invoiceModifications[invoiceKey].additionalHeaderFields[fieldName] = fieldValue;
        
        // Clear the inputs
        fieldSelect.value = '';
        fieldValueInput.value = '';
        fieldValueInput.type = 'text';
        fieldValueInput.placeholder = 'Enter value...';
        
        // Hide date button
        const dateBtn = document.getElementById('individualHeaderDateBtn');
        if (dateBtn) {
            dateBtn.style.display = 'none';
        }
        
        // Clear highlight from add button
        this.highlightAddButton();
        
        // Refresh the display
        this.displayIndividualHeaderFields();
        
        // Mark as having unsaved changes
        this.hasUnsavedChanges = true;
        this.updateUnsavedChangesUI();
        
        this.showSuccess(`✅ Added ${fieldName} field with value: ${fieldValue}`);
    }

    // Display individual header fields for current invoice
    displayIndividualHeaderFields() {
        const container = document.getElementById('individualHeaderFieldsDisplay');
        if (!container) return;
        
        container.innerHTML = '';
        
        const invoiceKey = `${this.currentInvoiceIndex}`;
        const modifications = this.invoiceModifications[invoiceKey] || {};
        const additionalFields = modifications.additionalHeaderFields || {};
        
        if (Object.keys(additionalFields).length === 0) {
            container.innerHTML = '<div class="no-fields">No additional header fields added for this invoice</div>';
            return;
        }
        
        Object.entries(additionalFields).forEach(([fieldName, fieldValue]) => {
            const fieldInfo = INVOICE_HEADER_FIELDS[fieldName];
            const fieldTypeDisplay = fieldInfo ? ` (${fieldInfo.type})` : '';
            const filespecId = this.getInvoiceHeaderFieldId(fieldName);
            const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
            
            const fieldRow = document.createElement('div');
            fieldRow.className = 'field-row added-field';
            fieldRow.innerHTML = `
                <div class="field-info">
                    <strong>${displayName}${fieldTypeDisplay}:</strong> ${fieldValue}
                    <span style="color: #ff9800; font-size: 12px;">✏️ Added to this invoice</span>
                </div>
                <button class="material-button secondary small remove-field-btn" data-field-name="${fieldName}">
                    <span class="material-icons">delete</span>
                </button>
            `;
            
            // Add event listener for remove button
            const removeBtn = fieldRow.querySelector('.remove-field-btn');
            if (removeBtn) {
                removeBtn.addEventListener('click', () => this.removeIndividualHeaderField(fieldName));
            }
            
            container.appendChild(fieldRow);
        });
    }

    // Remove individual header field
    removeIndividualHeaderField(fieldName) {
        const invoiceKey = `${this.currentInvoiceIndex}`;
        
        if (this.invoiceModifications[invoiceKey] && 
            this.invoiceModifications[invoiceKey].additionalHeaderFields && 
            this.invoiceModifications[invoiceKey].additionalHeaderFields[fieldName]) {
            
            delete this.invoiceModifications[invoiceKey].additionalHeaderFields[fieldName];
            
            // If no additional fields left, remove the property
            if (Object.keys(this.invoiceModifications[invoiceKey].additionalHeaderFields).length === 0) {
                delete this.invoiceModifications[invoiceKey].additionalHeaderFields;
            }
            
            // Refresh the display
            this.displayIndividualHeaderFields();
            
            // Mark as having unsaved changes
            this.hasUnsavedChanges = true;
            this.updateUnsavedChangesUI();
            
            this.showSuccess(`✅ Removed ${fieldName} field from this invoice`);
        }
    }

    // Setup individual header fields section
    setupIndividualHeaderFieldsSection() {
        const select = document.getElementById('individualHeaderFieldSelect');
        if (!select) return;
        
        // Clear existing options
        select.innerHTML = '<option value="">Select field...</option>';
        
        // Add all available header fields
        Object.entries(INVOICE_HEADER_FIELDS).forEach(([fieldName, fieldInfo]) => {
            const option = document.createElement('option');
            option.value = fieldName;
            const filespecId = this.getInvoiceHeaderFieldId(fieldName);
            const displayName = filespecId ? `${filespecId} ${fieldName}` : fieldName;
            option.textContent = `${displayName} (${fieldInfo.type}) - ${fieldInfo.desc}`;
            select.appendChild(option);
        });
    }

    // Highlight add field buttons on Details page
    highlightDetailsAddButtons() {
        // Header field button
        const headerInput = document.getElementById('headerFieldValue');
        const headerButton = document.getElementById('addHeaderFieldBtn');
        const headerSelect = document.getElementById('headerFieldSelect');
        
        if (headerInput && headerButton && headerSelect) {
            const hasValue = headerInput.value.trim().length > 0;
            const hasSelection = headerSelect.value.length > 0;
            
            if (hasValue && hasSelection) {
                headerButton.classList.add('highlighted');
                headerButton.style.backgroundColor = '#4caf50';
                headerButton.style.color = 'white';
                headerButton.style.transform = 'scale(1.05)';
            } else {
                headerButton.classList.remove('highlighted');
                headerButton.style.backgroundColor = '';
                headerButton.style.color = '';
                headerButton.style.transform = '';
            }
        }

        // Customer field button
        const customerInput = document.getElementById('customerFieldValue');
        const customerButton = document.getElementById('addCustomerFieldBtn');
        const customerSelect = document.getElementById('customerFieldSelect');
        
        if (customerInput && customerButton && customerSelect) {
            const hasValue = customerInput.value.trim().length > 0;
            const hasSelection = customerSelect.value.length > 0;
            
            if (hasValue && hasSelection) {
                customerButton.classList.add('highlighted');
                customerButton.style.backgroundColor = '#4caf50';
                customerButton.style.color = 'white';
                customerButton.style.transform = 'scale(1.05)';
            } else {
                customerButton.classList.remove('highlighted');
                customerButton.style.backgroundColor = '';
                customerButton.style.color = '';
                customerButton.style.transform = '';
            }
        }
    }

    // Setup form buttons
    setupFormButtons() {
        // Config buttons
        document.getElementById('validateBtn')?.addEventListener('click', () => this.validateBiller());
        document.getElementById('clearGuidBtn')?.addEventListener('click', () => this.clearBillerGuid());
        document.getElementById('resetConfigBtn')?.addEventListener('click', () => this.resetConfig());
        document.getElementById('extractFromCrmBtn')?.addEventListener('click', () => this.extractFromCRM());
        
        // Details buttons
        document.getElementById('generatePreviewBtn')?.addEventListener('click', () => this.generatePreview());

        // Generate button - onclick handler is set dynamically by checkBifGenerationStatus()
        // No event listener needed here to avoid duplicate calls
        
        // Upload button
        document.getElementById('uploadBtn')?.addEventListener('click', () => this.uploadBIF());
        
        // Single invoice upload button
        document.getElementById('uploadSingleInvoiceBtn')?.addEventListener('click', () => this.uploadSingleInvoice());
        
        // Invoice editing buttons
        document.getElementById('applyInvoiceChangesBtn')?.addEventListener('click', () => this.applyInvoiceChanges());
        document.getElementById('resetInvoiceChangesBtn')?.addEventListener('click', () => this.resetInvoiceChanges());
        
        // Customer record toggle button
        document.getElementById('customerRecordToggle')?.addEventListener('click', () => this.toggleCustomerRecordFields());
        
        // Invoice header toggle button
        document.getElementById('invoiceHeaderToggle')?.addEventListener('click', () => this.toggleInvoiceHeaderFields());
        
        // Individual invoice header field buttons
        document.getElementById('addIndividualHeaderFieldBtn')?.addEventListener('click', () => this.addIndividualHeaderField());
        document.getElementById('individualHeaderFieldSelect')?.addEventListener('change', () => this.onIndividualHeaderFieldChange());
        document.getElementById('individualHeaderFieldValue')?.addEventListener('input', () => this.highlightAddButton());
        document.getElementById('individualHeaderDateBtn')?.addEventListener('click', () => this.showDatePicker('individualHeaderFieldValue'));
        
        // File action buttons
        document.getElementById('openFileBtn')?.addEventListener('click', () => this.openFile());
        document.getElementById('openLocationBtn')?.addEventListener('click', () => this.openLocation());
    }

    // Setup field management
    setupFieldManagement() {
        // Invoice header fields
        document.getElementById('addHeaderFieldBtn')?.addEventListener('click', () => this.addInvoiceHeaderField());
        document.getElementById('headerFieldSelect')?.addEventListener('change', () => {
            this.onHeaderFieldChange();
            this.highlightDetailsAddButtons();
        });
        document.getElementById('headerFieldValue')?.addEventListener('input', () => this.highlightDetailsAddButtons());
        
        // Customer fields
        document.getElementById('addCustomerFieldBtn')?.addEventListener('click', () => this.addCustomerField());
        document.getElementById('customerFieldSelect')?.addEventListener('change', () => {
            this.onCustomerFieldChange();
            this.highlightDetailsAddButtons();
        });
        document.getElementById('customerFieldValue')?.addEventListener('input', () => this.highlightDetailsAddButtons());
        
        // Date buttons
        document.getElementById('invoiceDateBtn')?.addEventListener('click', () => this.showDatePicker('invoiceDate'));
        document.getElementById('dueDateBtn')?.addEventListener('click', () => this.showDatePicker('dueDate'));
        document.getElementById('headerDateBtn')?.addEventListener('click', () => this.showDatePicker('headerFieldValue'));
    }

    // Setup auto-save functionality
    setupAutoSave() {
        const inputs = document.querySelectorAll('input, select, textarea');
        inputs.forEach(input => {
            // Save on change
            input.addEventListener('change', () => {
                this.saveSettings();
                this.checkIfBifNeedsUpdate();
            });
            
            // Save on input for text fields (with debounce)
            if (input.type === 'text' || input.type === 'number' || input.type === 'date') {
                let timeout;
                input.addEventListener('input', () => {
                    clearTimeout(timeout);
                    timeout = setTimeout(() => {
                        this.saveSettings();
                        this.checkIfBifNeedsUpdate();
                    }, 500); // 500ms debounce
                });
            }
            
            // For BillerGUID input, also handle input events and show/hide clear button
            if (input.id === 'billerGuid') {
                input.addEventListener('input', () => {
                    this.updateClearButtonVisibility();
                });
            }
        });
    }

    // Check if BIF needs update (lighter version for frequent calls)
    checkIfBifNeedsUpdate() {
        if (this.currentTab === 'generate') {
            this.checkBifGenerationStatus();
        }
        
        // If we're on the invoices tab and have invoice data, update the preview
        // BUT ONLY if the user is not actively editing an invoice
        if (this.currentTab === 'preview' && this.invoiceData.length > 0) {
            const editSection = document.getElementById('invoiceEditSection');
            const isEditing = editSection && editSection.style.display !== 'none';
            
            // Don't auto-update if the user is editing an invoice
            if (!isEditing) {
                // Debounced update to avoid too many calls
                clearTimeout(this.previewUpdateTimeout);
                this.previewUpdateTimeout = setTimeout(() => {
                    this.generatePreview();
                }, 1000);
            }
        }
        
        // Update tab indicators if needed
        this.updateTabIndicators();
    }

    // Update tab indicators to show if regeneration is needed
    updateTabIndicators() {
        const generateTab = document.querySelector('[data-tab="generate"]');
        const uploadTab = document.querySelector('[data-tab="upload"]');
        
        if (!generateTab || !uploadTab) return;
        
        const currentSettings = this.collectFormData();
        const settingsChanged = this.hasSettingsChanged(currentSettings);
        
        if (this.generatedFile && settingsChanged) {
            // Add warning indicator to generate and upload tabs
            if (!generateTab.querySelector('.tab-warning')) {
                const warning = document.createElement('span');
                warning.className = 'tab-warning';
                warning.innerHTML = '⚠️';
                warning.style.marginLeft = '4px';
                warning.style.color = '#ff9800';
                warning.title = 'Settings changed - regeneration recommended';
                generateTab.appendChild(warning);
            }
            
            if (!uploadTab.querySelector('.tab-warning')) {
                const warning = document.createElement('span');
                warning.className = 'tab-warning';
                warning.innerHTML = '⚠️';
                warning.style.marginLeft = '4px';
                warning.style.color = '#ff9800';
                warning.title = 'File may be outdated';
                uploadTab.appendChild(warning);
            }
        } else {
            // Remove warning indicators
            generateTab.querySelector('.tab-warning')?.remove();
            uploadTab.querySelector('.tab-warning')?.remove();
        }
    }

    // Update clear button visibility based on input content
    updateClearButtonVisibility() {
        const input = document.getElementById('billerGuid');
        const clearBtn = document.getElementById('clearGuidBtn');
        
        if (input && clearBtn) {
            const hasContent = input.value.trim().length > 0;
            clearBtn.style.display = hasContent ? 'block' : 'none';
        }
    }

    // Switch between tabs
    switchTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.tab-button').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });
        
        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.toggle('active', content.id === `${tabName}Tab`);
        });
        
        this.currentTab = tabName;
        
        // Force scroll to top immediately and reliably
        this.scrollToTop();
        
        // Handle specific tab logic
        switch (tabName) {
            case 'preview':
                // Check if we have invoice data to display
                this.updatePreviewTabDisplay();
                // Refresh inherited fields sections when switching to preview tab
                if (this.invoiceData.length > 0) {
                    this.refreshInheritedFieldsSections();
                }
                break;
            case 'generate':
                this.checkBifGenerationStatus();
                break;
            case 'upload':
                this.updateUploadTab();
                break;
        }
        
        // Update tab indicators and navigation states
        this.updateTabIndicators();
        this.updateNavigationButtonStates();
    }

    // Refresh inherited fields sections on preview tab
    refreshInheritedFieldsSections() {
        if (this.currentTab !== 'preview' || this.invoiceData.length === 0) return;
        
        // Remove existing inherited sections
        const existingInheritedCustomerSections = document.querySelectorAll('.inherited-customer-fields-section');
        const existingInheritedHeaderSections = document.querySelectorAll('.inherited-header-fields-section');
        
        existingInheritedCustomerSections.forEach(section => section.remove());
        existingInheritedHeaderSections.forEach(section => section.remove());
        
        // Trigger a refresh of the invoice details to recreate the inherited sections
        if (this.currentInvoiceIndex >= 0 && this.currentInvoiceIndex < this.invoiceData.length) {
            this.populateCustomFieldsEdit(
                this.invoiceData[this.currentInvoiceIndex], 
                this.invoiceModifications[`${this.currentInvoiceIndex}`] || {}
            );
            
            // Re-setup edit field listeners after recreating the sections
            setTimeout(() => {
                this.setupEditFieldListeners();
            }, 100);
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new InvoiceCloudBIFGenerator();
});

export default InvoiceCloudBIFGenerator; 