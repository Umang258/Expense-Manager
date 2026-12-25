import { isNative } from './platform'

// Reads text from a photo on this device. All of its files come from this app's own
// address (see vite.config.js), and the photo is never sent anywhere.
export async function readText(blob, onProgress) {
  const { createWorker, OEM } = await import('tesseract.js')
  const offline = () => new Error('The text reader needs internet the first time. You can fill in the details yourself.')
  let worker
  try {
    worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr',
      workerBlobURL: false,
      cacheMethod: 'none', // the service worker keeps the files
      gzip: !isNative, // Android unpacks .gz files when it builds the app
      logger: ({ status, progress }) => status === 'recognizing text' && onProgress(progress),
      errorHandler: () => {},
    })
  } catch {
    throw offline()
  }
  try {
    return (await worker.recognize(blob)).data.text
  } finally {
    await worker.terminate()
  }
}
