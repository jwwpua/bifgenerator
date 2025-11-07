// Field Definitions for InvoiceCloud BIF Generator
// May 2025 - Field mappings and utilities

export const INVOICE_HEADER_FIELDS = {
    'TotalTaxAmount': {
        id: 14,
        description: 'Total amount of tax due on the invoice. 0 if no tax is due.',
        type: 'money'
    },
    'TotalDiscountAmount': {
        id: 15,
        description: 'Total discount on the invoice. 0 if there is no discount',
        type: 'money'
    },
    'AllowPartialPayments': {
        id: 20,
        description: '1 for Yes, 0 for No. This allows customers to pay less than the full amount due on the invoice.',
        type: 'bit'
    },
    'MinimumAmountDue': {
        id: 21,
        description: 'Minimum amount due on the invoice. Should be the same as the TotalAmountDue if AllowPartialPayments = 0 (No)',
        type: 'money'
    },
    'FirstNotifyRequestedDate': {
        id: 23,
        description: 'First date to send an email notification to the customer',
        type: 'datetime'
    },
    'SecondNotifyRequestedDate': {
        id: 24,
        description: 'Second date to send an email notification to the customer',
        type: 'datetime'
    },
    'ThirdNotifyRequestedDate': {
        id: 25,
        description: 'Third date to send an email notification to the customer',
        type: 'datetime'
    },
    'SalesRep': {
        id: 27,
        description: 'Sales Rep associated with the invoice',
        type: 'varchar(50)'
    },
    'ShipDate': {
        id: 28,
        description: 'Date the product is shipped',
        type: 'varchar(25)'
    },
    'TrackingNumber': {
        id: 29,
        description: 'Tracking number of the shipping company being used for delivery of the product',
        type: 'varchar(250)'
    },
    'ShippingCompanyID': {
        id: 30,
        description: '0=None, 1=FedEx, 2=UPS, 3=USPS, 4=Other',
        type: 'varchar(1)'
    },
    'CustomerShipName': {
        id: 31,
        description: 'Name of the person the product is being shipped to',
        type: 'varchar(50)'
    },
    'CustomerShipAddress1': {
        id: 32,
        description: 'Address line 1 of the location where the product is being shipped',
        type: 'varchar(75)'
    },
    'CustomerShipAddress2': {
        id: 33,
        description: 'Address line 2 of the location where the product is being shipped',
        type: 'varchar(75)'
    },
    'CustomerShipCity': {
        id: 34,
        description: 'City where the product is being shipped',
        type: 'varchar(50)'
    },
    'CustomerShipState': {
        id: 35,
        description: 'State where the product is being shipped',
        type: 'varchar(2)'
    },
    'CustomerShipZip': {
        id: 36,
        description: 'Zip Code where the product is being shipped',
        type: 'varchar(10)'
    },
    'CustomerShipPhone': {
        id: 37,
        description: 'Phone Number of the location where the product is being shipped',
        type: 'varchar(15)'
    },
    'Custom1': {
        id: 38,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(250)'
    },
    'Custom2': {
        id: 39,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(250)'
    },
    'Custom3': {
        id: 40,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom4': {
        id: 41,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom5': {
        id: 42,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom6': {
        id: 43,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom7': {
        id: 44,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom8': {
        id: 45,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom9': {
        id: 46,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'Custom10': {
        id: 47,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'BalanceDue': {
        id: 93,
        description: 'The balance that is due on the invoice when it is uploaded. If the BalanceDue field is not included, The TotalAmountDue will be stored in the BalanceDue field',
        type: 'money'
    },
    'Custom99': {
        id: 182,
        description: 'Can be used for custom Invoice Header data',
        type: 'varchar(75)'
    },
    'LocationReference': {
        id: 183,
        description: 'Can Be Used to Specify A Specific Location, Used for Payment Reporting',
        type: 'varchar(50)'
    },
    'LateFeeAmount': {
        id: 186,
        description: 'Late fee amount to add to an existing balance on the Late Fee Date',
        type: 'money'
    },
    'LateFeeDate': {
        id: 187,
        description: 'The date that Invoice cloud should adjust the balance due to include the Late Fee passed in Field 186',
        type: 'datetime'
    },
    'LateFeeDetailRecord': {
        id: 188,
        description: 'Tells Invoice Cloud whether or not to add a detail record to the invoice when the Late Fee is added to the balance',
        type: 'bit'
    },
    'LateFeeDesc': {
        id: 189,
        description: 'This will be used as the description for the new line item that gets added when the balance is updated to include the late fee amount',
        type: 'varchar(50)'
    },
    'EmailLateFeeNotice': {
        id: 190,
        description: 'Tells Invoice Cloud whether or not to send and additional notification when the invoice has not been paid by the LateFeeDate',
        type: 'bit'
    },
    'ApplyLateFeeIfNoPaymentsOnly': {
        id: 191,
        description: 'Tells Invoice Cloud whether to apply the late fee to Invoices that have no payments (1) or allow the late fee to be applied to invoices where the customer has already made partial payments (0)',
        type: 'bit'
    },
    'CreditCardServiceFee': {
        id: 192,
        description: 'Credit Card Service Fee charged in addition to standard credit card payment',
        type: 'money'
    },
    'AchServiceFee': {
        id: 193,
        description: 'ACH Service Fee charged in addition to standard Ach/EFT payment',
        type: 'money'
    },
    'BalanceForward': {
        id: 194,
        description: 'Tells Invoice Cloud whether or not to close out all previous invoices with credit adjusments for the current customer. 1=Yes 0=No',
        type: 'bit'
    },
    'AutoPayCollectionDate': {
        id: 248,
        description: 'This is the date that you would like the AutoPay to run for this invoice',
        type: 'datetime'
    },
    'PromptPayDiscountAmount': {
        id: 249,
        description: 'The dollar amount of the discount that the customer will recieve if they pay on or before the PrompPayExpirationDate',
        type: 'money'
    },
    'PromptPayExpirationDate': {
        id: 250,
        description: 'The last day that the PromptPayDiscountAmount will be applied to your customers invoice',
        type: 'datetime'
    },
    'PromptPayDesc': {
        id: 251,
        description: 'The text that will be used on the invoice as a description for prompt payment',
        type: 'varchar(150)'
    },
    'PaymentExpirationDate': {
        id: 317,
        description: 'The last date that a customer is allowed to pay the invoice in the customer portal',
        type: 'date'
    },
    'PaymentExpirationMessage': {
        id: 318,
        description: 'The message that is displayed in the customer portal when a payee tries to pay an invoice where the Payment Expiration Date is in the past',
        type: 'varchar(250)'
    },
    'PDFToken': {
        id: 339,
        description: 'Token used to match the PDF Invoice with the Invoice record in the Biller Invoice File.',
        type: 'varchar'
    },
    'PDFFileName': {
        id: 340,
        description: 'The name of the PDF File that corresponds to a record in the invoice file.',
        type: 'varchar'
    },
    'InvoiceGroupGUID': {
        id: 342,
        description: 'Unique GUID for Multiple/Sub Invoicing',
        type: 'varchar'
    },
    'BillerInstallmentNumber': {
        id: 345,
        description: 'Installment Number, ie: 1,2,4,5',
        type: 'int'
    },
    'BillerBillYear': {
        id: 346,
        description: 'Biller Bill Year, ie: 2011, 2012, 2013',
        type: 'int'
    },
    'BillerInvoiceNumber': {
        id: 347,
        description: 'Biller Bill Number used to Locate Invoices for offline Payments and Adjustments',
        type: 'varchar'
    },
    'Active': {
        id: 375,
        description: '1 for Yes, 0 for No',
        type: 'bit'
    },
    'PastDue': {
        id: 407,
        description: 'Past due amount on the invoice when it was created',
        type: 'money'
    },
    'PaymentArrangementAmount': {
        id: 412,
        description: 'Payment Arrangement Amount',
        type: 'money'
    }
};

export const CUSTOMER_FIELDS = {
    'Address1': {
        id: 61,
        description: 'Address 1 for the customer',
        type: 'varchar(50)'
    },
    'Address2': {
        id: 62,
        description: 'Address 2 for the customer',
        type: 'varchar(50)'
    },
    'City': {
        id: 63,
        description: 'City of the customer',
        type: 'varchar(50)'
    },
    'State': {
        id: 64,
        description: 'State where the customer resides',
        type: 'varchar(2)'
    },
    'Zip': {
        id: 65,
        description: 'Zip Code where the customer resides',
        type: 'varchar(50)'
    },
    'Phone': {
        id: 66,
        description: 'Phone Number of the customer',
        type: 'varchar(15)'
    },
    'EmailAddress': {
        id: 67,
        description: 'Customer email address',
        type: 'varchar(100)'
    },
    'CustomerVATNumber': {
        id: 68,
        description: 'The customer Value Added Tax number',
        type: 'varchar(9)'
    },
    'RegistrationValue': {
        id: 69,
        description: 'Value to verify customer during registration. Example would be last 4 digits of their social security number',
        type: 'varchar(50)'
    },
    'BlockPaymentsCC': {
        id: 356,
        description: 'If you turn this on, you will prevent this customer from making any payments with a credit card. 1=Yes, 0=No',
        type: 'int'
    },
    'BlockPaymentsEFT': {
        id: 357,
        description: 'If you turn this on, you will prevent this customer from making any payments via EFT (Electronic Check). 1=Yes, 0=No',
        type: 'int'
    },
    'CustomerName2': {
        id: 371,
        description: 'Second name for the customer',
        type: 'varchar(50)'
    },
    'Pin': {
        id: 372,
        description: 'Personal Pin used for login credentials',
        type: 'varchar(15)'
    },
    'DisplayAccountNumber': {
        id: 373,
        description: 'The account number as passed by the Biller or Integrator. Used for display purposes',
        type: 'varchar(50)'
    },
    'EmailAddressCC': {
        id: 408,
        description: 'Customer Email Address CC',
        type: 'varchar(100)'
    },
    'Active': {
        id: 409,
        description: '1 for Yes, 0 for No. Set this to yes if you want to leave the customer record Active and 0 if you want to deactivate the account',
        type: 'bit'
    }
};

// Utility functions for field handling
export class FieldUtils {
    
    // Get placeholder text for field type
    static getPlaceholderForField(fieldName, fieldType) {
        const placeholders = {
            'money': 'Enter amount (e.g., 100.00)',
            'bit': 'Enter 1 for Yes, 0 for No',
            'int': 'Enter number',
            'datetime': 'MM/DD/YYYY',
            'date': 'MM/DD/YYYY',
            'varchar(1)': 'Enter 1 character',
            'varchar(2)': 'Enter 2-character code',
            'varchar(9)': 'Enter 9-character code',
            'varchar(15)': 'Enter text (max 15 chars)',
            'varchar(50)': 'Enter text (max 50 chars)',
            'varchar(75)': 'Enter text (max 75 chars)',
            'varchar(100)': 'Enter text (max 100 chars)',
            'varchar(150)': 'Enter text (max 150 chars)',
            'varchar(250)': 'Enter text (max 250 chars)',
            'varchar': 'Enter text'
        };
        
        // Special cases for specific fields
        const specialCases = {
            'State': 'Enter 2-letter state code (e.g., CA, NY)',
            'Zip': 'Enter zip code (e.g., 12345 or 12345-6789)',
            'Phone': 'Enter phone number (e.g., 555-123-4567)',
            'EmailAddress': 'Enter email address',
            'EmailAddressCC': 'Enter CC email address',
            'CustomerVATNumber': 'Enter 9-digit VAT number',
            'RegistrationValue': 'Enter verification value (e.g., last 4 SSN)',
            'Pin': 'Enter personal PIN',
            'DisplayAccountNumber': 'Enter account number for display',
            'ShippingCompanyID': 'Enter: 0=None, 1=FedEx, 2=UPS, 3=USPS, 4=Other',
            'BillerInstallmentNumber': 'Enter installment number (e.g., 1, 2, 3)',
            'BillerBillYear': 'Enter year (e.g., 2024, 2025)',
            'PDFToken': 'Enter PDF token',
            'PDFFileName': 'Enter PDF filename',
            'InvoiceGroupGUID': 'Enter GUID (36 characters)',
            'BillerInvoiceNumber': 'Enter biller invoice number'
        };
        
        return specialCases[fieldName] || placeholders[fieldType] || 'Enter value';
    }
    
    // Check if field type requires date picker
    static isDateField(fieldType) {
        return fieldType === 'datetime' || fieldType === 'date';
    }
    
    // Validate field value based on type
    static validateFieldValue(fieldName, fieldValue, fieldType) {
        if (!fieldValue || fieldValue.trim() === '') {
            return { valid: false, error: 'Value is required' };
        }
        
        const value = fieldValue.trim();
        
        switch (fieldType) {
            case 'money':
                const moneyValue = parseFloat(value);
                if (isNaN(moneyValue) || moneyValue < 0) {
                    return { valid: false, error: 'Must be a valid positive number' };
                }
                break;
                
            case 'bit':
            case 'int':
                const intValue = parseInt(value);
                if (isNaN(intValue)) {
                    return { valid: false, error: 'Must be a valid number' };
                }
                if (fieldType === 'bit' && (intValue !== 0 && intValue !== 1)) {
                    return { valid: false, error: 'Must be 0 or 1' };
                }
                break;
                
            case 'datetime':
            case 'date':
                // Basic date validation - could be enhanced
                if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)) {
                    return { valid: false, error: 'Must be in MM/DD/YYYY format' };
                }
                break;
                
            case 'varchar(1)':
                if (value.length !== 1) {
                    return { valid: false, error: 'Must be exactly 1 character' };
                }
                break;
                
            case 'varchar(2)':
                if (value.length > 2) {
                    return { valid: false, error: 'Must be 2 characters or less' };
                }
                break;
                
            case 'varchar(9)':
                if (value.length > 9) {
                    return { valid: false, error: 'Must be 9 characters or less' };
                }
                break;
                
            default:
                // For varchar fields, extract max length
                const match = fieldType.match(/varchar\((\d+)\)/);
                if (match) {
                    const maxLength = parseInt(match[1]);
                    if (value.length > maxLength) {
                        return { valid: false, error: `Must be ${maxLength} characters or less` };
                    }
                }
        }
        
        // Special field validations
        if (fieldName === 'State' && value.length !== 2) {
            return { valid: false, error: 'State must be 2 characters' };
        }
        
        if ((fieldName === 'EmailAddress' || fieldName === 'EmailAddressCC') && 
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            return { valid: false, error: 'Must be a valid email address' };
        }
        
        return { valid: true };
    }
    
    // Format field value for display
    static formatFieldValue(fieldValue, fieldType) {
        if (!fieldValue) return '';
        
        switch (fieldType) {
            case 'money':
                const moneyValue = parseFloat(fieldValue);
                return isNaN(moneyValue) ? fieldValue : `$${moneyValue.toFixed(2)}`;
                
            case 'bit':
                return fieldValue === '1' ? 'Yes' : fieldValue === '0' ? 'No' : fieldValue;
                
            default:
                return fieldValue;
        }
    }
    
    // Get field display name with type info
    static getFieldDisplayName(fieldName, fieldInfo) {
        return `${fieldName} (${fieldInfo.type})`;
    }
} 