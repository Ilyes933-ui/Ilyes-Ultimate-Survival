import { world, system, ItemStack, EquipmentSlot } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const CONFIG = {
  treeFelling: true,
  veinMining: true,
  autoNightVision: true,
  maxTreeBlocks: 64,
  maxOreBlocks: 32,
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

function statusLabel(enabled) {
  const lang = CONFIG.language === "ar" ? "ar" : "en";
  return enabled ? TEXT[lang].enabled : TEXT[lang].disabled;
}

function openSettings(player) {
  const ar = CONFIG.language === "ar";
  const labels = ar
    ? ["إعدادات Ilyes Ultimate Survival", "قطع الأشجار", "تعدين الخامات المتصلة", "الرؤية الليلية التلقائية", "تغيير اللغة", "إغلاق"]
    : ["Ilyes Ultimate Survival Settings", "Tree Felling", "Vein Mining", "Automatic Night Vision", "Change Language", "Close"];
  const form = new ActionFormData()
    .title(labels[0])
    .body(ar ? "اختر إعداداً باستخدام أزرار يد التحكم." : "Choose a setting using your controller.")
    .button(`${labels[1]}: ${statusLabel(CONFIG.treeFelling)}`)
    .button(`${labels[2]}: ${statusLabel(CONFIG.veinMining)}`)
    .button(`${labels[3]}: ${statusLabel(CONFIG.autoNightVision)}`)
    .button(labels[4])
    .button(labels[5]);

  form.show(player).then((response) => {
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) CONFIG.treeFelling = !CONFIG.treeFelling;
    if (response.selection === 1) CONFIG.veinMining = !CONFIG.veinMining;
    if (response.selection === 2) CONFIG.autoNightVision = !CONFIG.autoNightVision;
    if (response.selection === 3) CONFIG.language = CONFIG.language === "ar" ? "en" : "ar";
    if (response.selection <= 3) system.run(() => openSettings(player));
  }).catch((error) => console.warn(`[IUS] Settings form error: ${error}`));
}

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
  // The original block has already been broken when this after-event fires.
  // Start from its six neighbors rather than requiring the original block to still exist.
  const queue = [];
  const visited = new Set([key(start)]);
  const directions = [];
  const isTreeBlock = LOG_SUFFIXES.some((suffix) => typeId.endsWith(suffix));
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const distance = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
        if (distance === 0) continue;
        if (isTreeBlock || distance === 1) directions.push([dx, dy, dz]);
      }
    }
  }

  for (const [dx, dy, dz] of directions) {
    const next = { x: start.x + dx, y: start.y + dy, z: start.z + dz };
    visited.add(key(next));
    if (sameBlock(dimension, next, typeId)) queue.push(next);
  }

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
  const oreMode = CONFIG.veinMining && Object.prototype.hasOwnProperty.call(ORE_DROPS, brokenType) && isPickaxe(tool.typeId);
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
    openSettings(event.sender);
  });
});

system.runInterval(() => {
  if (!CONFIG.autoNightVision) return;

  for (const player of world.getAllPlayers()) {
    try {
      const lightLevel = player.dimension.getLightLevel(player.location);
      if (lightLevel <= 7) {
        // Refresh briefly while dark; when it becomes bright, the effect expires naturally.
        // This avoids deleting a longer night-vision effect supplied by another source.
        player.addEffect("night_vision", 45, {
          amplifier: 0,
          showParticles: false
        });
      }
    } catch {
      // Player may be changing dimensions or standing in an unloaded area.
    }
  }
}, 20);

console.warn("[IUS] Ilyes Ultimate Survival script loaded.");
