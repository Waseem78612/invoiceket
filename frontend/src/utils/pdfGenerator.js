// Import the default currency constant from helpers file
// This allows the app to have a consistent fallback currency when none is specified
import { DEFAULT_CURRENCY } from './helpers'

// Import jsPDF - the core library that creates PDF documents
// Without this, we couldn't generate any PDF at all
import jsPDF from 'jspdf'

// Import autoTable plugin - this handles complex table layouts automatically
// Manual table drawing would require hundreds of lines of coordinate calculations
import autoTable from 'jspdf-autotable'

// ============================================================================
// CONSTANTS - Centralized configuration (eliminates "magic numbers")
// Why: Hard-coded numbers make code unmaintainable. Constants make it clear
// what each number means and allow global changes in one place.
// ============================================================================

// SPACING: Controls vertical gaps between elements (in millimeters)
// Why: Consistent spacing creates professional, readable invoices
const SPACING = {
  TINY: 3,    // 3mm - minimal gap between table rows (saves space)
  SMALL: 4,   // 4mm - between related fields like date/due date
  MEDIUM: 5,  // 5mm - between major sections like header and body
  LARGE: 6,   // 6mm - after totals before payment info
  XL: 8,      // 8mm - before totals to separate from table
  XXL: 10,    // 10mm - header internal spacing for visual breathing room
  HEADER_EXTRA: 12 // Extra space for A4 headers which have more content
}

// FONT_SIZES: Text sizes for different paper types and sections
// Why: Different paper sizes need different font sizes for readability
// Thermal printers need smaller fonts because paper is narrow
const FONT_SIZES = {
  THERMAL: {
    // 58mm receipt paper (very narrow - like gas station receipts)
    TITLE_58: 10,     // Business name needs to be readable but not waste space
    NORMAL_58: 7,     // Regular text - small enough to fit, large enough to read
    TITLE_80: 11,     // 80mm paper (standard receipt width - like restaurant bills)
    NORMAL_80: 8,     // Regular text on wider paper can be slightly larger
    BOLD_58: 8,       // Bold for totals on narrow paper
    BOLD_80: 9,       // Bold for totals on wide paper
    FOOTER_58: 6,     // Footer (thank you message) can be smallest
    FOOTER_80: 7
  },
  STANDARD: {
    // A5 is half of A4 (148mm wide) - like small notebooks
    A5_TITLE: 14,     // Business name on A5 - smaller because paper is smaller
    A4_TITLE: 18,     // Business name on A4 - larger for professional look
    A5_HEADING: 20,   // "INVOICE" text on A5 - prominent but not overwhelming
    A4_HEADING: 26,   // "INVOICE" on A4 - makes strong visual impact
    A5_NORMAL: 7,     // Regular text on A5 - fits well in narrower columns
    A4_NORMAL: 8,     // Regular text on A4 - comfortable reading size
    A5_SMALL: 6.5,    // Labels like "BILL TO" on A5 - smaller to save space
    A4_SMALL: 7.5,    // Labels on A4 - still readable but not dominating
    A5_TABLE: 8,      // Table content on A5 - needs to be readable but compact
    A4_TABLE: 9,      // Table content on A4 - easier to read
    A5_TABLE_HEADER: 6.5, // Table headers on A5 - distinct but not taking space
    A4_TABLE_HEADER: 7.5,
    A5_TOTAL: 9,      // Total section labels on A5
    A4_TOTAL: 10,
    A5_TOTAL_BOLD: 10, // Total amount on A5 - emphasized but not huge
    A4_TOTAL_BOLD: 12
  }
}

// COLORS: RGB values for consistent branding
// Why: Colors create visual hierarchy and professional appearance
// RGB arrays because jsPDF expects [R, G, B] format
const COLORS = {
  PRIMARY: [28, 42, 120],        // Dark blue - header background (trustworthy, professional)
  PRIMARY_LIGHT: [180, 195, 255], // Light blue - secondary text in header (legible on dark blue)
  TEXT_DARK: [30, 41, 59],        // Dark gray - main content (softer than black, easier on eyes)
  TEXT_MEDIUM: [71, 85, 105],     // Medium gray - secondary content (visual hierarchy)
  TEXT_LIGHT: [100, 116, 139],    // Light gray - labels (less important information)
  TEXT_WHITE: [255, 255, 255],    // White - header text (contrasts with dark blue)
  TEXT_BLACK: [0, 0, 0],          // Black - thermal printers don't do colors well
  TABLE_HEADER: [241, 245, 249],  // Off-white - subtle table header background
  TABLE_ROW_ALT: [248, 250, 252], // Slightly different - alternating rows improve readability
  TABLE_BORDER: [226, 232, 240],  // Light gray - borders without being distracting
  FOOTER_BG: [241, 245, 249],     // Footer background - matches table header
  FOOTER_TEXT: [148, 163, 184],   // Footer text - subtle, not competing with content
  STATUS: {
    paid: [16, 185, 129],     // Green - paid is positive (universal color meaning)
    unpaid: [245, 158, 11],   // Orange - warning color, needs attention
    overdue: [239, 68, 68],   // Red - urgent/problem status
    partial: [99, 102, 241],  // Purple - neutral, in-progress status
    draft: [148, 163, 184]    // Gray - not finalized, low priority
  },
  PAYMENT: {
    paid: [16, 185, 129],    // Green for positive payment
    credit: [99, 102, 241],  // Purple for overpayment/credit (neutral)
    due: [239, 68, 68]       // Red for amount still owed (urgent)
  }
}

// LAYOUT: Positioning and dimension ratios
// Why: Ratios allow layouts to scale with different paper sizes
// Absolute positions would break when paper size changes
const LAYOUT = {
  THERMAL: {
    DESC_WIDTH_RATIO: 0.55,     // Description takes 55% of width (most important column)
    QTY_X_OFFSET: 0.65,         // Quantity at 65% from left (after description)
    LINE_WIDTH: 0.3             // Separator line thickness (0.3mm is standard)
  },
  STANDARD: {
    DATE_COLUMN_RATIO: 0.56,    // Issue date at 56% from left (balances layout)
    DUE_DATE_RATIO: 0.78,       // Due date at 78% from left (right side of page)
    BILL_TO_WIDTH_RATIO: 0.6,   // Bill-to section takes 60% of width (more important)
    CLIENT_ADDR_WIDTH_RATIO: 0.5, // Client address takes 50% width (may be long)
    RIGHT_OFFSET: {
      DEFAULT: 45,  // Standard right alignment offset (balances left content)
      PKR: 50       // PKR needs more space because "Rs " prefix is wider than "$"
    },
    TOTAL_BOX_WIDTH: {
      DEFAULT: 66,  // Standard total box width in mm
      PKR: 75       // PKR needs wider box because numbers have "Rs " prefix
    },
    STATUS_BADGE: {
      WIDTH: 28,    // Width in mm (big enough for text like "OVERDUE")
      HEIGHT: 8,    // Height in mm (fits single line of text)
      RADIUS: 2     // Corner radius for rounded corners (modern look)
    }
  }
}

// FOOTER: Footer section configuration (extracted magic number)
// Why: Centralizes footer dimensions for easy maintenance
const FOOTER = {
  HEIGHT: 8,      // Footer height in millimeters
  TEXT: 'Invoice' // Footer text (removed hardcoded brand name)
}

// ============================================================================
// CORE FORMATTING FUNCTIONS
// Why: These functions ensure consistent formatting across the entire PDF
// If formatting logic changed, update once here instead of everywhere
// ============================================================================

/**
 * Formats amount with currency symbol for PDF display
 * Why: Different currencies have different conventions (symbol position, spacing)
 * PDFs crash with special characters, so we need safe formatting
 */
const fmtAmt = (n, cur) => {
  // Convert to number, default to 0 if invalid (prevents NaN errors)
  const amount = Number(n || 0)

  // Get currency symbol (e.g., $, €, Rs) - mapping from currency code
  const sym = getCurrencySymbol(cur || DEFAULT_CURRENCY)

  // Format number with 2 decimal places but NO commas
  // Why NO commas? PDF rendering engines (especially older ones) crash or 
  // mis-render when commas appear in numbers. Commas break the PDF structure.
  const val = amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,  // Always show .00 for consistency
    maximumFractionDigits: 2   // Never show more than 2 decimals
  })

  // Special case for PKR (Pakistani Rupee)
  // Why: The PKR symbol (₨) often doesn't render in PDF fonts
  // Using 'Rs' is universally recognized and always renders correctly
  if (cur === 'PKR') {
    return `Rs ${val}`  // Space after Rs for readability
  }

  // Handle Arabic currencies (AED, SAR)
  // Why: Arabic script reads right-to-left, so symbol comes AFTER amount
  // This follows cultural convention for Arabic-speaking regions
  if (['د.إ', '﷼'].includes(sym)) {
    return `${val} ${sym}`  // Space before symbol for clarity
  }

  // Default: symbol BEFORE amount (English/Western convention)
  return `${sym}${val}`  // No space - standard like "$100.00"
}

/**
 * Gets currency symbol for a given currency code
 * Why: Centralizes symbol mapping - easier to add new currencies
 */
const getCurrencySymbol = (currency) => {
  // Map of currency codes to their display symbols
  const symbols = {
    'USD': '$',     // US Dollar - most common
    'EUR': '€',     // Euro - European standard
    'GBP': '£',     // British Pound - unique symbol
    'JPY': '¥',     // Japanese Yen - also used in China
    'PKR': 'Rs',    // Pakistani Rupee - using text because symbol fails in PDFs
    'AED': 'د.إ',   // UAE Dirham - Arabic script (right-to-left)
    'SAR': '﷼'      // Saudi Riyal - Arabic script
  }
  // If currency not found, use the code itself as fallback
  return symbols[currency] || currency
}

/**
 * Formats date to short format (e.g., "Jan 15, 2024")
 * Why: Consistent date format prevents confusion across different locales
 * Short format saves space on invoices while being clear
 */
const fmtD = (d) => {
  // Return empty string if no date (prevents errors)
  if (!d) return ''

  // Convert to Date object (handles strings, timestamps, Date objects)
  const date = new Date(d)

  // Check if date is valid (e.g., "invalid date" string would return NaN)
  if (isNaN(date.getTime())) {
    console.warn(`fmtD: Invalid date provided: ${d}`)
    return ''  // Return empty instead of "Invalid Date" text
  }

  // Format to "MMM DD, YYYY" - unambiguous across all English regions
  return date.toLocaleDateString('en-US', {
    month: 'short',   // 'Jan' not 'January' (saves space)
    day: 'numeric',   // '15' not '15th' (standard)
    year: 'numeric'   // '2024' not '24' (avoids confusion)
  })
}

/**
 * Cleans text by removing characters that may cause PDF rendering issues
 * Why: Special characters like < > & can break PDF structure or cause XSS
 * Some PDF fonts don't support emoji or special Unicode characters
 */
const cleanText = (text) => {
  if (!text) return ''

  // Regex explanation: [^\w\s\-.,()%/$]
  // ^ inside [] means "NOT" - so remove anything NOT in this list:
  // \w - letters, numbers, underscore (safe characters)
  // \s - spaces, tabs, newlines (whitespace is safe)
  // \- - hyphens (common in product codes like "PROD-123")
  // \. - periods (decimal points, abbreviations)
  // \, - commas (though we avoid them in numbers, they're safe in text)
  // \(\) - parentheses (for quantities like "(2 units)")
  // \% - percent sign (common in discounts "10% off")
  // \/ - forward slash (dates like "2024/01/15")
  // \$ - dollar sign (though we handle currency separately)
  return String(text).replace(/[^\w\s\-.,()%/$]/g, '').trim()
}

/**
 * Gets column widths for invoice table based on paper size and currency
 * Why: Different paper sizes have different widths available
 * PKR needs wider columns because "Rs " prefix adds 3 extra characters
 */
const getColumnWidths = (paperSize, currency) => {
  // Check paper size - A5 is smaller, needs narrower columns
  const isA5 = paperSize === 'a5'

  // Check currency - PKR needs more space for "Rs " prefix
  const isPKR = currency === 'PKR'

  // PKR requires wider columns (especially rate and amount columns)
  if (isPKR) {
    if (isA5) {
      // A5 with PKR: very tight space, minimize all columns
      return { desc: 40, unit: 10, qty: 10, rate: 24, amount: 26 }
    } else if (paperSize === 'letter') {
      // US Letter with PKR: more space available
      return { desc: 75, unit: 14, qty: 14, rate: 32, amount: 34 }
    } else {
      // A4 with PKR: standard international with extra for PKR
      return { desc: 70, unit: 14, qty: 14, rate: 32, amount: 34 }
    }
  }

  // Default widths (non-PKR currencies)
  if (isA5) {
    // A5 default: narrower for small paper
    return { desc: 45, unit: 12, qty: 12, rate: 22, amount: 24 }
  } else if (paperSize === 'letter') {
    // US Letter default: slightly wider than A4
    return { desc: 85, unit: 16, qty: 16, rate: 28, amount: 30 }
  } else {
    // A4 default: balanced standard widths
    return { desc: 80, unit: 16, qty: 16, rate: 28, amount: 30 }
  }
}

// ============================================================================
// DATA VALIDATION
// Why: Prevents crashes from malformed data - fails gracefully
// ============================================================================

/**
 * Validates and sanitizes invoice data
 * Why: Incoming data might be missing fields or have wrong types
 * This ensures everything has a valid value before PDF generation
 */
const validateInvoice = (invoice) => {
  // Require invoice number - without it, we can't identify the invoice
  if (!invoice || !invoice.invoiceNumber) {
    throw new Error('Invalid invoice: missing invoice number')
  }

  // Handle client data (could be object or ID string from database)
  // Why: Different APIs return client differently - some embed object, some just ID
  let client = {}
  if (invoice.clientId) {
    client = typeof invoice.clientId === 'object'
      ? invoice.clientId           // Use the object directly
      : { id: invoice.clientId }   // Create minimal object from ID
  }

  // Return sanitized invoice with defaults for all missing numeric fields
  // Why: Default to 0 prevents NaN in calculations
  return {
    ...invoice,                           // Keep all original properties
    subtotal: invoice.subtotal || 0,      // Default to 0 if missing
    taxAmount: invoice.taxAmount || 0,
    discount: invoice.discount || 0,
    total: invoice.total || 0,
    amountPaid: invoice.amountPaid || 0,
    taxRate: invoice.taxRate || 0,
    items: Array.isArray(invoice.items) ? invoice.items : [], // Ensure array
    status: invoice.status || 'draft',    // Default status
    issueDate: invoice.issueDate || new Date(), // Default to now
    dueDate: invoice.dueDate || new Date(),
    client,                               // Use processed client data
    currency: invoice.currency || DEFAULT_CURRENCY // Use default if missing
  }
}

// ============================================================================
// PDF CONFIGURATION
// Why: Different paper sizes need different dimensions and margins
// ============================================================================

// PAGE_CONFIG: Defines dimensions for each supported paper size
// All measurements in millimeters (mm) because that's jsPDF's default
const PAGE_CONFIG = {
  // A4: 210x297mm - Standard international office paper
  a4: {
    width: 210,
    height: 297,
    margins: { l: 14, r: 14, t: 12, b: 12 },  // 14mm sides, 12mm top/bottom
    name: 'A4'
  },
  // A5: 148x210mm - Half of A4, common for small invoices
  a5: {
    width: 148,
    height: 210,
    margins: { l: 10, r: 10, t: 10, b: 10 },  // Smaller margins for small paper
    name: 'A5'
  },
  // Letter: 216x279mm - US standard (slightly wider than A4)
  letter: {
    width: 216,
    height: 279,
    margins: { l: 14, r: 14, t: 12, b: 12 },
    name: 'Letter'
  },
  // Thermal 80mm: 80mm wide receipt paper (standard for restaurants/retail)
  thermal80: {
    width: 80,
    height: 297,  // Length can be longer, paper feeds as needed
    margins: { l: 4, r: 4, t: 4, b: 4 },  // Minimal margins for receipts
    name: 'Thermal 80mm'
  },
  // Thermal 58mm: Narrow receipt paper (gas stations, small retailers)
  thermal58: {
    width: 58,
    height: 297,
    margins: { l: 3, r: 3, t: 4, b: 4 },  // Even smaller margins
    name: 'Thermal 58mm'
  }
}

/**
 * Creates a new jsPDF instance with proper configuration
 * Why: Centralizes PDF creation - easy to change settings globally
 */
const createPDF = (config) => {
  return new jsPDF({
    unit: 'mm',                    // Use millimeters (standard for print)
    format: [config.width, config.height], // Set paper size
    putOnlyUsedFonts: true,        // Optimize: only embed fonts we actually use
    compress: true,                // Compress PDF (smaller file size)
    font: 'helvetica'              // Helvetica is universally available
  })
}

// ============================================================================
// THERMAL PRINTER RENDERING
// Why: Thermal printers are different - no color, narrow paper, simple layout
// Separate function keeps thermal logic isolated and maintainable
// ============================================================================

/**
 * Renders invoice for thermal printers (58mm or 80mm)
 * Why: Thermal receipts need compact layout with minimal formatting
 * No colors, simple fonts, maximize information in small space
 */
const renderThermalInvoice = (doc, invoice, businessInfo, config, pageW, mg, cW, paperSize) => {
  // Check paper width to adjust font sizes
  const is58mm = paperSize === 'thermal58'  // 58mm is very narrow
  const fs = is58mm ? FONT_SIZES.THERMAL.NORMAL_58 : FONT_SIZES.THERMAL.NORMAL_80

  // Calculate max description width (55% of content width)
  // Why: Description is most important, quantity and amount share remaining space
  const maxDescWidth = cW * LAYOUT.THERMAL.DESC_WIDTH_RATIO

  // Start Y position from top margin
  let y = mg.t

  // Clean business info once (performance optimization - don't clean repeatedly)
  const cleanedBusiness = {
    name: cleanText(businessInfo.businessName || 'INVOICE'),
    phone: cleanText(businessInfo.businessPhone),
    address: cleanText(businessInfo.businessAddress)
  }

  // ========== HEADER SECTION ==========
  // Black text (color printers rare for receipts)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(is58mm ? FONT_SIZES.THERMAL.TITLE_58 : FONT_SIZES.THERMAL.TITLE_80)
  doc.setTextColor(...COLORS.TEXT_BLACK)
  // Center the business name (receipts look better centered)
  doc.text(cleanedBusiness.name, pageW / 2, y, { align: 'center' })
  y += SPACING.LARGE

  // Contact info in smaller font
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fs)
  if (cleanedBusiness.phone) {
    doc.text(cleanedBusiness.phone, pageW / 2, y, { align: 'center' })
    y += SPACING.SMALL
  }
  if (cleanedBusiness.address) {
    // Split long address across multiple lines
    const addrLines = doc.splitTextToSize(cleanedBusiness.address, cW)
    addrLines.forEach(line => {
      doc.text(line, pageW / 2, y, { align: 'center' })
      y += SPACING.TINY + 0.5
    })
  }

  // Separator line (visual break between header and content)
  doc.setDrawColor(0)  // Black line
  doc.setLineWidth(LAYOUT.THERMAL.LINE_WIDTH)
  doc.line(mg.l, y, pageW - mg.r, y)
  y += SPACING.SMALL

  // ========== INVOICE DETAILS ==========
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(is58mm ? FONT_SIZES.THERMAL.BOLD_58 : FONT_SIZES.THERMAL.BOLD_80)
  doc.text(`INVOICE: ${cleanText(invoice.invoiceNumber)}`, mg.l, y)
  y += SPACING.MEDIUM

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fs)
  doc.text(`Date: ${fmtD(invoice.issueDate)}`, mg.l, y)
  y += SPACING.SMALL
  doc.text(`Due: ${fmtD(invoice.dueDate)}`, mg.l, y)
  y += SPACING.SMALL
  doc.text(`Client: ${cleanText(invoice.client.name || 'Walk-in')}`, mg.l, y)
  y += SPACING.SMALL
  doc.text(`Status: ${cleanText((invoice.status || '').toUpperCase())}`, mg.l, y)
  y += SPACING.MEDIUM

  // Separator line before table
  doc.line(mg.l, y, pageW - mg.r, y)
  y += SPACING.SMALL

  // ========== TABLE HEADERS ==========
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(fs)
  doc.text('Item', mg.l, y)                                          // Left aligned
  doc.text('Qty', mg.l + cW * LAYOUT.THERMAL.QTY_X_OFFSET, y)       // Position at 65%
  doc.text('Amt', pageW - mg.r, y, { align: 'right' })              // Right aligned
  y += SPACING.SMALL
  doc.line(mg.l, y, pageW - mg.r, y)
  y += SPACING.TINY

  // ========== TABLE BODY (ITEMS) ==========
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fs)

  // Handle empty items case
  if (invoice.items.length === 0) {
    doc.setFont('helvetica', 'italic')
    doc.text('No items', pageW / 2, y, { align: 'center' })
    y += SPACING.MEDIUM
  } else {
    // Loop through each item in the invoice
    invoice.items.forEach(item => {
      const desc = cleanText(item.description || '')
      // Split long descriptions into multiple lines automatically
      const descLines = doc.splitTextToSize(desc, maxDescWidth)
      const qtyText = `${item.quantity}${item.unit || ''}`  // e.g., "2pcs"
      const amountText = fmtAmt(item.amount, invoice.currency)

      // Render each line of description
      descLines.forEach((line, idx) => {
        // Check if we need a new page (bottom margin reached)
        if (y > config.height - 20) {
          doc.addPage()
          y = mg.t
        }

        doc.text(line, mg.l, y)  // Description line

        // Only show quantity and amount on the first line of description
        // This prevents misalignment when description wraps
        if (idx === 0) {
          doc.text(qtyText, mg.l + cW * LAYOUT.THERMAL.QTY_X_OFFSET, y)
          doc.text(amountText, pageW - mg.r, y, { align: 'right' })
        }
        y += SPACING.SMALL
      })
    })
  }

  // Separator line after items
  doc.line(mg.l, y, pageW - mg.r, y)
  y += SPACING.SMALL

  // ========== TOTALS SECTION ==========
  // Build array of total lines (only show tax/discount if they exist)
  const totals = [
    ['Subtotal', fmtAmt(invoice.subtotal, invoice.currency)],
    // Add tax row only if tax rate > 0 (saves space when no tax)
    ...(invoice.taxRate > 0 ? [[`Tax (${invoice.taxRate}%)`, fmtAmt(invoice.taxAmount, invoice.currency)]] : []),
    // Add discount row only if discount > 0
    ...(invoice.discount > 0 ? [['Discount', `-${fmtAmt(invoice.discount, invoice.currency)}`]] : [])
  ]

  totals.forEach(([label, value]) => {
    // Check page break
    if (y > config.height - 15) {
      doc.addPage()
      y = mg.t
    }
    doc.text(label, mg.l, y)                           // Label left-aligned
    doc.text(value, pageW - mg.r, y, { align: 'right' }) // Value right-aligned
    y += SPACING.SMALL
  })

  // Total amount (bold, slightly larger)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(is58mm ? FONT_SIZES.THERMAL.BOLD_58 : FONT_SIZES.THERMAL.BOLD_80)
  doc.text('TOTAL', mg.l, y)
  doc.text(fmtAmt(invoice.total, invoice.currency), pageW - mg.r, y, { align: 'right' })
  y += SPACING.LARGE

  // ========== PAYMENT INFORMATION ==========
  if ((invoice.amountPaid || 0) > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(fs)
    doc.text('Paid', mg.l, y)
    doc.text(fmtAmt(invoice.amountPaid, invoice.currency), pageW - mg.r, y, { align: 'right' })
    y += SPACING.SMALL

    // Calculate remaining balance
    const balance = invoice.total - invoice.amountPaid
    doc.setFont('helvetica', 'bold')
    // Show "Change" if overpaid, "Balance" if still owes
    doc.text(balance < 0 ? 'Change' : 'Balance', mg.l, y)
    doc.text(fmtAmt(Math.abs(balance), invoice.currency), pageW - mg.r, y, { align: 'right' })
    y += SPACING.LARGE
  }

  // Final separator
  doc.line(mg.l, y, pageW - mg.r, y)
  y += SPACING.SMALL

  // Thank you message (good customer service)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(is58mm ? FONT_SIZES.THERMAL.FOOTER_58 : FONT_SIZES.THERMAL.FOOTER_80)
  doc.text('Thank you!', pageW / 2, y, { align: 'center' })
  y += SPACING.MEDIUM

  // ========== NOTES SECTION ==========
  if (invoice.notes) {
    const noteLines = doc.splitTextToSize(cleanText(invoice.notes), cW)
    noteLines.forEach(line => {
      if (y > config.height - 10) {
        doc.addPage()
        y = mg.t
      }
      doc.text(line, pageW / 2, y, { align: 'center' })
      y += SPACING.TINY + 0.5
    })
  }
}

// ============================================================================
// STANDARD FORMAT RENDERING (A4, A5, Letter)
// Why: Office printers support color, wider paper, more elaborate layout
// ============================================================================

/**
 * Renders invoice header with business information
 * Why: Header establishes brand identity and provides contact info
 * Different paper sizes need different header heights and font sizes
 */
const renderHeader = (doc, businessInfo, config, isA5, pageW, mg) => {
  // A5 has smaller header because less space available
  const headerH = isA5 ? 36 : 42

  // Draw colored header background (full width)
  doc.setFillColor(...COLORS.PRIMARY)  // Dark blue - professional
  doc.rect(0, 0, pageW, headerH, 'F')  // 'F' means fill (not just outline)

  // Business name - most prominent element in header
  doc.setTextColor(...COLORS.TEXT_WHITE)  // White text on dark blue
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_TITLE : FONT_SIZES.STANDARD.A4_TITLE)
  doc.text(cleanText(businessInfo.businessName || 'Your Business'), mg.l, isA5 ? 12 : 15)

  // Business contact info - smaller, lighter color
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_NORMAL : FONT_SIZES.STANDARD.A4_NORMAL)
  doc.setTextColor(...COLORS.PRIMARY_LIGHT)  // Light blue (softer than white)
  let contactY = isA5 ? 18 : 22

  // Only show contact fields that are provided
  if (businessInfo.businessEmail) {
    doc.text(cleanText(businessInfo.businessEmail), mg.l, contactY)
    contactY += isA5 ? SPACING.SMALL : SPACING.MEDIUM
  }
  if (businessInfo.businessPhone) {
    doc.text(cleanText(businessInfo.businessPhone), mg.l, contactY)
    contactY += isA5 ? SPACING.SMALL : SPACING.MEDIUM
  }
  if (businessInfo.businessAddress) {
    // Split long address into multiple lines to prevent overflow
    const addrLines = doc.splitTextToSize(cleanText(businessInfo.businessAddress), config.cW * LAYOUT.STANDARD.BILL_TO_WIDTH_RATIO)
    addrLines.forEach(line => {
      doc.text(line, mg.l, contactY)
      contactY += isA5 ? SPACING.TINY : SPACING.SMALL
    })
  }

  return headerH
}

/**
 * Renders status badge on invoice
 * Why: Visual indicator of invoice status - users can see status at a glance
 * Color coding makes status instantly recognizable without reading text
 */
const renderStatusBadge = (doc, status, pageW, mg, headerH) => {
  // Get color for this status (default to draft if unknown)
  const statusColors = COLORS.STATUS[status] || COLORS.STATUS.draft

  // Draw rounded rectangle (the badge background)
  doc.setFillColor(...statusColors)
  doc.roundedRect(
    pageW - mg.r - LAYOUT.STANDARD.STATUS_BADGE.WIDTH,  // Position at right margin
    headerH - SPACING.XXL,                              // Position inside header
    LAYOUT.STANDARD.STATUS_BADGE.WIDTH,
    LAYOUT.STANDARD.STATUS_BADGE.HEIGHT,
    LAYOUT.STANDARD.STATUS_BADGE.RADIUS,
    LAYOUT.STANDARD.STATUS_BADGE.RADIUS,
    'F'  // Fill mode
  )

  // Add status text in the badge (white for contrast)
  doc.setTextColor(...COLORS.TEXT_WHITE)
  doc.setFontSize(FONT_SIZES.STANDARD.A5_SMALL)
  doc.setFont('helvetica', 'bold')
  doc.text(
    cleanText((status || 'draft').toUpperCase()),  // Uppercase for emphasis
    pageW - mg.r - LAYOUT.STANDARD.STATUS_BADGE.WIDTH / 2,  // Center horizontally
    headerH - SPACING.MEDIUM + 0.5,  // Center vertically (0.5 is fine-tuning)
    { align: 'center' }
  )
}

/**
 * Renders bill-to section with client information
 * Why: Shows who owes the money - essential legal information
 * Layout has three columns: client info, issue date, due date
 */
const renderBillToSection = (doc, invoice, config, y, pageW, mg, cW, isA5) => {
  const { client } = invoice

  // Section headers (light gray, bold, small)
  doc.setTextColor(...COLORS.TEXT_LIGHT)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_SMALL : FONT_SIZES.STANDARD.A4_SMALL)
  doc.text('BILL TO', mg.l, y)
  doc.text('ISSUE DATE', mg.l + cW * LAYOUT.STANDARD.DATE_COLUMN_RATIO, y)
  doc.text('DUE DATE', mg.l + cW * LAYOUT.STANDARD.DUE_DATE_RATIO, y)

  // Client name (bold, larger, dark)
  doc.setTextColor(...COLORS.TEXT_DARK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(isA5 ? 9 : 10)
  doc.text(cleanText(client.name || 'Walk-in Customer'), mg.l, y + SPACING.LARGE)

  // Client details (normal, smaller, medium color)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_NORMAL : FONT_SIZES.STANDARD.A4_NORMAL)
  doc.setTextColor(...COLORS.TEXT_MEDIUM)
  let clientY = y + SPACING.XXL

  // Only show client fields that are provided
  if (client.email) {
    doc.text(cleanText(client.email), mg.l, clientY)
    clientY += isA5 ? SPACING.SMALL : SPACING.MEDIUM
  }
  if (client.company) {
    doc.text(cleanText(client.company), mg.l, clientY)
    clientY += isA5 ? SPACING.SMALL : SPACING.MEDIUM
  }
  if (client.address) {
    // Split address to fit within 50% of page width
    const addrLines = doc.splitTextToSize(cleanText(client.address), cW * LAYOUT.STANDARD.CLIENT_ADDR_WIDTH_RATIO)
    addrLines.forEach(line => {
      doc.text(line, mg.l, clientY)
      clientY += isA5 ? SPACING.TINY + 0.5 : SPACING.SMALL
    })
  }
  if (client.phone) {
    doc.text(cleanText(client.phone), mg.l, clientY)
  }

  // Render dates (same level as client name, but in date columns)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(isA5 ? 8 : 9)
  doc.setTextColor(...COLORS.TEXT_DARK)
  doc.text(fmtD(invoice.issueDate), mg.l + cW * LAYOUT.STANDARD.DATE_COLUMN_RATIO, y + SPACING.LARGE)
  doc.text(fmtD(invoice.dueDate), mg.l + cW * LAYOUT.STANDARD.DUE_DATE_RATIO, y + SPACING.LARGE)

  return clientY
}

/**
 * Renders totals section with tax, discount, and total
 * Why: Shows final amount owed - most important financial information
 * Uses a colored box to highlight the total amount
 */
const renderTotals = (doc, invoice, cur, isPKR, startY, pageW, mg, isA5) => {
  let ty = startY
  const tX = pageW - mg.r  // Right margin X position for alignment
  // PKR needs extra space because "Rs " prefix is wider than "$"
  const rightOffset = isPKR ? LAYOUT.STANDARD.RIGHT_OFFSET.PKR : LAYOUT.STANDARD.RIGHT_OFFSET.DEFAULT

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_TOTAL : FONT_SIZES.STANDARD.A4_TOTAL)

  // Build array of total items (only show tax/discount if they have values)
  const totalItems = [
    { label: 'Subtotal', value: fmtAmt(invoice.subtotal, cur) },
    // Add tax row only if tax rate > 0 (don't show 0% tax)
    ...(invoice.taxRate > 0 ? [{ label: `Tax (${invoice.taxRate}%)`, value: fmtAmt(invoice.taxAmount, cur) }] : []),
    // Add discount row only if discount > 0
    ...(invoice.discount > 0 ? [{ label: 'Discount', value: `-${fmtAmt(invoice.discount, cur)}` }] : [])
  ]

  // Render each total line (label on left, value on right)
  totalItems.forEach((item) => {
    doc.setTextColor(...COLORS.TEXT_LIGHT)
    doc.text(item.label, tX - rightOffset, ty, { align: 'right' })
    doc.setTextColor(...COLORS.TEXT_DARK)
    doc.text(item.value, tX, ty, { align: 'right' })
    ty += SPACING.MEDIUM
  })

  // ========== TOTAL BOX ==========
  // Create a highlighted box for the total amount (most important number)
  const totalValue = fmtAmt(invoice.total, cur)
  const boxWidth = isPKR ? LAYOUT.STANDARD.TOTAL_BOX_WIDTH.PKR : LAYOUT.STANDARD.TOTAL_BOX_WIDTH.DEFAULT
  const boxX = tX - boxWidth

  // Draw colored box background
  doc.setFillColor(...COLORS.PRIMARY)
  doc.roundedRect(boxX, ty - SPACING.SMALL, boxWidth, 13, 2, 2, 'F')

  // Add "TOTAL DUE" label inside box (white text)
  doc.setTextColor(...COLORS.TEXT_WHITE)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_TOTAL : FONT_SIZES.STANDARD.A4_TOTAL)
  doc.text('TOTAL DUE', boxX + SPACING.XXL, ty + SPACING.TINY)

  // Add total amount inside box (right-aligned, larger)
  doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_TOTAL_BOLD : FONT_SIZES.STANDARD.A4_TOTAL_BOLD)
  doc.text(totalValue, tX - SPACING.TINY, ty + SPACING.TINY, { align: 'right' })
  ty += SPACING.XL + SPACING.MEDIUM

  // ========== PAYMENT INFORMATION ==========
  if ((invoice.amountPaid || 0) > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_TOTAL : FONT_SIZES.STANDARD.A4_TOTAL)
    doc.setTextColor(...COLORS.PAYMENT.paid)
    doc.text('Amount Paid', tX - rightOffset, ty, { align: 'right' })
    doc.text(fmtAmt(invoice.amountPaid, cur), tX, ty, { align: 'right' })
    ty += SPACING.MEDIUM

    // Calculate remaining balance
    const balance = invoice.total - invoice.amountPaid
    doc.setFont('helvetica', 'bold')

    if (balance < 0) {
      // Overpayment (customer paid too much)
      doc.setTextColor(...COLORS.PAYMENT.credit)
      doc.text('Change / Credit', tX - rightOffset, ty, { align: 'right' })
      doc.text(`-${fmtAmt(Math.abs(balance), cur)}`, tX, ty, { align: 'right' })
    } else if (balance === 0) {
      // Fully paid
      doc.setTextColor(...COLORS.PAYMENT.paid)
      doc.text('Fully Paid ✓', tX - rightOffset, ty, { align: 'right' })
    } else {
      // Still owes money
      doc.setTextColor(...COLORS.PAYMENT.due)
      doc.text('Balance Due', tX - rightOffset, ty, { align: 'right' })
      doc.text(fmtAmt(balance, cur), tX, ty, { align: 'right' })
    }
    ty += SPACING.XL
  }

  return ty
}

/**
 * Renders notes section if present
 * Why: Additional information like payment instructions or thank you notes
 * Only shows if there's actual content (saves space)
 */
const renderNotes = (doc, invoice, config, ty, mg, cW, isA5) => {
  // Don't waste space if no notes
  if (!invoice.notes || !invoice.notes.trim()) return ty

  let currentY = ty + SPACING.SMALL

  // Check if there's enough space left on page
  if (currentY < config.height - 30) {
    // Notes header
    doc.setTextColor(...COLORS.TEXT_LIGHT)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_NORMAL : FONT_SIZES.STANDARD.A4_NORMAL)
    doc.text('NOTES', mg.l, currentY)
    currentY += SPACING.SMALL

    // Notes content (normal font, medium color)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(isA5 ? 8 : 9)
    doc.setTextColor(...COLORS.TEXT_MEDIUM)
    const noteLines = doc.splitTextToSize(cleanText(invoice.notes), cW)

    // Render each line of notes
    noteLines.forEach(line => {
      if (currentY < config.height - 15) {
        doc.text(line, mg.l, currentY)
        currentY += isA5 ? SPACING.SMALL : SPACING.MEDIUM
      }
    })
  }
  return currentY
}

/**
 * Renders footer on invoice
 * Why: Adds professional touch and indicates document completion
 * Simple footer that doesn't distract from main content
 */
const renderFooter = (doc, config, pageW) => {
  // Only render if there's space at bottom of page
  if (config.height - 15 > 0) {
    // Draw footer background
    doc.setFillColor(...COLORS.FOOTER_BG)
    // Use FOOTER.HEIGHT constant instead of hardcoded 8
    doc.rect(0, config.height - SPACING.XXL, pageW, FOOTER.HEIGHT, 'F')

    // Add footer text (centered, subtle color)
    doc.setTextColor(...COLORS.FOOTER_TEXT)
    doc.setFontSize(FONT_SIZES.STANDARD.A5_SMALL)
    doc.setFont('helvetica', 'normal')
    // Use FOOTER.TEXT constant instead of hardcoded 'Invoice'
    doc.text(FOOTER.TEXT, pageW / 2, config.height - SPACING.SMALL + 0.5, { align: 'center' })
  }
}

// ============================================================================
// MAIN FUNCTION - Entry point for PDF generation
// Why: Orchestrates all the pieces - validation, configuration, rendering, output
// Users only need to call this one function with their data
// ============================================================================

/**
 * Generates an invoice PDF with support for multiple paper sizes and currencies
 * 
 * Why this function exists:
 * - Creates professional invoices automatically (no manual design work)
 * - Supports multiple formats (office printers, receipt printers)
 * - Handles edge cases (missing data, invalid dates, special currencies)
 * - Saves developers hundreds of hours of PDF layout coding
 * 
 * @param {Object} invoice - Invoice data object
 * @param {string} invoice.invoiceNumber - Unique invoice number (required)
 * @param {string} [invoice.currency] - Currency code (default: from DEFAULT_CURRENCY)
 * @param {Object} [invoice.clientId] - Client information object
 * @param {Array} [invoice.items] - Array of invoice line items
 * @param {number} [invoice.subtotal] - Subtotal amount
 * @param {number} [invoice.taxRate] - Tax rate percentage
 * @param {number} [invoice.taxAmount] - Tax amount
 * @param {number} [invoice.discount] - Discount amount
 * @param {number} [invoice.total] - Total amount
 * @param {number} [invoice.amountPaid] - Amount paid
 * @param {string} [invoice.status] - Invoice status (paid, unpaid, overdue, partial, draft)
 * @param {string|Date} [invoice.issueDate] - Invoice issue date
 * @param {string|Date} [invoice.dueDate] - Invoice due date
 * @param {string} [invoice.notes] - Additional notes
 * 
 * @param {Object} [businessInfo] - Business information for header
 * @param {string} [businessInfo.businessName] - Business name
 * @param {string} [businessInfo.businessEmail] - Business email
 * @param {string} [businessInfo.businessPhone] - Business phone
 * @param {string} [businessInfo.businessAddress] - Business address
 * 
 * @param {string} [paperSize='a4'] - Paper size (a4, a5, letter, thermal80, thermal58)
 * @param {string} [mode='download'] - Output mode ('download' or 'print')
 * 
 * @returns {string|null} For print mode: object URL for printing; For download mode: null
 * 
 * @example
 * // Download PDF file
 * generateInvoicePDF(invoiceData, businessInfo, 'a4', 'download')
 * 
 * @example
 * // Open print dialog
 * const printUrl = generateInvoicePDF(invoiceData, businessInfo, 'a4', 'print')
 * window.open(printUrl)
 */
export const generateInvoicePDF = (
  invoice,
  businessInfo = {},
  paperSize = 'a4',
  mode = 'download'
) => {
  try {
    // STEP 1: Validate and sanitize input data
    // Why: Prevents crashes from missing or malformed data
    const validatedInvoice = validateInvoice(invoice)

    // STEP 2: Get configuration for requested paper size
    // Why: Different papers have different dimensions and margins
    const config = PAGE_CONFIG[paperSize] || PAGE_CONFIG.a4
    const pageW = config.width          // Page width in mm
    const mg = config.margins           // Margins (left, right, top, bottom)
    const cW = pageW - mg.l - mg.r      // Content width (page minus margins)
    const isA5 = paperSize === 'a5'     // Flag for A5-specific adjustments
    const isThermal = paperSize.startsWith('thermal')  // Flag for thermal printers

    // STEP 3: Create PDF document with proper settings
    const doc = createPDF(config)

    // STEP 4: Render based on paper type (completely different layouts)
    if (isThermal) {
      // Thermal printer layout - simple, compact, no colors
      renderThermalInvoice(doc, validatedInvoice, businessInfo, config, pageW, mg, cW, paperSize)
    } else {
      // Standard office printer layout - professional, colored, detailed

      // Initialize Y position from top margin
      let y = mg.t

      // Clean business info once for performance (avoid repeated cleaning)
      const cleanedBusiness = {
        name: cleanText(businessInfo.businessName || 'Your Business'),
        email: cleanText(businessInfo.businessEmail),
        phone: cleanText(businessInfo.businessPhone),
        address: cleanText(businessInfo.businessAddress)
      }

      // Render header with business info and colored background
      const headerH = renderHeader(doc, { ...businessInfo, ...cleanedBusiness }, { ...config, cW }, isA5, pageW, mg)

      // Invoice title and number (right-aligned in header)
      doc.setTextColor(...COLORS.TEXT_WHITE)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_HEADING : FONT_SIZES.STANDARD.A4_HEADING)
      doc.text('INVOICE', pageW - mg.r, isA5 ? 12 : 15, { align: 'right' })

      // Invoice number (smaller, below title)
      doc.setFontSize(isA5 ? 7.5 : 9)
      doc.setFont('helvetica', 'normal')
      doc.text(`#${cleanText(validatedInvoice.invoiceNumber)}`, pageW - mg.r, isA5 ? 19 : 23, { align: 'right' })

      // Currency display - show "PKR" instead of symbol to save space
      doc.setFontSize(isA5 ? FONT_SIZES.STANDARD.A5_SMALL : FONT_SIZES.STANDARD.A4_SMALL)
      doc.setTextColor(...COLORS.PRIMARY_LIGHT)
      const currencyDisplay = validatedInvoice.currency === 'PKR' ? 'PKR' : validatedInvoice.currency
      doc.text(currencyDisplay, pageW - mg.r, isA5 ? 24 : 29, { align: 'right' })

      // Status badge (colored indicator of invoice state)
      renderStatusBadge(doc, validatedInvoice.status, pageW, mg, headerH)

      // Bill-to section (client info and dates)
      y = headerH + SPACING.XXL
      const clientY = renderBillToSection(doc, validatedInvoice, config, y, pageW, mg, cW, isA5)

      // Get column widths based on paper size and currency
      const colWidths = getColumnWidths(paperSize, validatedInvoice.currency)
      const isPKR = validatedInvoice.currency === 'PKR'

      // Calculate table start position (after bill-to section)
      const startY = Math.max(y + (isA5 ? 28 : 34), clientY + SPACING.XL)

      // Handle empty items case for standard format
      if (validatedInvoice.items.length === 0) {
        // Render empty table message
        autoTable(doc, {
          startY: startY,
          head: [['Description', 'Unit', 'Qty', 'Rate', 'Amount']],
          body: [['No items to display', '', '', '', '']],
          styles: {
            font: 'helvetica',
            fontSize: isA5 ? FONT_SIZES.STANDARD.A5_TABLE : FONT_SIZES.STANDARD.A4_TABLE,
            cellPadding: isA5 ? 2 : 3,
            textColor: COLORS.TEXT_MEDIUM,
            overflow: 'linebreak',
            valign: 'middle',
            halign: 'center'
          },
          headStyles: {
            fillColor: COLORS.TABLE_HEADER,
            textColor: COLORS.TEXT_LIGHT,
            fontStyle: 'bold',
            fontSize: isA5 ? FONT_SIZES.STANDARD.A5_TABLE_HEADER : FONT_SIZES.STANDARD.A4_TABLE_HEADER,
            halign: 'center',
            valign: 'middle'
          },
          margin: { left: mg.l, right: mg.r },
          tableLineColor: COLORS.TABLE_BORDER,
          tableLineWidth: 0.3
        })
      } else {
        // Prepare table headers (adjust for PKR to show "Rs" instead of symbol)
        const rateHeader = isPKR ? `Rate (Rs)` : `Rate (${validatedInvoice.currency})`
        const amountHeader = isPKR ? `Amount (Rs)` : `Amount (${validatedInvoice.currency})`

        // Render the main items table using autoTable plugin
        // autoTable handles pagination, column widths, and styling automatically
        autoTable(doc, {
          startY: startY,
          head: [['Description', 'Unit', 'Qty', rateHeader, amountHeader]],
          body: validatedInvoice.items.map(item => [
            cleanText(item.description || ''),
            item.unit || 'pcs',
            String(item.quantity || 0),
            fmtAmt(item.rate, validatedInvoice.currency),
            fmtAmt(item.amount, validatedInvoice.currency)
          ]),
          styles: {
            font: 'helvetica',
            fontSize: isA5 ? FONT_SIZES.STANDARD.A5_TABLE : FONT_SIZES.STANDARD.A4_TABLE,
            cellPadding: isA5 ? 2 : 3,
            textColor: COLORS.TEXT_DARK,
            overflow: 'linebreak',
            valign: 'top'
          },
          headStyles: {
            fillColor: COLORS.TABLE_HEADER,
            textColor: COLORS.TEXT_LIGHT,
            fontStyle: 'bold',
            fontSize: isA5 ? FONT_SIZES.STANDARD.A5_TABLE_HEADER : FONT_SIZES.STANDARD.A4_TABLE_HEADER,
            halign: 'center',
            valign: 'middle'
          },
          alternateRowStyles: { fillColor: COLORS.TABLE_ROW_ALT },  // Zebra striping
          columnStyles: {
            0: { cellWidth: colWidths.desc, halign: 'left', overflow: 'linebreak' },
            1: { cellWidth: colWidths.unit, halign: 'center' },
            2: { cellWidth: colWidths.qty, halign: 'right' },
            3: { cellWidth: colWidths.rate, halign: 'right' },
            4: { cellWidth: colWidths.amount, halign: 'right' }
          },
          margin: { left: mg.l, right: mg.r },
          tableLineColor: COLORS.TABLE_BORDER,
          tableLineWidth: 0.3,
          pageBreak: 'auto',
          rowPageBreak: 'auto',
          showHead: 'everyPage'  // Repeat header on every page
        })
      }

      // Verify table rendered successfully
      if (!doc.lastAutoTable) {
        throw new Error('AutoTable failed to render')
      }

      // Render totals section (subtotal, tax, discount, total due)
      let currentY = renderTotals(doc, validatedInvoice, validatedInvoice.currency, isPKR, doc.lastAutoTable.finalY + SPACING.XL, pageW, mg, isA5)

      // Render notes section if there are any
      currentY = renderNotes(doc, validatedInvoice, config, currentY, mg, cW, isA5)

      // Render footer at bottom of page
      renderFooter(doc, config, pageW)
    }

    // STEP 5: Output based on mode
    if (mode === 'print') {
      // Create blob URL for printing (opens browser print dialog)
      const blob = doc.output('blob')
      const url = URL.createObjectURL(blob)
      // Auto-revoke after 60 seconds to prevent memory leak
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      return url
    }

    // Default: Save as file
    doc.save(`${validatedInvoice.invoiceNumber}-${paperSize}.pdf`)
    return null

  } catch (error) {
    // Graceful error handling - log but don't crash the application
    console.error('generateInvoicePDF: error generating PDF', error)
    return null
  }
}