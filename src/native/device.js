import { registerPlugin } from '@capacitor/core'

// The Java side is DevicePlugin.java
const Device = registerPlugin('Device')
const PART = 500000 // characters sent at a time

// Sends a text in parts, because one very large message could fail
async function inParts(contents, send) {
  for (let at = 0; at === 0 || at < contents.length; ) {
    let end = Math.min(at + PART, contents.length)
    // Don't split a character that is stored in two halves, such as an emoji
    if (end < contents.length && /[\uD800-\uDBFF]/.test(contents[end - 1])) end++
    await send(contents.slice(at, end), at === 0)
    at = end
    if (contents.length === 0) break
  }
}

// False if the user closed the window without choosing a place
export async function saveFile(contents, name, type) {
  const { chosen } = await Device.chooseFile({ name, type: type.split(';')[0] })
  if (!chosen) return false
  await inParts(contents, (text, first) => Device.writeFile({ text, first }))
  return true
}

export const print = (name) => Device.print({ name })
export const shareText = (title, text) => Device.shareText({ title, text })
export const showKeyboard = () => Device.showKeyboard()
export const setBars = (dark, color) => Device.setBars({ dark, color })

export async function chooseFolder() {
  const { folder, name } = await Device.chooseFolder()
  return folder ? { folder, folderName: name } : null
}
export const releaseFolder = (folder) => Device.releaseFolder({ folder })

export async function writeToFolder({ folder, name, contents, keep }) {
  await Device.startAutoFile({ folder, name })
  await inParts(contents, (text) => Device.writeAutoFile({ text }))
  await Device.finishAutoFile({ folder, keep })
}

export const getIcon = async () => (await Device.getIcon()).name
export const setIcon = (name) => Device.setIcon({ name })
