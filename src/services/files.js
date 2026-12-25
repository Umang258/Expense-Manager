import { toCsv } from '../utils/transactions'
import { isNative } from './platform'

// Returns false if the user decided not to save it. A browser doesn't tell.
export async function saveFile(contents, name, type) {
  if (isNative) return (await import('../native/device')).saveFile(contents, name, type)
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

export function saveCsv(transactions, name) {
  // The first character tells Excel that the file is UTF-8
  saveFile(`\uFEFF${toCsv(transactions)}`, `${name}.csv`, 'text/csv;charset=utf-8').catch((err) => alert(err.message))
}
