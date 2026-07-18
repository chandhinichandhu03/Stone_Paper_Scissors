const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const DB = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const JWT_SECRET = 'sps_super_secret_token_12345';
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize DB
DB.init();

// Middleware: Authenticate User
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) return res.status(401).json({ error: "Access token required" });
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: "Invalid or expired token" });
        req.user = user;
        next();
    });
}

// --- Auth Routes ---
app.post('/api/auth/signup', async (req, res) => {
    let { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: "Username and password required" });
    }
    username = username.trim();
    if (username.length < 3 || username.length > 15) {
        return res.status(400).json({ error: "Username must be between 3 and 15 characters" });
    }
    if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 10);
        const user = await DB.createUser(username, passwordHash);
        
        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title } });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    let { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: "Username and password required" });
    }

    try {
        const user = await DB.getUserByUsername(username.trim());
        if (!user) {
            return res.status(400).json({ error: "Invalid username or password" });
        }

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(400).json({ error: "Invalid username or password" });
        }

        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title } });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const user = await DB.getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: "User not found" });
        res.json({ id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Profile & Customization ---
app.put('/api/user/profile', authenticateToken, async (req, res) => {
    const { avatar, title } = req.body;
    try {
        await DB.updateUserProfile(req.user.id, avatar, title);
        res.json({ success: true, message: "Profile updated successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Dashboard & Analytics ---
app.get('/api/user/dashboard', authenticateToken, async (req, res) => {
    try {
        const user = await DB.getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: "User not found" });

        const stats = await DB.getUserStats(req.user.id);
        const history = await DB.getMatchHistory(req.user.id);
        const achievements = await DB.getAchievements(req.user.id);

        res.json({
            user: { id: user.id, username: user.username, xp: user.xp, level: user.level, avatar: user.avatar, title: user.title },
            stats,
            history,
            achievements
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/user/add-xp', authenticateToken, async (req, res) => {
    const { xp } = req.body;
    if (!xp || typeof xp !== 'number') return res.status(400).json({ error: "Invalid XP amount" });
    
    try {
        const updateResult = await DB.updateUserXP(req.user.id, xp);
        res.json(updateResult);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/user/update-stats', authenticateToken, async (req, res) => {
    const { result, move, xpEarned, opponentName, mode, roundsData } = req.body;
    // result: 'win', 'loss', 'draw'
    // move: string (e.g. 'rock', 'paper', 'scissors')
    if (!result || !move) return res.status(400).json({ error: "Result and move required" });

    try {
        const updatedStats = await DB.updateUserStats(req.user.id, result, move);
        const newHistory = await DB.addMatchHistory(req.user.id, opponentName || 'AI Opponent', mode || 'classic', roundsData || [], result, xpEarned || 0);
        const xpUpdate = await DB.updateUserXP(req.user.id, xpEarned || 0);

        // Check Achievements
        const unlockedAchievements = [];
        const currentAchievements = await DB.getAchievements(req.user.id);
        const hasAch = (id) => currentAchievements.some(a => a.achievement_id === id);

        // Achievement: first_win
        if (result === 'win' && !hasAch('first_win')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'first_win');
            if (unlock.unlocked) unlockedAchievements.push('first_win');
        }

        // Achievement: streak_3
        if (updatedStats.longest_streak >= 3 && !hasAch('streak_3')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'streak_3');
            if (unlock.unlocked) unlockedAchievements.push('streak_3');
        }

        // Achievement: streak_7
        if (updatedStats.longest_streak >= 7 && !hasAch('streak_7')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'streak_7');
            if (unlock.unlocked) unlockedAchievements.push('streak_7');
        }

        // Achievement: level_5
        if (xpUpdate.level >= 5 && !hasAch('level_5')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'level_5');
            if (unlock.unlocked) unlockedAchievements.push('level_5');
        }

        // Achievement: expert_slayer
        if (opponentName === 'Expert AI' && result === 'win' && !hasAch('expert_slayer')) {
            const unlock = await DB.unlockAchievement(req.user.id, 'expert_slayer');
            if (unlock.unlocked) unlockedAchievements.push('expert_slayer');
        }

        res.json({
            stats: updatedStats,
            history: newHistory,
            xp: xpUpdate,
            unlockedAchievements
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Leaderboard API ---
app.get('/api/leaderboard', async (req, res) => {
    try {
        const board = await DB.getLeaderboard();
        res.json(board);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Fallback SPA Route ---
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// ==========================================
// Socket.IO Multiplayer System
// ==========================================

const rooms = {}; // Active multiplayer rooms
const matchmakingQueue = []; // Quick play queue
const userToSocket = {}; // maps user_id to socket_id for reconnects
const socketToUser = {}; // maps socket_id to user profile
const disconnectTimeouts = {}; // timeouts for reconnecting users

// Helper: Get wins/ties/losses relationships
function evaluateClash(move1, move2, gameMode) {
    if (move1 === move2) return 'draw';

    // Classic / Lizard Spock
    if (gameMode === 'classic' || gameMode === 'lizardSpock') {
        const rules = {
            stone: ['scissors', 'lizard'],
            paper: ['stone', 'spock'],
            scissors: ['paper', 'lizard'],
            lizard: ['spock', 'paper'],
            spock: ['stone', 'scissors']
        };
        // In classic mode, limit moves, but rules remain compatible
        if (rules[move1] && rules[move1].includes(move2)) {
            return 'win'; // move1 beats move2
        }
        return 'loss';
    }

    // Elemental: Fire, Water, Earth, Air, Lightning
    if (gameMode === 'elemental') {
        const rules = {
            fire: ['air', 'lightning'],
            water: ['fire', 'earth'],
            earth: ['lightning', 'water'],
            air: ['water', 'fire'],
            lightning: ['earth', 'air']
        };
        if (rules[move1] && rules[move1].includes(move2)) {
            return 'win';
        }
        return 'loss';
    }

    return 'draw';
}

io.on('connection', (socket) => {
    console.log("Client connected:", socket.id);

    // Register User Profile with Socket
    socket.on('registerUser', (user) => {
        if (!user || !user.id) return;
        
        const userId = user.id;
        userToSocket[userId] = socket.id;
        socketToUser[socket.id] = user;

        console.log(`User registered: ${user.username} (ID: ${userId})`);

        // Check if user has an active room to reconnect to
        const reconnectingRoomId = Object.keys(rooms).find(roomId => {
            const r = rooms[roomId];
            return (r.p1?.id === userId && r.p1Disconnected) || 
                   (r.p2?.id === userId && r.p2Disconnected);
        });

        if (reconnectingRoomId) {
            const room = rooms[reconnectingRoomId];
            clearTimeout(disconnectTimeouts[userId]);
            delete disconnectTimeouts[userId];

            socket.join(reconnectingRoomId);

            if (room.p1.id === userId) {
                room.p1SocketId = socket.id;
                room.p1Disconnected = false;
                console.log(`Player 1 reconnected to room ${reconnectingRoomId}`);
            } else {
                room.p2SocketId = socket.id;
                room.p2Disconnected = false;
                console.log(`Player 2 reconnected to room ${reconnectingRoomId}`);
            }

            io.to(reconnectingRoomId).emit('playerReconnected', {
                username: user.username,
                roomState: getCleanRoomState(room)
            });
        }
    });

    // Create Room
    socket.on('createRoom', (settings) => {
        const user = socketToUser[socket.id];
        if (!user) return socket.emit('errorMsg', 'Please log in first.');

        const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        rooms[roomId] = {
            id: roomId,
            mode: settings.mode || 'classic', // classic, lizardSpock, elemental
            maxRounds: settings.maxRounds || 3, // 3, 5, 999 (infinite)
            usePowerups: settings.usePowerups || false,
            p1: user,
            p1SocketId: socket.id,
            p1Choice: null,
            p1Score: 0,
            p1Powerup: null,
            p1ActivePowerup: null,
            p1ShieldActive: false,
            p1Disconnected: false,
            p2: null,
            p2SocketId: null,
            p2Choice: null,
            p2Score: 0,
            p2Powerup: null,
            p2ActivePowerup: null,
            p2ShieldActive: false,
            p2Disconnected: false,
            roundIndex: 1,
            roundsHistory: [],
            spectators: [],
            status: 'waiting', // waiting, active, finished
            timerDuration: 15, // seconds for move
            timerId: null,
            players: [{ socketId: socket.id, user: user }], // track all lobby players
            tournament: null
        };

        socket.join(roomId);
        socket.emit('roomCreated', getCleanRoomState(rooms[roomId]));
        broadcastRoomLobby(rooms[roomId]);
        console.log(`Room created: ${roomId} by ${user.username}`);
    });

    // Join Room
    socket.on('joinRoom', (roomId) => {
        const user = socketToUser[socket.id];
        if (!user) return socket.emit('errorMsg', 'Please log in first.');

        roomId = roomId.toUpperCase();
        const room = rooms[roomId];

        if (!room) {
            return socket.emit('errorMsg', 'Room not found.');
        }

        // If game is active
        if (room.status === 'active') {
            if (room.p1 && room.p1.id === user.id) {
                room.p1SocketId = socket.id;
                room.p1Disconnected = false;
                socket.join(roomId);
                return socket.emit('roomJoined', getCleanRoomState(room));
            } else if (room.p2 && room.p2.id === user.id) {
                room.p2SocketId = socket.id;
                room.p2Disconnected = false;
                socket.join(roomId);
                return socket.emit('roomJoined', getCleanRoomState(room));
            } else {
                return joinAsSpectator(socket, room, user);
            }
        } else if (room.status === 'finished') {
            return socket.emit('errorMsg', 'Room has already finished.');
        }

        // Lobby waiting stage - Add to players list
        const playerIndex = room.players.findIndex(p => p.user.id === user.id);
        if (playerIndex === -1) {
            room.players.push({ socketId: socket.id, user: user });
        } else {
            room.players[playerIndex].socketId = socket.id; // update socket
        }

        socket.join(roomId);
        // Player sees the waiting lobby room modal!
        socket.emit('roomCreated', getCleanRoomState(room));
        broadcastRoomLobby(room);
        console.log(`User ${user.username} joined lobby in room: ${roomId}`);
    });

    // Matchmaking (Quick Play)
    socket.on('joinMatchmaking', () => {
        const user = socketToUser[socket.id];
        if (!user) return socket.emit('errorMsg', 'Please log in first.');

        // Check if already in queue
        if (matchmakingQueue.some(q => q.user.id === user.id)) {
            return socket.emit('matchmakingStatus', 'Already in queue');
        }

        // Clean up socket queue first
        const index = matchmakingQueue.findIndex(q => q.socketId === socket.id);
        if (index !== -1) matchmakingQueue.splice(index, 1);

        matchmakingQueue.push({ user, socketId: socket.id });
        console.log(`User ${user.username} entered matchmaking queue.`);

        socket.emit('matchmakingStatus', 'searching');

        // Match players
        if (matchmakingQueue.length >= 2) {
            const player1 = matchmakingQueue.shift();
            const player2 = matchmakingQueue.shift();

            const roomId = 'QP-' + Math.random().toString(36).substring(2, 8).toUpperCase();
            rooms[roomId] = {
                id: roomId,
                mode: 'classic',
                maxRounds: 3,
                usePowerups: true, // Quickplay has powerups for fun!
                p1: player1.user,
                p1SocketId: player1.socketId,
                p1Choice: null,
                p1Score: 0,
                p1Powerup: null,
                p1ActivePowerup: null,
                p1ShieldActive: false,
                p1Disconnected: false,
                p2: player2.user,
                p2SocketId: player2.socketId,
                p2Choice: null,
                p2Score: 0,
                p2Powerup: null,
                p2ActivePowerup: null,
                p2ShieldActive: false,
                p2Disconnected: false,
                roundIndex: 1,
                roundsHistory: [],
                spectators: [],
                status: 'active',
                timerDuration: 15,
                timerId: null
            };

            const p1Socket = io.sockets.sockets.get(player1.socketId);
            const p2Socket = io.sockets.sockets.get(player2.socketId);

            if (p1Socket) p1Socket.join(roomId);
            if (p2Socket) p2Socket.join(roomId);

            assignPowerups(rooms[roomId]);
            
            io.to(roomId).emit('roomStarted', getCleanRoomState(rooms[roomId]));
            startRoundTimer(rooms[roomId]);
            console.log(`Quickplay match created: ${roomId} between ${player1.user.username} and ${player2.user.username}`);
        }
    });

    socket.on('leaveMatchmaking', () => {
        const index = matchmakingQueue.findIndex(q => q.socketId === socket.id);
        if (index !== -1) {
            matchmakingQueue.splice(index, 1);
            socket.emit('matchmakingStatus', 'idle');
            console.log("User left matchmaking queue.");
        }
    });

    // Make Choice
    socket.on('makeChoice', (choiceData) => {
        const { roomId, choice, powerupUsed } = choiceData;
        const room = rooms[roomId];
        if (!room || room.status !== 'active') return;

        const isP1 = (socket.id === room.p1SocketId);
        const isP2 = (socket.id === room.p2SocketId);
        
        if (!isP1 && !isP2) return; // Spectator cannot play

        // Handle powerups
        if (powerupUsed) {
            const hasPowerup = isP1 ? room.p1Powerup === powerupUsed : room.p2Powerup === powerupUsed;
            if (hasPowerup) {
                if (isP1) {
                    room.p1ActivePowerup = powerupUsed;
                    room.p1Powerup = null; // consume
                    if (powerupUsed === 'shield') room.p1ShieldActive = true;
                } else {
                    room.p2ActivePowerup = powerupUsed;
                    room.p2Powerup = null; // consume
                    if (powerupUsed === 'shield') room.p2ShieldActive = true;
                }
            }
        }

        // Store choice
        if (isP1) {
            room.p1Choice = choice;
            
            // If playing vs Bot, generate bot choice instantly
            if (room.p2SocketId === null && room.p2 !== null) {
                const moves = getMovesForMode(room.mode);
                room.p2Choice = moves[Math.floor(Math.random() * moves.length)];
                
                // Bot power-up usage
                if (room.usePowerups && room.p2Powerup && Math.random() > 0.6) {
                    room.p2ActivePowerup = room.p2Powerup;
                    room.p2Powerup = null;
                    if (room.p2ActivePowerup === 'shield') room.p2ShieldActive = true;
                }
            }
        } else {
            room.p2Choice = choice;
        }

        // Notify other player that move was made (without revealing what it was, unless 'spy' powerup is active)
        const updateInfo = {
            p1MadeChoice: room.p1Choice !== null,
            p2MadeChoice: room.p2Choice !== null,
            p1ActivePowerup: room.p1ActivePowerup,
            p2ActivePowerup: room.p2ActivePowerup
        };

        // If a player uses 'spy', immediately send the opponent's choice to them
        if (room.p1ActivePowerup === 'spy' && isP1 && room.p2Choice) {
            socket.emit('spyReveal', { opponentChoice: room.p2Choice });
        } else if (room.p2ActivePowerup === 'spy' && isP2 && room.p1Choice) {
            socket.emit('spyReveal', { opponentChoice: room.p1Choice });
        }

        io.to(roomId).emit('choiceMade', updateInfo);

        // Check if both choices are submitted
        if (room.p1Choice && room.p2Choice) {
            clearTimeout(room.timerId);
            processRound(room);
        }
    });

    // Chat Message
    socket.on('chatMessage', (data) => {
        const { roomId, msg } = data;
        const user = socketToUser[socket.id];
        if (!user || !rooms[roomId]) return;

        // Anti-spam length check
        if (msg.trim().length > 100) return;

        io.to(roomId).emit('chatMsg', {
            username: user.username,
            avatar: user.avatar,
            msg: msg.trim()
        });
    });

    // Emoji reaction
    socket.on('emojiReaction', (data) => {
        const { roomId, emoji } = data;
        const user = socketToUser[socket.id];
        if (!user || !rooms[roomId]) return;

        io.to(roomId).emit('emojiReact', {
            username: user.username,
            emoji: emoji
        });
    });

    // Start Match from Lobby
    socket.on('lobbyStartMatch', (data) => {
        const { roomId, playVsBot } = data;
        const room = rooms[roomId];
        if (!room) return;

        const user = socketToUser[socket.id];
        if (!user) return;

        // If creators start while alone, or playVsBot is clicked, set P2 to Bot
        if (playVsBot || room.players.length === 1) {
            const player = room.players.find(p => p.socketId === socket.id) || { socketId: socket.id, user: user };
            room.p1 = player.user;
            room.p1SocketId = player.socketId;
            room.p2 = { id: -99, username: 'Delta-Bot (AI)', avatar: 'cyber', title: 'AI Champion', level: 5 };
            room.p2SocketId = null; // bot
            room.status = 'active';

            io.to(roomId).emit('roomStarted', getCleanRoomState(room));
            if (room.usePowerups) {
                assignPowerups(room);
            }
            startRoundTimer(room);
            console.log(`Match vs Bot started in room ${roomId}`);
        } else {
            // Normal 1v1 match between the first 2 players
            room.p1 = room.players[0].user;
            room.p1SocketId = room.players[0].socketId;
            room.p2 = room.players[1].user;
            room.p2SocketId = room.players[1].socketId;
            room.status = 'active';

            io.to(roomId).emit('roomStarted', getCleanRoomState(room));
            if (room.usePowerups) {
                assignPowerups(room);
            }
            startRoundTimer(room);
            console.log(`Lobby Match 1v1 started in room ${roomId} between ${room.p1.username} and ${room.p2.username}`);
        }
    });

    // Start Tournament from Lobby
    socket.on('lobbyStartTournament', (data) => {
        const { roomId } = data;
        const room = rooms[roomId];
        if (!room) return;

        generateRoomTournament(room);
        io.to(roomId).emit('roomTournamentUpdate', getCleanTournamentState(room));
        runNextTournamentMatch(room);
    });

    // Spectator/Lobby Leave
    socket.on('leaveRoom', (roomId) => {
        socket.leave(roomId);
        const room = rooms[roomId];
        if (room) {
            // Remove from lobby player list
            const idx = room.players.findIndex(p => p.socketId === socket.id);
            if (idx !== -1) {
                room.players.splice(idx, 1);
                console.log(`User left waiting room ${roomId}`);
                
                if (room.players.length === 0) {
                    console.log(`No players left, deleting room ${roomId}`);
                    delete rooms[roomId];
                } else {
                    const user = socketToUser[socket.id];
                    if (user && room.p1.id === user.id) {
                        room.p1 = room.players[0].user;
                        room.p1SocketId = room.players[0].socketId;
                    }
                    broadcastRoomLobby(room);
                }
            }

            room.spectators = room.spectators.filter(s => s.socketId !== socket.id);
            io.to(roomId).emit('spectatorUpdate', room.spectators.length);
        }
    });

    // Disconnect Handler
    socket.on('disconnect', () => {
        console.log("Client disconnected:", socket.id);
        const user = socketToUser[socket.id];

        // Remove from matchmaking
        const mqIndex = matchmakingQueue.findIndex(q => q.socketId === socket.id);
        if (mqIndex !== -1) matchmakingQueue.splice(mqIndex, 1);

        if (user) {
            const userId = user.id;
            delete userToSocket[userId];

            // Scan rooms user was playing in
            Object.keys(rooms).forEach(roomId => {
                const room = rooms[roomId];
                if (!room) return;

                if (room.status === 'waiting') {
                    const idx = room.players.findIndex(p => p.socketId === socket.id);
                    if (idx !== -1) {
                        room.players.splice(idx, 1);
                        console.log(`User ${user.username} left waiting room ${roomId}`);
                        
                        if (room.players.length === 0) {
                            console.log(`No players left, deleting room ${roomId}`);
                            delete rooms[roomId];
                        } else {
                            if (room.p1.id === userId) {
                                room.p1 = room.players[0].user;
                                room.p1SocketId = room.players[0].socketId;
                                console.log(`Host reassigned to ${room.p1.username}`);
                            }
                            broadcastRoomLobby(room);
                        }
                    }
                } else if (room.status === 'active') {
                    const isP1 = (socket.id === room.p1SocketId);
                    const isP2 = (socket.id === room.p2SocketId);
                    const isPlayer = isP1 || isP2;

                    if (isP1) {
                        room.p1Disconnected = true;
                        console.log(`Player 1 (${user.username}) disconnected from room ${roomId}. Waiting 30s...`);
                    }
                    if (isP2) {
                        room.p2Disconnected = true;
                        console.log(`Player 2 (${user.username}) disconnected from room ${roomId}. Waiting 30s...`);
                    }

                    if (isPlayer) {
                        io.to(roomId).emit('playerDisconnected', {
                            username: user.username,
                            reconnectGraceSeconds: 30
                        });

                        // Set reconnection timer
                        disconnectTimeouts[userId] = setTimeout(() => {
                            const finalRoom = rooms[roomId];
                            if (finalRoom && finalRoom.status === 'active') {
                                clearTimeout(finalRoom.timerId);
                                finalRoom.status = 'finished';

                                let winner, loser;
                                if (finalRoom.p1Disconnected) {
                                    winner = finalRoom.p2;
                                    loser = finalRoom.p1;
                                    finalRoom.p2Score = finalRoom.maxRounds; // forfeit win
                                } else {
                                    winner = finalRoom.p1;
                                    loser = finalRoom.p2;
                                    finalRoom.p1Score = finalRoom.maxRounds;
                                }

                                io.to(roomId).emit('gameFinished', {
                                    result: 'forfeit',
                                    winner: winner.username,
                                    loser: loser.username,
                                    roomState: getCleanRoomState(finalRoom)
                                });
                                
                                console.log(`Game forfeited in room ${roomId}. ${winner.username} wins.`);
                                cleanUpRoom(roomId);
                            }
                        }, 30000);
                    }
                }
            });

            delete socketToUser[socket.id];
        }
    });
});

// Join helper
function joinAsSpectator(socket, room, user) {
    room.spectators.push({
        id: user.id,
        username: user.username,
        socketId: socket.id
    });
    socket.join(room.id);
    socket.emit('spectatingRoom', getCleanRoomState(room));
    io.to(room.id).emit('spectatorUpdate', room.spectators.length);
    console.log(`User ${user.username} joined room ${room.id} as spectator.`);
}

// Assign random powerups to players
function assignPowerups(room) {
    const powerups = ['shield', 'double', 'spy', 'thief'];
    room.p1Powerup = powerups[Math.floor(Math.random() * powerups.length)];
    room.p2Powerup = powerups[Math.floor(Math.random() * powerups.length)];
}

// Start move timer
function startRoundTimer(room) {
    if (room.status !== 'active') return;

    let timeLeft = room.timerDuration;
    io.to(room.id).emit('timerTick', timeLeft);

    if (room.timerId) clearInterval(room.timerId);

    room.timerId = setInterval(() => {
        timeLeft--;
        io.to(room.id).emit('timerTick', timeLeft);

        if (timeLeft <= 0) {
            clearInterval(room.timerId);
            
            // Auto-move: assign a random move if player has not made one
            if (!room.p1Choice) {
                const moves = room.mode === 'elemental' 
                    ? ['fire', 'water', 'earth', 'air', 'lightning']
                    : (room.mode === 'lizardSpock' ? ['stone', 'paper', 'scissors', 'lizard', 'spock'] : ['stone', 'paper', 'scissors']);
                room.p1Choice = moves[Math.floor(Math.random() * moves.length)];
            }
            if (!room.p2Choice) {
                const moves = room.mode === 'elemental'
                    ? ['fire', 'water', 'earth', 'air', 'lightning']
                    : (room.mode === 'lizardSpock' ? ['stone', 'paper', 'scissors', 'lizard', 'spock'] : ['stone', 'paper', 'scissors']);
                room.p2Choice = moves[Math.floor(Math.random() * moves.length)];
            }

            processRound(room);
        }
    }, 1000);
}

// Process round outcome
function processRound(room) {
    const p1Choice = room.p1Choice;
    const p2Choice = room.p2Choice;

    let roundResult = evaluateClash(p1Choice, p2Choice, room.mode);

    // Apply active powerups
    // 1. Thief: Steal 1 point
    if (room.p1ActivePowerup === 'thief') {
        if (room.p2Score > 0) {
            room.p2Score--;
            room.p1Score++;
        }
    }
    if (room.p2ActivePowerup === 'thief') {
        if (room.p1Score > 0) {
            room.p1Score--;
            room.p2Score++;
        }
    }

    // 2. Shield: Prevent loss
    if (roundResult === 'win' && room.p2ShieldActive) {
        roundResult = 'draw';
    } else if (roundResult === 'loss' && room.p1ShieldActive) {
        roundResult = 'draw';
    }

    // Determine round increments
    let p1Earned = 0;
    let p2Earned = 0;
    
    if (roundResult === 'win') {
        // Double points powerup
        p1Earned = room.p1ActivePowerup === 'double' ? 2 : 1;
        room.p1Score += p1Earned;
    } else if (roundResult === 'loss') {
        p2Earned = room.p2ActivePowerup === 'double' ? 2 : 1;
        room.p2Score += p2Earned;
    }

    // Save round records
    const roundRecord = {
        round: room.roundIndex,
        p1Choice,
        p2Choice,
        p1ActivePowerup: room.p1ActivePowerup,
        p2ActivePowerup: room.p2ActivePowerup,
        roundResult,
        p1Earned,
        p2Earned
    };
    room.roundsHistory.push(roundRecord);

    // Reset round states
    room.p1Choice = null;
    room.p2Choice = null;
    room.p1ActivePowerup = null;
    room.p2ActivePowerup = null;
    room.p1ShieldActive = false;
    room.p2ShieldActive = false;

    // Check match completion
    const targetWins = Math.ceil(room.maxRounds / 2);
    let matchFinished = false;
    let winnerName = null;
    let loserName = null;

    if (room.maxRounds !== 999) { // Not infinite
        if (room.p1Score >= targetWins) {
            matchFinished = true;
            winnerName = room.p1.username;
            loserName = room.p2.username;
        } else if (room.p2Score >= targetWins) {
            matchFinished = true;
            winnerName = room.p2.username;
            loserName = room.p1.username;
        } else if (room.roundIndex >= room.maxRounds) {
            // Reached max rounds, check who has higher score
            matchFinished = true;
            if (room.p1Score > room.p2Score) {
                winnerName = room.p1.username;
                loserName = room.p2.username;
            } else if (room.p2Score > room.p1Score) {
                winnerName = room.p2.username;
                loserName = room.p1.username;
            } else {
                // Sudden death! Add 1 more round
                matchFinished = false;
                room.maxRounds++; // extend by 1 round
            }
        }
    }

    // Give new powerups for next round if enabled
    if (room.usePowerups && !matchFinished) {
        assignPowerups(room);
    }

    const state = getCleanRoomState(room);

    io.to(room.id).emit('roundFinished', {
        roundRecord,
        roomState: state
    });

    if (matchFinished) {
        if (room.tournament && room.tournament.status === 'active') {
            const t = room.tournament;
            const m = t.bracket[t.matchIndex];
            m.score1 = room.p1Score;
            m.score2 = room.p2Score;
            m.winner = room.p1Score > room.p2Score ? room.p1 : room.p2;
            
            t.matchIndex++;
            updateRoomTournamentTrees(room);
            
            io.to(room.id).emit('roomTournamentUpdate', getCleanTournamentState(room));
            
            setTimeout(() => {
                runNextTournamentMatch(room);
            }, 5000);
            return;
        }

        room.status = 'finished';
        io.to(room.id).emit('gameFinished', {
            result: winnerName ? 'complete' : 'draw',
            winner: winnerName,
            loser: loserName,
            roomState: state
        });
        console.log(`Match finished in room ${room.id}. Winner: ${winnerName}`);
        cleanUpRoom(room.id);
    } else {
        room.roundIndex++;
        startRoundTimer(room);
    }
}

// Clean up finished rooms after short delay
function cleanUpRoom(roomId) {
    setTimeout(() => {
        const room = rooms[roomId];
        if (room) {
            console.log(`Cleaning up room ${roomId}`);
            if (room.timerId) clearInterval(room.timerId);
            delete rooms[roomId];
        }
    }, 10000);
}

// --- Multiplayer Tournament & Lobby Helpers ---
function broadcastRoomLobby(room) {
    io.to(room.id).emit('roomLobbyUpdate', {
        roomId: room.id,
        players: room.players.map(p => ({
            id: p.user.id,
            username: p.user.username,
            avatar: p.user.avatar,
            title: p.user.title,
            level: p.user.level
        })),
        p1: room.p1,
        p2: room.p2,
        status: room.status
    });
}

function generateRoomTournament(room) {
    const list = [...room.players];
    const bots = ['Omega-Bot', 'Nexus-Grid', 'Sigma-9', 'Hex-Void', 'Echo-Unit', 'Viper-Node', 'Glitch-Vector', 'Alpha-Bot', 'Beta-Bot'];
    
    let numPlayers = list.length;
    let size = 2;
    if (numPlayers > 2) size = 4;
    if (numPlayers > 4) size = 8;
    
    let botIndex = 0;
    while (list.length < size) {
        list.push({
            socketId: null,
            user: {
                id: -100 - botIndex,
                username: bots[botIndex % bots.length],
                avatar: 'cyber',
                title: 'AI Challenger',
                level: 5
            }
        });
        botIndex++;
    }
    
    const bracket = [];
    if (size === 2) {
        bracket.push({ p1: list[0].user, p1SocketId: list[0].socketId, p2: list[1].user, p2SocketId: list[1].socketId, score1: 0, score2: 0, winner: null, stage: 'finals' });
    } else if (size === 4) {
        bracket.push({ p1: list[0].user, p1SocketId: list[0].socketId, p2: list[1].user, p2SocketId: list[1].socketId, score1: 0, score2: 0, winner: null, stage: 'semis' });
        bracket.push({ p1: list[2].user, p1SocketId: list[2].socketId, p2: list[3].user, p2SocketId: list[3].socketId, score1: 0, score2: 0, winner: null, stage: 'semis' });
        bracket.push({ p1: null, p1SocketId: null, p2: null, p2SocketId: null, score1: 0, score2: 0, winner: null, stage: 'finals' });
    } else if (size === 8) {
        bracket.push({ p1: list[0].user, p1SocketId: list[0].socketId, p2: list[1].user, p2SocketId: list[1].socketId, score1: 0, score2: 0, winner: null, stage: 'quarters' });
        bracket.push({ p1: list[2].user, p1SocketId: list[2].socketId, p2: list[3].user, p2SocketId: list[3].socketId, score1: 0, score2: 0, winner: null, stage: 'quarters' });
        bracket.push({ p1: list[4].user, p1SocketId: list[4].socketId, p2: list[5].user, p2SocketId: list[5].socketId, score1: 0, score2: 0, winner: null, stage: 'quarters' });
        bracket.push({ p1: list[6].user, p1SocketId: list[6].socketId, p2: list[7].user, p2SocketId: list[7].socketId, score1: 0, score2: 0, winner: null, stage: 'quarters' });
        
        bracket.push({ p1: null, p1SocketId: null, p2: null, p2SocketId: null, score1: 0, score2: 0, winner: null, stage: 'semis' });
        bracket.push({ p1: null, p1SocketId: null, p2: null, p2SocketId: null, score1: 0, score2: 0, winner: null, stage: 'semis' });
        
        bracket.push({ p1: null, p1SocketId: null, p2: null, p2SocketId: null, score1: 0, score2: 0, winner: null, stage: 'finals' });
    }
    
    room.tournament = {
        size,
        bracket,
        matchIndex: 0,
        status: 'active'
    };
}

function updateRoomTournamentTrees(room) {
    const t = room.tournament;
    if (t.size === 4) {
        if (t.bracket[0].winner && t.bracket[1].winner) {
            t.bracket[2].p1 = t.bracket[0].winner;
            t.bracket[2].p1SocketId = getSocketForWinner(room, t.bracket[0].winner.id);
            t.bracket[2].p2 = t.bracket[1].winner;
            t.bracket[2].p2SocketId = getSocketForWinner(room, t.bracket[1].winner.id);
        }
    } else if (t.size === 8) {
        if (t.bracket[0].winner && t.bracket[1].winner) {
            t.bracket[4].p1 = t.bracket[0].winner;
            t.bracket[4].p1SocketId = getSocketForWinner(room, t.bracket[0].winner.id);
            t.bracket[4].p2 = t.bracket[1].winner;
            t.bracket[4].p2SocketId = getSocketForWinner(room, t.bracket[1].winner.id);
        }
        if (t.bracket[2].winner && t.bracket[3].winner) {
            t.bracket[5].p1 = t.bracket[2].winner;
            t.bracket[5].p1SocketId = getSocketForWinner(room, t.bracket[2].winner.id);
            t.bracket[5].p2 = t.bracket[3].winner;
            t.bracket[5].p2SocketId = getSocketForWinner(room, t.bracket[3].winner.id);
        }
        if (t.bracket[4].winner && t.bracket[5].winner) {
            t.bracket[6].p1 = t.bracket[4].winner;
            t.bracket[6].p1SocketId = getSocketForWinner(room, t.bracket[4].winner.id);
            t.bracket[6].p2 = t.bracket[5].winner;
            t.bracket[6].p2SocketId = getSocketForWinner(room, t.bracket[5].winner.id);
        }
    }
}

function getSocketForWinner(room, winnerId) {
    const p = room.players.find(pl => pl.user.id === winnerId);
    return p ? p.socketId : null;
}

function runNextTournamentMatch(room) {
    const t = room.tournament;
    if (t.matchIndex >= t.bracket.length) {
        const winner = t.bracket[t.bracket.length - 1].winner;
        t.status = 'finished';
        room.status = 'finished';
        io.to(room.id).emit('roomTournamentFinished', { winner: winner ? winner.username : 'Bot' });
        return;
    }
    
    const m = t.bracket[t.matchIndex];
    const isBot1 = m.p1SocketId === null;
    const isBot2 = m.p2SocketId === null;
    
    if (isBot1 && isBot2) {
        // Simulate bot vs bot
        const p1Win = Math.random() > 0.5;
        m.score1 = p1Win ? 2 : 1;
        m.score2 = p1Win ? 1 : 2;
        m.winner = p1Win ? m.p1 : m.p2;
        
        t.matchIndex++;
        updateRoomTournamentTrees(room);
        
        io.to(room.id).emit('roomTournamentUpdate', getCleanTournamentState(room));
        
        setTimeout(() => {
            runNextTournamentMatch(room);
        }, 3000);
    } else {
        // Human player match
        room.p1 = m.p1;
        room.p1SocketId = m.p1SocketId;
        room.p1Choice = null;
        room.p1Score = 0;
        room.p1Powerup = null;
        room.p1ActivePowerup = null;
        room.p1ShieldActive = false;
        
        room.p2 = m.p2;
        room.p2SocketId = m.p2SocketId;
        room.p2Choice = null;
        room.p2Score = 0;
        room.p2Powerup = null;
        room.p2ActivePowerup = null;
        room.p2ShieldActive = false;
        
        room.roundIndex = 1;
        room.roundsHistory = [];
        room.status = 'active';
        
        io.to(room.id).emit('roomTournamentMatchStarted', {
            roomState: getCleanRoomState(room),
            tournament: getCleanTournamentState(room)
        });
        
        if (room.usePowerups) {
            assignPowerups(room);
        }
        
        startRoundTimer(room);
    }
}

function getCleanTournamentState(room) {
    if (!room.tournament) return null;
    return {
        size: room.tournament.size,
        matchIndex: room.tournament.matchIndex,
        status: room.tournament.status,
        bracket: room.tournament.bracket.map(m => ({
            p1: m.p1 ? m.p1.username : null,
            p2: m.p2 ? m.p2.username : null,
            score1: m.score1,
            score2: m.score2,
            winner: m.winner ? m.winner.username : null,
            stage: m.stage
        }))
    };
}

function getMovesForMode(mode) {
    if (mode === 'elemental') {
        return ['fire', 'water', 'earth', 'air', 'lightning'];
    } else if (mode === 'lizardSpock') {
        return ['stone', 'paper', 'scissors', 'lizard', 'spock'];
    } else {
        return ['stone', 'paper', 'scissors'];
    }
}

// Get room details without sockets
function getCleanRoomState(room) {
    return {
        id: room.id,
        mode: room.mode,
        maxRounds: room.maxRounds,
        usePowerups: room.usePowerups,
        roundIndex: room.roundIndex,
        status: room.status,
        roundsHistory: room.roundsHistory,
        p1: room.p1,
        p1Score: room.p1Score,
        p1Powerup: room.p1Powerup,
        p1Disconnected: room.p1Disconnected,
        p2: room.p2,
        p2Score: room.p2Score,
        p2Powerup: room.p2Powerup,
        p2Disconnected: room.p2Disconnected,
        spectatorsCount: room.spectators.length,
        players: room.players ? room.players.map(p => ({
            id: p.user.id,
            username: p.user.username,
            avatar: p.user.avatar,
            title: p.user.title,
            level: p.user.level
        })) : []
    };
}

let currentPort = PORT;

function startServer() {
    server.listen(currentPort);
}

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.warn(`Port ${currentPort} is in use. Trying next port ${currentPort + 1}...`);
        currentPort++;
        server.close(() => {
            startServer();
        });
    } else {
        console.error("Server error:", err);
    }
});

server.on('listening', () => {
    console.log(`Server running on port ${currentPort}`);
});

startServer();
