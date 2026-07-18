const GameManager = {
    // Current match configs
    isMultiplayer: false,
    isLocalDuel: false,
    isTournament: false,
    mode: 'classic', // classic, lizardSpock, elemental
    difficulty: 'expert',
    maxRounds: 3,
    usePowerups: true,
    matchType: 'quick', // quick, survival, timeattack, boss
    
    // In-game variables
    p1Score: 0,
    p2Score: 0,
    roundIndex: 1,
    p1Lives: 3, // for survival mode
    timeLeft: 60, // for time attack
    timeAttackTimerId: null,
    bossHp: 100, // for boss mode
    
    // Duel state
    p1Choice: null,
    p2Choice: null,
    currentTurn: 1, // for local pass-and-play
    p1Powerup: null,
    p2Powerup: null,
    p1PowerupUsed: null,
    p2PowerupUsed: null,
    
    // History collector
    roundsHistory: [],
    opponentName: 'AI Opponent',

    // Webcam gesture sync variables
    gestureLock: false,
    gestureTimeoutId: null,

    // Tournament configuration
    tournamentBracket: null,
    tournamentMatchIndex: 0,
    tournamentPlayerActive: false,

    // Replay Player State
    replayData: null,
    replayIndex: 0,
    replayIntervalId: null,

    // Mini game variables
    miniGameType: null,
    miniGameTimerId: null,
    miniGameScore: 0,
    miniGameTargetSeq: [],
    miniGamePlayerSeq: [],

    // Setup Local Single Player vs AI
    startSinglePlayer() {
        this.isMultiplayer = false;
        this.isLocalDuel = false;
        this.isTournament = false;
        
        this.mode = document.getElementById('ai-mode').value;
        this.difficulty = document.getElementById('ai-difficulty').value;
        this.maxRounds = parseInt(document.getElementById('ai-rounds').value);
        this.usePowerups = document.getElementById('ai-powerups').checked;
        this.matchType = document.getElementById('ai-match-type').value;

        this.opponentName = this.matchType === 'boss' ? 'Cyber Boss Prime' : `${this.difficulty.toUpperCase()} AI`;
        if (this.matchType === 'survival') this.opponentName = 'Survival Master';
        
        this.resetMatchStates();
        this.setupArenaUI();
        
        // Mode modifiers
        if (this.matchType === 'survival') {
            this.p1Lives = 3;
            document.getElementById('arena-format').innerText = "SURVIVAL (3 LIVES)";
            document.getElementById('arena-p1-score').innerText = "💖💖💖";
            document.getElementById('arena-p2-score').innerText = "INF";
        } else if (this.matchType === 'timeattack') {
            this.timeLeft = 60;
            document.getElementById('arena-format').innerText = "TIME ATTACK (60s)";
            this.startTimeAttackCountdown();
        } else if (this.matchType === 'boss') {
            this.bossHp = 100;
            document.getElementById('arena-format').innerText = "BOSS FIGHT HP: 100";
            document.getElementById('arena-p2-score').innerText = "100 HP";
        }

        AIEngine.reset();
        UI.switchView('game-screen');
        this.nextRound();
    },

    // Setup Local Pass and Play
    startLocalDuel() {
        this.isMultiplayer = false;
        this.isLocalDuel = true;
        this.isTournament = false;
        
        this.mode = document.getElementById('local-mode').value;
        this.maxRounds = parseInt(document.getElementById('local-rounds').value);
        this.usePowerups = document.getElementById('local-powerups').checked;
        this.matchType = 'quick';
        this.opponentName = 'Player Two';

        this.resetMatchStates();
        this.setupArenaUI();
        
        UI.switchView('game-screen');
        this.nextRound();
    },

    resetMatchStates() {
        this.p1Score = 0;
        this.p2Score = 0;
        this.roundIndex = 1;
        this.p1Choice = null;
        this.p2Choice = null;
        this.p1PowerupUsed = null;
        this.p2PowerupUsed = null;
        this.currentTurn = 1;
        this.roundsHistory = [];
        if (this.timeAttackTimerId) {
            clearInterval(this.timeAttackTimerId);
            this.timeAttackTimerId = null;
        }
    },

    setupArenaUI() {
        // Avatars
        const user = JSON.parse(localStorage.getItem('sps_user_profile')) || { username: 'Guest' };
        document.getElementById('arena-p1-username').innerText = user.username;
        document.getElementById('arena-p1-badge').innerText = user.title || 'Rookie';
        
        const avatarEl1 = document.getElementById('arena-p1-avatar');
        if (user.avatar === 'default') {
            avatarEl1.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${user.username}`;
        } else {
            avatarEl1.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${user.avatar}`;
        }

        document.getElementById('arena-p2-username').innerText = this.opponentName;
        document.getElementById('arena-p2-badge').innerText = this.isLocalDuel ? 'Local' : `${this.difficulty.toUpperCase()} AI`;
        document.getElementById('arena-p2-avatar').src = `https://api.dicebear.com/7.x/bottts/svg?seed=${this.opponentName}`;

        document.getElementById('arena-p1-score').innerText = '0';
        document.getElementById('arena-p2-score').innerText = '0';
        document.getElementById('arena-format').innerText = this.maxRounds === 999 ? "INFINITE ARENA" : `BEST OF ${this.maxRounds}`;
        document.getElementById('arena-round-number').innerText = `ROUND ${this.roundIndex}`;

        // Reset hands
        document.getElementById('p1-hand-symbol').innerText = '✊';
        document.getElementById('p2-hand-symbol').innerText = '✊';
        document.getElementById('p1-choice-reveal').innerText = 'Ready';
        document.getElementById('p2-choice-reveal').innerText = 'Ready';
        document.getElementById('arena-clash-result').innerText = 'MAKE YOUR MOVE';
        document.getElementById('arena-clash-result').style.color = '';

        // Draw choice control buttons based on mode
        this.renderMoveButtons();

        // Assign powerups
        const powerupPanel = document.getElementById('powerup-btn-container');
        if (this.usePowerups) {
            powerupPanel.style.display = 'flex';
            this.assignLocalPowerups();
        } else {
            powerupPanel.style.display = 'none';
        }

        // Hide multiplayer triggers
        document.getElementById('chat-trigger-btn').style.display = 'none';

        // Camera / Microphone resets
        this.disableSensors();
    },

    disableSensors() {
        if (GestureControl.isActive) GestureControl.stop();
        if (VoiceControl.isActive) VoiceControl.stop();
        document.getElementById('btn-camera-toggle').className = 'icon-btn';
        document.getElementById('btn-voice-toggle').className = 'icon-btn';
        document.getElementById('voice-indicator').style.display = 'none';
    },

    renderMoveButtons() {
        const container = document.getElementById('move-btn-container');
        container.innerHTML = '';

        const moveEmojis = {
            stone: '🪨', paper: '📄', scissors: '✂️', lizard: '🦎', spock: '🖖',
            fire: '🔥', water: '💧', earth: '🧱', air: '💨', lightning: '⚡'
        };

        const moves = AIEngine.getMovesForMode(this.mode);
        moves.forEach(move => {
            const btn = document.createElement('button');
            btn.className = 'move-btn';
            btn.innerHTML = `${moveEmojis[move]} ${move.toUpperCase()}`;
            btn.onclick = () => this.makePlayerChoice(move);
            container.appendChild(btn);
        });
    },

    assignLocalPowerups() {
        const powerups = ['shield', 'double', 'spy', 'thief'];
        this.p1Powerup = powerups[Math.floor(Math.random() * powerups.length)];
        this.p2Powerup = powerups[Math.floor(Math.random() * powerups.length)];

        this.updatePowerupSlots();
    },

    updatePowerupSlots() {
        const labels = { shield: '🛡️ Shield', double: '⚡ Double Pt', spy: '👁️ Spy', thief: '💸 Thief' };
        document.getElementById('arena-p1-powerup-slot').innerText = this.p1Powerup ? `Power: ${labels[this.p1Powerup]}` : 'No Powerup';
        document.getElementById('arena-p2-powerup-slot').innerText = this.p2Powerup ? `Power: ${labels[this.p2Powerup]}` : 'No Powerup';
        
        // Disable buttons if already used or doesn't have it
        const buttons = ['shield', 'double', 'spy', 'thief'];
        buttons.forEach(p => {
            const btn = document.getElementById(`btn-use-${p}`);
            if (btn) {
                btn.disabled = this.p1Powerup !== p;
            }
        });
    },

    usePowerup(powerup) {
        if (this.p1Powerup !== powerup) return;
        this.p1PowerupUsed = powerup;
        this.p1Powerup = null; // consume
        this.updatePowerupSlots();

        if (typeof SoundEngine !== 'undefined') SoundEngine.playClick();

        if (powerup === 'spy') {
            // Against AI: reveal immediately!
            if (!this.isLocalDuel && !this.isMultiplayer) {
                // Compute AI choice in advance
                if (!this.p2Choice) {
                    this.p2Choice = AIEngine.chooseAIMove(this.difficulty, this.mode);
                }
                this.revealSpyMove(this.p2Choice);
            } else {
                alert("Spy active! Opponent's move will reveal once submitted.");
            }
        } else {
            alert(`Powerup activated: ${powerup.toUpperCase()}`);
        }
    },

    revealSpyMove(move) {
        const moveEmojis = {
            stone: '🪨', paper: '📄', scissors: '✂️', lizard: '🦎', spock: '🖖',
            fire: '🔥', water: '💧', earth: '🧱', air: '💨', lightning: '⚡'
        };
        alert(`SPY TARGET DETECTED: Opponent will choose ${moveEmojis[move]} ${move.toUpperCase()}`);
    },

    // Choose move
    makePlayerChoice(choice) {
        if (this.isMultiplayer) {
            SocketManager.makeChoice(choice, this.p1PowerupUsed);
            this.p1Choice = choice;
            document.getElementById('p1-choice-reveal').innerText = 'Locked';
            document.getElementById('p1-hand-symbol').innerText = '🤜';
            // Disable move buttons
            document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = true);
            return;
        }

        if (this.isLocalDuel) {
            if (this.currentTurn === 1) {
                this.p1Choice = choice;
                this.currentTurn = 2;
                document.getElementById('p1-choice-reveal').innerText = 'Locked';
                document.getElementById('p1-hand-symbol').innerText = '🤜';
                document.getElementById('arena-clash-result').innerText = "PLAYER 2'S TURN";
                if (typeof SoundEngine !== 'undefined') SoundEngine.playClick();
            } else {
                this.p2Choice = choice;
                this.currentTurn = 1;
                document.getElementById('p2-choice-reveal').innerText = 'Locked';
                document.getElementById('p2-hand-symbol').innerText = '🤜';
                this.runClashAnimation();
            }
        } else {
            // Against AI
            this.p1Choice = choice;
            document.getElementById('p1-choice-reveal').innerText = 'Locked';
            document.getElementById('p1-hand-symbol').innerText = '🤜';
            
            if (!this.p2Choice) {
                this.p2Choice = AIEngine.chooseAIMove(this.difficulty, this.mode);
            }
            document.getElementById('p2-choice-reveal').innerText = 'Locked';
            document.getElementById('p2-hand-symbol').innerText = '🤜';

            this.runClashAnimation();
        }
    },

    runClashAnimation() {
        // Disable choice buttons during clash
        document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = true);
        document.querySelectorAll('.powerup-btn').forEach(btn => btn.disabled = true);

        // Standard countdown shake
        const hand1 = document.getElementById('p1-hand-anim');
        const hand2 = document.getElementById('p2-hand-anim');
        
        hand1.classList.add('clash');
        hand2.classList.add('clash');

        if (typeof SoundEngine !== 'undefined') SoundEngine.playSwipe();

        setTimeout(() => {
            hand1.classList.remove('clash');
            hand2.classList.remove('clash');
            this.evaluateClashResult();
        }, 400);
    },

    evaluateClashResult() {
        const moveEmojis = {
            stone: '🪨', paper: '📄', scissors: '✂️', lizard: '🦎', spock: '🖖',
            fire: '🔥', water: '💧', earth: '🧱', air: '💨', lightning: '⚡'
        };

        const h1 = document.getElementById('p1-hand-symbol');
        const h2 = document.getElementById('p2-hand-symbol');
        h1.innerText = moveEmojis[this.p1Choice];
        h2.innerText = moveEmojis[this.p2Choice];

        document.getElementById('p1-choice-reveal').innerText = this.p1Choice.toUpperCase();
        document.getElementById('p2-choice-reveal').innerText = this.p2Choice.toUpperCase();

        let roundResult = 'draw';
        if (this.p1Choice === this.p2Choice) {
            roundResult = 'draw';
        } else if (AIEngine.beats(this.p1Choice, this.p2Choice, this.mode)) {
            roundResult = 'win';
        } else {
            roundResult = 'loss';
        }

        // Apply powerups against AI/local
        // Thief: Steal 1 pt
        if (this.p1PowerupUsed === 'thief' && this.p2Score > 0) {
            this.p2Score--;
            this.p1Score++;
        }
        if (this.p2PowerupUsed === 'thief' && this.p1Score > 0) {
            this.p1Score--;
            this.p2Score++;
        }

        // Shield: Block loss
        if (roundResult === 'win' && this.p2PowerupUsed === 'shield') {
            roundResult = 'draw';
        } else if (roundResult === 'loss' && this.p1PowerupUsed === 'shield') {
            roundResult = 'draw';
        }

        // Increments
        let p1Earned = 0;
        let p2Earned = 0;

        if (roundResult === 'win') {
            p1Earned = this.p1PowerupUsed === 'double' ? 2 : 1;
            this.p1Score += p1Earned;
            document.getElementById('arena-clash-result').innerText = "PLAYER 1 WINS ROUND!";
            document.getElementById('arena-clash-result').style.color = '#39ff14';
            if (typeof SoundEngine !== 'undefined') SoundEngine.playWin();
        } else if (roundResult === 'loss') {
            p2Earned = this.p2PowerupUsed === 'double' ? 2 : 1;
            this.p2Score += p2Earned;
            document.getElementById('arena-clash-result').innerText = `${this.opponentName.toUpperCase()} WINS ROUND!`;
            document.getElementById('arena-clash-result').style.color = '#ff073a';
            if (typeof SoundEngine !== 'undefined') SoundEngine.playLoss();
        } else {
            document.getElementById('arena-clash-result').innerText = "IT'S A DRAW ROUND!";
            document.getElementById('arena-clash-result').style.color = '';
            if (typeof SoundEngine !== 'undefined') SoundEngine.playTie();
        }

        // Record round to trigger Markov training
        if (!this.isLocalDuel && !this.isMultiplayer) {
            AIEngine.recordRound(this.p1Choice, this.p2Choice, roundResult);
        }

        // Store History
        this.roundsHistory.push({
            round: this.roundIndex,
            p1Choice: this.p1Choice,
            p2Choice: this.p2Choice,
            p1ActivePowerup: this.p1PowerupUsed,
            p2ActivePowerup: this.p2PowerupUsed,
            roundResult,
            p1Earned,
            p2Earned
        });

        // Sync Scores
        if (this.matchType === 'survival') {
            if (roundResult === 'loss') this.p1Lives--;
            
            // Build heart icons
            let hearts = "";
            for (let i = 0; i < this.p1Lives; i++) hearts += "💖";
            if (hearts === "") hearts = "💀 DEAD";
            document.getElementById('arena-p1-score').innerText = hearts;
        } else if (this.matchType === 'boss') {
            if (roundResult === 'win') {
                this.bossHp -= p1Earned * 20; // 5 hits to kill boss
            } else if (roundResult === 'loss') {
                this.p1Score++; // still score standard
            }
            if (this.bossHp < 0) this.bossHp = 0;
            document.getElementById('arena-p2-score').innerText = `${this.bossHp} HP`;
            document.getElementById('arena-p1-score').innerText = this.p1Score;
            document.getElementById('arena-format').innerText = `BOSS FIGHT HP: ${this.bossHp}`;
        } else {
            document.getElementById('arena-p1-score').innerText = this.p1Score;
            document.getElementById('arena-p2-score').innerText = this.p2Score;
        }

        // Check Match Status
        this.checkMatchEnd();
    },

    checkMatchEnd() {
        let matchFinished = false;
        let matchWinner = null;

        const targetWins = Math.ceil(this.maxRounds / 2);

        if (this.matchType === 'survival') {
            if (this.p1Lives <= 0) {
                matchFinished = true;
                matchWinner = 'p2';
            }
        } else if (this.matchType === 'boss') {
            if (this.bossHp <= 0) {
                matchFinished = true;
                matchWinner = 'p1';
            }
        } else if (this.maxRounds !== 999) {
            if (this.p1Score >= targetWins) {
                matchFinished = true;
                matchWinner = 'p1';
            } else if (this.p2Score >= targetWins) {
                matchFinished = true;
                matchWinner = 'p2';
            } else if (this.roundIndex >= this.maxRounds) {
                // Out of rounds, check higher score
                if (this.p1Score > this.p2Score) {
                    matchFinished = true;
                    matchWinner = 'p1';
                } else if (this.p2Score > this.p1Score) {
                    matchFinished = true;
                    matchWinner = 'p2';
                } else {
                    // Sudden Death! Expand formats by 1
                    this.maxRounds++;
                    document.getElementById('arena-format').innerText = "SUDDEN DEATH!";
                    document.getElementById('arena-format').style.color = '#ff073a';
                }
            }
        }

        if (matchFinished) {
            this.endMatch(matchWinner);
        } else {
            setTimeout(() => this.nextRound(), 2500);
        }
    },

    nextRound() {
        this.roundIndex++;
        this.p1Choice = null;
        this.p2Choice = null;
        this.p1PowerupUsed = null;
        this.p2PowerupUsed = null;
        this.currentTurn = 1;

        // Reset UI states
        document.getElementById('arena-round-number').innerText = `ROUND ${this.roundIndex}`;
        document.getElementById('p1-hand-symbol').innerText = '✊';
        document.getElementById('p2-hand-symbol').innerText = '✊';
        document.getElementById('p1-choice-reveal').innerText = 'Ready';
        document.getElementById('p2-choice-reveal').innerText = 'Ready';
        document.getElementById('arena-clash-result').innerText = 'MAKE YOUR MOVE';
        document.getElementById('arena-clash-result').style.color = '';

        // Enable buttons
        document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = false);
        document.querySelectorAll('.powerup-btn').forEach(btn => btn.disabled = false);

        if (this.usePowerups) {
            this.assignLocalPowerups();
        }

        // Refresh dynamic Hints Drawer
        this.updateAISmartHints();

        // Lock webcam gesture scanner cooldown resets
        this.gestureLock = false;
    },

    updateAISmartHints() {
        const hintPanel = document.getElementById('smart-hints-panel');
        if (this.isLocalDuel || this.isMultiplayer) {
            hintPanel.style.display = 'none';
            return;
        }

        hintPanel.style.display = 'block';
        const hint = AIEngine.getSmartHint(this.difficulty, this.mode);
        
        const moveEmojis = {
            stone: '🪨', paper: '📄', scissors: '✂️', lizard: '🦎', spock: '🖖',
            fire: '🔥', water: '💧', earth: '🧱', air: '💨', lightning: '⚡'
        };

        document.getElementById('hint-text').innerText = `${hint.reason} Suggested move: ${moveEmojis[hint.recommendedMove]} ${hint.recommendedMove.toUpperCase()}`;
        document.getElementById('hint-prob-bar').style.width = `${hint.probability}%`;
        document.getElementById('hint-prob-text').innerText = `${hint.probability}%`;
    },

    async endMatch(winner) {
        if (this.timeAttackTimerId) {
            clearInterval(this.timeAttackTimerId);
            this.timeAttackTimerId = null;
        }

        const isP1Win = (winner === 'p1');
        const finalResult = isP1Win ? 'win' : 'loss';
        const user = JSON.parse(localStorage.getItem('sps_user_profile'));
        
        let xpGained = 0;
        let message = "";
        let color = "";

        if (isP1Win) {
            xpGained = this.matchType === 'boss' ? 100 : (this.matchType === 'survival' ? 80 : 50);
            message = "🏆 VICTORY! YOU DOMINATED THE ARENA!";
            color = '#39ff14';
            
            if (typeof triggerMegaCelebration !== 'undefined') {
                const user = JSON.parse(localStorage.getItem('sps_user_profile')) || { username: 'Player' };
                triggerMegaCelebration(user.username, 'Match Victory!');
            }
        } else {
            xpGained = 15; // pity XP
            message = "💀 DEFEAT! SYSTEM SHUTDOWN.";
            color = '#ff073a';
        }

        document.getElementById('arena-clash-result').innerText = message;
        document.getElementById('arena-clash-result').style.color = color;

        // Save replays to local storage array
        const replay = {
            id: `replay-${Date.now()}`,
            opponentName: this.opponentName,
            mode: this.mode,
            playedAt: new Date().toISOString(),
            roundsData: this.roundsHistory
        };
        const localReplays = JSON.parse(localStorage.getItem('sps_saved_replays') || '[]');
        localReplays.push(replay);
        localStorage.setItem('sps_saved_replays', JSON.stringify(localReplays));

        // Submit match stats to Express backend API
        if (user && user.id) {
            try {
                const apiRes = await API.updateStats(
                    finalResult,
                    this.roundsHistory[0].p1Choice, // logging primary move
                    xpGained,
                    this.opponentName,
                    this.mode,
                    this.roundsHistory
                );
                
                // Show leveling animations
                if (apiRes.xp.leveledUp) {
                    alert(`🎉 LEVEL UP! You reached LEVEL ${apiRes.xp.level}! New customizations unlocked.`);
                }
                
                // Alert unlocked achievements
                if (apiRes.unlockedAchievements && apiRes.unlockedAchievements.length > 0) {
                    apiRes.unlockedAchievements.forEach(achId => {
                        alert(`🏆 ACHIEVEMENT UNLOCKED: ${achId.toUpperCase()}`);
                    });
                }
            } catch (err) {
                console.warn("Could not save stats online (logged as guest):", err);
            }
        }

        // Add confirmation buttons
        const container = document.getElementById('move-btn-container');
        container.innerHTML = `
            <button onclick="GameManager.restartMatch()" class="play-btn" style="width:200px;">REPLAY BATTLE</button>
            <button onclick="UI.switchView('lobby-screen')" class="flat-btn" style="width:200px;">LOBBY LOBBY</button>
        `;
    },

    restartMatch() {
        if (this.isLocalDuel) {
            this.startLocalDuel();
        } else {
            this.startSinglePlayer();
        }
    },

    confirmExitGame() {
        if (confirm("Are you sure you want to forfeit and exit?")) {
            this.disableSensors();
            if (this.isMultiplayer) {
                SocketManager.leaveActiveRoom();
            } else {
                UI.switchView('lobby-screen');
            }
        }
    },

    // Time attack countdown
    startTimeAttackCountdown() {
        const timerEl = document.getElementById('arena-timer');
        timerEl.innerText = `${this.timeLeft}s`;

        this.timeAttackTimerId = setInterval(() => {
            this.timeLeft--;
            timerEl.innerText = `${this.timeLeft}s`;

            if (this.timeLeft <= 0) {
                clearInterval(this.timeAttackTimerId);
                // End game: player wins if score > AI score
                const win = this.p1Score > this.p2Score;
                this.endMatch(win ? 'p1' : 'p2');
            }
        }, 1000);
    },

    // Gesture detection triggers choice
    handleGestureDetected(gesture) {
        if (this.gestureLock) return;
        
        // Match choice list
        const activeMoves = AIEngine.getMovesForMode(this.mode);
        if (activeMoves.includes(gesture)) {
            // Lock detection so it doesn't double trigger
            this.gestureLock = true;
            this.makePlayerChoice(gesture);
        }
    },


    // ===============================================
    // MULTIPLAYER SYNC & LOGIC
    // ===============================================
    setupMultiplayerMatch(roomState) {
        this.isMultiplayer = true;
        this.isLocalDuel = false;
        this.isTournament = false;
        
        this.mode = roomState.mode;
        this.maxRounds = roomState.maxRounds;
        this.usePowerups = roomState.usePowerups;
        this.opponentName = roomState.p2 ? (roomState.p1.id === SocketManager.socket.id ? roomState.p2.username : roomState.p1.username) : 'Waiting...';

        this.resetMatchStates();
        this.setupArenaUI();

        // Reveal chat triggers
        document.getElementById('chat-trigger-btn').style.display = 'block';
        document.getElementById('arena-p2-username').innerText = roomState.p2 ? roomState.p2.username : 'WAITING...';
        
        // Disable controls if opponent hasn't connected
        if (roomState.status === 'waiting') {
            document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = true);
            document.getElementById('arena-clash-result').innerText = "WAITING FOR OPPONENT...";
        } else {
            // Enable
            document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = false);
            this.syncMultiplayerScores(roomState);
        }

        UI.switchView('game-screen');
    },

    setupSpectatorMatch(roomState) {
        this.isMultiplayer = true;
        this.isLocalDuel = false;
        this.isTournament = false;
        
        this.mode = roomState.mode;
        this.maxRounds = roomState.maxRounds;
        this.usePowerups = roomState.usePowerups;
        
        this.resetMatchStates();
        this.setupArenaUI();

        // Deactivate controls for Spectator
        document.getElementById('move-btn-container').innerHTML = `<h3 class="text-gold"><i class="fa-solid fa-eye"></i> SPECTATING PLAY</h3>`;
        document.getElementById('powerup-btn-container').style.display = 'none';
        document.getElementById('smart-hints-panel').style.display = 'none';
        document.getElementById('chat-trigger-btn').style.display = 'block';

        this.syncMultiplayerScores(roomState);
        UI.switchView('game-screen');
    },

    syncMultiplayerScores(room) {
        document.getElementById('arena-p1-username').innerText = room.p1.username;
        document.getElementById('arena-p2-username').innerText = room.p2 ? room.p2.username : 'Connecting...';
        document.getElementById('arena-p1-score').innerText = room.p1Score;
        document.getElementById('arena-p2-score').innerText = room.p2Score;
        document.getElementById('arena-round-number').innerText = `ROUND ${room.roundIndex}`;
        
        const labels = { shield: '🛡️ Shield', double: '⚡ Double', spy: '👁️ Spy', thief: '💸 Thief' };
        if (room.p1Powerup) {
            document.getElementById('arena-p1-powerup-slot').innerText = `Power: ${labels[room.p1Powerup]}`;
        }
        if (room.p2Powerup) {
            document.getElementById('arena-p2-powerup-slot').innerText = `Power: ${labels[room.p2Powerup]}`;
        }
    },

    updatePlayerChoicesStatus(info) {
        if (info.p1MadeChoice) {
            document.getElementById('p1-choice-reveal').innerText = 'Locked';
            document.getElementById('p1-hand-symbol').innerText = '🤜';
        }
        if (info.p2MadeChoice) {
            document.getElementById('p2-choice-reveal').innerText = 'Locked';
            document.getElementById('p2-hand-symbol').innerText = '🤜';
        }
    },

    handleMultiplayerRoundEnd(record, roomState) {
        this.p1Choice = record.p1Choice;
        this.p2Choice = record.p2Choice;
        this.p1PowerupUsed = record.p1ActivePowerup;
        this.p2PowerupUsed = record.p2ActivePowerup;

        // Run Animation
        this.runClashAnimation();

        // Update scores after delay
        setTimeout(() => {
            this.syncMultiplayerScores(roomState);
            this.roundIndex = roomState.roundIndex;
        }, 1500);

        setTimeout(() => {
            if (roomState.status === 'active') {
                this.nextMultiplayerRound(roomState);
            }
        }, 3500);
    },

    nextMultiplayerRound(room) {
        // Reset hands
        document.getElementById('p1-hand-symbol').innerText = '✊';
        document.getElementById('p2-hand-symbol').innerText = '✊';
        document.getElementById('p1-choice-reveal').innerText = 'Ready';
        document.getElementById('p2-choice-reveal').innerText = 'Ready';
        document.getElementById('arena-clash-result').innerText = 'MAKE YOUR MOVE';
        document.getElementById('arena-clash-result').style.color = '';

        // Lock sensors
        this.gestureLock = false;

        if (SocketManager.isSpectating) return;

        // Enable buttons
        document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = false);
        
        // Sync powerup choices buttons
        const myPower = SocketManager.socket.id === room.p1SocketId ? room.p1Powerup : room.p2Powerup;
        this.p1Powerup = myPower;
        this.p1PowerupUsed = null;
        this.updatePowerupSlots();
    },

    handleMultiplayerGameEnd(data) {
        const win = data.winner === document.getElementById('user-username').innerText;
        
        setTimeout(() => {
            const resultMsg = win ? "🏆 MULTIPLAYER VICTORY!" : `💀 DEFEAT! Opponent wins.`;
            const color = win ? '#39ff14' : '#ff073a';
            
            document.getElementById('arena-clash-result').innerText = resultMsg;
            document.getElementById('arena-clash-result').style.color = color;
            
            if (win && typeof triggerMegaCelebration !== 'undefined') {
                triggerMegaCelebration(data.winner, 'Multiplayer Victory!');
            }

            // Exits trigger
            const container = document.getElementById('move-btn-container');
            container.innerHTML = `
                <button onclick="SocketManager.leaveActiveRoom()" class="flat-btn" style="width:250px;">Return to Lobby</button>
            `;
        }, 2000);
    },


    // ===============================================
    // TOURNAMENT Knockout mode
    // ===============================================
    startTournament() {
        this.isMultiplayer = false;
        this.isLocalDuel = false;
        this.isTournament = true;
        this.mode = document.getElementById('tournament-mode').value;
        this.maxRounds = 3;
        this.usePowerups = true;
        this.matchType = 'quick';

        // Names list of AI champions
        const bots = ['Omega-Bot', 'Nexus-Grid', 'Sigma-9', 'Hex-Void', 'Echo-Unit', 'Viper-Node', 'Glitch-Vector'];
        const user = JSON.parse(localStorage.getItem('sps_user_profile')) || { username: 'Guest' };
        
        // Generate bracket: quarter-finals
        this.tournamentBracket = {
            quarters: [
                { p1: user.username, p2: bots[0], score1: 0, score2: 0, winner: null },
                { p1: bots[1], p2: bots[2], score1: 0, score2: 0, winner: null },
                { p1: bots[3], p2: bots[4], score1: 0, score2: 0, winner: null },
                { p1: bots[5], p2: bots[6], score1: 0, score2: 0, winner: null }
            ],
            semis: [
                { p1: null, p2: null, score1: 0, score2: 0, winner: null },
                { p1: null, p2: null, score1: 0, score2: 0, winner: null }
            ],
            finals: { p1: null, p2: null, score1: 0, score2: 0, winner: null }
        };

        this.tournamentMatchIndex = 0;
        this.renderTournamentBracket();
        UI.switchView('tournament-screen');
    },

    renderTournamentBracket() {
        const container = document.getElementById('bracket-container');
        if (!container) return;

        const b = this.tournamentBracket;
        
        // Helper to format player lines
        const getPlayerHTML = (player, opponent, stageWinner) => {
            if (!player) return `<span class="text-muted">TBD</span>`;
            const isWinner = stageWinner === player;
            const isLoser = stageWinner && stageWinner !== player;
            const wClass = isWinner ? 'winner' : (isLoser ? 'loser' : '');
            return `<span class="${wClass}">${player}</span>`;
        };

        const renderMatchCard = (m, idx, label) => {
            const activeClass = (this.tournamentMatchIndex === idx && label === 'Q') ? 'active' : '';
            return `
                <div class="bracket-match ${activeClass}">
                    <div class="bracket-match-player">
                        ${getPlayerHTML(m.p1, m.p2, m.winner)}
                        <span>${m.winner ? m.score1 : ''}</span>
                    </div>
                    <div class="bracket-match-player">
                        ${getPlayerHTML(m.p2, m.p1, m.winner)}
                        <span>${m.winner ? m.score2 : ''}</span>
                    </div>
                </div>
            `;
        };

        let quartersHTML = b.quarters.map((m, i) => renderMatchCard(m, i, 'Q')).join('');
        let semisHTML = b.semis.map((m, i) => renderMatchCard(m, i + 4, 'S')).join('');
        let finalsHTML = renderMatchCard(b.finals, 6, 'F');

        container.innerHTML = `
            <div class="bracket-round">
                <h4>Quarters</h4>
                ${quartersHTML}
            </div>
            <div class="bracket-round">
                <h4>Semis</h4>
                ${semisHTML}
            </div>
            <div class="bracket-round">
                <h4>Finals</h4>
                ${finalsHTML}
            </div>
        `;

        // Update status indicators
        const playBtn = document.getElementById('btn-tournament-play-match');
        const statusEl = document.getElementById('tournament-status-msg');

        playBtn.style.display = 'block';

        if (this.tournamentMatchIndex < 4) {
            statusEl.innerText = `Quarter Finals: Match ${this.tournamentMatchIndex + 1}`;
        } else if (this.tournamentMatchIndex < 6) {
            statusEl.innerText = `Semi Finals: Match ${this.tournamentMatchIndex - 3}`;
        } else if (this.tournamentMatchIndex === 6) {
            statusEl.innerText = `Grand Finals: Match for the Cup!`;
        } else {
            const isPlayerWin = b.finals.winner === b.quarters[0].p1;
            statusEl.innerText = isPlayerWin ? "🏆 CONGRATULATIONS! YOU WON THE CUP!" : "Tournament Complete.";
            playBtn.style.display = 'none';
            if (isPlayerWin && typeof triggerMegaCelebration !== 'undefined') {
                triggerMegaCelebration(b.finals.winner, 'Grand Tournament Champion!');
            }
        }
    },

    playNextTournamentMatch() {
        const b = this.tournamentBracket;
        const idx = this.tournamentMatchIndex;

        let activeMatch = null;
        let pName = JSON.parse(localStorage.getItem('sps_user_profile'))?.username || 'Guest';

        if (idx < 4) activeMatch = b.quarters[idx];
        else if (idx < 6) activeMatch = b.semis[idx - 4];
        else if (idx === 6) activeMatch = b.finals;

        if (!activeMatch) return;

        // Check if player is playing
        if (activeMatch.p1 === pName || activeMatch.p2 === pName) {
            // Duel human
            this.opponentName = activeMatch.p1 === pName ? activeMatch.p2 : activeMatch.p1;
            this.difficulty = 'hard'; // Tourney bots are set to Hard
            
            this.resetMatchStates();
            this.setupArenaUI();
            
            // Override End Game callback in Tourney context
            this.endMatch = (winner) => {
                const win = (winner === 'p1');
                activeMatch.score1 = win ? 2 : 0;
                activeMatch.score2 = win ? 0 : 2;
                activeMatch.winner = win ? activeMatch.p1 : activeMatch.p2;

                this.resolveTournamentProgress();
            };

            UI.switchView('game-screen');
            this.nextRound();
        } else {
            // AI vs AI: auto-play instantly
            const aiWin1 = Math.random() > 0.5;
            activeMatch.score1 = aiWin1 ? 2 : 1;
            activeMatch.score2 = aiWin1 ? 1 : 2;
            activeMatch.winner = aiWin1 ? activeMatch.p1 : activeMatch.p2;

            this.tournamentMatchIndex++;
            this.updateTournamentTrees();
            this.renderTournamentBracket();
        }
    },

    resolveTournamentProgress() {
        const b = this.tournamentBracket;
        const idx = this.tournamentMatchIndex;

        let activeMatch = null;
        if (idx < 4) activeMatch = b.quarters[idx];
        else if (idx < 6) activeMatch = b.semis[idx - 4];
        else if (idx === 6) activeMatch = b.finals;

        const player = JSON.parse(localStorage.getItem('sps_user_profile'))?.username || 'Guest';
        
        if (activeMatch.winner !== player) {
            // Player lost! Tourney over
            alert("❌ Knocked out of the tournament! Better luck next time.");
            this.tournamentMatchIndex = 99; // terminate
        } else {
            alert(`🎉 Won match! Advancing to the next bracket round.`);
            this.tournamentMatchIndex++;
        }

        this.updateTournamentTrees();
        this.renderTournamentBracket();
        UI.switchView('tournament-screen');
    },

    updateTournamentTrees() {
        const b = this.tournamentBracket;
        // Quarters -> Semis
        if (b.quarters[0].winner && b.quarters[1].winner) {
            b.semis[0].p1 = b.quarters[0].winner;
            b.semis[0].p2 = b.quarters[1].winner;
        }
        if (b.quarters[2].winner && b.quarters[3].winner) {
            b.semis[1].p1 = b.quarters[2].winner;
            b.semis[1].p2 = b.quarters[3].winner;
        }

        // Semis -> Finals
        if (b.semis[0].winner && b.semis[1].winner) {
            b.finals.p1 = b.semis[0].winner;
            b.finals.p2 = b.semis[1].winner;
        }
    },

    exitTournamentMode() {
        UI.switchView('lobby-screen');
    },

    syncRoomTournament(data) {
        this.isMultiplayer = true;
        this.isLocalDuel = false;
        this.isTournament = true;
        this.currentRoomId = data.roomId;
        
        const b = data.tournament;
        
        if (b.size === 8) {
            this.tournamentBracket = {
                quarters: b.bracket.slice(0, 4),
                semis: b.bracket.slice(4, 6),
                finals: b.bracket[6]
            };
        } else if (b.size === 4) {
            this.tournamentBracket = {
                quarters: [
                    { p1: '', p2: '', score1: 0, score2: 0, winner: '' },
                    { p1: '', p2: '', score1: 0, score2: 0, winner: '' },
                    { p1: '', p2: '', score1: 0, score2: 0, winner: '' },
                    { p1: '', p2: '', score1: 0, score2: 0, winner: '' }
                ],
                semis: b.bracket.slice(0, 2),
                finals: b.bracket[2]
            };
        } else if (b.size === 2) {
            this.tournamentBracket = {
                quarters: [],
                semis: [],
                finals: b.bracket[0]
            };
        }
        
        this.tournamentMatchIndex = b.matchIndex;
        
        UI.switchView('tournament-screen');
        this.renderTournamentBracket();
        
        const statusEl = document.getElementById('tournament-status-msg');
        const playBtn = document.getElementById('btn-tournament-play-match');
        if (playBtn) playBtn.style.display = 'none';
        
        if (statusEl) {
            if (b.status === 'active') {
                statusEl.innerText = `Tournament Match ${b.matchIndex + 1} in progress...`;
            } else {
                statusEl.innerText = `Tournament complete. Winner: ${b.bracket[b.bracket.length - 1].winner || 'TBD'}`;
            }
        }
    },


    // ===============================================
    // MATCH REPLAY VIEWER
    // ===============================================
    setupReplayViewer(matchData) {
        this.replayData = matchData;
        this.replayIndex = 0;

        document.getElementById('replay-p1-username').innerText = 'Player';
        document.getElementById('replay-p2-username').innerText = matchData.opponentName;
        document.getElementById('replay-p1-score').innerText = '0';
        document.getElementById('replay-p2-score').innerText = '0';
        document.getElementById('replay-round-number').innerText = 'ROUND 1';
        
        document.getElementById('replay-p1-symbol').innerText = '✊';
        document.getElementById('replay-p2-symbol').innerText = '✊';
        document.getElementById('replay-p1-label').innerText = 'Choice';
        document.getElementById('replay-p2-label').innerText = 'Choice';
        document.getElementById('replay-clash-result').innerText = 'REPLAY STARTED';

        UI.switchView('replay-screen');
        this.updateReplayTimelineText();
    },

    updateReplayTimelineText() {
        const rounds = this.replayData.roundsData;
        document.getElementById('replay-timeline-text').innerText = `Round ${this.replayIndex} of ${rounds.length}`;
    },

    renderReplayStep() {
        if (this.replayIndex === 0) return;
        const rounds = this.replayData.roundsData;
        const step = rounds[this.replayIndex - 1];

        const moveEmojis = {
            stone: '🪨', paper: '📄', scissors: '✂️', lizard: '🦎', spock: '🖖',
            fire: '🔥', water: '💧', earth: '🧱', air: '💨', lightning: '⚡'
        };

        // Render hands symbols
        document.getElementById('replay-p1-symbol').innerText = moveEmojis[step.p1Choice];
        document.getElementById('replay-p2-symbol').innerText = moveEmojis[step.p2Choice];
        
        document.getElementById('replay-p1-label').innerText = `${step.p1Choice.toUpperCase()} ${step.p1ActivePowerup ? `(${step.p1ActivePowerup})`:''}`;
        document.getElementById('replay-p2-label').innerText = `${step.p2Choice.toUpperCase()} ${step.p2ActivePowerup ? `(${step.p2ActivePowerup})`:''}`;

        // Cumulative scores
        let p1Score = 0;
        let p2Score = 0;
        for (let i = 0; i < this.replayIndex; i++) {
            const s = rounds[i];
            if (s.roundResult === 'win') p1Score += s.p1Earned || 1;
            if (s.roundResult === 'loss') p2Score += s.p2Earned || 1;
        }

        document.getElementById('replay-p1-score').innerText = p1Score;
        document.getElementById('replay-p2-score').innerText = p2Score;
        document.getElementById('replay-round-number').innerText = `ROUND ${this.replayIndex}`;

        // Result message
        const isWin = step.roundResult === 'win';
        const isLoss = step.roundResult === 'loss';
        document.getElementById('replay-clash-result').innerText = isWin ? 'ROUND WIN' : (isLoss ? 'ROUND LOSS' : 'ROUND TIE');
        document.getElementById('replay-clash-result').style.color = isWin ? '#39ff14' : (isLoss ? '#ff073a' : '');

        this.updateReplayTimelineText();
    },

    replayNextStep() {
        const rounds = this.replayData.roundsData;
        if (this.replayIndex < rounds.length) {
            this.replayIndex++;
            this.renderReplayStep();
        } else {
            this.stopReplayAutoplay();
            alert("End of Replay match.");
        }
    },

    replayPrevStep() {
        if (this.replayIndex > 1) {
            this.replayIndex--;
            this.renderReplayStep();
        }
    },

    replayFirstStep() {
        this.replayIndex = 1;
        this.renderReplayStep();
    },

    replayLastStep() {
        const rounds = this.replayData.roundsData;
        this.replayIndex = rounds.length;
        this.renderReplayStep();
    },

    toggleReplayAutoplay() {
        const btn = document.getElementById('btn-replay-play');
        if (this.replayIntervalId) {
            this.stopReplayAutoplay();
        } else {
            btn.innerHTML = `<i class="fa-solid fa-pause"></i>`;
            this.replayIntervalId = setInterval(() => this.replayNextStep(), 2500);
        }
    },

    stopReplayAutoplay() {
        const btn = document.getElementById('btn-replay-play');
        btn.innerHTML = `<i class="fa-solid fa-play"></i>`;
        if (this.replayIntervalId) {
            clearInterval(this.replayIntervalId);
            this.replayIntervalId = null;
        }
    },

    exitReplayViewer() {
        this.stopReplayAutoplay();
        UI.switchView('lobby-screen');
    },


    // ===============================================
    // MINI GAMES Arena
    // ===============================================
    startMiniGame(type) {
        this.miniGameType = type;
        this.miniGameScore = 0;
        this.resetMatchStates();
        this.setupArenaUI();

        // Overwrite buttons
        document.getElementById('arena-p2-username').innerText = 'Trainer Engine';
        document.getElementById('arena-format').innerText = `MINI GAME: ${type.toUpperCase()}`;
        document.getElementById('arena-p1-score').innerText = 'Pts: 0';
        document.getElementById('arena-p2-score').innerText = '';
        document.getElementById('arena-round-number').innerText = 'STAGES';
        document.getElementById('smart-hints-panel').style.display = 'none';

        UI.switchView('game-screen');

        if (type === 'reflex') {
            this.startReflexMiniGame();
        } else if (type === 'speed') {
            this.startSpeedMiniGame();
        } else if (type === 'memory') {
            this.startMemoryMiniGame();
        } else if (type === 'guess') {
            this.startGuessMiniGame();
        }
    },

    // 1. Reflex mini game
    startReflexMiniGame() {
        const moves = ['stone', 'paper', 'scissors'];
        const moveEmojis = { stone: '🪨', paper: '📄', scissors: '✂️' };

        const runReflexRound = () => {
            document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = true);
            document.getElementById('arena-clash-result').innerText = 'READY... GET SET...';
            document.getElementById('arena-clash-result').style.color = '';

            const delay = Math.random() * 2000 + 1500;
            setTimeout(() => {
                const targetMove = moves[Math.floor(Math.random() * moves.length)];
                document.getElementById('arena-clash-result').innerText = `HIT ${targetMove.toUpperCase()} NOW! ${moveEmojis[targetMove]}`;
                document.getElementById('arena-clash-result').style.color = '#ffd700';

                // Unlock
                document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = false);

                const startTime = Date.now();

                // Override makePlayerChoice temporarily
                this.makePlayerChoice = (choice) => {
                    const diff = Date.now() - startTime;
                    if (choice === targetMove && diff < 380) { // under 380ms
                        this.miniGameScore++;
                        document.getElementById('arena-p1-score').innerText = `Pts: ${this.miniGameScore}`;
                        document.getElementById('arena-clash-result').innerText = `CRITICAL HIT! React: ${diff}ms`;
                        document.getElementById('arena-clash-result').style.color = '#39ff14';
                        if (typeof SoundEngine !== 'undefined') SoundEngine.playWin();
                    } else {
                        document.getElementById('arena-clash-result').innerText = choice === targetMove ? `TOO SLOW! React: ${diff}ms` : `WRONG KEY!`;
                        document.getElementById('arena-clash-result').style.color = '#ff073a';
                        if (typeof SoundEngine !== 'undefined') SoundEngine.playLoss();
                    }

                    setTimeout(() => runReflexRound(), 2500);
                };
            }, delay);
        };
        runReflexRound();
    },

    // 2. Speed mini game (1.5 seconds timer)
    startSpeedMiniGame() {
        this.p2Choice = AIEngine.chooseAIMove('easy', 'classic'); // AI move

        this.makePlayerChoice = (choice) => {
            clearTimeout(this.miniGameTimerId);
            
            const p2Choice = this.p2Choice;
            let result = 'draw';
            if (choice !== p2Choice) {
                result = AIEngine.beats(choice, p2Choice, 'classic') ? 'win' : 'loss';
            }

            if (result === 'win') {
                this.miniGameScore++;
                document.getElementById('arena-p1-score').innerText = `Pts: ${this.miniGameScore}`;
                document.getElementById('arena-clash-result').innerText = `HIT! ${choice.toUpperCase()} beats ${p2Choice.toUpperCase()}`;
                document.getElementById('arena-clash-result').style.color = '#39ff14';
                if (typeof SoundEngine !== 'undefined') SoundEngine.playWin();
            } else {
                document.getElementById('arena-clash-result').innerText = `FAILED! Opponent played ${p2Choice.toUpperCase()}`;
                document.getElementById('arena-clash-result').style.color = '#ff073a';
                if (typeof SoundEngine !== 'undefined') SoundEngine.playLoss();
            }

            setTimeout(() => this.startSpeedMiniGame(), 2000);
        };

        // Start timer
        let timeLeft = 1.5;
        document.getElementById('arena-timer').innerText = `Time: ${timeLeft}s`;
        
        this.miniGameTimerId = setInterval(() => {
            timeLeft -= 0.1;
            document.getElementById('arena-timer').innerText = `Time: ${timeLeft.toFixed(1)}s`;

            if (timeLeft <= 0) {
                clearInterval(this.miniGameTimerId);
                document.getElementById('arena-clash-result').innerText = "TIME OUT MATCH FAILURE!";
                document.getElementById('arena-clash-result').style.color = '#ff073a';
                if (typeof SoundEngine !== 'undefined') SoundEngine.playLoss();
                setTimeout(() => this.startSpeedMiniGame(), 2000);
            }
        }, 100);
    },

    // 3. Memory mini game (reproduce sequence)
    startMemoryMiniGame() {
        const moves = ['stone', 'paper', 'scissors'];
        const moveEmojis = { stone: '🪨', paper: '📄', scissors: '✂️' };

        // Generate target sequence based on round
        this.miniGameTargetSeq = [];
        const length = this.roundIndex + 1; // starts with length 2
        for (let i = 0; i < length; i++) {
            this.miniGameTargetSeq.push(moves[Math.floor(Math.random() * moves.length)]);
        }

        document.getElementById('arena-round-number').innerText = `STAGE ${this.roundIndex}`;
        document.getElementById('arena-clash-result').innerText = 'MEMORIZE THE PATTERN...';
        document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = true);

        // Flash pattern on hand 2
        let step = 0;
        const flashId = setInterval(() => {
            if (step < this.miniGameTargetSeq.length) {
                const move = this.miniGameTargetSeq[step];
                document.getElementById('p2-hand-symbol').innerText = moveEmojis[move];
                document.getElementById('p2-choice-reveal').innerText = move.toUpperCase();
                if (typeof SoundEngine !== 'undefined') SoundEngine.playTick();
                step++;
            } else {
                clearInterval(flashId);
                // Clear AI hand
                document.getElementById('p2-hand-symbol').innerText = '✊';
                document.getElementById('p2-choice-reveal').innerText = 'Ready';
                
                // Alert User input
                document.getElementById('arena-clash-result').innerText = 'PLAY COUNTER MOVES IN ORDER!';
                document.querySelectorAll('.move-btn').forEach(btn => btn.disabled = false);

                this.miniGamePlayerSeq = [];
                
                this.makePlayerChoice = (choice) => {
                    this.miniGamePlayerSeq.push(choice);
                    const idx = this.miniGamePlayerSeq.length - 1;
                    
                    // Does this move beat the corresponding sequence target?
                    const target = this.miniGameTargetSeq[idx];
                    const beatsTarget = AIEngine.beats(choice, target, 'classic');

                    if (beatsTarget) {
                        if (typeof SoundEngine !== 'undefined') SoundEngine.playClick();
                        
                        if (this.miniGamePlayerSeq.length === this.miniGameTargetSeq.length) {
                            this.miniGameScore += 10;
                            document.getElementById('arena-p1-score').innerText = `Pts: ${this.miniGameScore}`;
                            document.getElementById('arena-clash-result').innerText = 'STAGE COMPLETE! SPEED UP...';
                            document.getElementById('arena-clash-result').style.color = '#39ff14';
                            if (typeof SoundEngine !== 'undefined') SoundEngine.playWin();

                            this.roundIndex++;
                            setTimeout(() => this.startMemoryMiniGame(), 2500);
                        }
                    } else {
                        document.getElementById('arena-clash-result').innerText = `SEQUENCE BROKE! ${choice.toUpperCase()} fails against ${target.toUpperCase()}`;
                        document.getElementById('arena-clash-result').style.color = '#ff073a';
                        if (typeof SoundEngine !== 'undefined') SoundEngine.playLoss();
                        this.roundIndex = 1; // reset
                        setTimeout(() => this.startMemoryMiniGame(), 3000);
                    }
                };
            }
        }, 1200);
    },

    // 4. Guess Next Move mini game
    startGuessMiniGame() {
        // Pre-decide AI move
        this.p2Choice = AIEngine.chooseAIMove('hard', 'classic');
        document.getElementById('arena-clash-result').innerText = "GUESS WHAT AI WILL CHOOSE!";
        
        const moveEmojis = { stone: '🪨', paper: '📄', scissors: '✂️' };

        this.makePlayerChoice = (choice) => {
            const guess = choice;
            const p2Choice = this.p2Choice;
            
            document.getElementById('p2-hand-symbol').innerText = moveEmojis[p2Choice];
            document.getElementById('p2-choice-reveal').innerText = p2Choice.toUpperCase();

            const isCorrect = guess === p2Choice;
            
            if (isCorrect) {
                this.miniGameScore++;
                document.getElementById('arena-p1-score').innerText = `Pts: ${this.miniGameScore}`;
                document.getElementById('arena-clash-result').innerText = `CORRECT GUESS! +1 Point.`;
                document.getElementById('arena-clash-result').style.color = '#39ff14';
                if (typeof SoundEngine !== 'undefined') SoundEngine.playWin();
            } else {
                document.getElementById('arena-clash-result').innerText = `WRONG GUESS! AI threw ${p2Choice.toUpperCase()}`;
                document.getElementById('arena-clash-result').style.color = '#ff073a';
                if (typeof SoundEngine !== 'undefined') SoundEngine.playLoss();
            }

            setTimeout(() => this.startGuessMiniGame(), 2500);
        };
    }
};
