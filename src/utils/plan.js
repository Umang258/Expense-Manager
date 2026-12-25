// What Free and Premium include. Everything is free unless the feature is listed in
// VITE_PREMIUM_FEATURES (see .env.example). There are no purchases yet: that needs a real
// payment provider, which would then decide what isPremium returns.
//
// Only adding something new may depend on this. Opening, exporting and backing up what
// someone already has must always work, whatever their plan is.
export const FEATURES = ['profiles', 'invoices', 'csvImport', 'googleDrive']

const paid = (import.meta.env?.VITE_PREMIUM_FEATURES ?? '').split(',').map((f) => f.trim()).filter(Boolean)
const isPremium = () => false

export const canAdd = (feature, premiumFeatures = paid, premium = isPremium()) => premium || !premiumFeatures.includes(feature)
