const { resolve } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders.push(resolve(__dirname, "../common"));
// Expo discovers files starting with .env in dev mode. This file is Make syntax.
config.resolver.blockList.push(/(?:^|[\\/])\.env\.wsl\.local$/);

module.exports = config;
