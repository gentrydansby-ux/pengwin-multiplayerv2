const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

// Serve the 'public' folder where our index.html will live
app.use(express.static(__dirname + '/public'));

const lobbies = {}; // Store our active games here

function generateCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    return code;
}

io.on('connection', (socket) => {
    console.log('A player connected:', socket.id);

    // Create a new lobby
    socket.on('createLobby', (playerData) => {
        let code = generateCode();
        while (lobbies[code]) code = generateCode(); // Ensure unique code

        lobbies[code] = {
            host: socket.id,
            players: [{ id: socket.id, skin: playerData.skin, name: 'Player 1 (Host)' }],
            state: 'waiting'
        };

        socket.join(code);
        socket.emit('lobbyCreated', { code, players: lobbies[code].players });
    });

    // Join an existing lobby
    socket.on('joinLobby', (data) => {
        const room = lobbies[data.code];
        if (room && room.state === 'waiting' && room.players.length < 5) {
            const playerNumber = room.players.length + 1;
            room.players.push({ id: socket.id, skin: data.skin, name: `Player ${playerNumber}` });
            socket.join(data.code);
            
            // Tell everyone in the room the new player list
            io.to(data.code).emit('lobbyUpdate', { players: room.players });
        } else {
            socket.emit('lobbyError', 'Lobby not found or full!');
        }
    });

    // Start the game (Host only)
    socket.on('startGame', (code) => {
        if (lobbies[code] && lobbies[code].host === socket.id) {
            lobbies[code].state = 'playing';
            // Generate a random seed so all players get the same obstacles!
            const seed = Math.random(); 
            io.to(code).emit('gameStarted', { seed });
        }
    });

    // Sync player movements
    socket.on('updatePosition', (data) => {
        // Send this player's position to everyone ELSE in their room
        socket.to(data.code).emit('playerMoved', {
            id: socket.id,
            x: data.x,
            y: data.y,
            rotation: data.rotation,
            skin: data.skin
        });
    });

    socket.on('disconnect', () => {
        console.log('Player disconnected:', socket.id);
        // If we wanted to be perfectly robust, we'd find which lobby they were in and remove them here!
    });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
    console.log(`Server running! Open http://localhost:${PORT} in your browser.`);
});