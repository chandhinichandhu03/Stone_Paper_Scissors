const UI = {
    activeView: 'auth-screen',
    activeLobbyTab: 'play-menu',
    particleCtx: null,
    particleCanvas: null,
    particles: [],
    moveFrequencyChart: null,

    init() {
        this.initParticles();
        window.addEventListener('resize', () => this.resizeCanvas());
    },

    // View Routing
    switchView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        const target = document.getElementById(viewId);
        if (target) {
            target.classList.add('active');
            this.activeView = viewId;
        }

        if (viewId === 'lobby-screen') {
            this.loadDashboardData();
            // Start ambient music when entering lobby
            if (typeof SoundEngine !== 'undefined') {
                SoundEngine.startMusic();
                // Build the 22-track list and sync highlight
                if (typeof buildTrackList === 'function') {
                    buildTrackList();
                    highlightCurrentTrack(SoundEngine.currentTrackIndex);
                }
            }
        } else {
            // Stop music on game screen/auth
            if (typeof SoundEngine !== 'undefined') SoundEngine.stopMusic();
        }
    },

    // Auth screen tabs toggler
    switchAuthTab(tab) {
        document.getElementById('tab-login').classList.remove('active');
        document.getElementById('tab-signup').classList.remove('active');
        document.getElementById(`tab-${tab}`).classList.add('active');

        const btn = document.getElementById('auth-submit-btn');
        if (tab === 'login') {
            btn.innerText = "ENTER ARENA";
        } else {
            btn.innerText = "CREATE ACCOUNT & ENTER";
        }
    },

    // Lobby Navigation tab selectors
    switchLobbyTab(tabId) {
        document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.lobby-subview').forEach(s => s.classList.remove('active'));
        
        // Find tab button that triggers it
        const tabs = document.querySelectorAll('.nav-tab');
        tabs.forEach(t => {
            if (t.getAttribute('onclick').includes(tabId)) {
                t.classList.add('active');
            }
        });

        const sub = document.getElementById(`tab-${tabId}`);
        if (sub) {
            sub.classList.add('active');
            this.activeLobbyTab = tabId;
        }

        if (tabId === 'stats-panel') {
            this.renderCharts();
        } else if (tabId === 'leaderboard-panel') {
            this.loadLeaderboard();
        }
    },

    // User Profile Sync Header
    updateUserHeader(user) {
        if (!user) return;
        document.getElementById('user-username').innerText = user.username;
        document.getElementById('user-title').innerText = user.title || 'Rookie';
        document.getElementById('user-level').innerText = `Lvl ${user.level || 1}`;
        
        // Avatar source
        const avatarEl = document.getElementById('user-avatar');
        if (user.avatar === 'default') {
            avatarEl.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${user.username}`;
        } else {
            avatarEl.src = `https://api.dicebear.com/7.x/bottts/svg?seed=${user.avatar}`;
        }

        // XP bar
        const nextLevelXP = 200; // XP per level scale
        const currentXP = user.xp % nextLevelXP;
        const pct = (currentXP / nextLevelXP) * 100;
        document.getElementById('user-xp-bar').style.width = `${pct}%`;
        document.getElementById('user-xp-text').innerText = `${currentXP} / ${nextLevelXP} XP`;
    },

    // Particles system background
    initParticles() {
        this.particleCanvas = document.getElementById('particle-canvas');
        if (!this.particleCanvas) return;
        
        this.particleCtx = this.particleCanvas.getContext('2d');
        this.resizeCanvas();

        const particleCount = 65;
        this.particles = [];
        for (let i = 0; i < particleCount; i++) {
            this.particles.push({
                x: Math.random() * this.particleCanvas.width,
                y: Math.random() * this.particleCanvas.height,
                vx: (Math.random() - 0.5) * 0.8,
                vy: (Math.random() - 0.5) * 0.8,
                radius: Math.random() * 2 + 1,
                color: Math.random() > 0.5 ? 'rgba(0, 242, 254, 0.25)' : 'rgba(255, 0, 127, 0.25)'
            });
        }

        const animate = () => {
            this.drawParticles();
            requestAnimationFrame(animate);
        };
        animate();
    },

    resizeCanvas() {
        if (!this.particleCanvas) return;
        this.particleCanvas.width = window.innerWidth;
        this.particleCanvas.height = window.innerHeight;
    },

    drawParticles() {
        const ctx = this.particleCtx;
        const width = this.particleCanvas.width;
        const height = this.particleCanvas.height;

        ctx.clearRect(0, 0, width, height);

        // Update & Draw
        this.particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;

            // Bounce
            if (p.x < 0 || p.x > width) p.vx *= -1;
            if (p.y < 0 || p.y > height) p.vy *= -1;

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
        });

        // Draw connections
        ctx.strokeStyle = 'rgba(0, 242, 254, 0.04)';
        ctx.lineWidth = 1;
        for (let i = 0; i < this.particles.length; i++) {
            for (let j = i + 1; j < this.particles.length; j++) {
                const p1 = this.particles[i];
                const p2 = this.particles[j];
                const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
                if (dist < 100) {
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }
        }
    },

    // Modals control
    showModal(modalId) {
        document.getElementById(modalId).style.display = 'flex';
    },

    hideModal(modalId) {
        document.getElementById(modalId).style.display = 'none';
    },

    // Customizer Modal
    openCustomizerModal() {
        const user = JSON.parse(localStorage.getItem('sps_user_profile')) || {};
        
        // Highlight active selections
        document.querySelectorAll('.avatar-choice').forEach(el => {
            el.classList.remove('selected');
            if (el.getAttribute('onclick').includes(user.avatar)) {
                el.classList.add('selected');
            }
        });

        // Title selections unlock status check
        document.getElementById('title-locked-veteran').className = user.level >= 5 ? 'title-choice unlocked' : 'title-choice locked';
        document.getElementById('title-locked-god').className = user.level >= 10 ? 'title-choice unlocked' : 'title-choice locked';
        
        // Expert Slayer check (requires expert slayer achievement)
        const achs = JSON.parse(localStorage.getItem('sps_achievements')) || [];
        const hasSlayer = achs.some(a => a.achievement_id === 'expert_slayer');
        document.getElementById('title-locked-slayer').className = hasSlayer ? 'title-choice unlocked' : 'title-choice locked';

        document.querySelectorAll('.title-choice').forEach(el => {
            el.classList.remove('selected');
            if (el.innerText === user.title) {
                el.classList.add('selected');
            }
        });

        this.showModal('customizer-modal');
    },

    closeCustomizerModal() {
        this.hideModal('customizer-modal');
    },

    // Room Modals
    showRoomCodeModal(code) {
        // Room code display
        document.getElementById('modal-room-code').innerText = code;

        // Host ID — use the logged-in username or socket id
        const user = JSON.parse(localStorage.getItem('sps_user_profile')) || {};
        const hostId = user.username || (SocketManager.socket && SocketManager.socket.id
            ? SocketManager.socket.id.substring(0, 8).toUpperCase()
            : '——');
        const hostEl = document.getElementById('rwc-host-id');
        if (hostEl) hostEl.innerText = hostId;

        // Share link
        const shareLink = `${window.location.origin}?join=${code}`;
        const linkInput = document.getElementById('rwc-share-link');
        if (linkInput) linkInput.value = shareLink;

        // Reset waiting text
        const waitEl = document.getElementById('rwc-waiting-text');
        if (waitEl) waitEl.innerText = 'Waiting for opponent to connect…';

        this.showModal('room-code-modal');
    },


    // Load/Render Dashboard Metrics & Panels
    async loadDashboardData() {
        try {
            const data = await API.getDashboard();
            localStorage.setItem('sps_user_profile', JSON.stringify(data.user));
            localStorage.setItem('sps_stats', JSON.stringify(data.stats));
            localStorage.setItem('sps_history', JSON.stringify(data.history));
            localStorage.setItem('sps_achievements', JSON.stringify(data.achievements));

            // Sync Header
            this.updateUserHeader(data.user);
            
            // Render specific subviews
            this.renderAchievements(data.achievements);
            this.renderDailyChallenges(data.stats, data.history);
            this.renderReplaysList(data.history);
        } catch (e) {
            console.error("Dashboard reload failed:", e);
        }
    },

    // Render Stats Chart visualizations
    renderCharts() {
        const stats = JSON.parse(localStorage.getItem('sps_stats')) || {};
        
        // 1. Move Frequency Chart
        const moveLabels = ['Rock 🪨', 'Paper 📄', 'Scissors ✂️', 'Lizard 🦎', 'Spock 🖖'];
        const moveCounts = [
            stats.rock_count || 0,
            stats.paper_count || 0,
            stats.scissors_count || 0,
            stats.lizard_count || 0,
            stats.spock_count || 0
        ];

        // Total rounds
        const totalRounds = moveCounts.reduce((a, b) => a + b, 0);

        // Update Overview Cards
        document.getElementById('stats-played').innerText = stats.games_played || 0;
        document.getElementById('stats-wins').innerText = stats.wins || 0;
        document.getElementById('stats-losses').innerText = stats.losses || 0;
        document.getElementById('stats-streak').innerText = stats.longest_streak || 0;
        
        const winrate = stats.games_played > 0 ? Math.round((stats.wins / stats.games_played) * 100) : 0;
        document.getElementById('stats-winrate').innerText = `${winrate}%`;

        // Render Chart.js
        const canvas = document.getElementById('chart-move-frequency');
        if (canvas) {
            if (this.moveFrequencyChart) this.moveFrequencyChart.destroy();
            
            const isDark = document.body.classList.contains('dark-theme');
            
            this.moveFrequencyChart = new Chart(canvas, {
                type: 'doughnut',
                data: {
                    labels: moveLabels,
                    datasets: [{
                        data: moveCounts,
                        backgroundColor: [
                            '#ff007f', '#00f2fe', '#ffd700', '#39ff14', '#f093fb'
                        ],
                        borderWidth: 1,
                        borderColor: isDark ? '#0b0c10' : '#ffffff'
                    }]
                },
                options: {
                    responsive: true,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: {
                                color: isDark ? '#c5c6c7' : '#333333'
                            }
                        }
                    }
                }
            });
        }

        // 2. Heatmap Table setup
        // Let's mock probability heat transition (player moves are calculated based on sequential frequencies)
        const history = JSON.parse(localStorage.getItem('sps_history')) || [];
        const cells = document.querySelectorAll('.hm-cell');
        
        // Initialize 3x3 counts for Rock (0), Paper (1), Scissors (2)
        const transitionCounts = [
            [0, 0, 0], // From Rock -> [R, P, S]
            [0, 0, 0], // From Paper -> [R, P, S]
            [0, 0, 0]  // From Scissors -> [R, P, S]
        ];
        
        const moveMap = { 'stone': 0, 'paper': 1, 'scissors': 2 };

        // Parse history to compute sequences
        history.forEach(match => {
            try {
                const rounds = typeof match.rounds_data === 'string' ? JSON.parse(match.rounds_data) : match.rounds_data;
                if (!Array.isArray(rounds)) return;
                
                for (let i = 1; i < rounds.length; i++) {
                    const fromMove = rounds[i-1].p1Choice;
                    const toMove = rounds[i].p1Choice;
                    if (moveMap[fromMove] !== undefined && moveMap[toMove] !== undefined) {
                        transitionCounts[moveMap[fromMove]][moveMap[toMove]]++;
                    }
                }
            } catch (err) {}
        });

        // Set cells value
        const rows = ['stone', 'paper', 'scissors'];
        cells.forEach((cell, idx) => {
            const rowIdx = Math.floor(idx / 3);
            const colIdx = idx % 3;
            const fromMove = rows[rowIdx];
            
            const totalTransitions = transitionCounts[rowIdx].reduce((a,b)=>a+b, 0);
            const count = transitionCounts[rowIdx][colIdx];
            const percentage = totalTransitions > 0 ? Math.round((count / totalTransitions) * 100) : 0;
            
            cell.innerText = `${percentage}%`;
            // Color heat
            cell.style.background = `rgba(0, 242, 254, ${percentage / 100 * 0.45})`;
        });

        // Populate Match History Log Table
        this.renderHistoryTable(history);
    },

    renderHistoryTable(history) {
        const tbody = document.getElementById('history-tbody');
        if (!tbody) return;
        
        if (history.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center">No matches played yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = history.map(h => {
            let rounds = [];
            try {
                rounds = typeof h.rounds_data === 'string' ? JSON.parse(h.rounds_data) : h.rounds_data;
            } catch(e) {}
            
            // Calculate final round details
            let p1Score = 0;
            let p2Score = 0;
            if (Array.isArray(rounds)) {
                rounds.forEach(r => {
                    if (r.roundResult === 'win') p1Score += r.p1Earned || 1;
                    if (r.roundResult === 'loss') p2Score += r.p2Earned || 1;
                });
            }
            
            const dateStr = new Date(h.played_at).toLocaleDateString();
            const resClass = h.result === 'win' ? 'text-green' : (h.result === 'loss' ? 'text-red' : '');

            return `
                <tr>
                    <td>${h.opponent_name}</td>
                    <td class="text-uppercase">${h.mode}</td>
                    <td>${p1Score} - ${p2Score}</td>
                    <td class="${resClass} text-uppercase font-weight-bold">${h.result}</td>
                    <td class="text-gold">+${h.xp_earned} XP</td>
                    <td>${dateStr}</td>
                </tr>
            `;
        }).join('');
    },

    // Populate Leaderboard API
    async loadLeaderboard() {
        const tbody = document.getElementById('leaderboard-tbody');
        if (!tbody) return;

        try {
            const data = await API.getLeaderboard();
            if (data.length === 0) {
                tbody.innerHTML = `<tr><td colspan="7" class="text-center">No players registered.</td></tr>`;
                return;
            }

            tbody.innerHTML = data.map((row, idx) => {
                const isMe = row.username === document.getElementById('user-username').innerText;
                const trClass = isMe ? 'style="background: rgba(0, 242, 254, 0.08); font-weight: bold;"' : '';
                const rankBadge = idx === 0 ? '👑' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : idx + 1));
                const avatarUrl = row.avatar === 'default' 
                    ? `https://api.dicebear.com/7.x/bottts/svg?seed=${row.username}` 
                    : `https://api.dicebear.com/7.x/bottts/svg?seed=${row.avatar}`;

                return `
                    <tr ${trClass}>
                        <td>${rankBadge}</td>
                        <td>
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <img src="${avatarUrl}" style="width: 30px; height:30px; border-radius: 50%; border: 1px solid var(--primary);">
                                <div>
                                    <div>${row.username}</div>
                                    <span class="user-badge" style="font-size: 0.6rem;">${row.title}</span>
                                </div>
                            </div>
                        </td>
                        <td class="text-gold">${row.xp}</td>
                        <td>${row.level}</td>
                        <td class="text-green">${row.wins}</td>
                        <td>${row.games_played}</td>
                        <td>${row.longest_streak}</td>
                    </tr>
                `;
            }).join('');
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-red">Failed to load leaderboard database.</td></tr>`;
        }
    },

    // Populate Achievements panel
    renderAchievements(userAchievements) {
        const container = document.getElementById('achievements-container');
        if (!container) return;

        const allAchievements = [
            { id: 'first_win', name: 'First Victory', desc: 'Win your first battle against AI or player.', icon: '🏆' },
            { id: 'streak_3', name: 'On Fire', desc: 'Achieve a 3-game winning streak.', icon: '🔥' },
            { id: 'streak_7', name: 'Unstoppable', desc: 'Achieve a 7-game winning streak.', icon: '⚡' },
            { id: 'level_5', name: 'Elite Cyber-Warrior', desc: 'Reach Level 5.', icon: '🎖️' },
            { id: 'expert_slayer', name: 'Grandmaster Slayer', desc: 'Defeat the Expert AI.', icon: '👾' },
        ];

        container.innerHTML = allAchievements.map(ach => {
            const unlockedObj = userAchievements.find(ua => ua.achievement_id === ach.id);
            const isUnlocked = !!unlockedObj;
            const unlockClass = isUnlocked ? 'unlocked' : '';
            const unlockTime = isUnlocked ? `<span class="badge-reward" style="margin-top: 10px;">Unlocked</span>` : '<span class="badge-reward" style="background:none; border-color: rgba(255,255,255,0.1); color: rgba(255,255,255,0.3)">Locked</span>';

            return `
                <div class="achievement-card glass-panel ${unlockClass}">
                    <div class="ach-icon">${ach.icon}</div>
                    <h3>${ach.name}</h3>
                    <p>${ach.desc}</p>
                    ${unlockTime}
                </div>
            `;
        }).join('');
    },

    // Render Daily Challenges Panel
    renderDailyChallenges(stats, history) {
        const container = document.getElementById('challenges-container-list');
        if (!container) return;

        // Challenge templates (calculated dynamically by date index)
        const dateIndex = new Date().getDate();
        const challenges = [
            { id: 'win_3', name: 'Arena Supremacy', desc: 'Win 3 rounds against AI or players today.', target: 3 },
            { id: 'streak_2', name: 'Consistency Matrix', desc: 'Reach a win streak of 2 rounds today.', target: 2 },
            { id: 'lizard_spock_play', name: 'Deep Space Tactics', desc: 'Play Lizard or Spock moves 3 times.', target: 3 }
        ];

        // Track progress from today's matches
        const startOfDay = new Date();
        startOfDay.setHours(0,0,0,0);
        
        const todaysRounds = [];
        history.forEach(match => {
            if (new Date(match.played_at) >= startOfDay) {
                try {
                    const rounds = typeof match.rounds_data === 'string' ? JSON.parse(match.rounds_data) : match.rounds_data;
                    if (Array.isArray(rounds)) todaysRounds.push(...rounds);
                } catch(e) {}
            }
        });

        // Compute metrics
        let winsCount = 0;
        let lizSpockCount = 0;
        let streak = 0;
        let maxStreak = 0;

        todaysRounds.forEach(r => {
            if (r.roundResult === 'win') {
                winsCount += r.p1Earned || 1;
                streak++;
                if (streak > maxStreak) maxStreak = streak;
            } else if (r.roundResult === 'loss') {
                streak = 0;
            }
            if (r.p1Choice === 'lizard' || r.p1Choice === 'spock') {
                lizSpockCount++;
            }
        });

        const progresses = {
            'win_3': winsCount,
            'streak_2': maxStreak,
            'lizard_spock_play': lizSpockCount
        };

        container.innerHTML = challenges.map(ch => {
            const currentVal = Math.min(progresses[ch.id] || 0, ch.target);
            const isDone = currentVal >= ch.target;
            const itemClass = isDone ? 'style="border-color: var(--success);"' : '';
            const statusText = isDone ? '<i class="fa-solid fa-circle-check text-green" style="font-size: 1.5rem;"></i>' : `<span class="progress">${currentVal} / ${ch.target}</span>`;

            return `
                <div class="challenge-item" ${itemClass}>
                    <div class="challenge-info">
                        <h4>${ch.name}</h4>
                        <p>${ch.desc}</p>
                    </div>
                    <div class="challenge-status">
                        <span class="badge-reward">+40 XP</span>
                        ${statusText}
                    </div>
                </div>
            `;
        }).join('');
    },

    // Saved Match Replays
    renderReplaysList(history) {
        const tbody = document.getElementById('replays-tbody');
        if (!tbody) return;

        // Local storage replays keys
        const localReplays = JSON.parse(localStorage.getItem('sps_saved_replays') || '[]');
        
        if (localReplays.length === 0 && history.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="text-center">No saved replays found. Match replays will show up here.</td></tr>`;
            return;
        }

        // Merge local custom uploads & past matches that have rounds
        const listItems = [...localReplays];
        history.forEach(h => {
            try {
                const rounds = typeof h.rounds_data === 'string' ? JSON.parse(h.rounds_data) : h.rounds_data;
                if (Array.isArray(rounds) && rounds.length > 0) {
                    listItems.push({
                        id: `history-${h.id}`,
                        opponentName: h.opponent_name,
                        mode: h.mode,
                        playedAt: h.played_at,
                        roundsData: rounds
                    });
                }
            } catch(e) {}
        });

        // Unique items by unique timestamp/id
        const uniqueItems = [];
        const seen = new Set();
        listItems.forEach(item => {
            const key = item.id || item.playedAt;
            if (!seen.has(key)) {
                seen.add(key);
                uniqueItems.push(item);
            }
        });

        // Sort new to old
        uniqueItems.sort((a,b) => new Date(b.playedAt) - new Date(a.playedAt));

        tbody.innerHTML = uniqueItems.slice(0, 15).map(item => {
            const dateStr = new Date(item.playedAt).toLocaleString();
            
            // Compute score
            let p1 = 0, p2 = 0;
            item.roundsData.forEach(r => {
                if (r.roundResult === 'win') p1 += r.p1Earned || 1;
                if (r.roundResult === 'loss') p2 += r.p2Earned || 1;
            });

            // JSON string for trigger
            const dataStr = encodeURIComponent(JSON.stringify(item));

            return `
                <tr>
                    <td>${item.opponentName}</td>
                    <td class="text-uppercase">${item.mode}</td>
                    <td>${p1} - ${p2}</td>
                    <td>${dateStr}</td>
                    <td>
                        <button onclick="launchReplay('${dataStr}')" class="flat-btn" style="padding: 5px 12px; width:auto; border-radius:6px; font-size:0.75rem;">
                            <i class="fa-solid fa-play"></i> Watch
                        </button>
                        <button onclick="downloadReplay('${dataStr}')" class="flat-btn" style="padding: 5px 12px; width:auto; border-radius:6px; font-size:0.75rem; border-color: rgba(255,255,255,0.05)">
                            <i class="fa-solid fa-download"></i> Save
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    },

    // In-game chat methods
    addChatMessage(username, avatar, msg) {
        const container = document.getElementById('chat-messages-container');
        if (!container) return;

        const avatarUrl = avatar === 'default'
            ? `https://api.dicebear.com/7.x/bottts/svg?seed=${username}`
            : `https://api.dicebear.com/7.x/bottts/svg?seed=${avatar}`;

        const bubble = document.createElement('div');
        bubble.className = 'chat-msg';
        bubble.innerHTML = `
            <div style="display:flex; gap: 8px; align-items:flex-start;">
                <img src="${avatarUrl}" style="width:20px; height:20px; border-radius:50%; border: 1px solid var(--primary);">
                <div>
                    <div class="chat-msg-sender">${username}</div>
                    <div style="color: var(--text-heading);">${escapeHTML(msg)}</div>
                </div>
            </div>
        `;
        
        container.appendChild(bubble);
        container.scrollTop = container.scrollHeight;
    },

    showFloatingEmoji(username, emoji) {
        // Find hand anim to float emoji above
        const container = document.getElementById('game-screen');
        if (!container) return;

        const floater = document.createElement('div');
        floater.innerText = emoji;
        floater.style.position = 'absolute';
        floater.style.fontSize = '3rem';
        floater.style.zIndex = '50';
        floater.style.left = `${Math.random() * 60 + 20}%`;
        floater.style.bottom = '100px';
        floater.style.pointerEvents = 'none';
        floater.style.transition = 'transform 2s, opacity 2s';
        
        container.appendChild(floater);

        setTimeout(() => {
            floater.style.transform = 'translateY(-300px) scale(1.5)';
            floater.style.opacity = '0';
        }, 50);

        setTimeout(() => {
            floater.remove();
        }, 2100);
    },

    updateRoomLobby(data) {
        const countEl = document.getElementById('rwc-players-count');
        const listEl = document.getElementById('rwc-players-list');
        const startGameBtn = document.getElementById('btn-lobby-start-game');
        const startTournamentBtn = document.getElementById('btn-lobby-start-tournament');
        const waitingText = document.getElementById('rwc-waiting-text');
        
        if (countEl) countEl.innerText = data.players.length;
        
        if (listEl) {
            listEl.innerHTML = '';
            data.players.forEach(p => {
                const item = document.createElement('div');
                item.style.display = 'flex';
                item.style.alignItems = 'center';
                item.style.justifyContent = 'space-between';
                item.style.padding = '6px 10px';
                item.style.background = 'rgba(0,0,0,0.2)';
                item.style.borderRadius = '6px';
                item.style.border = '1px solid rgba(255,255,255,0.05)';
                item.innerHTML = `
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <img src="https://api.dicebear.com/7.x/bottts/svg?seed=${p.avatar}" style="width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--accent);" alt="Avatar">
                        <span style="font-weight: bold; font-size: 0.85rem; color: #fff;">${p.username}</span>
                        <span style="font-size: 0.7rem; color: var(--text-color); background: rgba(255,255,255,0.05); padding: 1px 4px; border-radius: 3px;">Lvl ${p.level}</span>
                    </div>
                    <span style="font-size: 0.75rem; color: var(--accent); font-family: var(--font-heading);">${p.id === data.p1.id ? '👑 Host' : 'Player'}</span>
                `;
                listEl.appendChild(item);
            });
        }
        
        const currentUser = JSON.parse(localStorage.getItem('sps_user_profile')) || {};
        const isHost = (currentUser.id === data.p1.id);
        
        if (isHost) {
            if (startGameBtn) {
                startGameBtn.style.display = 'block';
                startGameBtn.innerText = data.players.length >= 2 ? "⚔️ Start 1v1 Battle" : "🤖 Play vs Bot (AI)";
            }
            if (startTournamentBtn) {
                startTournamentBtn.style.display = data.players.length >= 2 ? 'block' : 'none';
            }
            if (waitingText) {
                waitingText.innerText = data.players.length >= 2 ? "Lobby ready. Start clash!" : "Waiting for opponents...";
            }
        } else {
            if (startGameBtn) startGameBtn.style.display = 'none';
            if (startTournamentBtn) startTournamentBtn.style.display = 'none';
            if (waitingText) {
                waitingText.innerText = "Waiting for host to start match...";
            }
        }
    }
};

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
}
