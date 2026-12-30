# Ilyes Ultimate Survival

A Minecraft Bedrock add-on project targeting console-friendly survival quality-of-life features.

## Included in the first implementation

- Connected-log tree felling, limited to 64 extra blocks per break.
- Connected-ore mining for the listed vanilla ores, limited to 32 extra blocks per break.
- Automatic night vision when local light level is 7 or lower.
- Controller-friendly settings screen opened by typing `!ius` in chat.
- English and Arabic labels in the settings screen.

## Important behavior notes

- Extra blocks consume tool durability.
- Ore drops are currently simplified: Fortune and Silk Touch are not implemented yet, and drop counts may differ from vanilla.
- Tree and ore detection is bounded to avoid excessive world scanning.
- Settings currently reset when the world/script session is restarted.
- The resource pack currently contains localized pack names/descriptions; most functionality is in the behavior pack.

## Target and verification

Target: Minecraft Bedrock 26.13 on PS4. The pack uses stable Script API dependencies intended for the 1.26.10 engine line. The GitHub Actions workflow checks manifest JSON, checks JavaScript syntax, and packages the packs.

A successful CI build does **not** prove runtime compatibility on a real PS4. The add-on still needs to be imported and tested in a separate test world before it should be treated as fully compatible.

## Build downloads

After the workflow succeeds, open the repository's **Actions** tab, select **Build Ilyes Ultimate Survival**, open the latest run, and download the `Ilyes-Ultimate-Survival` artifact. It contains:
- `Ilyes-Ultimate-Survival.mcaddon` (combined add-on)
- `Ilyes-Ultimate-Survival-BP.mcpack` (behavior pack)
- `Ilyes-Ultimate-Survival-RP.mcpack` (resource pack)

## Install

Import the combined `.mcaddon` file, then activate the behavior pack in a test world's Behavior Packs settings. The behavior pack declares its resource-pack dependency so Minecraft can enable the matching resources.

## Current status

Initial implementation committed. In-game testing on Minecraft 26.13 / PS4 has not yet been performed.
