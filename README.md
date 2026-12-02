# KKJ Express

A full-stack KKJ Express application with a React/Vite frontend, Express API, and PostgreSQL database.

## Requirements
- Node.js 20+
- PostgreSQL 15+

## Local setup
1. Create a PostgreSQL database named `kkj_express`.
2. Execute `server/sql/schema.sql` in that database.
3. Copy `server/.env.example` to `server/.env` and configure `DATABASE_URL` and a strong `JWT_SECRET`.
4. From the repository root, run `npm install` and `npm run dev`.
5. Frontend: `http://localhost:5173`; API: `http://localhost:4000`.

## Demo accounts
Run `npm run seed -w server` after configuring the database:
- Rider: `rider@kkjexpress.test` / `Rider123!`
- Admin: `admin@kkjexpress.test` / `Admin123!`

Change demo credentials before production use.

## QRIS
QRIS is a simulation only; it does not create a real payment request or collect money.

## Deployment
Deploy the client as a static Vite site and the API as a Node.js web service. Set `VITE_API_URL` to the deployed API URL, and configure `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN`, and `NODE_ENV=production` on the API host. Never commit `.env` files.


Owner and rider workspaces are separated by account role.
