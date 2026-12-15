// ---------------------------------------------------------------------------
// The five worlds of the Curiosity Engine.
//
// Everything in `projects` is PLACEHOLDER copy written to show the layout.
// Replace titles, summaries, stacks and links with your real work.
// ---------------------------------------------------------------------------

export type WorldId = 'engineering' | 'ai' | 'geo' | 'human' | 'next'

/** Selects the surface shader each world is rendered with. */
export type WorldVariant = 'circuit' | 'neural' | 'earth' | 'bands' | 'crystal'

// ---- Project artifacts: 3D objects that float around a focused world --------

export type ImageryMode = 'ndvi' | 'truecolor' | 'change'

export interface ImageryArtifact {
  kind: 'imagery'
  mode: ImageryMode
  /** Caption strip, left and right. */
  caption: string
  meta: string
}

export interface DiagramNode {
  id: string
  label: string
  sub?: string
  /** Grid position: x = stage (left → right), y = lane (top → bottom). */
  x: number
  y: number
}

export interface DiagramArtifact {
  kind: 'diagram'
  caption: string
  nodes: DiagramNode[]
  edges: [string, string][]
}

export interface CodeArtifact {
  kind: 'code'
  filename: string
  language: 'python' | 'go' | 'glsl' | 'sql' | 'ts'
  lines: string[]
}

export type CardStyle = 'talk' | 'essay' | 'quote'

export interface CardArtifact {
  kind: 'card'
  style: CardStyle
  /** Talk or essay title; for a quote, the quoted text. */
  title: string
  body?: string
  /** Small mono line: venue and date, reading time, or attribution. */
  meta: string
}

export type Artifact = ImageryArtifact | DiagramArtifact | CodeArtifact | CardArtifact

export interface Project {
  title: string
  summary: string
  stack: string[]
  /** Optional metric/outcome line, e.g. "−42% p95 latency". */
  impact?: string
  link?: { label: string; href: string }
  /** Objects shown in orbit when the world is focused. Illustrative placeholders. */
  artifacts?: Artifact[]  /** A short video about the project, played inline in its card. */
  video?: { src: string; poster: string; label: string }
}

export interface World {
  id: WorldId
  index: number
  name: string
  tagline: string
  description: string
  position: [number, number, number]
  radius: number
  color: string
  /** Secondary colour used for emissive detail / glow. */
  accent: string
  variant: WorldVariant
  /** Surface spin speed, radians per second. */
  spin: number
  /** Axial tilt, radians. */
  tilt: number
  projects: Project[]
}

export const WORLDS: World[] = [
  {
    id: 'engineering',
    index: 1,
    name: 'Engineering',
    tagline: 'Platforms, pipelines and frontend architecture',
    description:
      'APIs, data pipelines and cloud workflows for high-volume geospatial data, and the microfrontend platform that more than ten apps are built on.',
    position: [-5, 1, 0],
    radius: 0.9,
    color: '#3d7bff',
    accent: '#8fd3ff',
    variant: 'circuit',
    spin: 0.08,
    tilt: 0.25,
    projects: [
      {
        title: 'Geospatial data platform',
        summary:
          'High-volume raster and vector data workflows: Airflow pipelines for validation and loading, AWS with Apache Iceberg, and REST APIs on PostgreSQL/PostGIS.',
        stack: ['Python', 'Airflow', 'PostGIS', 'AWS', 'Iceberg'],
        impact: '60% faster manual data-processing turnaround · 30% faster API responses · 24% lower cloud cost',
        artifacts: [
          {
            kind: 'diagram',
            caption: 'Geospatial data flow',
            nodes: [
              { id: 'src', label: 'Raw data', sub: 'S3', x: 0, y: 1 },
              { id: 'air', label: 'Airflow', sub: 'validate · transform', x: 1, y: 1 },
              { id: 'ice', label: 'Iceberg', sub: 'Athena · Glue', x: 2, y: 0.35 },
              { id: 'pg', label: 'PostGIS', sub: 'spatial index', x: 2, y: 1.65 },
              { id: 'api', label: 'REST API', sub: 'cached', x: 3, y: 1 },
              { id: 'map', label: 'Map', sub: 'vector tiles', x: 4, y: 1 },
            ],
            edges: [
              ['src', 'air'],
              ['air', 'ice'],
              ['air', 'pg'],
              ['ice', 'api'],
              ['pg', 'api'],
              ['api', 'map'],
            ],
          },
        ],
      },
      {
        title: 'Microfrontend platform',
        summary:
          'An Nx monorepo with Module Federation and a shared MUI component library across 10+ micro-apps, with test-driven development of 500+ tests per microfrontend.',
        stack: ['React', 'TypeScript', 'Nx', 'Module Federation', 'Jest'],
        impact: '40% smaller initial bundle · 50% faster cross-team delivery · 30% fewer post-merge regressions',
        artifacts: [
          {
            kind: 'code',
            filename: 'module-federation.config.ts',
            language: 'ts',
            lines: [
              '// The host shell loads each product as a remote',
              'export const config: ModuleFederationConfig = {',
              "  name: 'shell',",
              '  remotes: [',
              "    'crop-monitoring',",
              "    'risk-analytics',",
              "    'reports',",
              '  ],',
              '  // One copy of React and the design system for every app',
              "  shared: (lib) => ['react', '@ui/mui-kit'].includes(lib)",
              '    ? { singleton: true }',
              '    : false,',
              '}',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ai',
    index: 2,
    name: 'AI Frontier',
    tagline: 'Agents that do the work, not just reply',
    description:
      'LLM agents that use tools to act on real systems: reviewing code before a human does, and running everyday tasks from a plain-language request.',
    position: [-2.5, -2, -2],
    radius: 0.75,
    color: '#0f9e6e',
    accent: '#5dffc0',
    variant: 'neural',
    spin: 0.06,
    tilt: -0.3,
    projects: [
      {
        title: 'AI code review agent',
        summary:
          'Reviews Bitbucket pull requests and posts line-anchored comments, combining static analysis with LLM reasoning. A VS Code extension runs the same engine on uncommitted changes.',
        stack: ['Python', 'FastAPI', 'tree-sitter', 'PostgreSQL', 'LLM APIs'],
        impact: '40% less manual review time · 24 vulnerabilities and design violations caught',
        video: {
          src: '/media/ai-code-review-agent.mp4',
          poster: '/media/ai-code-review-agent.jpg',
          label: 'How the review agent works, in 17 seconds',
        },
        artifacts: [
          {
            kind: 'diagram',
            caption: 'Review pipeline',
            nodes: [
              { id: 'pr', label: 'Pull request', sub: 'Bitbucket', x: 0, y: 1 },
              { id: 'ts', label: 'Static analysis', sub: 'tree-sitter', x: 1, y: 0.35 },
              { id: 'ctx', label: 'Context', sub: 'diff + files', x: 1, y: 1.65 },
              { id: 'llm', label: 'LLM review', sub: 'reasoning', x: 2, y: 1 },
              { id: 'out', label: 'Comments', sub: 'line-anchored', x: 3, y: 1 },
            ],
            edges: [
              ['pr', 'ts'],
              ['pr', 'ctx'],
              ['ts', 'llm'],
              ['ctx', 'llm'],
              ['llm', 'out'],
            ],
          },
        ],
      },
      {
        title: 'Jarvis, a personal AI assistant',
        summary:
          'Interprets natural-language requests and acts on software systems through tool calls, with MCP as a structured interface to its capabilities.',
        stack: ['Python', 'LLMs', 'MCP', 'LangGraph', 'RAG'],
        impact: '40% of manual tasks automated · 78 capabilities over MCP',
        video: {
          src: '/media/jarvis-assistant.mp4',
          poster: '/media/jarvis-assistant.jpg',
          label: 'Jarvis live: it listens, responds and acts',
        },
        artifacts: [
          {
            kind: 'code',
            filename: 'jarvis.py',
            language: 'python',
            lines: [
              'def handle(request: str) -> str:',
              '    # Plan with the model, act through tools, repeat',
              '    messages = [user(request)]',
              '    for step in range(MAX_STEPS):',
              '        reply = llm.chat(messages, tools=mcp.tools())',
              '        if not reply.tool_calls:',
              '            return reply.text',
              '        for call in reply.tool_calls:',
              '            result = mcp.call(call.name, call.args)',
              '            messages.append(tool_result(call, result))',
              "    return 'Stopped: too many steps'",
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'geo',
    index: 3,
    name: 'Geo Lab',
    tagline: 'Crop monitoring and risk from orbit',
    description:
      'Interfaces that turn satellite data into decisions for agriculture: maps, dashboards and risk analytics across 500K+ hectares. On the planet, each satellite pass reveals NDVI behind it.',
    position: [3.5, 1.5, -1],
    radius: 1.15,
    color: '#1fb5b0',
    accent: '#7dfff2',
    variant: 'earth',
    spin: 0.05,
    tilt: 0.41,
    projects: [
      {
        title: 'Crop monitoring dashboards',
        summary:
          'Geospatial dashboards in React and Mapbox GL JS showing satellite datasets for 500K+ hectares of farmland, with multi-terabyte risk analytics charted in Apache ECharts.',
        stack: ['React', 'Mapbox GL JS', 'ECharts', 'Superset'],
        impact: '3x faster identification of crop trends and risk patterns',
        video: {
          src: '/media/crop-monitoring-dashboards.mp4',
          poster: '/media/crop-monitoring-dashboards.jpg',
          label: 'Crop monitoring dashboards, in 17 seconds',
        },
        artifacts: [
          { kind: 'imagery', mode: 'ndvi', caption: 'Sentinel-2 · NDVI', meta: '(B08 − B04) / (B08 + B04)' },
          { kind: 'imagery', mode: 'truecolor', caption: 'Sentinel-2 · true colour', meta: 'B04 B03 B02 · 10 m' },
        ],
      },
      {
        title: 'GIS analysis tools',
        summary:
          'Map interfaces in OpenLayers and React with map swipe, KML and GeoJSON uploads and polygon drawing, plus vector-tile rendering and raster-layer optimisations.',
        stack: ['OpenLayers', 'React', 'GeoJSON', 'Vector tiles'],
        impact: 'About 35% faster map loads',
        video: {
          src: '/media/gis-analysis-tools.mp4',
          poster: '/media/gis-analysis-tools.jpg',
          label: 'GIS analysis tools, in 17 seconds',
        },
        artifacts: [{ kind: 'imagery', mode: 'change', caption: 'Map swipe', meta: 'before ↔ after' }],
      },
    ],
  },
  {
    id: 'human',
    index: 4,
    name: 'Human Side',
    tagline: 'Writing and mentoring',
    description:
      'Outside the code: poetry and reflective writing, and guiding the engineers I work with.',
    position: [5, -2, 1],
    radius: 0.8,
    color: '#ff6b5a',
    accent: '#ffc29e',
    variant: 'bands',
    spin: 0.1,
    tilt: 0.15,
    projects: [
      {
        title: 'Poetry and reflective writing',
        summary:
          'Poems and reflective pieces on everyday life, relationships, selfhood and women\u2019s experiences.',
        stack: ['Poetry', 'Essays'],
        link: { label: 'Read on my blog', href: 'https://inspiredlifematters04.wordpress.com/?p=148' },
        artifacts: [
          {
            kind: 'card',
            style: 'essay',
            title: 'The Twenties: A time of Change, Challenges and Opportunities',
            body: 'On the ups and downs of your 20s: nostalgia, guilt and loneliness, alongside new independence and the chance to take risks.',
            meta: 'Essay · Inspired Life Matters',
          },
        ],
      },
      {
        title: 'Mentoring and code review',
        summary:
          'Guided two interns and a two-person team, and led frontend code reviews on React Hooks, performance, scalable architecture and clean code. Built shared components and architecture used across many micro-apps.',
        stack: ['Mentoring', 'Code review'],
        impact: '20% fewer PR revision cycles',
      },
    ],
  },
  {
    id: 'next',
    index: 5,
    name: 'Next Frontier',
    tagline: 'What I want to explore next',
    description:
      'Agents that solve practical problems, and turning ambiguous user problems into products. This site is one experiment: real-time 3D as a way to explore work.',
    position: [0, 4, -4],
    radius: 0.85,
    color: '#8b5cf6',
    accent: '#e0b3ff',
    variant: 'crystal',
    spin: 0.07,
    tilt: -0.45,
    projects: [
      {
        title: 'More capable AI agents',
        summary:
          'Multi-agent systems, tool orchestration, memory and autonomous workflows that solve practical problems rather than only generate responses.',
        stack: ['Multi-agent', 'Memory', 'Orchestration'],
      },
      {
        title: 'Engineering meets product',
        summary:
          'Turning ambiguous user problems into meaningful products by combining system design, data, AI and user experience.',
        stack: ['Product', 'System design', 'UX'],
      },
    ],
  },
]

export const WORLD_BY_ID: Record<WorldId, World> = Object.fromEntries(
  WORLDS.map((w) => [w.id, w]),
) as Record<WorldId, World>
