import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';

const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || '*';

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: FRONTEND_URL,
    methods: ['GET', 'POST'],
  },
  // Parte in long-polling, poi upgrade a WebSocket (affidabile dietro il proxy Railway)
  transports: ['polling', 'websocket'],
});

// Redis adapter: attivo solo se REDIS_URL e' impostata (necessario con piu' repliche)
if (process.env.REDIS_URL) {
  const { createClient } = await import('redis');
  const { createAdapter } = await import('@socket.io/redis-adapter');
  const pubClient = createClient({ url: process.env.REDIS_URL });
  const subClient = pubClient.duplicate();
  pubClient.on('error', (err) => console.error('Redis pub error', err));
  subClient.on('error', (err) => console.error('Redis sub error', err));
  await Promise.all([pubClient.connect(), subClient.connect()]);
  io.adapter(createAdapter(pubClient, subClient));
  console.log('Redis adapter enabled');
}

app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', connections: io.engine.clientsCount });
});

// Invio notifiche da backend (Next.js) a un utente.
// POST /notify  header: x-notify-secret  body: { userId, event?, payload? }
// Disabilitato se NOTIFY_SECRET non e' impostato.
const NOTIFY_SECRET = process.env.NOTIFY_SECRET;

const secretMatches = (provided) => {
  if (!NOTIFY_SECRET || typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(NOTIFY_SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
};

app.post('/notify', (req, res) => {
  if (!NOTIFY_SECRET) {
    return res.status(503).json({ error: 'notify disabled' });
  }
  if (!secretMatches(req.get('x-notify-secret'))) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const { userId, event = 'notification', payload = null } = req.body ?? {};
  if (!userId || typeof userId !== 'string' || typeof event !== 'string') {
    return res.status(400).json({ error: 'userId (string) required' });
  }
  io.to(`user:${userId}`).emit(event, payload);
  res.status(202).json({ status: 'sent' });
});

io.on('connection', (socket) => {
  console.log(`connected: ${socket.id}`);

  // Il client rientra nelle room dopo ogni (ri)connessione
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
  });

  // Room personale per le notifiche. PoC: nessuna auth, qualunque client puo' entrare in qualunque room utente.
  socket.on('join-user', (userId) => {
    if (typeof userId === 'string' && userId) socket.join(`user:${userId}`);
  });

  socket.on('message', (data) => {
    socket.broadcast.emit('message', data);
  });

  socket.on('disconnect', (reason) => {
    console.log(`disconnected: ${socket.id} (${reason})`);
  });
});

// Railway: bind su 0.0.0.0 e porta da PORT
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Socket.IO server listening on ${PORT}`);
});

const shutdown = () => {
  io.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
