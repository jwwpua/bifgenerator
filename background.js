// Background Service Worker for InvoiceCloud BIF Generator Chrome Extension
// May 2025 - Manifest V3

// Constants
const EXTENSION_VERSION = '1.3.0';
const STORAGE_KEYS = {
    RECENT_GUIDS: 'recentGuids',
    BILLER_NAMES: 'billerNames',
    SETTINGS: 'settings',
    LAST_GENERATED_FILE: 'lastGeneratedFile',
    CUSTOMER_FIELDS: 'customerFields',
    INVOICE_HEADER_FIELDS: 'invoiceHeaderFields',
    BILLER_DATA: 'billerData',
    API_KEYS: 'apiKeys',
    CACHED_CRM_DATA: 'cachedCrmData'
};

// Install and activate events
chrome.runtime.onInstalled.addListener((details) => {
    console.log('InvoiceCloud BIF Generator installed:', details.reason);
    
    // Initialize storage on first install
    if (details.reason === 'install') {
        initializeStorage();
    }
    
    // Set up context menu
    setupContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
    console.log('InvoiceCloud BIF Generator started');
});

// Initialize storage with default values
async function initializeStorage() {
    try {
        const defaultData = {
            [STORAGE_KEYS.RECENT_GUIDS]: [],
            [STORAGE_KEYS.BILLER_NAMES]: {},
            [STORAGE_KEYS.SETTINGS]: {
                invoicePrefix: 'TEST',
                invoiceTypeId: 42,
                invoiceFormatGuid: '5DBA6AE2-D8EE-419C-B9F2-380C939ACD0F',
                numInvoices: 10,
                minAmount: 1000.00,
                maxAmount: 1000.00
            },
            [STORAGE_KEYS.CUSTOMER_FIELDS]: {},
            [STORAGE_KEYS.INVOICE_HEADER_FIELDS]: {},
            [STORAGE_KEYS.BILLER_DATA]: {},
            [STORAGE_KEYS.API_KEYS]: {},
            [STORAGE_KEYS.CACHED_CRM_DATA]: {}
        };
        
        await chrome.storage.local.set(defaultData);
        console.log('Storage initialized with default values');
    } catch (error) {
        console.error('Failed to initialize storage:', error);
    }
}

// Setup context menu
function setupContextMenu() {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: 'openInvoiceGenerator',
            title: 'Open InvoiceCloud BIF Generator',
            contexts: ['page']
        });
    });
}

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'openInvoiceGenerator') {
        chrome.action.openPopup();
    }
});

// Message handling from popup and content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Background received message:', request);
    
    switch (request.action) {
        case 'validateBiller':
            handleValidateBiller(request.data, sendResponse);
            return true;
            
        case 'generateBIF':
            handleGenerateBIF(request.data, sendResponse);
            return true;
            
        case 'uploadBIF':
            handleUploadBIF(request.data, sendResponse);
            return true;

        case 'generateBIFForUpload':
            handleGenerateBIFForUpload(request.data, sendResponse);
            return true;
            
        case 'uploadSingleInvoice':
            handleUploadSingleInvoice(request.data, sendResponse);
            return true;
            
        case 'downloadFile':
            handleDownloadFile(request.data, sendResponse);
            return true;

        case 'generateBIFForDownload':
            handleGenerateBIFForDownload(request.data, sendResponse);
            return true;

        case 'saveSettings':
            handleSaveSettings(request.data, sendResponse);
            return true;
            
        case 'loadSettings':
            handleLoadSettings(sendResponse);
            return true;
            
        case 'addRecentGuid':
            handleAddRecentGuid(request.data, sendResponse);
            return true;
            
        case 'extractFromCRM':
            handleExtractFromCRM(sendResponse);
            return true;
            
        case 'cacheExtractedBiller':
            handleCacheExtractedBiller(request.data, sendResponse);
            return true;
            
        case 'getBillerData':
            handleGetBillerData(sendResponse);
            return true;
            
        case 'saveBillerWithApiKey':
            handleSaveBillerWithApiKey(request.data, sendResponse);
            return true;
            
        case 'deleteBiller':
            handleDeleteBiller(request.data, sendResponse);
            return true;
            
        case 'getApiKey':
            handleGetApiKey(request.data, sendResponse);
            return true;
            
        case 'clearAllCacheForExtraction':
            handleClearAllCacheForExtraction(sendResponse);
            return true;
            
        default:
            console.warn('Unknown action:', request.action);
            sendResponse({ success: false, error: 'Unknown action' });
    }
});

// Validate biller with InvoiceCloud API
async function handleValidateBiller(data, sendResponse) {
    try {
        console.log('Validating biller with data:', data);
        const { apiKey } = data;
        
        if (!apiKey) {
            sendResponse({ success: false, error: 'API key is required' });
            return;
        }
        
        const encodedApiKey = btoa(apiKey);
        console.log('Making API request to InvoiceCloud...');
        
        // Try with fetch first, fallback to XMLHttpRequest if needed
        try {
            const response = await fetch('https://www.invoicecloud.com/api/v1/biller/status', {
                method: 'GET',
                headers: {
                    'Authorization': `Basic ${encodedApiKey}`,
                    'Content-Type': 'application/json'
                }
            });
            
            console.log('API response status:', response.status);
            
            if (response.ok) {
                const result = await response.json();
                console.log('API response data:', result);
                
                // Store biller name if we have a GUID
                if (data.billerGuid && result.BillerDBA) {
                    await updateBillerName(data.billerGuid, result.BillerDBA);
                }
                
                sendResponse({
                    success: true,
                    data: {
                        billerName: result.BillerDBA || 'Unknown',
                        isActive: result.Active || false,
                        rawResponse: result
                    }
                });
            } else {
                const responseText = await response.text();
                console.error('API error response:', responseText);
                sendResponse({
                    success: false,
                    error: `HTTP ${response.status}: ${response.statusText} - ${responseText}`
                });
            }
        } catch (fetchError) {
            console.log('Fetch failed, trying XMLHttpRequest:', fetchError.message);
            
            // Fallback to XMLHttpRequest
            const xhr = new XMLHttpRequest();
            xhr.open('GET', 'https://www.invoicecloud.com/api/v1/biller/status');
            xhr.setRequestHeader('Authorization', `Basic ${encodedApiKey}`);
            xhr.setRequestHeader('Content-Type', 'application/json');
            
            xhr.onload = function() {
                console.log('XHR response status:', xhr.status);
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        const result = JSON.parse(xhr.responseText);
                        console.log('XHR response data:', result);
                        
                        sendResponse({
                            success: true,
                            data: {
                                billerName: result.BillerDBA || 'Unknown',
                                isActive: result.Active || false,
                                rawResponse: result
                            }
                        });
                    } catch (parseError) {
                        sendResponse({
                            success: false,
                            error: `Failed to parse response: ${parseError.message}`
                        });
                    }
                } else {
                    sendResponse({
                        success: false,
                        error: `HTTP ${xhr.status}: ${xhr.statusText} - ${xhr.responseText}`
                    });
                }
            };
            
            xhr.onerror = function() {
                sendResponse({
                    success: false,
                    error: `Network request failed: ${xhr.statusText || 'Unknown error'}`
                });
            };
            
            xhr.send();
        }
    } catch (error) {
        console.error('Biller validation error:', error);
        sendResponse({
            success: false,
            error: `Validation error: ${error.message}`
        });
    }
}

// Generate BIF file
async function handleGenerateBIF(data, sendResponse) {
    try {
        console.log('Generating BIF with data:', data);
        
        const {
            billerGuid,
            fileReference,
            invoiceTypeId,
            invoicePrefix,
            invoiceFormatGuid,
            numInvoices,
            minAmount,
            maxAmount,
            invoiceDate,
            dueDate,
            customerFields,
            invoiceHeaderFields,
            invoiceModifications
        } = data;
        
        // Generate invoice records
        const records = [];
        let totalAmount = 0;
        
        for (let i = 0; i < numInvoices; i++) {
            const invoice = generateInvoiceRecord(i, {
                invoiceTypeId,
                invoicePrefix,
                invoiceFormatGuid,
                minAmount,
                maxAmount,
                invoiceDate,
                dueDate,
                customerFields,
                invoiceHeaderFields
            });
            
            // Apply individual invoice modifications if they exist
            const invoiceKey = `${i}`;
            const modifications = invoiceModifications && invoiceModifications[invoiceKey] ? invoiceModifications[invoiceKey] : {};
            
            if (Object.keys(modifications).length > 0) {
                console.log(`Applying modifications to invoice ${i}:`, modifications);
                
                // Apply basic field modifications
                if (modifications.amount !== undefined) invoice.amount = modifications.amount;
                if (modifications.customerName !== undefined) invoice.customerName = modifications.customerName;
                if (modifications.invoiceDate !== undefined) invoice.invoiceDate = formatDateForBIF(modifications.invoiceDate);
                if (modifications.dueDate !== undefined) invoice.dueDate = formatDateForBIF(modifications.dueDate);
                
                // Regenerate invoice lines with modifications
                invoice.lines = generateInvoiceLinesWithModifications(invoice, i, {
                    invoiceTypeId,
                    invoiceFormatGuid,
                    customerFields,
                    invoiceHeaderFields
                }, modifications);
            }
            
            records.push(invoice);
            // Use the final modified amount for total calculation
            totalAmount += invoice.amount;
        }
        
        // Generate filename
        const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '').split('.')[0];
        const filename = `BILLER_${timestamp}.BIF`;

        // Calculate approximate file size (3 lines per invoice * ~150 chars/line)
        const estimatedSize = numInvoices * 3 * 150;

        // Limit records for preview to avoid quota issues (max 5000 records for table display)
        const MAX_PREVIEW_RECORDS = 5000;
        const previewRecords = records.slice(0, MAX_PREVIEW_RECORDS);
        const hasAllRecords = records.length <= MAX_PREVIEW_RECORDS;

        // Store generation parameters for on-demand BIF generation at download time
        const generationData = {
            filename,
            records: previewRecords,  // Only store preview records
            totalAmount,
            totalCount: numInvoices,
            previewRecordCount: previewRecords.length,
            hasAllRecords: hasAllRecords,
            timestamp: Date.now(),
            estimatedSize,
            // Store generation parameters for regenerating BIF on download
            generationParams: {
                billerGuid,
                fileReference,
                invoiceTypeId,
                invoicePrefix,
                invoiceFormatGuid,
                numInvoices,
                minAmount,
                maxAmount,
                invoiceDate,
                dueDate,
                customerFields,
                invoiceHeaderFields,
                invoiceModifications
            }
        };

        await chrome.storage.local.set({
            [STORAGE_KEYS.LAST_GENERATED_FILE]: generationData
        });

        sendResponse({
            success: true,
            data: generationData
        });
        
    } catch (error) {
        console.error('BIF generation error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Generate individual invoice record
function generateInvoiceRecord(index, config) {
    const {
        invoiceTypeId,
        invoicePrefix,
        invoiceFormatGuid,
        minAmount,
        maxAmount,
        invoiceDate,
        dueDate,
        customerFields,
        invoiceHeaderFields
    } = config;
    
    // Generate comprehensive fake customer data
    const customerData = generateFakeCustomerData();
    const amount = parseFloat((Math.random() * (maxAmount - minAmount) + minAmount).toFixed(2));
    const accountNumber = generateAccountNumber();
    const invoiceNumber = invoicePrefix ? `${invoicePrefix}-${accountNumber}` : accountNumber;
    
    const record = {
        invoiceNumber,
        accountNumber,
        customerName: customerData.customerName,
        amount,
        invoiceDate: formatDateForBIF(invoiceDate),
        dueDate: formatDateForBIF(dueDate),
        lines: [],
        // Include generated customer data for frontend display
        generatedCustomerData: {
            address1: customerData.address1,
            address2: customerData.address2,
            city: customerData.city,
            state: customerData.state,
            zipcode: customerData.zipcode,
            phone: customerData.phone,
            email: customerData.email
        }
    };
    
    // Invoice Header (IH)
    const ihParts = [
        '7~IH',
        '8~N',
        `9~${invoiceFormatGuid}`,
        `10~${invoiceNumber}`,
        `11~${formatDateForBIF(invoiceDate)}`,
        `12~${formatDateForBIF(dueDate)}`,
        `13~${amount.toFixed(2)}`,
        `252~${invoiceTypeId}`
    ];
    
    // Add invoice header fields
    Object.entries(invoiceHeaderFields || {}).forEach(([fieldName, fieldValue]) => {
        const fieldId = getInvoiceHeaderFieldId(fieldName);
        if (fieldId) {
            ihParts.push(`${fieldId}~${fieldValue}`);
        }
    });
    
    record.lines.push(ihParts.join('|'));
    
    // Customer Record (CR) with comprehensive fake data auto-populated
    const crParts = [
        '58~CR',
        `59~${accountNumber}`,
        `60~${customerData.customerName}`,
        `61~${customerData.address1}`, // Address1
        `63~${customerData.city}`, // City
        `64~${customerData.state}`, // State
        `65~${customerData.zipcode}`, // Zip
        `66~${customerData.phone}`, // Phone
        `67~${customerData.email}` // EmailAddress
    ];
    
    // Add Address2 if it exists
    if (customerData.address2) {
        crParts.push(`62~${customerData.address2}`);
    }
    
    // Add any additional customer fields from configuration (these can override auto-generated values)
    Object.entries(customerFields || {}).forEach(([fieldName, fieldValue]) => {
        const fieldId = getCustomerFieldId(fieldName);
        if (fieldId) {
            // Check if this field was already added by fake data
            const existingIndex = crParts.findIndex(part => part.startsWith(`${fieldId}~`));
            if (existingIndex >= 0) {
                // Replace with configured value
                crParts[existingIndex] = `${fieldId}~${fieldValue}`;
            } else {
                // Add new field
                crParts.push(`${fieldId}~${fieldValue}`);
            }
        }
    });
    
    record.lines.push(crParts.join('|'));
    
    // Invoice Detail (ID)
    record.lines.push('70~ID');
    
    return record;
}

// Generate invoice lines with individual modifications applied
function generateInvoiceLinesWithModifications(invoice, index, config, modifications) {
    const {
        invoiceTypeId,
        invoiceFormatGuid,
        customerFields,
        invoiceHeaderFields
    } = config;
    
    const lines = [];
    
    // Invoice Header (IH) with modifications
    const ihParts = [
        '7~IH',
        '8~N',
        `9~${invoiceFormatGuid}`,
        `10~${invoice.invoiceNumber}`,
        `11~${formatDateForBIF(invoice.invoiceDate)}`,
        `12~${formatDateForBIF(invoice.dueDate)}`,
        `13~${invoice.amount.toFixed(2)}`,
        `252~${invoiceTypeId}`
    ];
    
    // Add original invoice header fields
    Object.entries(invoiceHeaderFields || {}).forEach(([fieldName, fieldValue]) => {
        const fieldId = getInvoiceHeaderFieldId(fieldName);
        if (fieldId) {
            ihParts.push(`${fieldId}~${fieldValue}`);
        }
    });
    
    // Add modified invoice header fields
    const modifiedHeaderFields = modifications.invoiceHeaderFields || {};
    Object.entries(modifiedHeaderFields).forEach(([fieldName, fieldValue]) => {
        const fieldId = getInvoiceHeaderFieldId(fieldName);
        if (fieldId) {
            // Remove any existing entry for this field and add the modified one
            const existingIndex = ihParts.findIndex(part => part.startsWith(`${fieldId}~`));
            if (existingIndex >= 0) {
                ihParts[existingIndex] = `${fieldId}~${fieldValue}`;
            } else {
                ihParts.push(`${fieldId}~${fieldValue}`);
            }
        }
    });
    
    // Add additional header fields that were added individually
    const additionalHeaderFields = modifications.additionalHeaderFields || {};
    Object.entries(additionalHeaderFields).forEach(([fieldName, fieldValue]) => {
        const fieldId = getInvoiceHeaderFieldId(fieldName);
        if (fieldId) {
            ihParts.push(`${fieldId}~${fieldValue}`);
        }
    });
    
    lines.push(ihParts.join('|'));
    
    // Customer Record (CR) with modifications and fake data
    // Generate fresh fake customer data for this invoice
    const customerData = generateFakeCustomerData();
    
    const crParts = [
        '58~CR',
        `59~${invoice.accountNumber}`,
        `60~${invoice.customerName}`,
        `61~${customerData.address1}`, // Address1
        `63~${customerData.city}`, // City
        `64~${customerData.state}`, // State
        `65~${customerData.zipcode}`, // Zip
        `66~${customerData.phone}`, // Phone
        `67~${customerData.email}` // EmailAddress
    ];
    
    // Add Address2 if it exists
    if (customerData.address2) {
        crParts.push(`62~${customerData.address2}`);
    }
    
    // Add original customer fields
    Object.entries(customerFields || {}).forEach(([fieldName, fieldValue]) => {
        const fieldId = getCustomerFieldId(fieldName);
        if (fieldId) {
            // Check if this field was already added by fake data
            const existingIndex = crParts.findIndex(part => part.startsWith(`${fieldId}~`));
            if (existingIndex >= 0) {
                // Replace with configured value
                crParts[existingIndex] = `${fieldId}~${fieldValue}`;
            } else {
                // Add new field
                crParts.push(`${fieldId}~${fieldValue}`);
            }
        }
    });
    
    // Add modified customer fields
    const modifiedCustomerFields = modifications.customerFields || {};
    Object.entries(modifiedCustomerFields).forEach(([fieldName, fieldValue]) => {
        const fieldId = getCustomerFieldId(fieldName);
        if (fieldId) {
            // Remove any existing entry for this field and add the modified one
            const existingIndex = crParts.findIndex(part => part.startsWith(`${fieldId}~`));
            if (existingIndex >= 0) {
                crParts[existingIndex] = `${fieldId}~${fieldValue}`;
            } else {
                crParts.push(`${fieldId}~${fieldValue}`);
            }
        }
    });
    
    // Add customer record fields (new fields that can be added to individual invoices)
    const customerRecordFields = modifications.customerRecordFields || {};
    Object.entries(customerRecordFields).forEach(([fieldName, fieldValue]) => {
        const fieldId = getCustomerFieldId(fieldName);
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
    
    // Invoice Detail (ID)
    lines.push('70~ID');
    
    return lines;
}

// Generate file header
function generateFileHeader(numInvoices, totalAmount, billerGuid, fileReference, currentDate) {
    const headerParts = [
        '1~FH',
        `2~${billerGuid}`
    ];
    
    if (fileReference) {
        headerParts.push(`3~${fileReference}`);
    }
    
    headerParts.push(
        `4~${currentDate}`,
        `5~${numInvoices}`,
        `6~${totalAmount.toFixed(2)}`
    );
    
    return headerParts.join('|');
}

// Utility functions
function generateAccountNumber() {
    return Math.floor(Math.random() * 900000000000) + 100000000000;
}

// Real-time fake data generators
function generateRandomName() {
    // Algorithmic name generation using common patterns
    const consonants = 'bcdfghjklmnpqrstvwxyz';
    const vowels = 'aeiou';
    
    function generateSyllable() {
        const patterns = [
            () => consonants[Math.floor(Math.random() * consonants.length)] + vowels[Math.floor(Math.random() * vowels.length)],
            () => consonants[Math.floor(Math.random() * consonants.length)] + vowels[Math.floor(Math.random() * vowels.length)] + consonants[Math.floor(Math.random() * consonants.length)],
            () => vowels[Math.floor(Math.random() * vowels.length)] + consonants[Math.floor(Math.random() * consonants.length)]
        ];
        return patterns[Math.floor(Math.random() * patterns.length)]();
    }
    
    function generateName() {
        const syllableCount = Math.random() < 0.7 ? 2 : Math.random() < 0.9 ? 3 : 4;
        let name = '';
        for (let i = 0; i < syllableCount; i++) {
            name += generateSyllable();
        }
        // Capitalize first letter
        return name.charAt(0).toUpperCase() + name.slice(1);
    }
    
    return {
        firstName: generateName(),
        lastName: generateName()
    };
}

function generateRandomAddress() {
    // Generate street number (1-9999)
    const streetNumber = Math.floor(Math.random() * 9999) + 1;
    
    // Generate street name algorithmically
    const streetPrefixes = ['North', 'South', 'East', 'West', 'New', 'Old', 'Little', 'Big'];
    const streetRoots = ['Oak', 'Maple', 'Cedar', 'Pine', 'Elm', 'Rose', 'Hill', 'Lake', 'River', 'Stone', 'Garden', 'Spring', 'Valley', 'Ridge', 'Brook', 'Wood', 'Field', 'View', 'Park', 'Forest'];
    const streetSuffixes = ['St', 'Ave', 'Rd', 'Dr', 'Ln', 'Ct', 'Blvd', 'Way', 'Pl', 'Cir', 'Pkwy', 'Trail', 'Loop', 'Terrace', 'Grove'];
    
    let streetName = '';
    
    // Sometimes add prefix (30% chance)
    if (Math.random() < 0.3) {
        streetName += streetPrefixes[Math.floor(Math.random() * streetPrefixes.length)] + ' ';
    }
    
    // Always add root
    streetName += streetRoots[Math.floor(Math.random() * streetRoots.length)];
    
    // Always add suffix
    const suffix = streetSuffixes[Math.floor(Math.random() * streetSuffixes.length)];
    streetName += ' ' + suffix;
    
    const address1 = `${streetNumber} ${streetName}`;
    
    // Generate address2 sometimes (20% chance)
    let address2 = '';
    if (Math.random() < 0.2) {
        const aptTypes = ['Apt', 'Suite', 'Unit', '#'];
        const aptType = aptTypes[Math.floor(Math.random() * aptTypes.length)];
        const aptNumber = Math.floor(Math.random() * 999) + 1;
        address2 = `${aptType} ${aptNumber}`;
    }
    
    return { address1, address2 };
}

function generateRandomCity() {
    // Algorithmic city generation
    const cityPrefixes = ['New', 'Old', 'North', 'South', 'East', 'West', 'Fort', 'Mount', 'Lake', 'Port', 'Saint'];
    const cityRoots = ['field', 'town', 'ville', 'burg', 'ford', 'land', 'wood', 'dale', 'worth', 'ridge', 'view', 'side', 'haven', 'creek'];
    const cityBases = ['Spring', 'River', 'Hill', 'Valley', 'Oak', 'Pine', 'Rose', 'Cedar', 'Stone', 'Garden', 'Forest', 'Meadow'];
    
    let city = '';
    
    // Method 1: Prefix + Base + Root (40%)
    if (Math.random() < 0.4) {
        city = cityPrefixes[Math.floor(Math.random() * cityPrefixes.length)] + ' ';
        city += cityBases[Math.floor(Math.random() * cityBases.length)];
        city += cityRoots[Math.floor(Math.random() * cityRoots.length)];
    }
    // Method 2: Base + Root (40%)
    else if (Math.random() < 0.8) {
        city = cityBases[Math.floor(Math.random() * cityBases.length)];
        city += cityRoots[Math.floor(Math.random() * cityRoots.length)];
    }
    // Method 3: Just generated name (20%)
    else {
        const name = generateRandomName();
        city = name.firstName + cityRoots[Math.floor(Math.random() * cityRoots.length)];
    }
    
    return city;
}

function generateRandomState() {
    // Generate realistic 2-letter state codes
    const stateCodes = [
        'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
        'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
        'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
        'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
        'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
    ];
    return stateCodes[Math.floor(Math.random() * stateCodes.length)];
}

function generateRandomZipcode() {
    // Generate 5-digit zipcode
    return String(Math.floor(Math.random() * 90000) + 10000);
}

function generateRandomPhone() {
    // Generate realistic US phone number
    const areaCode = Math.floor(Math.random() * 800) + 200; // Avoid 0, 1 starts
    const exchange = Math.floor(Math.random() * 800) + 200; // Avoid 0, 1 starts  
    const number = Math.floor(Math.random() * 9000) + 1000; // 4 digits
    return `(${areaCode}) ${exchange}-${number}`;
}

function generateRandomEmail(firstName, lastName) {
    // Generate email based on name with common patterns
    const domains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'example.com', 'email.com'];
    const domain = domains[Math.floor(Math.random() * domains.length)];
    
    const patterns = [
        `${firstName.toLowerCase()}.${lastName.toLowerCase()}`,
        `${firstName.toLowerCase()}${lastName.toLowerCase()}`,
        `${firstName.toLowerCase()}_${lastName.toLowerCase()}`,
        `${firstName.toLowerCase()}${Math.floor(Math.random() * 99)}`,
        `${firstName.toLowerCase().charAt(0)}${lastName.toLowerCase()}`,
        `${firstName.toLowerCase()}${lastName.toLowerCase().charAt(0)}${Math.floor(Math.random() * 999)}`
    ];
    
    const username = patterns[Math.floor(Math.random() * patterns.length)];
    return `${username}@${domain}`;
}

// Comprehensive fake customer data generator using real-time generation
function generateFakeCustomerData() {
    const nameData = generateRandomName();
    const addressData = generateRandomAddress();
    const city = generateRandomCity();
    const state = generateRandomState();
    const zipcode = generateRandomZipcode();
    const phone = generateRandomPhone();
    const email = generateRandomEmail(nameData.firstName, nameData.lastName);
    
    return {
        customerName: `${nameData.firstName} ${nameData.lastName}`,
        firstName: nameData.firstName,
        lastName: nameData.lastName,
        address1: addressData.address1,
        address2: addressData.address2,
        city: city,
        state: state,
        zipcode: zipcode,
        phone: phone,
        email: email
    };
}

function getRandomCustomerName() {
    // Keep this function for backward compatibility, but now it generates full fake data
    const customerData = generateFakeCustomerData();
    return customerData.customerName;
}

// Format date for BIF file (MM/DD/YYYY format)
function formatDateForBIF(dateInput) {
    if (!dateInput) return '';
    
    let date;
    if (dateInput instanceof Date) {
        date = dateInput;
    } else if (typeof dateInput === 'string') {
        // If it's already in MM/DD/YYYY format, return as is
        if (dateInput.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
            return dateInput;
        }
        
        // If it's in YYYY-MM-DD format, convert
        if (dateInput.match(/^\d{4}-\d{2}-\d{2}$/)) {
            const [year, month, day] = dateInput.split('-');
            return `${month}/${day}/${year}`;
        }
        
        // Try to parse as Date
        date = new Date(dateInput);
    } else {
        date = new Date(dateInput);
    }
    
    if (isNaN(date.getTime())) {
        console.warn('Invalid date for BIF formatting:', dateInput);
        return '';
    }
    
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    
    return `${month}/${day}/${year}`;
}

// Field ID mappings (from original Python code)
function getInvoiceHeaderFieldId(fieldName) {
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

function getCustomerFieldId(fieldName) {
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

// Upload BIF file to InvoiceCloud
async function handleUploadBIF(data, sendResponse) {
    try {
        const { apiKey, content } = data;
        
        if (!apiKey) {
            sendResponse({ success: false, error: 'API key is required' });
            return;
        }
        
        const encodedApiKey = btoa(apiKey);
        const encodedContent = btoa(content);
        
        const response = await fetch('https://www.invoicecloud.com/api/v1/invoicing/uploadInvoiceFile', {
            method: 'POST',
            headers: {
                'Authorization': `Basic ${encodedApiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                FileContents: encodedContent
            })
        });
        
        if (response.ok) {
            const result = await response.json();
            sendResponse({
                success: true,
                data: result
            });
        } else {
            const errorText = await response.text();
            sendResponse({
                success: false,
                error: `HTTP ${response.status}: ${errorText}`
            });
        }
    } catch (error) {
        console.error('Upload error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Generate BIF and upload on-demand (for large files)
async function handleGenerateBIFForUpload(data, sendResponse) {
    try {
        const { generationParams, apiKey } = data;

        console.log('Generating BIF on-demand for upload');

        if (!apiKey) {
            sendResponse({ success: false, error: 'API key is required' });
            return;
        }

        const {
            billerGuid,
            fileReference,
            invoiceTypeId,
            invoicePrefix,
            invoiceFormatGuid,
            numInvoices,
            minAmount,
            maxAmount,
            invoiceDate,
            dueDate,
            customerFields,
            invoiceHeaderFields,
            invoiceModifications
        } = generationParams;

        // Regenerate invoice records
        const records = [];
        let totalAmount = 0;

        for (let i = 0; i < numInvoices; i++) {
            const invoice = generateInvoiceRecord(i, {
                invoiceTypeId,
                invoicePrefix,
                invoiceFormatGuid,
                minAmount,
                maxAmount,
                invoiceDate,
                dueDate,
                customerFields,
                invoiceHeaderFields
            });

            // Apply modifications
            const invoiceKey = `${i}`;
            const modifications = invoiceModifications && invoiceModifications[invoiceKey] ? invoiceModifications[invoiceKey] : {};

            if (Object.keys(modifications).length > 0) {
                if (modifications.amount !== undefined) invoice.amount = modifications.amount;
                if (modifications.customerName !== undefined) invoice.customerName = modifications.customerName;
                if (modifications.invoiceDate !== undefined) invoice.invoiceDate = formatDateForBIF(modifications.invoiceDate);
                if (modifications.dueDate !== undefined) invoice.dueDate = formatDateForBIF(modifications.dueDate);

                invoice.lines = generateInvoiceLinesWithModifications(invoice, i, {
                    invoiceTypeId,
                    invoiceFormatGuid,
                    customerFields,
                    invoiceHeaderFields
                }, modifications);
            }

            records.push(invoice);
            totalAmount += invoice.amount;
        }

        // Generate file header
        const currentDate = formatDateForBIF(new Date());
        const header = generateFileHeader(numInvoices, totalAmount, billerGuid, fileReference, currentDate);

        // Create BIF file content
        let bifContent = header + '\n';
        records.forEach(record => {
            record.lines.forEach(line => {
                bifContent += line + '\n';
            });
        });

        console.log('BIF generated, now uploading to InvoiceCloud...');

        // Now upload the generated content
        const encodedApiKey = btoa(apiKey);
        const encodedContent = btoa(bifContent);

        const response = await fetch('https://www.invoicecloud.com/api/v1/invoicing/uploadInvoiceFile', {
            method: 'POST',
            headers: {
                'Authorization': `Basic ${encodedApiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                FileContents: encodedContent
            })
        });

        if (response.ok) {
            const result = await response.json();
            console.log('Upload successful:', result);
            sendResponse({
                success: true,
                data: result
            });
        } else {
            const errorText = await response.text();
            sendResponse({
                success: false,
                error: `HTTP ${response.status}: ${errorText}`
            });
        }

    } catch (error) {
        console.error('Generate BIF for upload error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Upload single invoice
async function handleUploadSingleInvoice(data, sendResponse) {
    try {
        console.log('Uploading single invoice with data:', data);
        const { apiKey, customerRecord, invoiceHeaderRecord, invoiceDetailRecords } = data;
        
        if (!apiKey || !customerRecord || !invoiceHeaderRecord || !invoiceDetailRecords) {
            sendResponse({ 
                success: false, 
                error: 'API key and all invoice records (CustomerRecord, InvoiceHeaderRecord, InvoiceDetailRecords) are required' 
            });
            return;
        }
        
        const encodedApiKey = btoa(apiKey);
        console.log('Making single invoice upload request to InvoiceCloud...');
        
        const requestData = {
            CustomerRecord: customerRecord,
            InvoiceHeaderRecord: invoiceHeaderRecord,
            InvoiceDetailRecords: invoiceDetailRecords
        };
        
        console.log('Upload request data:', requestData);
        
        // Try with fetch first, fallback to XMLHttpRequest if needed
        try {
            const response = await fetch('https://www.invoicecloud.com/api/v1/invoicing/invoice', {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${encodedApiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestData)
            });
            
            console.log('Single invoice upload response status:', response.status);
            
            if (response.ok) {
                const result = await response.json();
                console.log('Single invoice upload response data:', result);
                
                sendResponse({
                    success: true,
                    data: {
                        message: result.message || 'Invoice uploaded successfully',
                        Guid: result.Guid || '',
                        success: result.success || 'True'
                    }
                });
            } else {
                const responseText = await response.text();
                console.error('Single invoice upload error response:', responseText);
                
                try {
                    const errorResult = JSON.parse(responseText);
                    sendResponse({
                        success: false,
                        error: errorResult.message || errorResult.Message || `HTTP ${response.status}: ${response.statusText}`
                    });
                } catch (parseError) {
                    sendResponse({
                        success: false,
                        error: `HTTP ${response.status}: ${response.statusText} - ${responseText}`
                    });
                }
            }
        } catch (fetchError) {
            console.log('Fetch failed for single invoice upload, trying XMLHttpRequest:', fetchError.message);
            
            // Fallback to XMLHttpRequest
            const xhr = new XMLHttpRequest();
            xhr.open('POST', 'https://www.invoicecloud.com/api/v1/invoicing/invoice');
            xhr.setRequestHeader('Authorization', `Basic ${encodedApiKey}`);
            xhr.setRequestHeader('Content-Type', 'application/json');
            
            xhr.onload = function() {
                console.log('XHR single invoice upload response status:', xhr.status);
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        const result = JSON.parse(xhr.responseText);
                        console.log('XHR single invoice upload response data:', result);
                        
                        sendResponse({
                            success: true,
                            data: {
                                message: result.message || 'Invoice uploaded successfully',
                                Guid: result.Guid || '',
                                success: result.success || 'True'
                            }
                        });
                    } catch (parseError) {
                        sendResponse({
                            success: false,
                            error: `Failed to parse response: ${parseError.message}`
                        });
                    }
                } else {
                    try {
                        const errorResult = JSON.parse(xhr.responseText);
                        sendResponse({
                            success: false,
                            error: errorResult.message || errorResult.Message || `HTTP ${xhr.status}: ${xhr.statusText}`
                        });
                    } catch (parseError) {
                        sendResponse({
                            success: false,
                            error: `HTTP ${xhr.status}: ${xhr.statusText} - ${xhr.responseText}`
                        });
                    }
                }
            };
            
            xhr.onerror = function() {
                sendResponse({
                    success: false,
                    error: `Network request failed: ${xhr.statusText || 'Unknown error'}`
                });
            };
            
            xhr.send(JSON.stringify(requestData));
        }
    } catch (error) {
        console.error('Single invoice upload error:', error);
        sendResponse({
            success: false,
            error: `Upload error: ${error.message}`
        });
    }
}

// Handle file download
async function handleDownloadFile(data, sendResponse) {
    try {
        const { filename, content } = data;
        
        // Ensure filename has .bif extension
        const bifFilename = filename.endsWith('.BIF') || filename.endsWith('.bif') 
            ? filename 
            : filename + '.BIF';
        
        // Convert content to data URL with proper MIME type for BIF files
        const dataUrl = 'data:application/octet-stream;charset=utf-8,' + encodeURIComponent(content);
        
        const downloadId = await chrome.downloads.download({
            url: dataUrl,
            filename: bifFilename,
            saveAs: false  // Don't show save dialog, use default downloads folder
        });
        
        sendResponse({
            success: true,
            data: { downloadId, filename: bifFilename }
        });
    } catch (error) {
        console.error('Download error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Generate BIF and download on-demand (for large files)
async function handleGenerateBIFForDownload(data, sendResponse) {
    try {
        const { generationParams, filename } = data;

        console.log('Generating BIF on-demand for download:', filename);

        const {
            billerGuid,
            fileReference,
            invoiceTypeId,
            invoicePrefix,
            invoiceFormatGuid,
            numInvoices,
            minAmount,
            maxAmount,
            invoiceDate,
            dueDate,
            customerFields,
            invoiceHeaderFields,
            invoiceModifications
        } = generationParams;

        // Regenerate invoice records with the same logic as handleGenerateBIF
        const records = [];
        let totalAmount = 0;

        for (let i = 0; i < numInvoices; i++) {
            const invoice = generateInvoiceRecord(i, {
                invoiceTypeId,
                invoicePrefix,
                invoiceFormatGuid,
                minAmount,
                maxAmount,
                invoiceDate,
                dueDate,
                customerFields,
                invoiceHeaderFields
            });

            // Apply individual invoice modifications if they exist
            const invoiceKey = `${i}`;
            const modifications = invoiceModifications && invoiceModifications[invoiceKey] ? invoiceModifications[invoiceKey] : {};

            if (Object.keys(modifications).length > 0) {
                // Apply basic field modifications
                if (modifications.amount !== undefined) invoice.amount = modifications.amount;
                if (modifications.customerName !== undefined) invoice.customerName = modifications.customerName;
                if (modifications.invoiceDate !== undefined) invoice.invoiceDate = formatDateForBIF(modifications.invoiceDate);
                if (modifications.dueDate !== undefined) invoice.dueDate = formatDateForBIF(modifications.dueDate);

                // Regenerate invoice lines with modifications
                invoice.lines = generateInvoiceLinesWithModifications(invoice, i, {
                    invoiceTypeId,
                    invoiceFormatGuid,
                    customerFields,
                    invoiceHeaderFields
                }, modifications);
            }

            records.push(invoice);
            totalAmount += invoice.amount;
        }

        // Generate file header
        const currentDate = formatDateForBIF(new Date());
        const header = generateFileHeader(numInvoices, totalAmount, billerGuid, fileReference, currentDate);

        // Create BIF file content
        let bifContent = header + '\n';
        records.forEach(record => {
            record.lines.forEach(line => {
                bifContent += line + '\n';
            });
        });

        // Ensure filename has .bif extension
        const bifFilename = filename.endsWith('.BIF') || filename.endsWith('.bif')
            ? filename
            : filename + '.BIF';

        // Convert content to data URL and trigger download
        const dataUrl = 'data:application/octet-stream;charset=utf-8,' + encodeURIComponent(bifContent);

        const downloadId = await chrome.downloads.download({
            url: dataUrl,
            filename: bifFilename,
            saveAs: false
        });

        console.log('BIF generated and download started:', downloadId);

        sendResponse({
            success: true,
            data: { downloadId, filename: bifFilename, size: bifContent.length }
        });

    } catch (error) {
        console.error('Generate BIF for download error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Save settings
async function handleSaveSettings(data, sendResponse) {
    try {
        await chrome.storage.local.set({
            [STORAGE_KEYS.SETTINGS]: data
        });
        
        sendResponse({ success: true });
    } catch (error) {
        console.error('Save settings error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Load settings
async function handleLoadSettings(sendResponse) {
    try {
        const result = await chrome.storage.local.get([
            STORAGE_KEYS.SETTINGS,
            STORAGE_KEYS.RECENT_GUIDS,
            STORAGE_KEYS.BILLER_NAMES,
            STORAGE_KEYS.CUSTOMER_FIELDS,
            STORAGE_KEYS.INVOICE_HEADER_FIELDS,
            STORAGE_KEYS.LAST_GENERATED_FILE,
            STORAGE_KEYS.BILLER_DATA,
            STORAGE_KEYS.API_KEYS,
            STORAGE_KEYS.CACHED_CRM_DATA
        ]);
        
        sendResponse({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('Load settings error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Add recent GUID
async function handleAddRecentGuid(data, sendResponse) {
    try {
        const { guid, billerName } = data;
        
        const result = await chrome.storage.local.get([
            STORAGE_KEYS.RECENT_GUIDS,
            STORAGE_KEYS.BILLER_NAMES
        ]);
        
        let recentGuids = result[STORAGE_KEYS.RECENT_GUIDS] || [];
        let billerNames = result[STORAGE_KEYS.BILLER_NAMES] || {};
        
        // Remove existing occurrence
        recentGuids = recentGuids.filter(g => g !== guid);
        
        // Add to beginning
        recentGuids.unshift(guid);
        
        // Keep only last 10
        recentGuids = recentGuids.slice(0, 10);
        
        // Store biller name if provided
        if (billerName) {
            billerNames[guid] = billerName;
        }
        
        await chrome.storage.local.set({
            [STORAGE_KEYS.RECENT_GUIDS]: recentGuids,
            [STORAGE_KEYS.BILLER_NAMES]: billerNames
        });
        
        sendResponse({ success: true });
    } catch (error) {
        console.error('Add recent GUID error:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Update biller name
async function updateBillerName(guid, billerName) {
    try {
        const result = await chrome.storage.local.get([STORAGE_KEYS.BILLER_NAMES]);
        const billerNames = result[STORAGE_KEYS.BILLER_NAMES] || {};
        
        billerNames[guid] = billerName;
        
        await chrome.storage.local.set({
            [STORAGE_KEYS.BILLER_NAMES]: billerNames
        });
    } catch (error) {
        console.error('Update biller name error:', error);
    }
}

// Extract biller data from CRM page
async function handleExtractFromCRM(sendResponse) {
    try {
        console.log('Starting CRM extraction...');
        
        // Clear any cached CRM data to force fresh extraction
        await chrome.storage.local.remove([STORAGE_KEYS.CACHED_CRM_DATA]);
        console.log('Cleared cached CRM data');
        
        // First try to get the currently active tab
        const [activeTab] = await chrome.tabs.query({
            active: true,
            currentWindow: true
        });
        
        console.log('Active tab:', activeTab?.url);
        
        // Check if active tab is a CRM page
        const isCrmTab = activeTab && activeTab.url && activeTab.url.includes('invoicecloud.com/crm/');
        
        if (!isCrmTab) {
            // Look for any CRM tabs
            const crmTabs = await chrome.tabs.query({
                url: ['https://*.invoicecloud.com/crm/*']
            });
            
            if (crmTabs.length === 0) {
                sendResponse({
                    success: false,
                    error: 'No InvoiceCloud CRM tabs found. Please open a CRM page (*.invoicecloud.com/crm/*) and navigate to a biller.'
                });
                return;
            }
            
            sendResponse({
                success: false,
                error: 'Please make sure the CRM tab is active and you are viewing a biller page, then try again.'
            });
            return;
        }
        
        console.log('Active tab is a CRM page, proceeding with extraction...');
        
        try {
            // Force fresh content script injection
            console.log('Injecting fresh content script...');
            await chrome.scripting.executeScript({
                target: { tabId: activeTab.id },
                files: ['js/content-script.js']
            });
            console.log('Content script injected successfully');
            
            // Wait for script to initialize
            await new Promise(resolve => setTimeout(resolve, 1500));
            
            console.log('Sending extractBillerData message...');
            
            // Send message to content script with timeout
            const result = await Promise.race([
                chrome.tabs.sendMessage(activeTab.id, {
                    action: 'extractBillerData'
                }),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('Timeout after 15 seconds')), 15000)
                )
            ]);
            
            console.log(`Received result from active tab ${activeTab.id}:`, result);
            
            if (result && result.success) {
                console.log('✅ Successfully extracted from active CRM tab:', result.data);
                // Store the extracted data
                await storeBillerData(result.data);
                sendResponse({
                    success: true,
                    data: result.data
                });
                return;
            } else if (result) {
                sendResponse({
                    success: false,
                    error: result.error
                });
                return;
            }
        } catch (tabError) {
            console.log(`❌ Active tab extraction failed:`, tabError.message);
            sendResponse({
                success: false,
                error: `Failed to extract from active CRM tab: ${tabError.message}. Please ensure you are on a CRM page with biller information visible.`
            });
            return;
        }
        
        // If we get here, extraction failed
        sendResponse({
            success: false,
            error: 'Failed to extract data from the active CRM tab. Please ensure you are on a CRM page with biller information visible.'
        });
        
    } catch (error) {
        console.error('❌ CRM extraction error:', error);
        sendResponse({
            success: false,
            error: `Failed to extract from CRM: ${error.message}`
        });
    }
}

// Cache extracted biller data from content script
async function handleCacheExtractedBiller(data, sendResponse) {
    try {
        await storeBillerData(data);
        console.log('Cached biller data from CRM:', data);
        sendResponse({ success: true });
    } catch (error) {
        console.error('Failed to cache biller data:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// Store biller data
async function storeBillerData(data) {
    try {
        const result = await chrome.storage.local.get([
            STORAGE_KEYS.BILLER_DATA,
            STORAGE_KEYS.RECENT_GUIDS,
            STORAGE_KEYS.BILLER_NAMES
        ]);
        
        const billerData = result[STORAGE_KEYS.BILLER_DATA] || {};
        const recentGuids = result[STORAGE_KEYS.RECENT_GUIDS] || [];
        const billerNames = result[STORAGE_KEYS.BILLER_NAMES] || {};
        
        // Store biller data
        billerData[data.billerGuid] = {
            ...data,
            addedAt: new Date().toISOString()
        };
        
        // Add to recent GUIDs if not already there
        const guid = data.billerGuid;
        const filteredGuids = recentGuids.filter(g => g !== guid);
        filteredGuids.unshift(guid);
        const updatedGuids = filteredGuids.slice(0, 10); // Keep only last 10
        
        // Store biller name
        billerNames[guid] = data.billerName;
        
        await chrome.storage.local.set({
            [STORAGE_KEYS.BILLER_DATA]: billerData,
            [STORAGE_KEYS.RECENT_GUIDS]: updatedGuids,
            [STORAGE_KEYS.BILLER_NAMES]: billerNames
        });
    } catch (error) {
        console.error('Failed to store biller data:', error);
        throw error;
    }
}

// Get all biller data
async function handleGetBillerData(sendResponse) {
    try {
        const result = await chrome.storage.local.get([
            STORAGE_KEYS.BILLER_DATA,
            STORAGE_KEYS.API_KEYS
        ]);
        
        const billerData = result[STORAGE_KEYS.BILLER_DATA] || {};
        const apiKeys = result[STORAGE_KEYS.API_KEYS] || {};
        
        // Combine biller data with masked API keys
        const combinedData = {};
        Object.entries(billerData).forEach(([guid, data]) => {
            combinedData[guid] = {
                ...data,
                hasApiKey: !!apiKeys[guid],
                apiKeyMasked: apiKeys[guid] ? maskApiKey(apiKeys[guid]) : null
            };
        });
        
        sendResponse({
            success: true,
            data: combinedData
        });
    } catch (error) {
        console.error('Failed to get biller data:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Save biller with API key
async function handleSaveBillerWithApiKey(data, sendResponse) {
    try {
        const { billerGuid, apiKey } = data;
        
        if (!billerGuid || !apiKey) {
            sendResponse({
                success: false,
                error: 'BillerGUID and API key are required'
            });
            return;
        }
        
        // Store encrypted API key
        const result = await chrome.storage.local.get([STORAGE_KEYS.API_KEYS]);
        const apiKeys = result[STORAGE_KEYS.API_KEYS] || {};
        
        apiKeys[billerGuid] = apiKey; // Chrome storage is already encrypted
        
        await chrome.storage.local.set({
            [STORAGE_KEYS.API_KEYS]: apiKeys
        });
        
        sendResponse({ success: true });
    } catch (error) {
        console.error('Failed to save API key:', error);
        sendResponse({
            success: false,
            error: error.message
        });
    }
}

// Mask API key for display
function maskApiKey(apiKey) {
    if (!apiKey || apiKey.length < 8) return '****';
    return apiKey.substring(0, 4) + '*'.repeat(apiKey.length - 8) + apiKey.substring(apiKey.length - 4);
}

// Delete biller and associated data
async function handleDeleteBiller(data, sendResponse) {
    try {
        const { guid } = data;
        
        if (!guid) {
            sendResponse({ success: false, error: 'GUID is required' });
            return;
        }
        
        const result = await chrome.storage.local.get([
            STORAGE_KEYS.BILLER_DATA,
            STORAGE_KEYS.RECENT_GUIDS,
            STORAGE_KEYS.BILLER_NAMES,
            STORAGE_KEYS.API_KEYS
        ]);
        
        const billerData = result[STORAGE_KEYS.BILLER_DATA] || {};
        const recentGuids = result[STORAGE_KEYS.RECENT_GUIDS] || [];
        const billerNames = result[STORAGE_KEYS.BILLER_NAMES] || {};
        const apiKeys = result[STORAGE_KEYS.API_KEYS] || {};
        
        // Remove from all storage locations
        delete billerData[guid];
        delete billerNames[guid];
        delete apiKeys[guid];
        const updatedRecentGuids = recentGuids.filter(g => g !== guid);
        
        await chrome.storage.local.set({
            [STORAGE_KEYS.BILLER_DATA]: billerData,
            [STORAGE_KEYS.RECENT_GUIDS]: updatedRecentGuids,
            [STORAGE_KEYS.BILLER_NAMES]: billerNames,
            [STORAGE_KEYS.API_KEYS]: apiKeys
        });
        
        console.log('Deleted biller:', guid);
        sendResponse({ success: true });
    } catch (error) {
        console.error('Failed to delete biller:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// Get API key for a specific biller
async function handleGetApiKey(data, sendResponse) {
    try {
        const { billerGuid } = data;
        
        if (!billerGuid) {
            sendResponse({ success: false, error: 'BillerGUID is required' });
            return;
        }
        
        const result = await chrome.storage.local.get([STORAGE_KEYS.API_KEYS]);
        const apiKeys = result[STORAGE_KEYS.API_KEYS] || {};
        
        const apiKey = apiKeys[billerGuid];
        
        if (apiKey) {
            sendResponse({
                success: true,
                data: { apiKey }
            });
        } else {
            sendResponse({
                success: false,
                error: 'No API key found for this biller'
            });
        }
    } catch (error) {
        console.error('Failed to get API key:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// Clear all cached data for fresh CRM extraction
async function handleClearAllCacheForExtraction(sendResponse) {
    try {
        console.log('🧹 Clearing CRM cached data for fresh extraction...');
        
        // Only remove CRM-specific cached data, not saved biller data
        await chrome.storage.local.remove([
            STORAGE_KEYS.CACHED_CRM_DATA
        ]);
        
        console.log('✅ CRM cached data cleared for fresh extraction');
        sendResponse({ success: true });
    } catch (error) {
        console.error('❌ Failed to clear cached data:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// Error handling for unhandled promise rejections
self.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
});

console.log('InvoiceCloud BIF Generator background script loaded - v' + EXTENSION_VERSION); 