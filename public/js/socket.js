const SocketManager = {
    socket: null,
    currentRoomId: null,
    isSpectating: false,

    init() {
        if (this.socket) return;
        
        // Connect to Socket.IO Server
        this.socket = io({
            autoConnect: false
        });

        // Register Global Event Listeners
        this.socket.on('connect', () => {
            console.log("Connected to server via WebSocket.");
            // Send user details for registration on reconnect
            const user = JSON.parse(localStorage.getItem('sps_user_profile'));
            if (user) {
                this.socket.emit('registerUser', user);
            }
        });

        this.socket.on('disconnect', () => {
            console.log("Disconnected from server.");
        });

        this.socket.on('errorMsg', (msg) => {
            alert(`Multiplayer Error: ${msg}`);
            // Reset modal states
            if (typeof UI !== 'undefined') {
                UI.hideModal('matchmaking-modal');
                UI.hideModal('room-code-modal');
            }
        });

        this.socket.on('roomCreated', (roomState) => {
            this.currentRoomId = roomState.id;
            this.isSpectating = false;
            if (typeof UI !== 'undefined') {
                UI.showRoomCodeModal(roomState.id);
            }
        });

        this.socket.on('roomJoined', (roomState) => {
            this.currentRoomId = roomState.id;
            this.isSpectating = false;
            // Switch views
            if (typeof GameManager !== 'undefined') {
                GameManager.setupMultiplayerMatch(roomState);
            }
        });

        this.socket.on('roomStarted', (roomState) => {
            this.currentRoomId = roomState.id;
            this.isSpectating = false;
            if (typeof UI !== 'undefined') {
                UI.hideModal('room-code-modal');
                UI.hideModal('matchmaking-modal');
            }
            if (typeof GameManager !== 'undefined') {
                GameManager.setupMultiplayerMatch(roomState);
            }
        });

        this.socket.on('spectatingRoom', (roomState) => {
            this.currentRoomId = roomState.id;
            this.isSpectating = true;
            if (typeof GameManager !== 'undefined') {
                GameManager.setupSpectatorMatch(roomState);
            }
        });

        this.socket.on('timerTick', (seconds) => {
            const timerEl = document.getElementById('arena-timer');
            if (timerEl) {
                timerEl.innerText = seconds;
                if (seconds <= 3 && typeof SoundEngine !== 'undefined') {
                    SoundEngine.playTick();
                }
            }
        });

        this.socket.on('choiceMade', (updateInfo) => {
            if (typeof GameManager !== 'undefined') {
                GameManager.updatePlayerChoicesStatus(updateInfo);
            }
        });

        this.socket.on('spyReveal', (data) => {
            if (typeof GameManager !== 'undefined') {
                GameManager.revealSpyMove(data.opponentChoice);
            }
        });

        this.socket.on('roundFinished', (data) => {
            if (typeof GameManager !== 'undefined') {
                GameManager.handleMultiplayerRoundEnd(data.roundRecord, data.roomState);
            }
        });

        this.socket.on('gameFinished', (data) => {
            if (typeof GameManager !== 'undefined') {
                GameManager.handleMultiplayerGameEnd(data);
            }
        });

        this.socket.on('playerDisconnected', (data) => {
            const resultBanner = document.getElementById('arena-clash-result');
            if (resultBanner) {
                resultBanner.innerText = `WAITING FOR ${data.username.toUpperCase()} TO RECONNECT (30s)...`;
                resultBanner.style.color = '#ff073a';
            }
        });

        this.socket.on('playerReconnected', (data) => {
            const resultBanner = document.getElementById('arena-clash-result');
            if (resultBanner) {
                resultBanner.innerText = `${data.username.toUpperCase()} RECONNECTED!`;
                resultBanner.style.color = '#39ff14';
                setTimeout(() => {
                    resultBanner.innerText = "RESUMING CLASH...";
                    resultBanner.style.color = '';
                }, 2000);
            }
        });

        this.socket.on('chatMsg', (data) => {
            if (typeof UI !== 'undefined') {
                UI.addChatMessage(data.username, data.avatar, data.msg);
            }
        });

        this.socket.on('emojiReact', (data) => {
            if (typeof UI !== 'undefined') {
                UI.showFloatingEmoji(data.username, data.emoji);
            }
        });

        this.socket.on('spectatorUpdate', (count) => {
            const specCountEl = document.getElementById('arena-spectators-count');
            if (specCountEl) {
                specCountEl.innerText = count;
            }
        });

        this.socket.on('roomDeleted', (reason) => {
            alert(reason);
            this.leaveActiveRoom();
        });

        this.socket.on('roomLobbyUpdate', (data) => {
            if (typeof UI !== 'undefined') {
                UI.updateRoomLobby(data);
            }
        });

        this.socket.on('roomTournamentMatchStarted', (data) => {
            if (typeof GameManager !== 'undefined') {
                GameManager.syncRoomTournament({
                    roomId: this.currentRoomId,
                    tournament: data.tournament
                });
                
                const statusEl = document.getElementById('tournament-status-msg');
                if (statusEl) {
                    statusEl.innerText = `⚔️ Match starting: ${data.roomState.p1.username} vs ${data.roomState.p2 ? data.roomState.p2.username : 'AI'}...`;
                }

                setTimeout(() => {
                    const user = JSON.parse(localStorage.getItem('sps_user_profile')) || {};
                    const isP1 = (user.username === data.roomState.p1.username);
                    const isP2 = (data.roomState.p2 && user.username === data.roomState.p2.username);
                    
                    if (isP1 || isP2) {
                        GameManager.setupMultiplayerMatch(data.roomState);
                    } else {
                        GameManager.setupSpectatorMatch(data.roomState);
                    }
                }, 3000);
            }
        });

        this.socket.on('roomTournamentUpdate', (data) => {
            if (typeof GameManager !== 'undefined') {
                GameManager.syncRoomTournament({
                    roomId: this.currentRoomId,
                    tournament: data
                });
            }
        });

        this.socket.on('roomTournamentFinished', (data) => {
            if (typeof triggerMegaCelebration !== 'undefined') {
                triggerMegaCelebration(data.winner, 'Tournament Champion!');
            }
        });
    },

    connect(callback) {
        this.init();
        if (!this.socket.connected) {
            this.socket.connect();
            this.socket.once('connect', () => {
                const user = JSON.parse(localStorage.getItem('sps_user_profile'));
                if (user) {
                    this.socket.emit('registerUser', user);
                }
                setTimeout(() => {
                    if (callback) callback();
                }, 100);
            });
        } else {
            const user = JSON.parse(localStorage.getItem('sps_user_profile'));
            if (user) {
                this.socket.emit('registerUser', user);
            }
            if (callback) callback();
        }
    },

    disconnectSocket() {
        if (this.socket && this.socket.connected) {
            this.socket.disconnect();
        }
    },

    createRoom(settings) {
        this.connect(() => {
            this.socket.emit('createRoom', settings);
        });
    },

    joinRoom(roomId) {
        this.connect(() => {
            this.socket.emit('joinRoom', roomId);
        });
    },

    joinMatchmaking() {
        this.connect(() => {
            this.socket.emit('joinMatchmaking');
        });
    },

    joinQueue() {
        this.joinMatchmaking();
    },

    leaveMatchmaking() {
        if (this.socket) {
            this.socket.emit('leaveMatchmaking');
        }
    },

    leaveQueue() {
        this.leaveMatchmaking();
    },

    makeChoice(choice, powerupUsed = null) {
        if (this.socket && this.currentRoomId) {
            this.socket.emit('makeChoice', {
                roomId: this.currentRoomId,
                choice,
                powerupUsed
            });
        }
    },

    sendChatMessage(msg) {
        if (this.socket && this.currentRoomId) {
            this.socket.emit('chatMessage', {
                roomId: this.currentRoomId,
                msg
            });
        }
    },

    sendEmojiReaction(emoji) {
        if (this.socket && this.currentRoomId) {
            this.socket.emit('emojiReaction', {
                roomId: this.currentRoomId,
                emoji
            });
        }
    },

    leaveActiveRoom() {
        if (this.socket && this.currentRoomId) {
            this.socket.emit('leaveRoom', this.currentRoomId);
            this.currentRoomId = null;
            this.isSpectating = false;
        }
        if (typeof UI !== 'undefined') {
            UI.switchView('lobby-screen');
        }
    }
};
