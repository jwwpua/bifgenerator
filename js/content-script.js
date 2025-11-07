// Content Script for InvoiceCloud CRM Page Data Extraction
// Runs on *.invoicecloud.com/crm/* pages

console.log('InvoiceCloud BIF Generator content script loaded on CRM page:', window.location.href);

// Function to extract biller information from the CRM page
function extractBillerData() {
    try {
        const extractionId = Math.random().toString(36).substr(2, 9);
        console.log(`🔍 Starting FRESH biller data extraction [${extractionId}]...`);
        console.log('🌐 Current URL:', window.location.href);
        console.log('📄 Document ready state:', document.readyState);
        console.log('⏰ Timestamp:', new Date().toISOString());
        console.log('🆔 Extraction ID:', extractionId);
        
        // Wait for any dynamic content to load
        if (document.readyState !== 'complete') {
            console.log('⏳ Document not fully loaded, waiting...');
            return { success: false, error: 'Page is still loading. Please wait and try again.' };
        }
        
        // Force complete DOM refresh - clear any potential cached queries
        console.log('🔄 Forcing complete DOM refresh...');
        document.querySelectorAll('*'); // Force DOM revalidation
        
        // Wait a bit for any dynamic content
        const now = Date.now();
        while (Date.now() - now < 50) {
            // Small busy wait to ensure DOM is stable
        }
        
        // Clear any potential caching by forcing fresh DOM queries with timestamp
        const billerInfoDiv = document.querySelector('#CrmSearchBaseInformation');
        console.log(`🎯 [${extractionId}] Found CrmSearchBaseInformation div:`, !!billerInfoDiv);
        
        if (!billerInfoDiv) {
            // Debug: Show what elements we can find
            const allIds = Array.from(document.querySelectorAll('[id]')).map(el => el.id);
            console.log(`🔍 [${extractionId}] Available elements with IDs:`, allIds.slice(0, 20));
            
            const crmElements = Array.from(document.querySelectorAll('[id*="Crm"], [class*="crm"], [class*="Crm"]'));
            console.log(`🔍 [${extractionId}] CRM-related elements:`, crmElements.map(el => ({ id: el.id, class: el.className })).slice(0, 10));
            
            return { success: false, error: 'CRM biller information not found on page. Make sure you are on a CRM page with a biller selected.' };
        }
        
        console.log(`📋 [${extractionId}] Biller info div content preview:`, billerInfoDiv.innerHTML.substring(0, 200) + '...');
        
        // Force fresh query every time - no caching
        const currentBillerLink = billerInfoDiv.querySelector('a[href*="invoicecloud.com"]');
        console.log(`🔗 [${extractionId}] Found biller link:`, !!currentBillerLink);
        
        if (currentBillerLink) {
            console.log(`🔗 [${extractionId}] Biller link href:`, currentBillerLink.href);
            console.log(`🔗 [${extractionId}] Biller link text:`, `"${currentBillerLink.textContent}"`);
        }
        
        if (!currentBillerLink) {
            return { success: false, error: 'Biller link not found. Please ensure a biller is selected in the CRM.' };
        }
        
        let billerName = currentBillerLink.textContent.trim();
        console.log(`📝 [${extractionId}] Raw biller name from CURRENT page:`, `"${billerName}"`);
        
        // Remove the "››" at the end if present
        billerName = billerName.replace(/\s*››\s*$/, '').trim();
        console.log(`🧹 [${extractionId}] Cleaned biller name:`, `"${billerName}"`);
        
        // Extract BillerGUID from the div - force fresh query every time
        const currentBillerGuidText = billerInfoDiv.querySelector('div[style*="font-size: 10px"]');
        console.log(`🆔 [${extractionId}] Found GUID text div:`, !!currentBillerGuidText);
        
        if (!currentBillerGuidText) {
            // Try alternative selectors - look for any div containing "BillerGUID"
            const allDivs = Array.from(billerInfoDiv.querySelectorAll('div'));
            let altGuidText = null;
            for (const div of allDivs) {
                if (div.textContent.includes('BillerGUID')) {
                    altGuidText = div;
                    break;
                }
            }
            console.log(`🆔 [${extractionId}] Found alternative GUID div:`, !!altGuidText);
            
            if (!altGuidText) {
                return { success: false, error: 'BillerGUID information not found. Please ensure biller details are visible.' };
            }
        }
        
        const guidTextElement = currentBillerGuidText || (() => {
            const allDivs = Array.from(billerInfoDiv.querySelectorAll('div'));
            for (const div of allDivs) {
                if (div.textContent.includes('BillerGUID')) {
                    return div;
                }
            }
            return null;
        })();
        
        const currentGuidText = guidTextElement.textContent;
        console.log(`🆔 [${extractionId}] Current GUID text content:`, `"${currentGuidText}"`);
        
        const guidMatch = currentGuidText.match(/BillerGUID:\s*([a-f0-9-]{36})/i);
        console.log(`🎯 [${extractionId}] GUID match result:`, guidMatch);
        
        if (!guidMatch) {
            console.log(`❌ [${extractionId}] GUID not found, text content was:`, currentGuidText);
            return { success: false, error: 'BillerGUID not found in expected format. Please ensure you are viewing biller details.' };
        }
        
        const billerGuid = guidMatch[1];
        console.log(`✅ [${extractionId}] Extracted FRESH GUID:`, billerGuid);
        
        // Check if this is a test/demo/dev/testing biller (requires space or hyphen before/after the word)
        const isTestOrDemo = /(\s|^|-)(test|demo|dev|testing)(\s|$|-)/i.test(billerName);
        console.log(`🧪 [${extractionId}] Is test/demo/dev/testing biller:`, isTestOrDemo, 'for name:', `"${billerName}"`);
        
        if (!isTestOrDemo) {
            return { 
                success: false, 
                error: `This biller "${billerName}" does not appear to be a test, demo, dev, or testing biller. Only billers with names containing "test", "demo", "dev", or "testing" (with proper word boundaries) are allowed.`,
                billerName,
                billerGuid
            };
        }
        
        // Extract BillerID if needed
        const billerIdMatch = currentGuidText.match(/BillerID:\s*(\d+)/i);
        const billerId = billerIdMatch ? billerIdMatch[1] : null;
        console.log(`🆔 [${extractionId}] Extracted BillerID:`, billerId);
        
        const result = {
            success: true,
            data: {
                billerName,
                billerGuid,
                billerId,
                sourceUrl: window.location.href,
                extractedAt: new Date().toISOString(),
                extractionId
            }
        };
        
        console.log(`✅ [${extractionId}] FRESH extraction successful:`, result);
        return result;
        
    } catch (error) {
        console.error('❌ Error extracting biller data:', error);
        return {
            success: false,
            error: `Error extracting biller data: ${error.message}`
        };
    }
}

// Listen for messages from the extension
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📨 Content script received message:', request);
    
    if (request.action === 'ping') {
        console.log('🏓 Ping received, responding...');
        sendResponse({ success: true, message: 'Content script is active' });
        return true;
    }
    
    if (request.action === 'extractBillerData') {
        console.log('🔄 Processing MANUAL extractBillerData request...');
        console.log('🕐 Request timestamp:', new Date().toISOString());
        
        // Force a small delay to ensure any dynamic content has loaded
        setTimeout(() => {
            const result = extractBillerData();
            console.log('📤 Sending FRESH response:', result);
            sendResponse(result);
        }, 100);
        
        return true; // Keep message channel open for async response
    }
    
    return false;
});

// Simplified auto-extraction - only cache if successful and not interfere with manual extraction
function attemptAutoExtraction() {
    console.log('🔄 Attempting background auto-extraction...');
    const result = extractBillerData();
    if (result.success) {
        console.log('✅ Auto-extraction successful, caching in background...');
        chrome.runtime.sendMessage({
            action: 'cacheExtractedBiller',
            data: result.data
        }).catch(error => {
            console.log('❌ Failed to send auto-extracted data to background:', error);
        });
    } else {
        console.log('❌ Auto-extraction failed:', result.error);
    }
}

// Only do auto-extraction once when page is fully loaded - but don't interfere with manual requests
if (document.readyState === 'complete') {
    setTimeout(attemptAutoExtraction, 2000);
} else {
    window.addEventListener('load', () => {
        setTimeout(attemptAutoExtraction, 2000);
    });
} 