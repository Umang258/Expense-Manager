// Uses the Android app on a phone or emulator that is connected with adb.
//   node test/android/app.js <app.apk>
// Deletes the app's records on that device, and changes its clock.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { _android as android } from 'playwright-core'

const PKG = 'io.github.umang258.expensemanager'
const OUT = 'phone-test'
mkdirSync(OUT, { recursive: true })

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1e8 })
const shell = (command) => adb('shell', command)
let failed = 0
const ok = (condition, message, details = '') => {
  if (!condition) failed++
  console.log(condition ? 'ok  ' : 'FAIL', message, condition ? '' : details)
}
const picture = (name) => writeFileSync(`${OUT}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }))

async function until(check, message, seconds = 20) {
  for (let i = 0; i < seconds * 2; i++) {
    const result = await check()
    if (result) return result
    await wait(500)
  }
  throw new Error(`Waited too long: ${message}`)
}

// Taps something outside the web page, such as Android's own Save button
// Empty if Android can't read the screen at this moment. Never an older screen.
const readScreen = () => shell('rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; cat /sdcard/ui.xml 2>/dev/null || true')
function tapNow(pattern) {
  const nodes = readScreen().match(/<node [^>]*>/g) ?? []
  const node = nodes.find((n) => pattern.test(n.match(/ text="([^"]*)"/)?.[1]) || pattern.test(n.match(/content-desc="([^"]*)"/)?.[1]))
  const place = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
  if (!place) return false
  const [x1, y1, x2, y2] = place.slice(1).map(Number)
  shell(`input tap ${(x1 + x2) / 2} ${(y1 + y2) / 2}`)
  return true
}
const tap = (pattern) => until(() => tapNow(pattern), `a button named ${pattern}`)
// The first file with this name, anywhere the user can save
const findFile = (name) => shell(`find /sdcard/ -name '${name}' 2>/dev/null || true`).trim().split('\n')[0].trim()
const inFront = () => shell('dumpsys window | grep -E mCurrentFocus || true')

let page
try {
  adb('install', '-r', process.argv[2])
  shell(`pm clear ${PKG}`)
  // On a slow emulator, a message that another app isn't responding could cover this one
  shell('settings put global hide_error_dialogs 1')
  const closeMessage = () => inFront().includes('Application Not Responding') && tapNow(/^Wait$/)
  setInterval(() => {
    try {
      closeMessage()
    } catch {
      // adb is starting again
    }
  }, 4000).unref()
  shell('input keyevent HOME')
  let calm = 0
  await until(() => {
    closeMessage()
    calm = /launcher/i.test(inFront()) && /text="Chrome"|content-desc="Chrome"/.test(readScreen()) ? calm + 1 : 0
    return calm === 5
  }, 'the home screen', 150)
  const [device] = await android.devices()
  const open = async () => {
    shell(`am start -W -n ${PKG}/.MainActivity`)
    // By process, or it could still find the one that was just closed
    const socketName = `webview_devtools_remote_${shell(`pidof ${PKG}`).trim()}`
    const view = await device.webView({ socketName }, { timeout: 60000 })
    page = await view.page()
    page.setDefaultTimeout(20000)
    page.on('pageerror', (e) => ok(false, 'no page errors', e.message))
    page.on('console', (m) => !m.text().includes('example.com') && /Content Security Policy|Refused to/.test(m.text()) && ok(false, 'allowed by the security policy', m.text()))
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const go = (name) => page.getByRole('link', { name, exact: true }).click()
  const privacy = async () => {
    await go('Settings')
    await page.getByRole('link', { name: /^Privacy, Data/ }).click()
  }
  const quick = () => page.locator('#quick-add')
  const add = async (text) => {
    await quick().fill(text)
    await quick().press('Enter')
    await page.getByText(`Added ₹${text.split(' ')[0]}`).waitFor()
  }

  // One problem must not hide the others
  const part = async (name, steps) => {
    try {
      await steps()
    } catch (err) {
      ok(false, name, `${err.message}\n${inFront()}`)
      picture(`failed-${name.replaceAll(' ', '-')}`)
      // Start again from the dashboard
      shell(`am force-stop ${PKG}`)
      await open()
      const pin = page.getByLabel('PIN', { exact: true })
      await quick().or(pin).first().waitFor()
      if (await pin.isVisible()) {
        await pin.fill('482913')
        await button('Unlock').click()
      }
      await go('Dashboard')
    }
  }

  await open()
  await quick().waitFor({ timeout: 60000 })
  ok(true, 'opens straight away, without an account')
  for (const text of ['250 lunch', '40 tea', '60 bus', '70 coffee', '80 grocery']) await add(text)
  await wait(500)
  picture('1-dashboard')
  ok(await page.evaluate(() => fetch('https://example.com', { mode: 'no-cors' }).then(() => false, () => true)), 'the internet is out of reach')

  // Back button
  await part('back button', async () => {
    await button('+ Add Expense').click()
    await page.getByRole('dialog').waitFor()
    shell('input keyevent BACK')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await go('Settings')
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor()
    ok((await page.getByText('Sign in to an online account').count()) === 0, 'nothing about online accounts')
    shell('input keyevent BACK')
    await quick().waitFor()
    ok(true, 'the back button closes windows and goes back')
  })

  // Before the reminder, which must still open the app with another icon
  await part('app icon', async () => {
    const icon = () => shell(`cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER ${PKG}`)
    ok(/IconGreen/.test(icon()), 'starts with the green icon', icon())
    await go('Settings')
    await button('Blue icon').click()
    await until(() => /IconBlue/.test(icon()), 'the blue icon')
    ok(/launcher|expensemanager/.test(inFront()) && Boolean(shell(`pidof ${PKG}`).trim()), 'the app icon can be changed while the app is open')
    await button('Blue icon').scrollIntoViewIfNeeded()
    picture('16-icon')
    await go('Dashboard')
  })

  // Widgets on the home screen
  const home = async (pattern, message) => {
    shell('input keyevent HOME')
    await wait(1500)
    let tries = 0
    return until(async () => {
      const screen = readScreen()
      if (pattern.test(screen)) return screen
      // The widgets may be on the second page of the home screen
      if (++tries % 2) shell('input swipe 900 1300 150 1300 200')
      else shell('input keyevent HOME')
      await wait(1000)
      return false
    }, message)
  }
  await part('widgets', async () => {
    for (const name of ['This month', 'Last 16 weeks']) {
      await open()
      await go('Settings')
      await button(`Add ${name}`).click()
      await tap(/^add( to home screen| automatically)?$/i)
      await wait(2000)
    }
    await open()
    await go('Dashboard')
    await home(/₹500/, 'the widget to show the expenses')
    await open()
    await add('10 snack')
    const screen = await home(/₹510/, 'the widget to show the new entry')
    ok(/1 day in a row/.test(screen), 'widgets show spending and the streak')
    picture('10-widgets')
    await tap(/^Add an entry$/)
    await until(() => page.evaluate(() => document.activeElement?.id === 'quick-add'), 'the cursor in Quick Add')
    await until(() => /mInputShown=true/.test(shell('dumpsys input_method | grep mInputShown || true')), 'the keyboard')
    ok(true, 'the + on a widget opens Quick Add with the keyboard')
    shell('input keyevent BACK')
  })

  // A reminder while the app is closed
  await part('reminder', async () => {
    shell(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`)
    await go('Settings')
    await page.getByRole('checkbox', { name: /send notifications/ }).click()
    await page.getByRole('checkbox', { name: /Include names/ }).waitFor()
    await go('Dashboard')
    shell('input keyevent HOME')
    await until(() => shell('dumpsys alarm').includes(`${PKG}/com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher`), 'a planned reminder')
    await wait(2000)
    adb('root')
    await wait(3000)
    adb('wait-for-device')
    // What Android does when it needs memory. "force-stop" would also cancel the reminder.
    shell(`kill -9 $(pidof ${PKG})`)
    await until(() => shell(`pidof ${PKG} || true`).trim() === '', 'the app to close')
    shell('settings put global auto_time 0')
    const tomorrow = new Date(Number(shell('date +%s')) * 1000 + 86400000)
    // An hour late, because Android may wait that long. Two digits each: month, day, hour, minute, then the year
    shell(`date ${String(tomorrow.getUTCMonth() + 1).padStart(2, '0')}${String(tomorrow.getUTCDate()).padStart(2, '0')}1005${tomorrow.getUTCFullYear()}`)
    shell('am broadcast -a android.intent.action.TIME_SET >/dev/null 2>&1 || true')
    const notes = await until(() => {
      const all = shell('dumpsys notification --noredact')
      return all.includes(`pkg=${PKG}`) && all
    }, 'the reminder', 90)
    ok(/A backup is due/.test(notes), 'a reminder arrived while the app was closed')
    ok(!/₹/.test(notes), 'without amounts')
    shell('cmd statusbar expand-notifications')
    await wait(1500)
    picture('2-reminder')
    await tap(/A backup is due/)
    await wait(3000)
    await open()
    await page.getByRole('heading', { name: /^Privacy, Data/ }).waitFor()
    ok(true, 'tapping it opens the right screen, and the records are still there')
    picture('3-privacy')
  })

  // Save a backup through Android's own file window
  await part('backup file', async () => {
    await privacy()
    await button('Save backup file').click()
    await tap(/^save$/i)
    await page.getByText('Backup saved.').waitFor()
    const file = findFile('expense-manager-backup-*.json*')
    const backup = JSON.parse(shell(`cat '${file}'`))
    ok(JSON.stringify(backup).includes('grocery') || JSON.stringify(backup).includes('Grocery'), 'the backup file is complete')
  })

  // Automatic backups
  await part('automatic backup', async () => {
    const files = () => shell("ls /sdcard/Documents/Backups 2>/dev/null || true").trim().split(/\s+/).filter(Boolean).sort()
    shell('mkdir -p /sdcard/Documents/Backups')
    shell('touch /sdcard/Documents/Backups/holiday.json')
    await privacy()
    await button('Set up automatic backups').click()
    await button('Choose folder').click()
    await tap(/^Backups$/)
    await wait(1000)
    picture('14-folder')
    await tap(/^use this folder$/i)
    await tap(/^allow$/i)
    await page.getByText('Backup saved.').waitFor()
    ok(files().length === 2, 'the first automatic backup is saved', files().join())
    picture('15-automatic')
    await go('Dashboard')
    await add('5 lunch gum')
    shell('input keyevent HOME')
    await wait(3000)
    ok(files().length === 2, 'no second one on the same day', files().join())
    const next = new Date(Number(shell('date +%s')) * 1000 + 86400000).toISOString()
    shell(`date ${next.slice(5, 7)}${next.slice(8, 10)}1105${next.slice(0, 4)}`)
    await open()
    await until(() => files().length === 3, 'the backup of the next day')
    await wait(2000)
    const saved = JSON.parse(shell(`cat /sdcard/Documents/Backups/${files().filter((f) => f.startsWith('expense')).at(-1)}`))
    ok(saved.data.includes('gum'), 'the next day, one is made by itself, with the new entry')
    ok(files().includes('holiday.json'), 'other files in the folder are left alone')
  })

  // Save a report as a PDF
  await part('pdf', async () => {
    await go('Reports')
    await button('All time').click()
    await button('Save as PDF').click()
    await until(() => /printspooler/.test(inFront()), 'the print window')
    await wait(4000)
    picture('4-print')
    // Some phones have "Save as PDF" chosen already
    if (/Select a printer/.test(await until(readScreen, 'the print window'))) {
      await tap(/^Select a printer$/)
      await tap(/^Save as PDF$/)
      await wait(3000)
      picture('4-print')
    }
    await tap(/^save to pdf$/i)
    await tap(/^save$/i)
    await until(() => inFront().includes(PKG), 'the app to come back', 40)
    await page.locator('.print-sheet').waitFor({ state: 'detached' })
    const pdf = findFile('expense-report*.pdf*')
    adb('pull', pdf, `${OUT}/report.pdf`)
    const text = execFileSync('pdftotext', ['-layout', `${OUT}/report.pdf`, '-'], { encoding: 'utf8' })
    ok(/Expense report: All time/.test(text) && /grocery/.test(text) && !/Export CSV/.test(text), 'a report can be saved as a PDF, with the report in it', text.slice(0, 300))
  })

  // Read a receipt
  await part('receipt', async () => {
    await go('Dashboard')
    await page.getByRole('link', { name: 'Receipts' }).click()
    await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 640 })
      const draw = canvas.getContext('2d')
      draw.fillStyle = '#fff'
      draw.fillRect(0, 0, 480, 640)
      draw.fillStyle = '#000'
      draw.font = '24px monospace'
      ;['DMart Ready', 'Ring Road, Surat', 'Date: 20/12/2026', '', 'Milk          66.00', 'Rice        1180.40', '', 'Grand Total 1246.40'].forEach((line, i) => draw.fillText(line, 24, 60 + i * 44))
      const blob = await new Promise((resolve) => canvas.toBlob(resolve))
      const files = new DataTransfer()
      files.items.add(new File([blob], 'receipt.png', { type: 'image/png' }))
      const input = document.querySelector('main input[type=file]')
      input.files = files.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await page.getByRole('dialog').getByText(/Found the/).waitFor({ timeout: 90000 })
    ok((await page.getByRole('dialog').locator('input[type=number]').inputValue()) === '1246.4', 'reads a receipt on the phone')
    picture('5-receipt')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  })

  // Lock, then open the app again
  await part('lock', async () => {
    await privacy()
    await button('Turn on lock').click()
    const fields = page.getByRole('dialog').locator('input')
    await fields.nth(0).fill('482913')
    await fields.nth(1).fill('482913')
    await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    shell(`am force-stop ${PKG}`)
    await open()
    await page.getByText('Expense Manager is locked').waitFor()
    picture('6-locked')
    await page.getByLabel('PIN', { exact: true }).fill('482913')
    await button('Unlock').click()
    await page.getByText('₹250').first().waitFor()
    ok(true, 'locked after closing, and the PIN opens it')
  })

  await part('widgets while locked', async () => {
    const kept = shell(`run-as ${PKG} cat shared_prefs/widgets.xml`)
    ok(/hidden/.test(kept) && !/₹|levels/.test(kept), 'no unencrypted summary is left on the phone', kept)
    const screen = await home(/Hidden for your privacy/, 'the widgets to hide the records')
    ok(!/₹|in a row/.test(screen), 'widgets show no records while the lock is on')
    picture('11-widgets-locked')
    await open()
  })

  await part('fingerprint', async () => {
    const finger = (id) => adb('emu', 'finger', 'touch', String(id))
    // Teach the emulated phone a fingerprint
    shell('locksettings set-pin 1234')
    shell('am start -a android.settings.FINGERPRINT_ENROLL')
    await wait(3000)
    shell('input text 1234')
    shell('input keyevent ENTER')
    const known = () => /"count":[1-9]/.test(shell('dumpsys fingerprint'))
    for (let i = 0; i < 40 && !known(); i++) {
      const next = readScreen().match(/text="(I agree|Agree|More|Next|Start|Continue)"/i)
      if (next) await tap(new RegExp(`^${next[1]}$`, 'i'))
      else finger(1)
      await wait(700)
    }
    picture('12-enrolled')
    if (!known()) throw new Error('The emulator did not learn the fingerprint')
    shell('input keyevent HOME')
    await open()

    const asking = () => until(() => /Open Expense Manager/.test(readScreen()), 'the fingerprint window')
    await privacy()
    await button('Use fingerprint or face').click()
    await page.getByRole('dialog').locator('input').fill('482913')
    await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click()
    await asking()
    finger(1)
    await button('Turn off fingerprint or face').waitFor()

    shell(`am force-stop ${PKG}`)
    await open()
    await asking()
    picture('13-fingerprint')
    finger(2)
    await wait(1500)
    ok(await page.getByText('Expense Manager is locked').isVisible(), 'another finger does not open the app')
    finger(1)
    await page.getByRole('link', { name: 'Settings', exact: true }).waitFor()
    await go('Dashboard')
    await page.getByText('₹250').first().waitFor()
    ok(true, 'the fingerprint opens the app')

    shell(`am force-stop ${PKG}`)
    await open()
    await asking()
    await tap(/^Use PIN$/)
    await page.getByLabel('PIN', { exact: true }).fill('482913')
    await button('Unlock').click()
    await page.getByText('₹250').first().waitFor()
    ok(true, 'the PIN still works')
  })

  // Dark mode, and the keyboard
  await part('dark mode', async () => {
    await go('Settings')
    await button('Dark').click()
    await go('Dashboard')
    await quick().waitFor()
    ok((await page.evaluate(() => window.scrollY)) === 0, 'a new page starts at the top')
    picture('7-dark')
    const chart = page.locator('.recharts-bar-rectangle path').first()
    await chart.scrollIntoViewIfNeeded()
    await wait(2000)
    ok((await chart.boundingBox()).height > 20, 'the chart is drawn')
    picture('9-chart')
    await button('+ Add Expense').click()
    await page.getByRole('dialog').locator('input[type=number]').click()
    await wait(1500)
    picture('8-keyboard')
  })
} catch (err) {
  failed++
  console.log('FAILED', err.message)
  console.log(inFront())
  try {
    picture('failed')
    writeFileSync(`${OUT}/log.txt`, adb('logcat', '-d', '-t', '1500'))
  } catch {
    // The device is gone
  }
}
process.exit(failed ? 1 : 0)
