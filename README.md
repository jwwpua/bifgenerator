# InvoiceCloud BIF Generator

![Version](https://img.shields.io/badge/version-1.3.0-blue)
![Chrome](https://img.shields.io/badge/chrome-134%2B-green)
![Manifest](https://img.shields.io/badge/manifest-v3-orange)

A powerful Chrome extension for generating and uploading invoice BIF (Biller Invoice File) files to InvoiceCloud with modern UI.

## ✨ Features

### 🎯 Core Functionality
- **BIF File Generation**: Create properly formatted BIF files with randomized invoice data
- **Direct Upload**: Upload generated files directly to InvoiceCloud via API
- **CRM Integration**: Extract biller information directly from InvoiceCloud CRM pages
- **API Validation**: Validate biller configurations using InvoiceCloud API
- **Batch Processing**: Generate multiple invoices with configurable parameters

### 🎨 Modern Interface
- Material Design UI with tabbed navigation
- Real-time status indicators and progress tracking  
- Responsive layout optimized for Chrome extension popup
- Context menu integration for quick access

### 🔧 Advanced Configuration
- **Biller Management**: Store and manage multiple biller configurations
- **Custom Fields**: Support for invoice header and customer fields
- **Flexible Amounts**: Configurable min/max amount ranges
- **Date Controls**: Set custom invoice and due dates
- **Prefixes**: Add custom prefixes to invoice numbers

## 🚀 Installation

### From Source
1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked" and select the extension directory
5. The extension icon will appear in your Chrome toolbar

### Requirements
- Chrome 134 or newer
- InvoiceCloud account and API access (optional for validation)

## 🎮 Usage

### Quick Start
1. Click the extension icon in your Chrome toolbar
2. Navigate to the **Config** tab
3. Enter your BillerGUID or extract it from CRM
4. Configure invoice details in the **Details** tab
5. Preview invoices in the **Invoices** tab
6. Generate BIF file in the **Generate** tab
7. Upload to InvoiceCloud in the **Upload** tab

### CRM Integration
1. Open an InvoiceCloud CRM page with a biller selected
2. Click "Grab from CRM" in the Config tab
3. The extension will automatically extract biller information

### API Configuration
- Enter your API key in the Config tab for validation
- API keys are securely stored and masked in the interface
- Validation confirms biller status and connection

## 📋 Tab Overview

### 🔧 Config Tab
Configure biller settings and API connection:
- **BillerGUID**: Primary identifier for the biller
- **API Key**: Optional for validation and uploads
- **File Reference**: Custom reference for generated files
- **Invoice Settings**: Type ID, format GUID, and prefix options

### 📝 Details Tab  
Set invoice generation parameters:
- **Number of Invoices**: How many to generate (default: 10)
- **Date Settings**: Invoice date and due date
- **Amount Range**: Min/max amounts for randomization
- **Custom Fields**: Add invoice header fields

### 📊 Invoices Tab
Preview generated invoice data before creating BIF file:
- View all invoice details in a formatted table
- Verify amounts, dates, and custom fields
- Check generated customer information

### ⚡ Generate Tab
Create the BIF file:
- Generate button creates the formatted BIF file
- Download automatically starts
- File saved with timestamp in filename

### ☁️ Upload Tab
Upload directly to InvoiceCloud:
- Batch upload entire BIF file
- Individual invoice upload option
- Real-time upload progress and status

## 🔧 Technical Details

### File Structure
```
bifgenerator/
├── manifest.json           # Extension configuration
├── background.js          # Service worker with core logic  
├── popup.html            # Main UI interface
├── css/                  # Stylesheets
│   ├── material-design.css
│   └── popup.css
├── js/                   # JavaScript modules
│   └── content-script.js
├── icons/               # Extension icons
└── lib/                # Third-party libraries
```

### Key Components
- **Service Worker**: Handles API calls, file generation, and data management
- **Popup Interface**: Tabbed UI for configuration and operations
- **Content Script**: Extracts data from InvoiceCloud CRM pages
- **Storage System**: Manages settings, recent GUIDs, and cached data

### Permissions
- `storage`: Local data persistence
- `downloads`: BIF file downloading
- `activeTab`: CRM data extraction
- `scripting`: Content script injection
- `contextMenus`: Right-click menu integration
- `tabs`: Tab management for CRM integration

### API Integration
- InvoiceCloud REST API for validation and uploads
- OAuth 2.0 ready architecture
- Secure credential management
- Error handling and retry logic

## 🛠️ Development

### Dependencies
- Chrome Extensions Manifest V3
- Material Design CSS framework
- Modern JavaScript (ES2022+)

### Key Functions
- **BIF Generation**: Creates properly formatted batch interface files
- **Random Data**: Generates realistic customer and invoice data
- **API Communication**: Handles InvoiceCloud API interactions
- **Storage Management**: Persists settings and biller configurations

### Data Generation
The extension generates realistic test data including:
- Random customer names, addresses, and contact info
- Configurable invoice amounts within specified ranges
- Proper date formatting for InvoiceCloud compatibility
- Account numbers and reference IDs

## 🔒 Security

- API keys stored securely in Chrome extension storage
- All API communications use HTTPS
- Content Security Policy restrictions in place
- No sensitive data transmitted without user consent

## 🐛 Troubleshooting

### Common Issues
- **"No biller validated"**: Enter a valid BillerGUID and API key
- **Upload failures**: Check API key permissions and network connectivity  
- **CRM extraction not working**: Ensure you're on an InvoiceCloud CRM page with a biller selected
- **BIF file errors**: Verify all required fields are configured properly

### Debug Mode
Enable Chrome DevTools for the extension popup to see detailed console logs and error messages.

## 📝 Changelog

### v1.3.0
- Auto-download after file generation (single-click workflow)
- Improved terminology: "Create Test Data" vs "Generate & Download File"
- Sticky bottom navigation buttons for better UX
- Compact bottom button bar (60-70% less vertical space)
- More compact CRM integration section with horizontal layout
- Fixed duplicate file generation issue
- Enhanced invoice count display for large files (100k+ invoices)

### v1.2.0
- Enhanced CRM integration
- Improved error handling
- Material Design UI updates
- Better API key management

## 👤 Author

Created by **John Whitworth**

## 📄 License

This project is proprietary software for InvoiceCloud integration.

---

*For support or feature requests, please contact the development team.* 