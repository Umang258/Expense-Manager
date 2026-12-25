import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { isNative } from '../services/platform'

export const th = 'py-1.5 pr-3 text-left font-semibold border-b border-black'
export const td = 'py-1.5 pr-3 align-top border-b border-gray-300'

// Opens the browser's print window, where the user can save a PDF, with only this content.
// index.css hides the app while it is there.
export default function PrintSheet({ fileName, onDone, children }) {
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  useEffect(() => {
    // Browsers suggest the page title as the PDF's file name
    const title = document.title
    document.title = fileName
    const finish = () => done.current()
    // Android sends this after drawing the preview, and draws the page again for the file itself
    if (!isNative) window.addEventListener('afterprint', finish)
    const print = async () => {
      if (isNative) {
        const { print } = await import('../native/device')
        await print(fileName).catch((err) => alert(err.message))
        finish()
      } else window.print()
    }
    const timer = setTimeout(print, 50)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('afterprint', finish)
      document.title = title
    }
  }, [fileName])

  return createPortal(<div className="print-sheet hidden print:block text-black text-sm" data-testid="print-sheet">{children}</div>, document.body)
}
