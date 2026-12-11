# experiment-socketio

Server Socket.IO (Express) pronto per il deploy su [Railway](https://railway.com/guides/socketio).

## Funzionalità

- Bind su `0.0.0.0` e porta da `PORT` (come richiesto da Railway)
- CORS configurabile via `FRONTEND_URL`
- Transport `polling` → upgrade a `websocket`
- Endpoint `GET /health` (`{ "status": "ok", "connections": N }`)
- Eventi: `join-room` (il client entra in una room) e `message` (broadcast agli altri client)
- Shutdown pulito su `SIGTERM`/`SIGINT`
- Redis adapter opzionale: attivo solo se `REDIS_URL` è impostata

## Notifiche utente

Il client entra nella sua room personale con `socket.emit('join-user', userId)` e ascolta
`notification` (o l'evento scelto). Il backend (es. Next.js) invia una notifica con:

```bash
curl -X POST "$SOCKET_URL/notify" \
  -H "content-type: application/json" \
  -H "x-notify-secret: $NOTIFY_SECRET" \
  -d '{"userId":"42","event":"notification","payload":{"text":"Il driver sta arrivando"}}'
```

Risposte: `202` inviata, `400` body non valido, `401` secret errato, `503` `NOTIFY_SECRET` non impostato.

> PoC: nessuna autenticazione sul socket (JWT fuori scope). Qualunque client può entrare nella
> room di un altro utente e leggerne le notifiche. Non usare per dati sensibili.

## Variabili d'ambiente

| Variabile      | Descrizione                                                                 | Default |
| -------------- | --------------------------------------------------------------------------- | ------- |
| `PORT`         | Porta di ascolto (impostata da Railway)                                     | `3000`  |
| `FRONTEND_URL` | Origin del frontend per CORS, con `https://`. `*` solo in sviluppo          | `*`     |
| `NOTIFY_SECRET`| Secret condiviso per `POST /notify`. Se assente l'endpoint risponde 503     | —       |
| `REDIS_URL`    | Connessione Redis. Necessaria con più repliche                              | —       |

Vedi `.env.example`.

## Sviluppo locale

```bash
npm install
npm run dev     # node --watch
# oppure
npm start
curl localhost:3000/health
```

Richiede Node >= 20.

## Client

Vedi `client-example.js` (`npm install socket.io-client`). Il client si riconnette in automatico
e rientra nella room a ogni evento `connect`.

## Deploy su Railway

1. Crea un progetto Railway e collega questo repo (o usa `railway up`).
2. Genera il dominio pubblico del servizio.
3. Imposta `FRONTEND_URL` (es. `https://${{Frontend.RAILWAY_PUBLIC_DOMAIN}}`).
4. L'healthcheck `/health` è già definito in `railway.json`.

### Scaling

Con più repliche aggiungi un servizio Redis e imposta `REDIS_URL=${{Redis.REDIS_URL}}`:
l'adapter inoltra i messaggi tra istanze. Senza Redis, usa una sola replica.

## Troubleshooting

- **Resta in polling**: l'upgrade a WebSocket fallisce. Logga `socket.io.engine.transport.name`
  lato client e ascolta l'evento `upgrade` su `socket.io.engine`.
- **Errori CORS**: `FRONTEND_URL` deve coincidere con l'origin del frontend.
