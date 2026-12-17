(() => {
  "use strict";

  const WORLD = Object.freeze({ width: 1000, height: 600 });
  const LEVELS = Object.freeze([
    { name: "The First Crossing", start: { x: 120, y: 460 }, port: { x: 835, y: 150 } },
    { name: "The Sapphire Current", start: { x: 120, y: 130 }, port: { x: 840, y: 465 } },
    { name: "Isles of the Trade Wind", start: { x: 500, y: 520 }, port: { x: 190, y: 115 } },
    { name: "The Emerald Passage", start: { x: 115, y: 310 }, port: { x: 870, y: 300 } },
    { name: "Beyond the Shoals", start: { x: 860, y: 500 }, port: { x: 190, y: 135 } },
    { name: "The Western Reach", start: { x: 130, y: 500 }, port: { x: 800, y: 130 } },
    { name: "A Sea of Stars", start: { x: 500, y: 500 }, port: { x: 500, y: 110 } },
    { name: "The Monsoon Strait", start: { x: 120, y: 155 }, port: { x: 850, y: 450 } },
    { name: "At World's Edge", start: { x: 860, y: 145 }, port: { x: 170, y: 455 } },
    { name: "The Golden Meridian", start: { x: 500, y: 520 }, port: { x: 500, y: 95 } }
  ]);
  const PLAYER_SPEED = 190;
  const PORT_RADIUS = 34;

  class GameState {
    constructor() {
      this.phase = "menu";
      this.levelIndex = 0;
      this.player = { ...LEVELS[0].start };
      this.keys = new Set();
      this.elapsedTime = 0;
    }

    get level() {
      return LEVELS[this.levelIndex];
    }

    start() {
      if (this.phase === "menu" || this.phase === "paused") {
        this.phase = "playing";
      }
    }

    beginLevel(index) {
      if (index < 0 || index >= LEVELS.length) return;
      this.levelIndex = index;
      this.player = { ...this.level.start };
      this.elapsedTime = 0;
      this.keys.clear();
      this.phase = "playing";
    }

    togglePause() {
      if (this.phase === "playing") this.phase = "paused";
      else if (this.phase === "paused") this.phase = "playing";
    }

    reset() {
      this.levelIndex = 0;
      this.player = { ...LEVELS[0].start };
      this.elapsedTime = 0;
      this.phase = "playing";
    }

    advanceLevel() {
      if (this.levelIndex >= LEVELS.length - 1) {
        this.phase = "won";
        return;
      }
      this.levelIndex += 1;
      this.player = { ...this.level.start };
      this.elapsedTime = 0;
    }
  }

  class LevelManager {
    constructor(state) {
      this.state = state;
    }

    update(deltaTime) {
      const { player, level } = this.state;
      const horizontal = Number(this.state.keys.has("ArrowRight") || this.state.keys.has("d")) -
        Number(this.state.keys.has("ArrowLeft") || this.state.keys.has("a"));
      const vertical = Number(this.state.keys.has("ArrowDown") || this.state.keys.has("s")) -
        Number(this.state.keys.has("ArrowUp") || this.state.keys.has("w"));
      const magnitude = Math.hypot(horizontal, vertical) || 1;

      player.x = clamp(player.x + (horizontal / magnitude) * PLAYER_SPEED * deltaTime, 30, WORLD.width - 30);
      player.y = clamp(player.y + (vertical / magnitude) * PLAYER_SPEED * deltaTime, 36, WORLD.height - 36);
      this.state.elapsedTime += deltaTime;

      if (distance(player, level.port) < PORT_RADIUS) {
        this.state.advanceLevel();
      }
    }
  }

  class CanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      if (!this.context) {
        throw new Error("Unable to initialize the game canvas.");
      }
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
      this.resize();
    }

    resize() {
      const bounds = this.canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(bounds.width * pixelRatio);
      this.canvas.height = Math.round(bounds.height * pixelRatio);
      this.context.setTransform(
        this.canvas.width / WORLD.width,
        0,
        0,
        this.canvas.height / WORLD.height,
        0,
        0
      );
    }

    render(state, time) {
      const ctx = this.context;
      if (state.phase === "menu") {
        drawUnderwater(ctx, time);
        drawPirateWreck(ctx, time);
      } else {
        drawOcean(ctx, time);
        drawRoute(ctx, state.player, state.level.port);
        drawPort(ctx, state.level.port, time);
        drawShip(ctx, state.player);
      }
    }
  }

  class SoundManager {
    constructor() {
      this.enabled = true;
      this.context = null;
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) this.play(520, 0.1);
      return this.enabled;
    }

    play(frequency = 440, duration = 0.12) {
      if (!this.enabled) return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      if (!this.context) this.context = new AudioContextClass();
      if (this.context.state === "suspended") this.context.resume();
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const now = this.context.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(this.context.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
    }
  }

  class Game {
    constructor() {
      this.canvas = document.querySelector("#game-canvas");
      this.counter = document.querySelector("#level-counter");
      this.levelName = document.querySelector("#level-name");
      this.message = document.querySelector("#game-message");
      this.messageTitle = document.querySelector("#message-title");
      this.messageCopy = document.querySelector("#message-copy");
      this.startButton = document.querySelector("#start-button");
      this.returnMenuButton = document.querySelector("#return-menu-button");
      this.mainMenu = document.querySelector("#main-menu");
      this.menuHome = document.querySelector("#menu-home");
      this.levelsPanel = document.querySelector("#levels-panel");
      this.instructionsPanel = document.querySelector("#instructions-panel");
      this.levelOptions = document.querySelector("#level-options");
      this.soundButton = document.querySelector("#sound-button");
      this.state = new GameState();
      this.levelManager = new LevelManager(this.state);
      this.renderer = new CanvasRenderer(this.canvas);
      this.sound = new SoundManager();
      this.lastFrameTime = 0;
      this.renderedLevelIndex = this.state.levelIndex;
      this.buildLevelOptions();
      this.bindEvents();
      this.updateInterface();
      requestAnimationFrame((time) => this.frame(time));
    }

    bindEvents() {
      window.addEventListener("keydown", (event) => {
        const key = normalizeKey(event.key);
        if (isMovementKey(key)) {
          event.preventDefault();
          this.state.keys.add(key);
        } else if (key === "Escape" && (this.state.phase === "playing" || this.state.phase === "paused")) {
          this.state.togglePause();
          this.state.keys.clear();
          this.updateInterface();
        } else if (key === "Enter" && this.state.phase !== "playing") {
          this.activate();
        }
      });

      window.addEventListener("keyup", (event) => {
        this.state.keys.delete(normalizeKey(event.key));
      });

      window.addEventListener("blur", () => this.state.keys.clear());
      this.startButton.addEventListener("click", () => this.activate());
      document.querySelector("#play-button").addEventListener("click", () => {
        this.sound.play(520, 0.1);
        this.state.start();
        this.updateInterface();
      });
      document.querySelector("#levels-button").addEventListener("click", () => this.showMenuPanel("levels"));
      document.querySelector("#instructions-button").addEventListener("click", () => this.showMenuPanel("instructions"));
      this.soundButton.addEventListener("click", () => {
        const enabled = this.sound.toggle();
        this.soundButton.textContent = `Sound: ${enabled ? "on" : "off"}`;
        this.soundButton.setAttribute("aria-pressed", String(enabled));
      });
      this.returnMenuButton.addEventListener("click", () => this.returnToMenu());
      document.querySelectorAll("[data-menu-back]").forEach((button) => {
        button.addEventListener("click", () => this.showMenuPanel("home"));
      });
    }

    buildLevelOptions() {
      LEVELS.forEach((level, index) => {
        const button = document.createElement("button");
        button.className = "level-option";
        button.type = "button";
        button.innerHTML = `<span>${String(index + 1).padStart(2, "0")}</span><strong></strong>`;
        button.querySelector("strong").textContent = level.name;
        button.setAttribute("aria-label", `Start level ${index + 1}: ${level.name}`);
        button.addEventListener("click", () => {
          this.state.beginLevel(index);
          this.sound.play(660, 0.16);
          this.updateInterface();
        });
        this.levelOptions.append(button);
      });
    }

    showMenuPanel(panel) {
      this.menuHome.classList.toggle("is-hidden", panel !== "home");
      this.levelsPanel.classList.toggle("is-hidden", panel !== "levels");
      this.instructionsPanel.classList.toggle("is-hidden", panel !== "instructions");
      if (panel === "levels") this.levelsPanel.querySelector("h2").focus();
      else if (panel === "instructions") this.instructionsPanel.querySelector("h2").focus();
      else document.querySelector("#levels-button").focus();
      this.sound.play(390, 0.08);
    }

    returnToMenu() {
      this.state.phase = "menu";
      this.state.keys.clear();
      this.showMenuPanel("home");
      this.updateInterface();
    }

    activate() {
      if (this.state.phase === "won") this.state.reset();
      else this.state.start();
      this.updateInterface();
    }

    updateInterface() {
      this.counter.textContent = `${String(this.state.levelIndex + 1).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")}`;
      this.levelName.textContent = this.state.level.name;

      const messages = {
        paused: ["Voyage paused", "Take a moment to study your chart, then set sail again.", "Resume voyage"],
        won: ["A world charted", "You have crossed all ten seas. The Galleon Planisphere is complete.", "Sail again"],
      };
      const shouldShowMessage = this.state.phase === "paused" || this.state.phase === "won";
      this.mainMenu.classList.toggle("is-hidden", this.state.phase !== "menu");
      this.message.classList.toggle("is-hidden", !shouldShowMessage);
      this.returnMenuButton.classList.toggle("is-hidden", this.state.phase !== "paused" && this.state.phase !== "won");
      if (shouldShowMessage) {
        const [title, copy, button] = messages[this.state.phase];
        this.messageTitle.textContent = title;
        this.messageCopy.textContent = copy;
        this.startButton.textContent = button;
      }
    }

    frame(timestamp) {
      const deltaTime = this.lastFrameTime === 0
        ? 0
        : Math.min((timestamp - this.lastFrameTime) / 1000, 0.05);
      this.lastFrameTime = timestamp;

      if (this.state.phase === "playing") {
        this.levelManager.update(deltaTime);
        if (this.state.levelIndex !== this.renderedLevelIndex || this.state.phase === "won") {
          this.sound.play(this.state.phase === "won" ? 820 : 660, 0.2);
          this.renderedLevelIndex = this.state.levelIndex;
        }
        this.updateInterface();
      }
      this.renderer.render(this.state, timestamp / 1000);
      requestAnimationFrame((time) => this.frame(time));
    }
  }

  function drawUnderwater(ctx, time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    gradient.addColorStop(0, "#0b6670");
    gradient.addColorStop(0.38, "#084756");
    gradient.addColorStop(1, "#031e2d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.save();
    for (let beam = 0; beam < 5; beam += 1) {
      const x = 70 + beam * 210;
      const sway = Math.sin(time * 0.28 + beam) * 35;
      const light = ctx.createLinearGradient(x + sway, 0, x - 115 + sway, WORLD.height * 0.88);
      light.addColorStop(0, "rgba(102, 232, 210, 0.12)");
      light.addColorStop(1, "rgba(102, 232, 210, 0)");
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(x - 15 + sway, 0);
      ctx.lineTo(x + 24 + sway, 0);
      ctx.lineTo(x - 115 + sway, WORLD.height);
      ctx.lineTo(x - 260 + sway, WORLD.height);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(88, 215, 198, 0.09)";
    ctx.lineWidth = 2;
    for (let row = 0; row < 7; row += 1) {
      ctx.beginPath();
      for (let x = 0; x <= WORLD.width; x += 24) {
        const y = 55 + row * 78 + Math.sin(x * 0.009 + time * 0.55 + row) * 7;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (let bubble = 0; bubble < 24; bubble += 1) {
      const x = ((bubble * 137 + Math.sin(time * 0.4 + bubble) * 28) % WORLD.width + WORLD.width) % WORLD.width;
      const y = WORLD.height - ((time * (14 + bubble % 11) + bubble * 83) % (WORLD.height + 30));
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + (bubble % 3), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(172, 245, 225, 0.27)";
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "rgba(2, 20, 27, 0.66)";
    ctx.beginPath();
    ctx.moveTo(0, WORLD.height - 44);
    for (let x = 0; x <= WORLD.width; x += 40) {
      ctx.lineTo(x, WORLD.height - 44 + Math.sin(x * 0.015) * 12);
    }
    ctx.lineTo(WORLD.width, WORLD.height);
    ctx.lineTo(0, WORLD.height);
    ctx.closePath();
    ctx.fill();

    drawSeaweed(ctx, 48, WORLD.height - 46);
    drawSeaweed(ctx, WORLD.width - 92, WORLD.height - 40);
    drawSeaweed(ctx, WORLD.width - 42, WORLD.height - 46);
  }

  function drawSeaweed(ctx, x, baseY) {
    ctx.save();
    ctx.strokeStyle = "rgba(28, 132, 112, 0.65)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (let stem = 0; stem < 3; stem += 1) {
      ctx.beginPath();
      ctx.moveTo(x + stem * 8, baseY);
      ctx.quadraticCurveTo(x + stem * 8 - 13, baseY - 30, x + stem * 8 + Math.sin(stem) * 8, baseY - 58 - stem * 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPirateWreck(ctx, time) {
    ctx.save();
    ctx.translate(698, 342 + Math.sin(time * 0.45) * 4);
    ctx.rotate(-0.035);
    ctx.fillStyle = "rgba(2, 20, 28, 0.76)";
    ctx.strokeStyle = "rgba(95, 188, 171, 0.3)";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(-172, 4);
    ctx.lineTo(165, 4);
    ctx.lineTo(119, 68);
    ctx.quadraticCurveTo(-4, 102, -130, 63);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (const mast of [-72, 0, 72]) {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(mast, 6);
      ctx.lineTo(mast + (mast === 72 ? 7 : -2), -150);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mast - 40, -105);
      ctx.lineTo(mast + 43, -105);
      ctx.stroke();
      ctx.fillStyle = "rgba(7, 37, 45, 0.8)";
      ctx.beginPath();
      ctx.moveTo(mast, -145);
      ctx.lineTo(mast - 44, -108);
      ctx.lineTo(mast + 36, -108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(95, 188, 171, 0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-72, -150);
    ctx.lineTo(0, -185);
    ctx.lineTo(79, -143);
    ctx.stroke();

    ctx.fillStyle = "rgba(3, 25, 34, 0.86)";
    ctx.beginPath();
    ctx.moveTo(3, -184);
    ctx.lineTo(44, -173);
    ctx.lineTo(5, -157);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(95, 188, 171, 0.3)";
    ctx.stroke();
    ctx.restore();
  }

  function drawOcean(ctx, time) {
    const gradient = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
    gradient.addColorStop(0, "#0b6178");
    gradient.addColorStop(0.55, "#0b4d69");
    gradient.addColorStop(1, "#083951");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.save();
    ctx.strokeStyle = "rgba(197, 226, 213, 0.12)";
    ctx.lineWidth = 1;
    for (let row = 0; row < 8; row += 1) {
      ctx.beginPath();
      for (let x = 0; x <= WORLD.width; x += 20) {
        const y = row * 90 + 28 + Math.sin(x * 0.012 + time * 0.8 + row) * 5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    drawCompass(ctx);
  }

  function drawCompass(ctx) {
    ctx.save();
    ctx.translate(WORLD.width - 62, 62);
    ctx.strokeStyle = "rgba(245, 233, 201, 0.55)";
    ctx.fillStyle = "rgba(245, 233, 201, 0.72)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(5, 2);
    ctx.lineTo(0, -2);
    ctx.lineTo(-5, 2);
    ctx.closePath();
    ctx.fill();
    ctx.font = "12px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("N", 0, -32);
    ctx.restore();
  }

  function drawRoute(ctx, player, port) {
    ctx.save();
    ctx.setLineDash([6, 10]);
    ctx.strokeStyle = "rgba(245, 221, 166, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(port.x, port.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawPort(ctx, port, time) {
    const pulse = 2 + Math.sin(time * 3) * 2;
    ctx.save();
    ctx.translate(port.x, port.y);
    ctx.strokeStyle = "rgba(255, 218, 132, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, PORT_RADIUS + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#e7bb67";
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff1bd";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawShip(ctx, player) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = "rgba(2, 20, 32, 0.24)";
    ctx.beginPath();
    ctx.ellipse(4, 15, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5b3421";
    ctx.strokeStyle = "#e8c783";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(15, 15);
    ctx.quadraticCurveTo(0, 23, -15, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f4e4bc";
    ctx.beginPath();
    ctx.moveTo(-2, -17);
    ctx.lineTo(-2, 7);
    ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, -12);
    ctx.lineTo(2, 5);
    ctx.lineTo(10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#c79954";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(0, 15);
    ctx.stroke();
    ctx.restore();
  }

  function normalizeKey(key) {
    return key.length === 1 ? key.toLowerCase() : key;
  }

  function isMovementKey(key) {
    return ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(key);
  }

  function distance(first, second) {
    return Math.hypot(first.x - second.x, first.y - second.y);
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  new Game();
})();
