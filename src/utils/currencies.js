// Every currency has 2 decimals unless listed here. Stored amounts depend on this, so
// never change it for a currency that is already in the list.
const DECIMALS = { JPY: 0, KRW: 0, VND: 0, CLP: 0, UGX: 0, KWD: 3, BHD: 3, OMR: 3, JOD: 3, TND: 3 }

export const CURRENCIES = {
  INR: 'Indian rupee', USD: 'US dollar', EUR: 'Euro', GBP: 'British pound', AED: 'UAE dirham', AUD: 'Australian dollar',
  BDT: 'Bangladeshi taka', BHD: 'Bahraini dinar', BRL: 'Brazilian real', CAD: 'Canadian dollar', CHF: 'Swiss franc',
  CLP: 'Chilean peso', CNY: 'Chinese yuan', CZK: 'Czech koruna', DKK: 'Danish krone', EGP: 'Egyptian pound',
  HKD: 'Hong Kong dollar', HUF: 'Hungarian forint', IDR: 'Indonesian rupiah', ILS: 'Israeli shekel', JOD: 'Jordanian dinar',
  JPY: 'Japanese yen', KES: 'Kenyan shilling', KRW: 'South Korean won', KWD: 'Kuwaiti dinar', LKR: 'Sri Lankan rupee',
  MXN: 'Mexican peso', MYR: 'Malaysian ringgit', NGN: 'Nigerian naira', NOK: 'Norwegian krone', NPR: 'Nepalese rupee',
  NZD: 'New Zealand dollar', OMR: 'Omani rial', PHP: 'Philippine peso', PKR: 'Pakistani rupee', PLN: 'Polish zloty',
  QAR: 'Qatari riyal', RON: 'Romanian leu', SAR: 'Saudi riyal', SEK: 'Swedish krona', SGD: 'Singapore dollar',
  THB: 'Thai baht', TND: 'Tunisian dinar', TRY: 'Turkish lira', TWD: 'New Taiwan dollar', UGX: 'Ugandan shilling',
  VND: 'Vietnamese dong', ZAR: 'South African rand',
}

export const isCurrency = (code) => Object.hasOwn(CURRENCIES, code ?? '')
export const decimalsOf = (code) => DECIMALS[code] ?? 2
export const currencyOptions = Object.entries(CURRENCIES).map(([value, name]) => ({ value, label: `${value} · ${name}` }))

// The currency of the open profile. Online accounts always use rupees.
export const DEFAULT_CURRENCY = 'INR'
let main = DEFAULT_CURRENCY
export const getMainCurrency = () => main
export const setMainCurrency = (code) => (main = isCurrency(code) ? code : DEFAULT_CURRENCY)

// For the step of a number input: 0.01, or 1 for currencies without decimals
export const amountStep = (code = main) => (1 / 10 ** decimalsOf(code)).toFixed(decimalsOf(code))
