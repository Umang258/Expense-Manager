import { registerPlugin } from '@capacitor/core'
import { localApi } from '../local/api'
import { getLockState } from '../local/lock'
import { amountsHidden } from '../utils/privacy'
import { buildSummary } from '../utils/widgets'

// The Java side is DevicePlugin.java and Widgets.java
const Device = registerPlugin('Device')

export const canAddWidgets = async () => (await Device.widgetState()).canAdd
export const addWidget = (name) => Device.addWidget({ name })

let updating = Promise.resolve()
// One at a time, or an older summary could replace a newer one
export function updateWidgets() {
  updating = updating.then(update).catch((err) => console.error('Could not update the widgets:', err.message))
  return updating
}

// The summary isn't encrypted, so it has no records in it while the lock is on
async function update() {
  if (getLockState().enabled || amountsHidden()) return Device.showInWidgets({ summary: '{"hidden":true}' })
  const { inUse } = await Device.widgetState()
  const summary = inUse ? buildSummary(await localApi.transactions.list()) : {}
  await Device.showInWidgets({ summary: JSON.stringify(summary) })
}
