// True in the Android app, which is made with "npm run build:android". Everything used only
// there is left out of the website.
export const isNative = import.meta.env.MODE === 'android'
