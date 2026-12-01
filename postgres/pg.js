// Project-local native PostgreSQL for the PoC (no Docker, no admin rights).
// Binaries come from the @embedded-postgres/windows-x64 npm package; data lives in ./data.
//
//   node pg.js init     create the cluster, the "medusa" user and the medusa_poc database
//   node pg.js start    start the server on PGPORT (default 5433)
//   node pg.js stop     stop the server
//   node pg.js status   show whether it is running
const { spawnSync } = require("child_process")
const fs = require("fs")
const os = require("os")
const path = require("path")

const BIN = path.join(__dirname, "node_modules", "@embedded-postgres", "windows-x64", "native", "bin")
const DATA = path.join(__dirname, "data")
const LOG = path.join(__dirname, "postgres.log")
const PORT = process.env.PGPORT || "5433"
const USER = "medusa"
const PASSWORD = "medusa"
const DATABASES = ["medusa_poc"]

const exe = (name) => path.join(BIN, `${name}.exe`)

function run(name, args, opts = {}) {
  const res = spawnSync(exe(name), args, { stdio: opts.input ? ["pipe", "inherit", "inherit"] : "inherit", ...opts })
  if (res.error) throw res.error
  return res.status
}

function init() {
  if (fs.existsSync(path.join(DATA, "PG_VERSION"))) {
    console.log(`Cluster already initialised in ${DATA}`)
    return
  }
  const pwfile = path.join(os.tmpdir(), `pg-pw-${process.pid}.txt`)
  fs.writeFileSync(pwfile, PASSWORD)
  try {
    const status = run("initdb", ["-D", DATA, "-U", USER, `--pwfile=${pwfile}`, "-A", "scram-sha-256", "-E", "UTF8", "--locale=C"])
    if (status !== 0) process.exit(status)
  } finally {
    fs.rmSync(pwfile, { force: true })
  }
  // Create the app database in single-user mode (the server must not be running).
  const sql = DATABASES.map((db) => `CREATE DATABASE ${db};`).join("\n") + "\n"
  const status = run("postgres", ["--single", "-D", DATA, "postgres"], { input: sql })
  if (status !== 0) process.exit(status)
  console.log(`Initialised PostgreSQL in ${DATA} (user ${USER}/${PASSWORD}, databases: ${DATABASES.join(", ")})`)
}

function start() {
  if (!fs.existsSync(path.join(DATA, "PG_VERSION"))) init()
  // stdio must not be inherited: the server process would keep the caller's
  // stdout open and the terminal/pipe would never return.
  const status = run("pg_ctl", ["-D", DATA, "-l", LOG, "-o", `-p ${PORT}`, "-w", "start"], { stdio: "ignore" })
  console.log(status === 0 ? `PostgreSQL running on port ${PORT} (log: ${LOG})` : `pg_ctl start failed (exit ${status}); see ${LOG}`)
  process.exit(status)
}

const stop = () => process.exit(run("pg_ctl", ["-D", DATA, "-m", "fast", "stop"]))
const status = () => process.exit(run("pg_ctl", ["-D", DATA, "status"]))

const commands = { init, start, stop, status }
const cmd = process.argv[2]
if (!commands[cmd]) {
  console.error(`Usage: node pg.js <${Object.keys(commands).join("|")}>`)
  process.exit(1)
}
commands[cmd]()
