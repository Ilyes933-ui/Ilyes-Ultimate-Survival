import { world, system, ItemStack, EquipmentSlot } from "@minecraft/server";

const CONFIG = {
  treeFelling: true,
  veinMining: true,
  autoNightVision: true,
  maxTreeBlocks: 64,
  maxOreBlocks: 32,
  darknessNightStart: 13000,
  darknessNightEnd: 23000,
  language: "en"
};

const LOG_SUFFIXES = ["_log", "_wood", "_stem", "_hyphae"];
const ORE_DROPS = {
  "minecraft:coal_ore": "minecraft:coal",
  "minecraft:deepslate_coal_ore": "minecraft:coal",
  "minecraft:iron_ore": "minecraft:raw_iron",
  "minecraft:deepslate_iron_ore": "minecraft:raw_iron",
  "minecraft:copper_ore": "minecraft:raw_copper",
  "minecraft:deepslate_copper_ore": "minecraft:raw_copper",
  "minecraft:gold_ore": "minecraft:raw_gold",
  "minecraft:deepslate_gold_ore": "minecraft:raw_gold",
  "minecraft:nether_gold_ore": "minecraft:gold_nugget",
  "minecraft:redstone_ore": "minecraft:redstone",
  "minecraft:deepslate_redstone_ore": "minecraft:redstone",
  "minecraft:lapis_ore": "minecraft:lapis_lazuli",
  "minecraft:deepslate_lapis_ore": "minecraft:lapis_lazuli",
  "minecraft:diamond_ore": "minecraft:diamond",
  "minecraft:deepslate_diamond_ore": "minecraft:diamond",
  "minecraft:emerald_ore": "minecraft:emerald",
  "minecraft:deepslate_emerald_ore": "minecraft:emerald",
  "minecraft:nether_quartz_ore": "minecraft:quartz",
  "minecraft:ancient_debris": "minecraft:ancient_debris"
};

const TEXT = {
  en: {
    help: "IUS settings: tree, ore, nightvision, language",
    enabled: "Enabled",
    disabled: "Disabled",
    status: "Ilyes Ultimate Survival is running."
  },
  ar: {
    help: "إعدادات IUS: شجرة، خامات، رؤية ليلية، لغة",
    enabled: "مفعّل",
    disabled: "متوقف",
    status: "إضافة Ilyes Ultimate Survival تعمل."
  }
};

function msg(player, key) {
  const lang = CONFIG.language === "ar" ? "ar" : "en";
  player.sendMessage(TEXT[lang][key] ?? key);
}

function isLog(typeId) {
  return LOG_SUFFIXES.some((suffix) => typeId.endsWith(suffix)) &&
    !typeId.includes("stripped_");
}

function isAxe(typeId) {
  return typeId.includes("_axe");
}

function isPickaxe(typeId) {
  return typeId.includes("_pickaxe");
}

function getMainhand(player) {
  try {
    const equippable = player.getComponent("minecraft:equippable");
    return equippable?.getEquipment(EquipmentSlot.Mainhand);
  } catch {
    return undefined;
  }
}

function damageHeldTool(player, amount) {
  try {
    const equippable = player.getComponent("minecraft:equippable");
    const tool = equippable?.getEquipment(EquipmentSlot.Mainhand);
    if (!tool) return false;

    const durability = tool.getComponent("minecraft:durability");
    if (!durability) return false;

    durability.damage = Math.min(durability.maxDurability, durability.damage + amount);
    if (durability.damage >= durability.maxDurability) {
      equippable.setEquipment(EquipmentSlot.Mainhand, undefined);
    } else {
      equippable.setEquipment(EquipmentSlot.Mainhand, tool);
    }
    return true;
  } catch {
    return false;
  }
}

function sameBlock(dimension, location, expectedType) {
  try {
    return dimension.getBlock(location)?.typeId === expectedType;
  } catch {
    return false;
  }
}

function connectedBlocks(dimension, start, typeId, limit) {
  const found = [];
  const queue = [{ x: start.x, y: start.y, z: start.z }];
  const visited = new Set([key(start)]);
  const directions = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0],
    [0, -1, 0], [0, 0, 1], [0, 0, -1]
  ];

  while (queue.length && found.length < limit) {
    const current = queue.shift();
    if (!sameBlock(dimension, current, typeId)) continue;
    found.push(current);

    for (const [dx, dy, dz] of directions) {
      const next = { x: current.x + dx, y: current.y + dy, z: current.z + dz };
      const id = key(next);
      if (visited.has(id)) continue;
      visited.add(id);
      if (sameBlock(dimension, next, typeId)) queue.push(next);
    }
  }
  return found;
}

function key(p) {
  return `${p.x},${p.y},${p.z}`;
}

function dropBlock(dimension, typeId, location) {
  try {
    const dropId = ORE_DROPS[typeId] ?? typeId;
    dimension.spawnItem(new ItemStack(dropId, 1), {
      x: location.x + 0.5,
      y: location.y + 0.5,
      z: location.z + 0.5
    });
    return true;
  } catch {
    return false;
  }
}

function processConnectedBreak(event) {
  const player = event.player;
  const brokenType = event.brokenBlockPermutation.type.id;
  const tool = getMainhand(player);
  if (!tool) return;

  const treeMode = CONFIG.treeFelling && isLog(brokenType) && isAxe(tool.typeId);
  const oreMode = CONFIG.veinMining && Object.hasOwn(ORE_DROPS, brokenType) && isPickaxe(tool.typeId);
  if (!treeMode && !oreMode) return;

  const cap = treeMode ? CONFIG.maxTreeBlocks : CONFIG.maxOreBlocks;
  const blocks = connectedBlocks(event.dimension, event.block.location, brokenType, cap + 1);
  const extras = blocks.filter((p) => key(p) !== key(event.block.location)).slice(0, cap);

  let removed = 0;
  for (const location of extras) {
    if (!damageHeldTool(player, 1)) break;
    try {
      const block = event.dimension.getBlock(location);
      if (!block || block.typeId !== brokenType) continue;
      block.setType("minecraft:air");
      if (dropBlock(event.dimension, brokenType, location)) removed++;
    } catch {
      // Ignore unloaded or protected blocks and continue safely.
    }
  }

  if (removed > 0) {
    player.sendMessage(`§aIUS: ${removed} ${treeMode ? "extra log(s)" : "extra ore block(s)"} collected.`);
  }
}

world.afterEvents.playerBreakBlock.subscribe((event) => {
  try {
    processConnectedBreak(event);
  } catch (error) {
    console.warn(`[IUS] Break handler error: ${error}`);
  }
});

// A lightweight controller-friendly chat command: type !ius in Minecraft chat.
world.beforeEvents.chatSend.subscribe((event) => {
  const command = event.message.trim().toLowerCase();
  if (command !== "!ius") return;
  event.cancel = true;
  system.run(() => {
    msg(event.sender, "status");
    msg(event.sender, "help");
  });
});

function isNight(time) {
  return time >= CONFIG.darknessNightStart || time <= CONFIG.darknessNightEnd - 24000;
}

system.runInterval(() => {
  if (!CONFIG.autoNightVision) return;
  const time = world.getTimeOfDay();
  const night = time >= CONFIG.darknessNightStart && time <= CONFIG.darknessNightEnd;

  for (const player of world.getAllPlayers()) {
    try {
      if (night) {
        player.addEffect("night_vision", 260, {
          amplifier: 0,
          showParticles: false
        });
      } else {
        // The short refresh window expires naturally during daytime.
        // We deliberately do not remove effects that may come from other sources.
      }
    } catch {
      // Player may be changing dimensions or not fully initialized.
    }
  }
}, 200);

console.warn("[IUS] Ilyes Ultimate Survival script loaded.");
