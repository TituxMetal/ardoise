// The suite's own addresses, in one place: `playwright.config.ts` starts the servers
// here and the specs reach them through the same constants, so a port is never
// written twice and the demo instance cannot drift onto a developer's stack.
//
// Two servers, not one: the browser journeys that register an account need a normal
// instance, and a demo instance closes registration by design. Both own their port
// and their database file, and neither touches `dev.db`.

export const webPort = 1338
export const apiPort = 3001
export const webOrigin = `http://localhost:${webPort}`

export const demoWebPort = 1339
export const demoApiPort = 3002
export const demoWebOrigin = `http://localhost:${demoWebPort}`
