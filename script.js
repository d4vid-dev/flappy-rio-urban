/**
 * Flappy Rio - Urban Edition (Controls & Instructions Update)
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = 480;
canvas.height = 720;

const STATES = { MENU: 0, COUNTDOWN: 1, PLAYING: 2, GAMEOVER: 3 };
let currentState = STATES.MENU;
let isMultiplayer = false;
let frames = 0;

const BASE_PHYSICS = {
    GRAVITY: 0.22,
    JUMP: -5.2,
    PIPE_SPEED: 2.8,
    GAP: 195,
    SPAWN_INTERVAL: 90
};

let currentPhysics = { ...BASE_PHYSICS };

// Configurações de Controles
let userControls = {
    p1: { key: 'KeyW', label: 'W' },
    p2: { key: 'ArrowUp', label: 'Seta Cima' }
};

let birds = [];
let pipes = [];
let layers = [];
let player1Name = "";
let player2Name = "";
let selectedColorP1 = "#ffd700";
let selectedColorP2 = "#a29bfe";
let maxScoreInMatch = 0;

const ui = {
    mainMenu: document.getElementById('main-menu'),
    gameOver: document.getElementById('game-over'),
    howTo: document.getElementById('how-to-play'),
    hud: document.getElementById('hud'),
    countdown: document.getElementById('countdown-overlay'),
    score1: document.getElementById('score-p1'),
    score2: document.getElementById('score-p2'),
    diffBadge: document.getElementById('difficulty-badge'),
    rankList: document.getElementById('ranking-list'),
    btnP1: document.getElementById('set-key-p1'),
    btnP2: document.getElementById('set-key-p2')
};

const sounds = {
    jump: document.getElementById('snd-jump'),
    point: document.getElementById('snd-point'),
    hit: document.getElementById('snd-hit'),
    music: document.getElementById('snd-music')
};

/**
 * Lógica de Carregar/Salvar Controles
 */
function loadControls() {
    const saved = localStorage.getItem('flappyRio_controls');
    if (saved) {
        userControls = JSON.parse(saved);
        ui.btnP1.innerText = userControls.p1.label;
        ui.btnP2.innerText = userControls.p2.label;
    }
}

function saveControls() {
    localStorage.setItem('flappyRio_controls', JSON.stringify(userControls));
}

/**
 * Sistema de Escuta de Teclas para Configuração
 */
let waitingForKey = null; // 'p1' ou 'p2'

function setupKeyConfig() {
    ui.btnP1.onclick = () => {
        waitingForKey = 'p1';
        ui.btnP1.innerText = '...';
        ui.btnP1.classList.add('waiting');
    };
    ui.btnP2.onclick = () => {
        waitingForKey = 'p2';
        ui.btnP2.innerText = '...';
        ui.btnP2.classList.add('waiting');
    };

    window.addEventListener('keydown', (e) => {
        if (waitingForKey) {
            e.preventDefault();
            const label = e.key === ' ' ? 'Espaço' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
            userControls[waitingForKey] = { key: e.code, label: label };
            
            const btn = waitingForKey === 'p1' ? ui.btnP1 : ui.btnP2;
            btn.innerText = label;
            btn.classList.remove('waiting');
            
            saveControls();
            waitingForKey = null;
        } else if (currentState === STATES.PLAYING) {
            // Lógica normal de pulo
            birds.forEach(b => {
                if (e.code === b.controls) b.jump();
            });
        }
    });
}

/**
 * Classes e Lógica do Jogo (Mantidos e Ajustados)
 */

function drawBirdSprite(ctx, x, y, color, angle, flapFrame, isDead) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.shadowBlur = 15;
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 3;
    ctx.stroke();
    const wingY = Math.sin(flapFrame * 0.4) * 5;
    ctx.fillStyle = isDead ? "#555" : "#fff";
    ctx.beginPath();
    ctx.ellipse(-12, wingY, 14, 8, -Math.PI/6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(12, -7, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(16, -7, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f39c12";
    ctx.beginPath();
    ctx.moveTo(20, 4);
    ctx.lineTo(34, 0);
    ctx.lineTo(20, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

class Bird {
    constructor(x, y, color, controls, id) {
        this.id = id;
        this.x = x;
        this.y = y;
        this.radius = 16;
        this.velocity = 0;
        this.color = color;
        this.controls = controls; // Agora recebe o e.code dinâmico
        this.isDead = false;
        this.score = 0;
        this.angle = 0;
        this.flapFrame = 0;
    }
    draw() { drawBirdSprite(ctx, this.x, this.y, this.color, this.angle, this.flapFrame, this.isDead); }
    update() {
        if (currentState === STATES.PLAYING || (this.isDead && this.y < canvas.height)) {
            this.velocity += currentPhysics.GRAVITY;
            this.y += this.velocity;
            if (!this.isDead) {
                this.flapFrame++;
                this.angle = this.velocity < 0 ? -0.3 : Math.min(Math.PI/2, this.angle + 0.05);
                if (this.y + this.radius >= canvas.height || this.y - this.radius <= 0) this.die();
            } else { this.angle = Math.PI/2; }
        }
    }
    jump() {
        if (!this.isDead && currentState === STATES.PLAYING) {
            this.velocity = currentPhysics.JUMP;
            sounds.jump.currentTime = 0;
            sounds.jump.play().catch(() => {});
        }
    }
    die() {
        if (!this.isDead) {
            this.isDead = true;
            sounds.hit.play().catch(() => {});
            checkGameOver();
            canvas.style.animation = "shake 0.3s";
            setTimeout(() => canvas.style.animation = "", 300);
        }
    }
}

class UrbanLayer {
    constructor(color, speedFactor, height, type, density) {
        this.color = color;
        this.speedFactor = speedFactor;
        this.height = height;
        this.type = type;
        this.elements = [];
        this.init(density);
    }
    init(density) {
        const spacing = canvas.width / density;
        for (let i = 0; i <= density + 1; i++) {
            this.elements.push({
                x: i * spacing,
                w: spacing * (0.8 + Math.random() * 0.5),
                h: this.height + (Math.random() - 0.5) * (this.height * 0.6),
                colorVariation: Math.random() * 20
            });
        }
    }
    draw() {
        this.elements.forEach(el => {
            ctx.fillStyle = this.color;
            if (this.type === 'mountain') {
                ctx.beginPath(); ctx.moveTo(el.x, canvas.height);
                ctx.quadraticCurveTo(el.x + el.w/2, canvas.height - el.h * 1.5, el.x + el.w, canvas.height);
                ctx.fill();
            } else if (this.type === 'building') {
                ctx.fillRect(el.x, canvas.height - el.h, el.w, el.h);
                ctx.fillStyle = "rgba(255, 255, 100, 0.2)";
                for(let j=0; j<3; j++) ctx.fillRect(el.x + 10, canvas.height - el.h + 20 + (j*30), 8, 8);
            } else if (this.type === 'favela') {
                ctx.fillStyle = `hsl(${20 + el.colorVariation}, 70%, 50%)`;
                ctx.fillRect(el.x, canvas.height - el.h, el.w, el.h);
                ctx.strokeRect(el.x, canvas.height - el.h, el.w, el.h);
            }
        });
    }
    update() {
        if (currentState !== STATES.GAMEOVER) {
            const speed = currentPhysics.PIPE_SPEED * this.speedFactor;
            this.elements.forEach(el => {
                el.x -= speed;
                if (el.x + el.w < 0) el.x = canvas.width;
            });
        }
    }
}

class Pipe {
    constructor() {
        this.width = 90;
        this.x = canvas.width;
        this.gap = currentPhysics.GAP;
        this.topHeight = Math.random() * (canvas.height - this.gap - 180) + 90;
        this.passed = false;
        this.grad = ctx.createLinearGradient(0, 0, 90, 0);
        this.grad.addColorStop(0, '#555'); this.grad.addColorStop(0.5, '#999'); this.grad.addColorStop(1, '#555');
    }
    draw() {
        ctx.fillStyle = this.grad; ctx.strokeStyle = "#222"; ctx.lineWidth = 5;
        ctx.fillRect(this.x, -20, this.width, this.topHeight + 20);
        ctx.strokeRect(this.x, -20, this.width, this.topHeight + 20);
        ctx.fillRect(this.x - 5, this.topHeight - 30, this.width + 10, 30);
        ctx.strokeRect(this.x - 5, this.topHeight - 30, this.width + 10, 30);
        const bottomY = this.topHeight + this.gap;
        ctx.fillRect(this.x, bottomY, this.width, canvas.height - bottomY + 20);
        ctx.strokeRect(this.x, bottomY, this.width, canvas.height - bottomY + 20);
        ctx.fillRect(this.x - 5, bottomY, this.width + 10, 30);
        ctx.strokeRect(this.x - 5, bottomY, this.width + 10, 30);
    }
    update() {
        this.x -= currentPhysics.PIPE_SPEED;
        birds.forEach(bird => {
            if (!bird.isDead) {
                if (bird.x + bird.radius > this.x && bird.x - bird.radius < this.x + this.width) {
                    if (bird.y - bird.radius < this.topHeight || bird.y + bird.radius > this.topHeight + this.gap) bird.die();
                }
                if (!this.passed && bird.x > this.x + this.width) {
                    this.passed = true;
                    birds.forEach(b => { if(!b.isDead) b.score++; });
                    maxScoreInMatch = Math.max(...birds.map(b => b.score));
                    updateHUD();
                    updateDifficulty();
                    sounds.point.play().catch(() => {});
                }
            }
        });
    }
}

function updateDifficulty() {
    const level = Math.floor(maxScoreInMatch / 10) + 1;
    currentPhysics.PIPE_SPEED = Math.min(6.5, BASE_PHYSICS.PIPE_SPEED + (level - 1) * 0.4);
    currentPhysics.GAP = Math.max(150, BASE_PHYSICS.GAP - (level - 1) * 5);
    currentPhysics.SPAWN_INTERVAL = Math.max(50, BASE_PHYSICS.SPAWN_INTERVAL - (level - 1) * 5);
    ui.diffBadge.innerText = level >= 5 ? "LENDA" : level >= 3 ? "ELITE" : level >= 2 ? "PRO" : "INICIANTE";
}

function initScenario() {
    layers = [
        new UrbanLayer('rgba(106, 17, 203, 0.1)', 0.1, 180, 'mountain', 5),
        new UrbanLayer('rgba(37, 117, 252, 0.2)', 0.3, 250, 'building', 6),
        new UrbanLayer('rgba(255, 157, 0, 0.3)', 0.5, 120, 'favela', 12)
    ];
}

function startCountdown() {
    currentState = STATES.COUNTDOWN;
    ui.countdown.classList.remove('hidden');
    let count = 3;
    const update = () => {
        ui.countdown.innerText = count > 0 ? count : "VAI!";
        ui.countdown.classList.remove('count-animate');
        void ui.countdown.offsetWidth;
        ui.countdown.classList.add('count-animate');
        if (count < 0) { ui.countdown.classList.add('hidden'); currentState = STATES.PLAYING; return; }
        count--; setTimeout(update, 1000);
    };
    update();
}

function loop() {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#0f0c29'); grad.addColorStop(1, '#24243e');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, canvas.width, canvas.height);
    layers.forEach(l => { l.update(); l.draw(); });
    if (currentState === STATES.PLAYING) {
        if (frames % currentPhysics.SPAWN_INTERVAL === 0) pipes.push(new Pipe());
        for (let i = pipes.length - 1; i >= 0; i--) {
            pipes[i].update(); pipes[i].draw();
            if (pipes[i].x < -100) pipes.splice(i, 1);
        }
        frames++;
    }
    birds.forEach(b => { b.update(); b.draw(); });
    requestAnimationFrame(loop);
}

function startGame(multi) {
    isMultiplayer = multi;
    player1Name = document.getElementById('player-name').value || "P1";
    player2Name = document.getElementById('player2-name').value || "P2";
    currentPhysics = { ...BASE_PHYSICS };
    maxScoreInMatch = 0;
    
    // Inicia pássaros com controles customizados
    birds = [new Bird(100, canvas.height/2, selectedColorP1, userControls.p1.key, 1)];
    if (multi) {
        birds.push(new Bird(100, canvas.height/2 + 60, selectedColorP2, userControls.p2.key, 2));
        ui.score2.classList.remove('hidden');
    } else { ui.score2.classList.add('hidden'); }

    pipes = []; frames = 0;
    ui.mainMenu.classList.add('hidden');
    ui.gameOver.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    updateHUD(); updateDifficulty();
    sounds.music.play().catch(() => {});
    startCountdown();
}

function checkGameOver() {
    if (birds.every(b => b.isDead)) {
        setTimeout(() => {
            currentState = STATES.GAMEOVER;
            saveScore();
            ui.gameOver.classList.remove('hidden');
            document.getElementById('final-score').innerText = isMultiplayer 
                ? `${player1Name}: ${birds[0].score} | ${player2Name}: ${birds[1].score}`
                : `Score: ${birds[0].score}`;
        }, 600);
    }
}

function updateHUD() {
    ui.score1.innerText = birds[0] ? birds[0].score : 0;
    if (isMultiplayer && birds[1]) ui.score2.innerText = birds[1].score;
}

function saveScore() {
    const key = isMultiplayer ? 'rio_duos' : 'rio_solo';
    let rank = JSON.parse(localStorage.getItem(key)) || [];
    rank.push({
        name: isMultiplayer ? `${player1Name} & ${player2Name}` : player1Name,
        score: isMultiplayer ? (birds[0].score + birds[1].score) : birds[0].score
    });
    rank.sort((a,b) => b.score - a.score);
    localStorage.setItem(key, JSON.stringify(rank.slice(0, 5)));
}

/**
 * Eventos de UI
 */
document.getElementById('btn-how-to').onclick = () => {
    ui.mainMenu.classList.add('hidden');
    ui.howTo.classList.remove('hidden');
    document.getElementById('config-p2-area').style.display = 'block'; 
};

document.getElementById('btn-back-from-how').onclick = () => {
    ui.howTo.classList.add('hidden');
    ui.mainMenu.classList.remove('hidden');
    waitingForKey = null; // Cancela espera se houver
};

function setupSelectors() {
    ['p1', 'p2'].forEach(p => {
        document.querySelectorAll(`#opts-${p} .bird-opt`).forEach(opt => {
            const color = opt.dataset.color;
            const pCtx = opt.querySelector('canvas').getContext('2d');
            const animatePreview = () => {
                pCtx.clearRect(0,0,40,40);
                drawBirdSprite(pCtx, 20, 20, color, -0.1, Date.now()/100, false);
                requestAnimationFrame(animatePreview);
            };
            animatePreview();
            opt.onclick = () => {
                document.querySelectorAll(`#opts-${p} .bird-opt`).forEach(o => o.classList.remove('selected'));
                opt.classList.add('selected');
                if (p === 'p1') selectedColorP1 = color; else selectedColorP2 = color;
            };
        });
    });
}

document.getElementById('btn-single').onclick = () => {
    document.getElementById('player2-name').style.display = 'none';
    document.getElementById('box-p2').style.display = 'none';
    startGame(false);
};

document.getElementById('btn-multi').onclick = () => {
    const p2Input = document.getElementById('player2-name');
    if (p2Input.style.display === 'none') {
        p2Input.style.display = 'block';
        document.getElementById('box-p2').style.display = 'block';
    } else { startGame(true); }
};

document.getElementById('btn-ranking').onclick = () => {
    ui.mainMenu.classList.add('hidden');
    document.getElementById('ranking-screen').classList.remove('hidden');
    const data = JSON.parse(localStorage.getItem('rio_solo')) || [];
    ui.rankList.innerHTML = data.map((i, idx) => `<div style="display:flex; justify-content:space-between; padding:10px;"><span>#${idx+1} ${i.name}</span><b>${i.score}</b></div>`).join('');
};

document.getElementById('btn-back-menu').onclick = () => {
    document.getElementById('ranking-screen').classList.add('hidden');
    ui.mainMenu.classList.remove('hidden');
};

document.getElementById('btn-restart').onclick = () => startGame(isMultiplayer);
document.getElementById('btn-menu-exit').onclick = () => {
    ui.gameOver.classList.add('hidden'); ui.hud.classList.add('hidden');
    ui.mainMenu.classList.remove('hidden'); currentState = STATES.MENU;
};

// Start
loadControls();
setupKeyConfig();
initScenario();
setupSelectors();
loop();
