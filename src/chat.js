import {selectRealm} from "./realms.js";
import {cheatsEnabled} from "./world-rules.js";
import {extraOwnerCommand,EXTRA_COMMAND_HELP} from "./owner-commands.js";
import { palmDev, ensurePalm } from "./devils-palm.js";
import { ITEMS, MIN_Y, MAX_Y, makeStack } from "./data.js";
import { collides } from "./physics.js";
import { setWeather } from "./weather.js";

export const COMMAND_HELP =
  "/palmprotect <4–128> · /help · /list · /seed · /time set day|night|0–23999 · /weather clear|rain|thunder|hail|tornado · /difficulty peaceful|easy|normal|hard · /give <player|@s> <item_id> [1–64] · /tp <player|@s> <x> <y> <z> · /tp <player> <player> · /heal [player] · /spawn [player] · /kick <player> · /save";
export function tokenizeCommand(line) {
  if (typeof line !== "string" || line.length > 256)
    throw Error("Commands must be 256 characters or fewer.");
  const tokens = line.trim().match(/"[^"\r\n]*"|[^\s"]+/g) || [];
  return tokens.map((t) => (t.startsWith('"') ? t.slice(1, -1) : t));
}
export function participants(g) {
  const m = g.multiplayer;
  return [
    {
      id: m?.id || "self",
      name: m?.players.find((p) => p.id === m.id)?.name || "Host",
      player: g.player,
      inventory: g.inventory,
      spawn: g.spawn,
    },
    ...[...(m?.peers.values() || [])].map((peer) => ({ ...peer, peer })),
  ];
}
export function findParticipant(g, name = "@s") {
  const people = participants(g);
  if (name === "@s" || name === "self") return people[0];
  const found = people.filter(
    (p) => p.id === name || p.name.toLowerCase() === name.toLowerCase(),
  );
  if (found.length !== 1)
    throw Error(
      found.length
        ? "That name is ambiguous; use the player ID from /list."
        : "Player not found. Quote names containing spaces.",
    );
  return found[0];
}
function teleport(g, target, point, dimension=target.peer?.dimension||g.dimension) {
  if (
    ![point.x, point.y, point.z].every(Number.isFinite) ||
    Math.abs(point.x) > 100000 ||
    Math.abs(point.z) > 100000 ||
    point.y < MIN_Y ||
    point.y > MAX_Y + 64
  )
    throw Error("Coordinates are outside the supported world.");
  const world=g.multiplayer?.connected?g.multiplayer.sharedRealm.contextFor(dimension).world:g.world;
  if (collides(world, { ...target.player, ...point }, 1.8, 0.6))
    throw Error("Destination is inside a solid block.");
  const changed=dimension!==(target.peer?.dimension||g.dimension);
  if(changed){if(target.peer)g.multiplayer.sharedRealm.switchPeer(target.peer,dimension);else selectRealm(g,dimension);}
  Object.assign(target.player, {
    x: point.x,
    y: point.y,
    z: point.z,
    vx: 0,
    vy: 0,
    vz: 0,
    fallStart: point.y,
  });
  if (target.peer) {
    target.peer.teleport = true;
    target.peer.keys = new Set();
    if(changed)g.multiplayer.sendWelcome(target.peer);
  }else if(changed)g.renderer.loadAround(point.x,point.z,2,5);
}
export async function runOwnerCommand(g, line) {
  if (!g.active) throw Error("Open a world first.");
  if (g.multiplayer?.isGuest)
    throw Error("Only the person hosting this world can use commands.");
  const [raw, ...args] = tokenizeCommand(line),
    cmd = raw?.toLowerCase();
  if(!["/help","/list","/seed","/save","/kick"].includes(cmd)&&!cheatsEnabled(g))throw Error("Cheats are disabled for this world.");
  const extra=extraOwnerCommand(g,cmd,args,{participants,findParticipant});
  if(extra!==null)return extra;
  if (cmd === "/palmdev") {
    const result = palmDev(g, args);
    await g.save();
    return result?.x !== undefined
      ? `Development Palm: X ${result.x}, Y ${result.y}, Z ${result.z}.`
      : "Development Palm action applied.";
  }
  if (cmd === "/palmprotect") {
    const radius = Number(args[0]);
    if (!Number.isFinite(radius) || radius < 4 || radius > 128)
      throw Error("Use /palmprotect <4–128 block radius>.");
    (g.world.protectedAreas ||= []).push({
      x: g.player.x,
      z: g.player.z,
      radius,
    });
    await g.save();
    return "Protected from Palm generation and Stand travel.";
  }
  if (cmd === "/help") return COMMAND_HELP+" · "+EXTRA_COMMAND_HELP;
  if (cmd === "/list")
    return participants(g)
      .map((p) => `${p.name} (${p.id})`)
      .join(", ");
  if (cmd === "/seed") return `Seed: ${g.world.seed}`;
  if (cmd === "/time") {
    if (args[0] === "set") args.shift();
    const aliases = { day: 1000, noon: 6000, night: 14000, midnight: 18000 },
      value = Object.hasOwn(aliases, args[0])
        ? aliases[args[0]]
        : Number(args[0]);
    if (
      args.length !== 1 ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 23999
    )
      throw Error("Use /time set day|night|noon|midnight|0–23999.");
    g.time = Math.floor(g.time / 24000) * 24000 + value;
    return `World time set to ${value}.`;
  }
  if (cmd === "/weather") {
    if (
      args.length !== 1 ||
      !["clear", "rain", "thunder", "hail", "tornado"].includes(args[0])
    )
      throw Error(
        "Use /weather clear|rain|thunder|hail|tornado. Rain becomes snow in cold biomes.",
      );
    setWeather(g.world, args[0]);
    return `Weather set to ${args[0]}.`;
  }
  if (cmd === "/difficulty") {
    if (
      args.length !== 1 ||
      !["peaceful", "easy", "normal", "hard"].includes(args[0])
    )
      throw Error("Use /difficulty peaceful|easy|normal|hard.");
    g.difficulty = args[0];
    return `Difficulty set to ${args[0]}.`;
  }
  if (cmd === "/give") {
    const [name,id,countText='1']=args,count=Number(countText),targets=name==='@a'?participants(g):[findParticipant(g,name)];
    if(args.length<2||args.length>3||!ITEMS[id]||!Number.isInteger(count)||count<1||count>64)throw Error('Use /give player|@a|@s item [1–64].');
    if(targets.some(t=>t.player.health<=0||t.player.multiplayerAway))throw Error('That player must return to the world first.');
    const backups=targets.map(t=>structuredClone(t.inventory.slots));
    for(const t of targets)if(t.inventory.add(makeStack(id,count))){targets.forEach((target,i)=>target.inventory.slots=backups[i]);throw Error('Not enough inventory space.');}
    g.ui.updateHotbar();return `Gave ${count} ${ITEMS[id].name}${targets.length>1?' to '+targets.length+' players':''}.`;
  }
  if (cmd === "/tp") {
    const target = findParticipant(g, args[0]);
    if (args.length === 2) {
      const destination = findParticipant(g, args[1]);
      teleport(g, target, destination.player,destination.peer?.dimension||g.dimension);
    } else if (args.length === 4)
      teleport(g, target, {
        x: Number(args[1]),
        y: Number(args[2]),
        z: Number(args[3]),
      });
    else
      throw Error("Use /tp <player|@s> <x> <y> <z> or /tp <player> <player>.");
    return `Teleported ${target.name}.`;
  }
  if (cmd === "/spawn") {
    if (args.length > 1) throw Error("Use /spawn [player].");
    const target = findParticipant(g, args[0]);
    teleport(g, target, target.spawn,target.peer?.spawnDimension||g.spawnDimension||'overworld');
    return `Returned ${target.name} to spawn.`;
  }
  if (cmd === "/heal") {
    if (args.length > 1) throw Error("Use /heal [player].");
    const target = findParticipant(g, args[0]);
    if (target.player.health <= 0)
      throw Error("That player must respawn first.");
    Object.assign(target.player, {
      health: 20,
      food: 20,
      saturation: 5,
      oxygen: 300,
      burning: 0,
    });
    return `Restored ${target.name}'s health and hunger.`;
  }
  if (cmd === "/kick") {
    if (args.length !== 1) throw Error("Use /kick <player>.");
    const target = findParticipant(g, args[0]);
    if (!target.peer) throw Error("The owner cannot remove themselves.");
    g.multiplayer.send({ type: "kick", id: target.id });
    return `Removed ${target.name}.`;
  }
  if (cmd === "/save") {
    if (args.length) throw Error("Use /save.");
    await g.save();
    return "World and guest inventories saved on the host device.";
  }
  throw Error("Unknown command. Use /help for the command list.");
}
export class ChatSystem {
  constructor(game) {
    this.game = game;
    this.lines = [];
    this.history = [];
    this.historyIndex = 0;
    this.muted = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem("dcsmcraft-muted-players") || "[]");
      if (Array.isArray(saved)) this.muted = new Set(saved.slice(0, 200));
    } catch {}
  }
  mute(player) {
    const id = player.accountId || player.id;
    if (this.muted.has(id)) this.muted.delete(id);
    else {
      if (this.muted.size >= 200) throw Error("Unmute a player before muting another.");
      this.muted.add(id);
    }
    try {
      localStorage.setItem("dcsmcraft-muted-players", JSON.stringify([...this.muted]));
    } catch {}
    return this.muted.has(id);
  }
  allows(sender) {
    if (!sender) return true;
    if (this.game.friends?.state.preferences?.chat === "hidden") return false;
    const player = this.game.multiplayer.players.find((p) => p.id === sender);
    return !this.muted.has(player?.accountId || sender);
  }
  receive(name, message) {
    this.lines.push({
      name: String(name).slice(0, 20),
      message: String(message).slice(0, 4000),
      at: performance.now(),
    });
    this.lines = this.lines.slice(-80);
    this.render();
  }
  announce(message) {
    const m = this.game.multiplayer;
    if (m.connected && !m.isGuest)
      m.send({ type: "announcement", message: String(message).slice(0, 160) });
    else this.receive("World", message);
  }
  async send(text) {
    const line = String(text).trim();
    if (!line) return;
    this.history.push(line);
    this.history = this.history.slice(-40);
    this.historyIndex = this.history.length;
    if(line.startsWith('/')){
      let tokens;try{tokens=tokenizeCommand(line);}catch(e){this.receive('Command',e.message);return;}
      const [command,...args]=tokens,m=this.game.multiplayer;
      if (command === "/reply" && m.connected) {
        const id = m.replyTo;
        if (!args.length || !m.players.some((p) => p.id === id))
          this.receive("Chat", "No player to reply to. Use /msg player message.");
        else m.send({ type: "private-chat", to: id, message: args.join(" ") });
        return;
      }
      if (command === "/invite") {
        const friends = this.game.friends;
        const player = friends?.state.friends?.find((p) => p.username === args[0]?.toLowerCase());
        if (!player || args.length !== 1) this.receive("Chat", "Use /invite friend_username.");
        else {
          try { await friends.invite(player.id); }
          catch (error) { this.receive("Chat", error.message); }
        }
        return;
      }
      if(['/msg','/tell','/w','/me','/spectate','/list','/help'].includes(command)&&m.connected){
        if(command==='/help'&&m.isGuest){this.receive('Command','/list · /msg player message · /me action · /spectate player|stop');return;}
        if(command==='/list'){this.receive('Players',m.players.map(p=>`${p.name} (${p.id})`).join(', '));return;}
        if(command==='/spectate'){
          if(args.length===1&&args[0]==='stop'){m.watch.request(null);return;}
          const player=m.players.find(p=>p.id===args[0]||p.name.toLowerCase()===args[0]?.toLowerCase());
          if(!player||args.length!==1)this.receive('Command','Use /spectate player|stop.');else m.watch.request(player.id);return;
        }
        if(['/msg','/tell','/w'].includes(command)){
          const player=m.players.find(p=>p.id===args[0]||p.name.toLowerCase()===args[0]?.toLowerCase());
          if(!player||args.length<2)this.receive('Command','Use /msg player message.');else m.send({type:'private-chat',to:player.id,message:args.slice(1).join(' ')});return;
        }
        if(command==='/me'){if(args.length)m.send({type:'emote',message:args.join(' ')});return;}
      }
    }
    if (line.startsWith("/")) {
      try {
        this.receive("Command", await runOwnerCommand(this.game, line));
      } catch (e) {
        this.receive("Command", e.message);
      }
      return;
    }
    if (line.length > 160) {
      this.receive("Chat", "Messages must be 160 characters or fewer.");
      return;
    }
    if (this.game.multiplayer.connected)
      this.game.multiplayer.send({ type: "chat", message: line });
    else this.receive("You", line);
  }
  open(prefix = "") {
    const g = this.game;
    if (!g.active || g.player.health <= 0) return;
    if (g.ui.screen === "inventory") g.closeCraft();
    g.pause();
    g.ui.setScreen(
      "chat",
      '<section class="chat-window" aria-label="World chat"><div id="world-chat-log" role="log" aria-live="polite"></div><form id="world-chat-form"><label for="world-chat-input">Chat · /help for commands</label><div><input id="world-chat-input" maxlength="256" autocomplete="off" placeholder="Message…"><button type="submit">Send</button><button type="button" data-action="resume">Done</button></div></form></section>',
    );
    const input = g.ui.overlay.querySelector("#world-chat-input");
    input.value = prefix;
    g.ui.overlay
      .querySelector("#world-chat-form")
      .addEventListener("submit", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.send(input.value);
        input.value = "";
        input.focus();
      });
    input.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown"].includes(e.code)) {
        e.preventDefault();
        this.historyIndex = Math.max(
          0,
          Math.min(
            this.history.length,
            this.historyIndex + (e.code === "ArrowUp" ? -1 : 1),
          ),
        );
        input.value = this.history[this.historyIndex] || "";
      }
    });
    this.render();
    requestAnimationFrame(() => input.focus());
  }
  render() {
    const root = this.game.ui.root,
      log = root.querySelector("#world-chat-log");
    if (log) {
      log.replaceChildren(...this.lines.map((line) => this.lineElement(line)));
      log.scrollTop = log.scrollHeight;
    }
    this.frame();
  }
  lineElement(line) {
    const p = document.createElement("p"),
      b = document.createElement("b");
    b.textContent = `${line.name}: `;
    p.append(b, document.createTextNode(line.message));
    return p;
  }
  frame() {
    const g = this.game;
    if (!this.hud) {
      this.hud = document.createElement("aside");
      this.hud.id = "world-chat-hud";
      this.hud.setAttribute("aria-label", "Recent chat");
      g.ui.root.append(this.hud);
    }
    this.hud.hidden = !g.active || g.ui.screen !== "play";
    const recent = this.lines
        .filter((l) => performance.now() - l.at < 12000)
        .slice(-5),
      signature = recent.map((l) => l.at + ":" + l.message).join("|");
    if (signature !== this.signature) {
      this.signature = signature;
      this.hud.replaceChildren(...recent.map((l) => this.lineElement(l)));
    }
  }
}
