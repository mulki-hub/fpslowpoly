const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Struktur: rooms[roomCode][socketId] = dataPemain
const rooms = {};

app.get('/', (req, res) => {
  res.send('FPS Socket.io Server OK');
});

io.on('connection', (socket) => {
  let currentRoom = null;

  socket.on('joinRoom', (roomCode) => {
    const cleanRoom = String(roomCode || 'MAIN').trim().toUpperCase().slice(0, 12);

    if (currentRoom && rooms[currentRoom]) {
      socket.leave(currentRoom);
      delete rooms[currentRoom][socket.id];
      io.to(currentRoom).emit('playerLeft', socket.id);
    }

    currentRoom = cleanRoom;
    socket.join(currentRoom);

    if (!rooms[currentRoom]) rooms[currentRoom] = {};
    rooms[currentRoom][socket.id] = {
      id: socket.id,
      x: 0,
      y: 1.7,
      z: 5,
      yaw: 0,
      weapon: 'hands',
      hp: 100
    };

    // Kirim semua pemain yang sudah ada di room ke pemain baru
    socket.emit('roomInit', {
      room: currentRoom,
      myId: socket.id,
      players: rooms[currentRoom]
    });

    // Beri tahu pemain lain di room yang sama
    socket.to(currentRoom).emit('playerJoined', rooms[currentRoom][socket.id]);
  });

  socket.on('playerState', (data) => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom][socket.id]) return;
    const p = rooms[currentRoom][socket.id];
    p.x = data.x;
    p.y = data.y;
    p.z = data.z;
    p.yaw = data.yaw;
    p.weapon = data.weapon;
    socket.to(currentRoom).emit('playerMoved', p);
  });

  socket.on('playerShoot', (info) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('playerShot', {
      shooterId: socket.id,
      ...info
    });
  });

  socket.on('hitPlayer', ({ targetId, dmg }) => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom][targetId]) return;
    const target = rooms[currentRoom][targetId];
    target.hp = Math.max(0, target.hp - dmg);

    io.to(currentRoom).emit('hpUpdated', {
      targetId,
      hp: target.hp,
      attackerId: socket.id,
      dmg
    });

    if (target.hp === 0) {
      io.to(currentRoom).emit('playerKo', {
        targetId,
        by: socket.id
      });
      target.hp = 100;
      io.to(currentRoom).emit('hpUpdated', {
        targetId,
        hp: 100
      });
    }
  });

  socket.on('disconnect', () => {
    if (currentRoom && rooms[currentRoom]) {
      delete rooms[currentRoom][socket.id];
      socket.to(currentRoom).emit('playerLeft', socket.id);
      if (Object.keys(rooms[currentRoom]).length === 0) {
        delete rooms[currentRoom];
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server berjalan di port', PORT);
});
