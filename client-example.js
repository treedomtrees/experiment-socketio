// Esempio client (browser/bundler): npm install socket.io-client
import { io } from 'socket.io-client';

const socket = io('https://YOUR-SERVICE.up.railway.app', {
  transports: ['polling', 'websocket'],
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  reconnectionAttempts: Infinity,
});

const ROOM_ID = 'demo';

socket.on('connect', () => {
  console.log('connected', socket.id);
  socket.emit('join-room', ROOM_ID); // rientra nella room dopo ogni riconnessione
});

socket.on('message', (data) => console.log('message', data));
socket.on('disconnect', (reason) => console.log('disconnected', reason));
