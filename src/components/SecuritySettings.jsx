import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import Dropdown from './Dropdown'
import FormModal, { Field } from './FormModal'
import { getAutoLock, setAutoLock, useLock } from '../hooks/useLock'
import { changePin, disableLock, disablePasskey, enableLock, enablePasskey, lockNow, MIN_LENGTH, passkeyPossible } from '../local/lock'
import { fieldClass } from '../utils/constants'

const buttonClass = 'px-4 py-2.5 rounded-xl text-sm font-medium border border-app text-app hover:bg-app-muted transition-colors'

const ACTIONS = {
  enable: { title: 'Set a PIN or Password', action: 'Turn on', isNew: true, run: (_, next) => enableLock(next) },
  change: { title: 'Change PIN or Password', action: 'Change', needsOld: true, isNew: true, run: changePin },
  disable: { title: 'Turn Off the Lock', action: 'Turn off', needsOld: true, run: disableLock },
  passkey: { title: 'Fingerprint or Face Unlock', action: 'Continue', needsOld: true, run: enablePasskey },
}

function PinModal({ kind, onClose }) {
  const { title, action, needsOld, isNew, run } = ACTIONS[kind]
  const [old, setOld] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const input = (value, setValue, autoComplete) => ({ type: 'password', required: true, autoComplete, value, onChange: (e) => setValue(e.target.value), className: fieldClass })

  const save = async () => {
    if (isNew && next !== again) throw new Error('The two entries are different')
    await run(old, next)
  }

  return (
    <FormModal title={title} action={action} onSave={save} onClose={onClose}>
      {needsOld && <Field label="Current PIN or password"><input {...input(old, setOld, 'current-password')} /></Field>}
      {isNew && (
        <>
          <Field label="New PIN or password"><input {...input(next, setNext, 'new-password')} /></Field>
          <Field label="Repeat it"><input {...input(again, setAgain, 'new-password')} /></Field>
          <p className="text-sm text-app-muted">At least {MIN_LENGTH} digits or characters. A PIN keeps out people who pick up your device. A long password also protects a stolen copy of the data.</p>
          <p className="text-sm font-medium text-app">If you forget it, nobody can recover your records. You would need a backup file.</p>
        </>
      )}
      {kind === 'disable' && <p className="text-sm text-app-muted">Your records will be stored without encryption again.</p>}
    </FormModal>
  )
}

export default function SecuritySettings() {
  const { enabled, passkey } = useLock()
  const [modal, setModal] = useState(null)
  const [canPasskey, setCanPasskey] = useState(false)
  const [minutes, setMinutes] = useState(getAutoLock)
  const [message, setMessage] = useState('')

  useEffect(() => {
    passkeyPossible().then(setCanPasskey)
  }, [])

  const start = () => {
    if (localStorage.getItem('lastBackup') !== format(new Date(), 'yyyy-MM-dd')) {
      return setMessage('Save a backup file first, under Data & Backup. If you forget the PIN, the backup is the only way to get your records back.')
    }
    setMessage('')
    setModal('enable')
  }

  return (
    <section className="bg-app-elevated rounded-2xl border border-app shadow-app">
      <div className="px-6 py-4 border-b border-app-light">
        <h2 className="text-base font-semibold text-app">Lock</h2>
        <p className="text-sm text-app-muted mt-0.5">Encrypts your records and asks for a PIN or password to open them</p>
      </div>
      <div className="p-6 space-y-4 text-sm text-app">
        {!enabled ? (
          <button type="button" onClick={start} className="px-4 py-2.5 rounded-xl text-white font-medium bg-app-primary">Turn on lock</button>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span>Lock when not used for</span>
              <Dropdown
                value={minutes}
                onChange={(v) => { if (v) { setAutoLock(v); setMinutes(v) } }}
                options={[1, 5, 15, 30].map((m) => ({ value: m, label: m === 1 ? '1 minute' : `${m} minutes` }))}
                className="w-40"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={lockNow} className={buttonClass}>Lock now</button>
              <button type="button" onClick={() => setModal('change')} className={buttonClass}>Change PIN or password</button>
              {passkey && <button type="button" onClick={() => disablePasskey().catch((err) => setMessage(err.message))} className={buttonClass}>Turn off fingerprint or face</button>}
              {!passkey && canPasskey && <button type="button" onClick={() => setModal('passkey')} className={buttonClass}>Use fingerprint or face</button>}
              <button type="button" onClick={() => setModal('disable')} className={buttonClass}>Turn off lock</button>
            </div>
            <p className="text-app-muted">The app also locks whenever it is closed or reloaded.</p>
          </>
        )}
        <p role="status" className={message ? '' : 'sr-only'}>{message}</p>
      </div>
      {modal && <PinModal kind={modal} onClose={() => setModal(null)} />}
    </section>
  )
}
