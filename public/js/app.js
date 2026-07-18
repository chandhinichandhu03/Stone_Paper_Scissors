// Global Application State & UI-Interactions Glue Code

let selectedAvatar = 'default';
let selectedTitle = 'Rookie';
let matchmakingIntervalId = null;
let matchmakingStartTime = 0;
let celebrationIntervalId = null;

window.addEventListener('DOMContentLoaded', async () => {
    UI.init();
    
    // Parse URL join code if present
    const urlParams = new URLSearchParams(window.location.search);
    const joinCode = urlParams.get('join');
    if (joinCode && joinCode.length === 6) {
        sessionStorage.setItem('sps_auto_join_code', joinCode.toUpperCase());
    }
    
    // Check if token exists
    const savedToken = API.getToken();
    if (savedToken) {
        try {
            const user = await API.getMe();
            localStorage.setItem('sps_user_profile', JSON.stringify(user));
            UI.switchView('lobby-screen');
            checkAutoJoin();
        } catch (e) {
            console.warn("Session expired or invalid, staying on auth screen.");
            API.setToken(null);
        }
    }
});

// --- Authentication Tab Switching ---
function switchAuthTab(tab) {
    UI.switchAuthTab(tab);
}

async function handleAuthSubmit(event) {
    event.preventDefault();
    const username = document.getElementById('auth-username').value;
    const password = document.getElementById('auth-password').value;
    
    const submitBtn = document.getElementById('auth-submit-btn');
    submitBtn.disabled = true;
    submitBtn.innerText = "PROCESSING...";

    const activeTab = document.querySelector('.tab-btn.active').id === 'tab-login' ? 'login' : 'signup';

    try {
        let data;
        if (activeTab === 'login') {
            data = await API.login(username, password);
        } else {
            data = await API.signup(username, password);
        }
        
        localStorage.setItem('sps_user_profile', JSON.stringify(data.user));
        UI.switchView('lobby-screen');
        checkAutoJoin();
    } catch (err) {
        alert(`Authentication Error: ${err.message}`);
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerText = activeTab === 'login' ? "ENTER ARENA" : "CREATE ACCOUNT & ENTER";
    }
}

function enterAsGuest() {
    const guestId = Math.floor(Math.random() * 9000) + 1000;
    const guestUser = {
        id: -guestId, // negative ID for guest
        username: `Guest_${guestId}`,
        xp: 0,
        level: 1,
        avatar: 'default',
        title: 'Guest Dueler'
    };
    
    API.setToken(null); // clean
    localStorage.setItem('sps_user_profile', JSON.stringify(guestUser));
    localStorage.removeItem('sps_jwt_token');
    
    // Mock local data sets for Guest
    localStorage.setItem('sps_stats', JSON.stringify({
        games_played: 0, wins: 0, losses: 0, draws: 0, longest_streak: 0
    }));
    localStorage.setItem('sps_history', JSON.stringify([]));
    localStorage.setItem('sps_achievements', JSON.stringify([]));

    UI.switchView('lobby-screen');
    checkAutoJoin();
}

function handleLogout() {
    if (confirm("Are you sure you want to log out?")) {
        API.setToken(null);
        localStorage.removeItem('sps_user_profile');
        localStorage.removeItem('sps_stats');
        localStorage.removeItem('sps_history');
        localStorage.removeItem('sps_achievements');
        
        SocketManager.disconnectSocket();
        
        UI.switchView('auth-screen');
    }
}

// --- Lobby Nav Subviews Toggler ---
function switchLobbyTab(tabId) {
    UI.switchLobbyTab(tabId);
}

// --- Audio SFX controls ---
function toggleMuteSFX() {
    const btn = document.getElementById('sfx-toggle');
    const isMuted = btn.classList.contains('checked');
    if (isMuted) {
        btn.classList.remove('checked');
        btn.innerText = 'OFF';
        SoundEngine.toggleMuteSFX(true);
    } else {
        btn.classList.add('checked');
        btn.innerText = 'ON';
        SoundEngine.toggleMuteSFX(false);
        SoundEngine.playClick();
    }
}

function toggleMuteMusic() {
    const btn = document.getElementById('music-toggle');
    const isMuted = btn.classList.contains('checked');
    if (isMuted) {
        btn.classList.remove('checked');
        btn.innerText = 'OFF';
        SoundEngine.toggleMuteMusic(true);
    } else {
        btn.classList.add('checked');
        btn.innerText = 'ON';
        SoundEngine.toggleMuteMusic(false);
    }
}

function changeVolume(val) {
    SoundEngine.setVolume(val);
}

// Build the 22-track list inside the audio panel
function buildTrackList() {
    const container = document.getElementById('track-list');
    if (!container) return;
    container.innerHTML = '';
    SoundEngine.songs.forEach((song, index) => {
        const item = document.createElement('div');
        item.className = 'track-item' + (index === SoundEngine.currentTrackIndex ? ' active' : '');
        item.id = `track-item-${index}`;
        item.innerHTML = `
            <span class="track-num">${String(index + 1).padStart(2, '0')}</span>
            <span class="track-name">${song.name}</span>
        `;
        item.onclick = () => {
            SoundEngine.init();
            SoundEngine.resume();
            SoundEngine.playTrack(index);
            // Update highlight
            document.querySelectorAll('.track-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
        };
        container.appendChild(item);
    });
}

// Called when a new track starts (from SoundEngine._updateTrackDisplay override)
function highlightCurrentTrack(index) {
    document.querySelectorAll('.track-item').forEach((el, i) => {
        el.classList.toggle('active', i === index);
    });
    // Scroll active item into view
    const activeItem = document.getElementById(`track-item-${index}`);
    if (activeItem) activeItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function toggleShuffle() {
    const isOn = SoundEngine.toggleShuffle();
    const btn = document.getElementById('music-shuffle-btn');
    if (btn) {
        btn.style.color = isOn ? 'var(--primary)' : '';
        btn.title = isOn ? 'Shuffle: ON' : 'Shuffle: OFF';
    }
}



function toggleTheme() {
    document.body.classList.toggle('light-theme');
    document.body.classList.toggle('dark-theme');
    
    // Redraw frequency chart to sync colors
    if (UI.activeLobbyTab === 'stats-panel') {
        UI.renderCharts();
    }
}

// --- Customization selections ---
function selectAvatarChoice(avatar) {
    selectedAvatar = avatar;
    document.querySelectorAll('.avatar-choice').forEach(el => {
        el.classList.remove('selected');
        if (el.getAttribute('onclick').includes(avatar)) {
            el.classList.add('selected');
        }
    });
    SoundEngine.playClick();
}

function selectTitleChoice(title) {
    // Check if locked
    const user = JSON.parse(localStorage.getItem('sps_user_profile')) || {};
    if (title === 'Veteran' && user.level < 5) return;
    if (title === 'Grandmaster' && user.level < 10) return;
    
    if (title === 'Expert Slayer') {
        const achs = JSON.parse(localStorage.getItem('sps_achievements')) || [];
        const hasSlayer = achs.some(a => a.achievement_id === 'expert_slayer');
        if (!hasSlayer) return;
    }

    selectedTitle = title;
    document.querySelectorAll('.title-choice').forEach(el => {
        el.classList.remove('selected');
        if (el.innerText === title) {
            el.classList.add('selected');
        }
    });
    SoundEngine.playClick();
}

async function saveCustomizations() {
    const user = JSON.parse(localStorage.getItem('sps_user_profile')) || {};
    
    // Save locally
    user.avatar = selectedAvatar;
    user.title = selectedTitle;
    localStorage.setItem('sps_user_profile', JSON.stringify(user));

    if (user.id > 0) {
        try {
            await API.updateProfile(selectedAvatar, selectedTitle);
        } catch(e) {
            console.error("Could not sync customization online.");
        }
    }

    UI.updateUserHeader(user);
    UI.closeCustomizerModal();
    SoundEngine.playWin();
}

// --- Local game triggers ---
function startSinglePlayer() {
    GameManager.startSinglePlayer();
}

function startLocalGame() {
    GameManager.startLocalDuel();
}

function confirmExitGame() {
    GameManager.confirmExitGame();
}

// --- Webcam Gestures Toggle ---
function toggleWebcam() {
    const btn = document.getElementById('btn-camera-toggle');
    const isOff = !btn.classList.contains('checked');

    if (isOff) {
        btn.classList.add('checked');
        btn.innerHTML = `<i class="fa-solid fa-video"></i>`;
        
        // Load gestures
        const ok = GestureControl.init('#webcam-video', '#webcam-canvas', (g) => {
            GameManager.handleGestureDetected(g);
        });
        if (ok) {
            GestureControl.start();
        }
    } else {
        btn.classList.remove('checked');
        btn.innerHTML = `<i class="fa-solid fa-video-slash"></i>`;
        GestureControl.stop();
    }
}

// --- Speech Voice Toggle ---
function toggleVoice() {
    const btn = document.getElementById('btn-voice-toggle');
    const indicator = document.getElementById('voice-indicator');
    const isOff = !btn.classList.contains('checked');

    if (isOff) {
        btn.classList.add('checked');
        btn.innerHTML = `<i class="fa-solid fa-microphone"></i>`;
        indicator.style.display = 'block';

        const ok = VoiceControl.init((m) => {
            GameManager.makePlayerChoice(m);
        });
        if (ok) {
            VoiceControl.start();
        }
    } else {
        btn.classList.remove('checked');
        btn.innerHTML = `<i class="fa-solid fa-microphone-slash"></i>`;
        indicator.style.display = 'none';
        VoiceControl.stop();
    }
}


// --- WebSockets Actions bindings ---
function startMatchmaking() {
    UI.showModal('matchmaking-modal');
    SocketManager.joinQueue();
    
    // Matchmaking counter
    matchmakingStartTime = Date.now();
    const durationEl = document.getElementById('matchmaking-duration');
    durationEl.innerText = "0:00";
    
    matchmakingIntervalId = setInterval(() => {
        const secs = Math.floor((Date.now() - matchmakingStartTime) / 1000);
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        durationEl.innerText = `${m}:${s < 10 ? '0' : ''}${s}`;
    }, 1000);
}

function cancelMatchmaking() {
    clearInterval(matchmakingIntervalId);
    SocketManager.leaveQueue();
    UI.hideModal('matchmaking-modal');
    SoundEngine.playClick();
}

function createPrivateRoom() {
    const mode = document.getElementById('online-mode').value;
    const maxRounds = parseInt(document.getElementById('online-rounds').value);
    const usePowerups = document.getElementById('online-powerups').checked;

    SocketManager.createRoom({ mode, maxRounds, usePowerups });
}

function cancelPrivateRoom() {
    SocketManager.leaveActiveRoom();
    UI.hideModal('room-code-modal');
}

function copyRoomCode() {
    const code = document.getElementById('modal-room-code')?.innerText;
    if (!code || code === 'XXXXXX') return;
    navigator.clipboard.writeText(code).then(() => {
        const btn = document.getElementById('rwc-copy-btn');
        if (btn) {
            btn.classList.add('copied');
            btn.innerHTML = '<i class="fa-solid fa-check"></i>';
            setTimeout(() => {
                btn.classList.remove('copied');
                btn.innerHTML = '<i class="fa-regular fa-copy"></i>';
            }, 1800);
        }
    });
}

function copyShareLink() {
    const link = document.getElementById('rwc-share-link')?.value;
    if (!link) return;
    navigator.clipboard.writeText(link).then(() => {
        const input = document.getElementById('rwc-share-link');
        if (input) {
            const orig = input.value;
            input.value = '✅ Copied!';
            setTimeout(() => { input.value = orig; }, 1800);
        }
    });
}



function joinPrivateRoom() {
    const code = document.getElementById('room-code-input').value.trim();
    if (code.length !== 6) return alert("Room code must be 6 characters.");
    SocketManager.joinRoom(code);
}

// In-game Chat Drawer sliders
function toggleChatDrawer() {
    document.getElementById('chat-drawer').classList.toggle('active');
}

function sendChatMessage() {
    const input = document.getElementById('chat-input');
    const msg = input.value.trim();
    if (!msg) return;
    SocketManager.sendChatMessage(msg);
    input.value = '';
}

function sendEmojiReaction(emoji) {
    SocketManager.sendEmojiReaction(emoji);
    UI.showFloatingEmoji('You', emoji);
}

// --- Replay Launcher bindings ---
function launchReplay(encodedStr) {
    const match = JSON.parse(decodeURIComponent(encodedStr));
    GameManager.setupReplayViewer(match);
}

function downloadReplay(encodedStr) {
    const match = JSON.parse(decodeURIComponent(encodedStr));
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(match, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", `replay-${match.opponentName}-${Date.now()}.json`);
    dlAnchorElem.click();
}

function uploadReplayFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const match = JSON.parse(e.target.result);
            if (!match.opponentName || !Array.isArray(match.roundsData)) {
                throw new Error("Invalid format");
            }
            GameManager.setupReplayViewer(match);
        } catch(err) {
            alert("Failed to parse replay file. Please make sure it's a valid SPS replay JSON.");
        }
    };
    reader.readAsText(file);
}

// --- Mini Games launcher ---
function startMiniGame(type) {
    GameManager.startMiniGame(type);
}

// --- Tournament Mode bindings ---
function startTournament() {
    GameManager.startTournament();
}

function playNextTournamentMatch() {
    GameManager.playNextTournamentMatch();
}

function exitTournamentMode() {
    GameManager.exitTournamentMode();
}

// --- Global wrappers for missing inline event bindings ---
function usePowerup(powerup) {
    GameManager.usePowerup(powerup);
}

function openCustomizerModal() {
    UI.openCustomizerModal();
}

function closeCustomizerModal() {
    UI.closeCustomizerModal();
}

// --- Auto-join logic ---
function checkAutoJoin() {
    const code = sessionStorage.getItem('sps_auto_join_code');
    if (code) {
        sessionStorage.removeItem('sps_auto_join_code');
        if (window.history.replaceState) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
        console.log(`Auto-joining room code: ${code}`);
        setTimeout(() => {
            SocketManager.joinRoom(code);
        }, 300);
    }
}

// --- Multiplayer lobby wrappers ---
function lobbyStartGame() {
    if (SocketManager.socket && SocketManager.currentRoomId) {
        SocketManager.socket.emit('lobbyStartMatch', { roomId: SocketManager.currentRoomId });
    }
}

function lobbyStartTournament() {
    if (SocketManager.socket && SocketManager.currentRoomId) {
        SocketManager.socket.emit('lobbyStartTournament', { roomId: SocketManager.currentRoomId });
    }
}

function lobbyPlayBot() {
    if (SocketManager.socket && SocketManager.currentRoomId) {
        SocketManager.socket.emit('lobbyStartMatch', { roomId: SocketManager.currentRoomId, playVsBot: true });
    }
}

// --- Victory Celebration Overlay ---
function triggerMegaCelebration(winnerName, reason = "Victory Royale!") {
    if (typeof SoundEngine !== 'undefined') {
        SoundEngine.playWin();
    }
    
    const overlay = document.getElementById('celebration-overlay');
    const winnerEl = document.getElementById('celebration-winner');
    const quoteEl = document.getElementById('celebration-quote');
    const titleEl = document.getElementById('celebration-title');
    
    if (overlay && winnerEl && quoteEl) {
        if (titleEl) titleEl.innerText = reason.toUpperCase();
        winnerEl.innerText = winnerName;
        
        const encouragingQuotes = [
            "🏆 Unstoppable! An absolute masterclass of strategy!",
            "⚡ Lightning reflexes and unmatched mind games!",
            "🔥 You completely dominated the cyber arena!",
            "🧠 Legendary choices! Predictable is a word you've deleted!",
            "👑 Bow down to the new Arena King/Queen!",
            "🧱 Stone-cold precision, paper-thin margin, sharp cut victory!"
        ];
        quoteEl.innerText = encouragingQuotes[Math.floor(Math.random() * encouragingQuotes.length)];
        
        overlay.style.display = 'flex';
    }

    if (typeof confetti !== 'undefined') {
        const duration = 4000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 3000 };

        function randomInRange(min, max) {
            return Math.random() * (max - min) + min;
        }

        if (celebrationIntervalId) clearInterval(celebrationIntervalId);
        celebrationIntervalId = setInterval(function() {
            const timeLeft = animationEnd - Date.now();

            if (timeLeft <= 0) {
                return clearInterval(celebrationIntervalId);
            }

            const particleCount = 50 * (timeLeft / duration);
            confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
            confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
        }, 250);
    }
}

function closeCelebrationOverlay() {
    const overlay = document.getElementById('celebration-overlay');
    if (overlay) overlay.style.display = 'none';
    if (celebrationIntervalId) {
        clearInterval(celebrationIntervalId);
        celebrationIntervalId = null;
    }
    UI.switchView('lobby-screen');
}
