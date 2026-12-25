import { registerPlugin } from '@capacitor/core'

// Web views don't support the way browsers do this, so the Android app has its own. The Java
// side is UnlockPlugin.java.
const Unlock = registerPlugin('Unlock')

const toText = (bytes) => btoa(String.fromCharCode(...bytes))
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

export const fingerprint = {
  possible: async () => (await Unlock.possible()).possible,
  // Both ask for the fingerprint or face
  seal: async (secret) => {
    const { data, iv } = await Unlock.seal({ secret: toText(secret) })
    return { data, iv }
  },
  open: async ({ data, iv }) => toBytes((await Unlock.open({ data, iv })).secret),
  forget: () => Unlock.forget(),
}
