
export const CURRENCIES = {
  PKR: { symbol: '₨', name: 'Pakistani Rupee', locale: 'ur-PK' }, // Pakistan
  USD: { symbol: '$', name: 'US Dollar', locale: 'en-US' }, // United States
  EUR: { symbol: '€', name: 'Euro', locale: 'de-DE' }, // Europe
  GBP: { symbol: '£', name: 'British Pound', locale: 'en-GB' }, // United Kingdom
  AED: { symbol: 'د.إ', name: 'UAE Dirham', locale: 'ar-AE' }, // United Arab Emirates
  SAR: { symbol: '﷼', name: 'Saudi Riyal', locale: 'ar-SA' }, // Saudi Arabia
  INR: { symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' }, // India
  CAD: { symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA' }, // Canada
  AUD: { symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' }, // Australia
  JPY: { symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' }, // Japan
}

export const CURRENCY_LIST = Object.keys(CURRENCIES)


export const DEFAULT_CURRENCY = 'PKR'

export const currencySymbol = (code = DEFAULT_CURRENCY) =>
  CURRENCIES[code]?.symbol || code


export const fmtCurrency = (n, code = DEFAULT_CURRENCY) => {
  const sym = currencySymbol(code) // Get symbol for this currency
  const num = Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2, // Always show 2 decimal places (e.g., 5.00 not 5)
    maximumFractionDigits: 2  // Never more than 2 decimal places
  })
  // Some currencies (Arabic) display symbol after the number
  const suffixSymbols = ['د.إ', '﷼']
  if (suffixSymbols.includes(sym)) return `${num} ${sym}` // Suffix format: "1,000.00 د.إ"
  return `${sym}${num}`                                    // Prefix format: "$1,000.00"
}

export const fmt = (n) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })


export const today = () => new Date().toISOString().slice(0, 10)


export const dueIn = (days = 30) => {
  const d = new Date()                    // Get current date
  d.setDate(d.getDate() + days)           // Add specified number of days
  return d.toISOString().slice(0, 10)     // Return as YYYY-MM-DD string
}

export const calcTotals = (items, taxRate) => {
  // Sum all line items: quantity × rate for each item (handle missing values with || 0)
  const subtotal = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0)
  // Calculate tax amount from subtotal percentage
  const taxAmount = subtotal * (Number(taxRate) || 0) / 100
  // Final total = subtotal + tax (discount deducted separately in form/backend)
  return { subtotal, taxAmount, total: subtotal + taxAmount }
}


export const avatarInitials = (name = '') =>
  name.split(' ')                   // Split name into words by space
    .map(w => w[0])               // Take first character of each word
    .join('')                     // Join all initials together
    .toUpperCase()                // Convert to uppercase
    .slice(0, 2)                  // Keep only first 2 initials (max)
  || '?'                          // Fallback to '?' if name is empty

// Generate a consistent background color for avatar based on name
// Uses a simple hash function so the same name always gets the same color
// Example: avatarBg('John') → 'bg-violet-500' (always the same for 'John')
// Example: avatarBg('Ali') → 'bg-sky-500' (always the same for 'Ali')
export const avatarBg = (name = '') => {
  // Array of Tailwind CSS background color classes to choose from
  const colors = [
    'bg-violet-500', 'bg-sky-500', 'bg-emerald-500', 'bg-rose-400',
    'bg-amber-500', 'bg-teal-500', 'bg-pink-500', 'bg-orange-500'
  ]
  // Generate a simple numeric hash from the name string
  // Each character's ASCII code is combined using bit shifting for distribution
  let h = 0
  for (const c of name) h = c.charCodeAt(0) + ((h << 5) - h) // Polynomial hash
  // Use modulo to pick a color from the array (Math.abs handles negative hash values)
  return colors[Math.abs(h) % colors.length]
}
