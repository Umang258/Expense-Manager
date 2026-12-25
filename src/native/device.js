import { registerPlugin } from '@capacitor/core'

// The Java side is DevicePlugin.java
const Device = registerPlugin('Device')
const PART = 500000 // characters sent at a time

// False if the user closed the window without choosing a place
export async function saveFile(contents, name, type) {
  const { chosen } = await Device.chooseFile({ name, type: type.split(';')[0] })
  if (!chosen) return false
  for (let at = 0; at === 0 || at < contents.length; ) {
    let end = Math.min(at + PART, contents.length)
    // Don't split a character that is stored in two halves, such as an emoji
    if (end < contents.length && /[\uD800-\uDBFF]/.test(contents[end - 1])) end++
    await Device.writeFile({ text: contents.slice(at, end), first: at === 0 })
    at = end
    if (contents.length === 0) break
  }
  return true
}

export const print = (name) => Device.print({ name })
export const shareText = (title, text) => Device.shareText({ title, text })
export const showKeyboard = () => Device.showKeyboard()
export const setBars = (dark, color) => Device.setBars({ dark, color })
