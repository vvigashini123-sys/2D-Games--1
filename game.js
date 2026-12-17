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
      this.phase = "ready";
      this.levelIndex = 0;
      this.player = { ...LEVELS[0].start };
      this.keys = new Set();
      this.elapsedTime = 0;
    }

    get level() {
      return LEVELS[this.levelIndex];
    }

    start() {
      if (this.phase === "ready" || this.phase === "paused") {
        this.phase = "playing";
      }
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
      drawOcean(ctx, time);
      drawRoute(ctx, state.player, state.level.port);
      drawPort(ctx, state.level.port, time);
      drawShip(ctx, state.player);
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
      this.state = new GameState();
      this.levelManager = new LevelManager(this.state);
      this.renderer = new CanvasRenderer(this.canvas);
      this.lastFrameTime = 0;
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
        ready: ["Ready to sail?", "Reach the golden port to continue your voyage.", "Begin voyage"],
        paused: ["Voyage paused", "Take a moment to study your chart, then set sail again.", "Resume voyage"],
        won: ["A world charted", "You have crossed all ten seas. The Galleon Planisphere is complete.", "Sail again"],
        playing: ["", "", ""]
      };
      const [title, copy, button] = messages[this.state.phase];
      this.messageTitle.textContent = title;
      this.messageCopy.textContent = copy;
      this.startButton.textContent = button;
      this.message.classList.toggle("is-hidden", this.state.phase === "playing");
    }

    frame(timestamp) {
      const deltaTime = this.lastFrameTime === 0
        ? 0
        : Math.min((timestamp - this.lastFrameTime) / 1000, 0.05);
      this.lastFrameTime = timestamp;

      if (this.state.phase === "playing") {
        this.levelManager.update(deltaTime);
        this.updateInterface();
      }
      this.renderer.render(this.state, timestamp / 1000);
      requestAnimationFrame((time) => this.frame(time));
    }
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
