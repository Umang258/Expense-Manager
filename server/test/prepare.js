// Downloads the temporary MongoDB once, before the test files start. They run at
// the same time, and would otherwise get in each other's way downloading it.
import { MongoBinary } from 'mongodb-memory-server-core'

await MongoBinary.getPath()
