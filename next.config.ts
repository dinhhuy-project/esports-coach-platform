import type { NextConfig } from "next";

const config: NextConfig = {
  // The repository maintains its own AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
