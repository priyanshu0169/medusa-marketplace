# Marketplace PoC — Medusa backend

Medusa 2.22.1 application for the B2B2C multi-vendor marketplace PoC. Setup, architecture, tests and
limitations are described in the [root README](../README.md).

Quick reference (PostgreSQL from `../postgres` must be running):

```powershell
npm install
copy .env.template .env
npx medusa db:migrate
npm run seed
npx medusa user -e admin@marketplace.example -p demo-admin-1
npm run dev                     # http://localhost:9100 , admin at /app

npm run test:unit
npm run test:integration:http
npm run typecheck
```
