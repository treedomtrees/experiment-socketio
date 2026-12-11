# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Standalone Socket.IO service (Express, ESM, Node >= 20) deployed on Railway. It is the notification channel for the carpooling PoC workshop, whose app is a separate Next.js project (frontend + backend) with PostgreSQL. This repo has no database and no auth: JWT is explicitly out of scope.

## Commands

- `npm install`
- `npm run dev` — `node --watch server.js`
- `npm start` — what Railway runs (`railway.json`)
- `curl localhost:3000/health`

There is no test or lint setup. To verify changes, run the server on a spare port (`PORT=3111 NOTIFY_SECRET=x node server.js`) and drive it with a `socket.io-client` script (install with `npm i --no-save socket.io-client`).

## Architecture

Everything lives in `server.js`; `client-example.js` is reference only and is not run by anything.

- **Notification flow**: clients `join-user <userId>` and land in room `user:<userId>`. The Next.js backend calls `POST /notify` (header `x-notify-secret`, body `{userId, event?, payload?}`), which does `io.to('user:<id>').emit(event, payload)`. `/notify` returns 503 when `NOTIFY_SECRET` is unset, so it is disabled by default.
- **Known gap, by design for the PoC**: no socket authentication, so any client can join any `user:<id>` room. Don't treat rooms as private.
- **Redis adapter is opt-in**: enabled only when `REDIS_URL` is set (dynamic imports, top-level `await`, hence ESM). Required for more than one replica, otherwise emits only reach clients on the same instance. `/notify` works across instances through the adapter.
- `join-room` / `message` are generic demo events from the Railway guide; clients must re-emit `join-room` and `join-user` on every `connect`, since rooms don't survive reconnects.

## Railway constraints

- Must bind `0.0.0.0` and read `PORT` (already done).
- Transports are `['polling', 'websocket']`; Railway's proxy works reliably with this order.
- `CORS` origin comes from `FRONTEND_URL`; the default `*` is for development only.
- Healthcheck `/health` is declared in `railway.json`. The builder is deliberately not set there because it could not be verified.

## Repo

Remote: `treedomtrees/experiment-socketio` on GitHub, branch `main`. Docs and `README.md` are in Italian.
