const titlePools = {
  general: [
    'COASTAL SHIPPER', 'MIDNIGHT MAKER', 'SIGNAL FINDER', 'RAPID PROTOTYPER',
    'LAUNCH CAPTAIN', 'ZERO-TO-ONE OPERATOR', 'STACK SURFER', 'RELENTLESS BUILDER',
  ],
  ai: [
    'MODEL WRANGLER', 'PROMPT CARTOGRAPHER', 'LATENT SPACE PILOT', 'AGENT ORCHESTRATOR',
    'TOKEN TAMER', 'INFERENCE NAVIGATOR', 'NEURAL SHIPPER', 'CONTEXT ENGINEER',
  ],
  web3: [
    'PROTOCOL SURFER', 'CONSENSUS NAVIGATOR', 'SMART CONTRACT SMITH', 'BLOCK EXPLORER',
    'ONCHAIN OPERATOR', 'GAS OPTIMIZER', 'WALLET WIZARD', 'ZK VOYAGER',
  ],
  frontend: [
    'PIXEL PILOT', 'INTERFACE ALCHEMIST', 'MOTION CARTOGRAPHER', 'CSS NAVIGATOR',
    'COMPONENT SMITH', 'CREATIVE CODER', 'BROWSER WHISPERER', 'DESIGN SYSTEM KEEPER',
  ],
  backend: [
    'SYSTEMS SMITH', 'API ARCHITECT', 'CACHE LIFEGUARD', 'QUEUE TAMER',
    'DATABASE DIVER', 'LATENCY HUNTER', 'RUNTIME RANGER', 'DISTRIBUTED OPERATOR',
  ],
  product: [
    'PRODUCT SHIPPER', 'PROBLEM CARTOGRAPHER', 'IDEA HUNTER', 'USER SIGNAL SCOUT',
    'EXPERIMENT CAPTAIN', 'ROADMAP RANGER', 'FEEDBACK OPERATOR', 'LAUNCH STRATEGIST',
  ],
  infra: [
    'CLOUD WRANGLER', 'DEPLOYMENT PILOT', 'UPTIME KEEPER', 'PIPELINE SMITH',
    'CONTAINER CAPTAIN', 'OBSERVABILITY SCOUT', 'RELEASE OPERATOR', 'INFRA NAVIGATOR',
  ],
  mobile: [
    'POCKET-SIZED SHIPPER', 'NATIVE NAVIGATOR', 'GESTURE SMITH', 'APP STORE PILOT',
    'MOBILE SYSTEMS MAKER', 'CROSS-PLATFORM CAPTAIN', 'OFFLINE-FIRST OPERATOR', 'DEVICE WHISPERER',
  ],
}

type Pool = keyof typeof titlePools

export function hashText(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return Math.abs(hash >>> 0)
}

function inferPool(seed: string): Pool {
  const value = seed.toLowerCase()
  if (/\b(ai|ml|llm|model|prompt|agent|rag|data science|neural)\b/.test(value)) return 'ai'
  if (/\b(web3|blockchain|smart contract|solidity|crypto|onchain|zk)\b/.test(value)) return 'web3'
  if (/\b(frontend|front-end|react|css|ui|creative|design)\b/.test(value)) return 'frontend'
  if (/\b(backend|back-end|system|api|database|server|rust|golang|node)\b/.test(value)) return 'backend'
  if (/\b(product|founder|growth|research|ux)\b/.test(value)) return 'product'
  if (/\b(devops|infra|cloud|kubernetes|docker|sre|platform)\b/.test(value)) return 'infra'
  if (/\b(mobile|android|ios|flutter|react native)\b/.test(value)) return 'mobile'
  return 'general'
}

export function generateTitle(seed: string, offset = 0) {
  const pool = titlePools[inferPool(seed)]
  const hash = hashText(`${seed}:${offset}`)
  return pool[hash % pool.length]
}

export function generateSerial(team: string) {
  const hash = hashText(`${team}:hhgoa:2026`).toString(36).toUpperCase().slice(0, 5).padEnd(5, 'X')
  return `HHG26-${hash}`
}
