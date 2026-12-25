import crypto from 'node:crypto'
import { promisify } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'
import mongoose from 'mongoose'

const { EJSON } = mongoose.mongo.BSON // keeps ids and dates exactly as they are
const scrypt = promisify(crypto.scrypt)
const MARK = Buffer.from('EMBACKUP1')
const SKIP = ['ratelimits'] // short-lived counts

const makeKey = (password, salt) => scrypt(password, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 })

async function collectionNames(db) {
  const all = await db.listCollections({}, { nameOnly: true }).toArray()
  return all.map((c) => c.name).filter((name) => !SKIP.includes(name) && !name.startsWith('system.'))
}

// Everything in the database, packed and encrypted
export async function makeBackup(db, password) {
  const collections = {}
  for (const name of await collectionNames(db)) collections[name] = await db.collection(name).find().toArray()
  const salt = crypto.randomBytes(16)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', await makeKey(password, salt), iv)
  const text = EJSON.stringify({ createdAt: new Date(), collections }, { relaxed: false })
  const body = Buffer.concat([cipher.update(gzipSync(text)), cipher.final()])
  return Buffer.concat([MARK, salt, iv, cipher.getAuthTag(), body])
}

export async function openBackup(file, password) {
  if (!file.subarray(0, MARK.length).equals(MARK)) throw new Error('This is not a backup made by this app')
  let at = MARK.length
  const take = (length) => file.subarray(at, (at += length))
  const [salt, iv, tag] = [take(16), take(12), take(16)]
  const decipher = crypto.createDecipheriv('aes-256-gcm', await makeKey(password, salt), iv).setAuthTag(tag)
  try {
    return EJSON.parse(gunzipSync(Buffer.concat([decipher.update(file.subarray(at)), decipher.final()])).toString(), { relaxed: false })
  } catch {
    throw new Error('Wrong password, or the file is damaged')
  }
}

export const count = ({ collections }) => Object.fromEntries(Object.entries(collections).map(([name, list]) => [name, list.length]))

// Only into an empty database, so nothing can be written over
export async function restoreBackup(db, { collections }) {
  for (const name of await collectionNames(db)) {
    if (await db.collection(name).findOne()) throw new Error(`The database is not empty ("${name}" has records). Restore into a new one.`)
  }
  for (const [name, list] of Object.entries(collections)) {
    if (list.length > 0) await db.collection(name).insertMany(list)
  }
}
