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

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', connections: io.engine.clientsCount });
});

io.on('connection', (socket) => {
  console.log(`connected: ${socket.id}`);

  // Il client rientra nelle room dopo ogni (ri)connessione
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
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
