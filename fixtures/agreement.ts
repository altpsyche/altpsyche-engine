/**
 * Small frames both backends are held to one answer over (item 31 step 4).
 *
 * The corpus says a preset lit its buffer and `gates/card.mjs` says two backends drew
 * one picture. Neither has a frame for what this list holds: each of these is here
 * because the two backends once drew it differently while `refusal` said nothing. A
 * frame is sixteen pixels a side and each case names the colour its middle pixel has to
 * be, so two backends that are wrong together still fail.
 *
 * The GLSL is naga's translation of the WGSL beside it, baked by `npm run translate`
 * and carried by the frame the way a published one carries it, so WebGL 2 draws what
 * `glslFrameOf` gives a consumer.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buffer, indices as indexHandle, pipelineHandle, sampler, texture, uniform, vertices } from '../graph/handles.js';
import type {
  BindingSpec,
  DrawSpec,
  FrameGraph,
  PassSpec,
  RenderPipelineSpec,
  ResourceSpec,
  TextureResource,
  UniformValue,
  WgslFrameGraph,
} from '../graph/types.js';
import { uniformBlockOf } from '../wgsl-layout.js';

const SOURCES = path.join(import.meta.dirname, 'source');
const baked = JSON.parse(readFileSync(path.join(SOURCES, 'glsl', 'agreement.generated.json'), 'utf-8')) as {
  sources: Record<string, Record<string, string>>;
};
const wgslOf = (file: string) => readFileSync(path.join(SOURCES, 'agreement', `${file}.wgsl`), 'utf-8');

/** The side of every frame here, in pixels. */
export const SIDE = 16;

export interface Agreement {
  name: string;
  /** A frame drawn once on the same backend first, so what it leaves on shows. */
  before?: FrameGraph;
  frame: FrameGraph;
  /** Frames the program built from `frame` is handed, the first before its second draw
   * and so on, which is what a renderer does with a frame it has a program for. */
  later?: FrameGraph[];
  /** What each draw in turn is fed. */
  feeds: Record<string, UniformValue>[];
  /** The middle pixel, as bytes, after the last draw, or after each of them in turn. */
  expect: Pixel | Pixel[];
}
type Pixel = [number, number, number];

const pipeline = (file: string, vertex: string, fragment: string, over: Partial<RenderPipelineSpec> = {}): RenderPipelineSpec => {
  const wgsl = wgslOf(file);
  return {
    kind: 'render',
    source: {
      wgsl: { vertex: wgsl, fragment: wgsl },
      glsl: { vertex: baked.sources[file]![vertex]!, fragment: baked.sources[file]![fragment]! },
    },
    vertex: { document: file, entry: vertex },
    fragment: { document: file, entry: fragment },
    bindings: [],
    ...over,
  };
};

const frame = (id: string, parts: Pick<WgslFrameGraph, 'resources' | 'pipelines' | 'passes' | 'present' | 'swap' | 'repeat'>): FrameGraph => ({
  id,
  authored: 'wgsl',
  translated: true,
  modules: [],
  ...parts,
});

/** Two names that differ by a number, through a translator that numbers every name. The
 * WGSL and the fragment stage are Slang 2026.14.1's from `source/slang/numbered.slang`, the
 * second with the edits that make it GLSL ES 3.00. Slang's vertex stage for GLSL asks for an
 * extension WebGL 2 has no form of, so that one is written here, as a site using Slang does. */
const numbered = (): FrameGraph => {
  const slang = (file: string) => readFileSync(path.join(SOURCES, 'slang', file), 'utf-8');
  const wgsl = slang('numbered.wgsl');
  return {
    ...frame('agree-numbered', {
      resources: [{ kind: 'uniform', block: [{ name: 'u_light', offset: 0, size: 4 }, { name: 'u_light_2', offset: 4, size: 4 }] }],
      pipelines: [
        {
          kind: 'render',
          source: {
            wgsl: { vertex: wgsl, fragment: wgsl },
            glsl: {
              vertex: '#version 300 es\nvoid main(){gl_Position=vec4(float((gl_VertexID&1)*4-1),float((gl_VertexID>>1)*4-1),0.5,1.0);}',
              fragment: slang('numbered.frag.glsl'),
            },
          },
          vertex: { document: 'numbered', entry: 'cover' },
          fragment: { document: 'numbered', entry: 'shade' },
          bindings: [binds(0, uniform(0))],
        },
      ],
      passes: [{ pipeline: at(0), draws: COVER }],
    }),
    numberedNames: true,
  } as FrameGraph;
};

/** Two draws of one slice each, read by both stages. The second has no reach, so it is red
 * over the green only where its vertex stage was left on the first. */
const inBothStages = (): FrameGraph => {
  const records = new Float32Array(72);
  records.set([1, 0, 0, 0, 0, 1, 0, 0], 0);
  records.set([0, 0, 0, 0, 1, 0, 0, 0], 64);
  return frame('agree-both-stages', {
    resources: [
      { kind: 'uniform', block: uniformBlockOf(wgslOf('both-stages')) },
      { kind: 'buffer', bytes: 288, access: 'read', data: new Uint8Array(records.buffer) },
    ],
    pipelines: [
      pipeline('both-stages', 'place', 'shade', {
        bindings: [
          binds(0, uniform(0)),
          { group: 1, binding: 0, resource: buffer(1), visibility: ['vertex', 'fragment'], perDraw: { size: 32 } },
        ],
      }),
    ],
    passes: [{ pipeline: at(0), draws: [{ vertices: 3, perDraw: 0 }, { vertices: 3, perDraw: 256 }] }],
  });
};

const COVER = [{ vertices: 3 }];
const at = (index: number) => pipelineHandle(index);
const target = (format: GPUTextureFormat, over: Partial<TextureResource> = {}): TextureResource => ({
  kind: 'texture',
  size: { scale: 1 },
  format,
  use: ['attachment', 'sample'],
  ...over,
});
/** A row of two pixels with contents of its own. */
const pair = (...bytes: number[]): TextureResource => ({
  kind: 'texture',
  size: { width: 2, height: 1 },
  format: 'rgba8unorm',
  use: ['sample'],
  data: new Uint8Array(bytes),
});
const binds = (binding: number, resource: BindingSpec['resource']): BindingSpec => ({
  group: 0,
  binding,
  resource,
  visibility: ['fragment'],
});

/** One pass writing `format`, and a second that reads what it left. */
const through = (format: GPUTextureFormat): Agreement => ({
  name: `${format} keeps what is written to it`,
  frame: frame(`agree-${format}`, {
    resources: [target(format)],
    pipelines: [
      pipeline('float-target', 'cover', 'write', { targets: [{ format }] }),
      pipeline('float-target', 'cover', 'read', { bindings: [{ ...binds(0, texture(0)), reads: 'sample' }] }),
    ],
    passes: [
      { pipeline: at(0), draws: COVER, colour: [{ resource: texture(0), clear: [0, 0, 0, 0] }] },
      { pipeline: at(1), draws: COVER },
    ],
  }),
  feeds: [{}],
  expect: [128, 128, 64],
});

/** The same, where the pass keeps four samples of each pixel and averages them. */
const averaged = (format: GPUTextureFormat): Agreement => {
  const plain = through(format);
  const [writes, reads] = plain.frame.pipelines as [RenderPipelineSpec, RenderPipelineSpec];
  return {
    ...plain,
    name: `${format} keeps what is written to it through an average of four`,
    frame: {
      ...plain.frame,
      id: `agree-averaged-${format}`,
      resources: [...plain.frame.resources, { kind: 'texture', size: { scale: 1 }, format, use: ['attachment'], samples: 4 }],
      pipelines: [{ ...writes, samples: 4 }, reads],
      passes: [
        { pipeline: at(0), draws: COVER, colour: [{ resource: texture(1), clear: [0, 0, 0, 0], resolve: texture(0) }] },
        plain.frame.passes[1]!,
      ],
    } as FrameGraph,
  };
};

/** One pass reading a picture that arrived with contents, a pixel of it to a pixel. The
 * shader is the one `through` reads with, so a value outside 0 to 1 shows. */
const arriving = (format: GPUTextureFormat, side: number, data: Uint8Array<ArrayBuffer>, expect: Pixel): Agreement => ({
  name: `${format} contents arrive as they were written`,
  frame: frame(`agree-contents-${format}`, {
    resources: [{ kind: 'texture', size: { width: side, height: side }, format, use: ['sample'], data }],
    pipelines: [pipeline('float-target', 'cover', 'read', { bindings: [{ ...binds(0, texture(0)), reads: 'sample' }] })],
    passes: [{ pipeline: at(0), draws: COVER }],
  }),
  feeds: [{}],
  expect,
});

/** One draw fed from the block `fed.wgsl` declares. */
const fed = (name: string, entry: string, feed: Record<string, UniformValue>, expect: Agreement['expect']): Agreement => ({
  name,
  frame: frame(`agree-${entry}`, {
    resources: [{ kind: 'uniform', block: uniformBlockOf(wgslOf('fed')) }],
    pipelines: [pipeline('fed', 'cover', entry, { bindings: [binds(0, uniform(0))] })],
    passes: [{ pipeline: at(0), draws: COVER }],
  }),
  feeds: [feed],
  expect,
});

/** Two triangles that cover the frame, the near one green and the far one red, drawn far
 * one last, so only a depth test that works leaves green. */
const stacked = (format: GPUTextureFormat): Agreement => {
  const corners = [
    [-1, -1],
    [3, -1],
    [-1, 3],
  ];
  const STRIDE = 16;
  const data = new Uint8Array(6 * STRIDE);
  const view = new DataView(data.buffer);
  [0.25, 0.75].forEach((depth, which) =>
    corners.forEach(([x, y], corner) => {
      const base = (which * 3 + corner) * STRIDE;
      view.setFloat32(base, x!, true);
      view.setFloat32(base + 4, y!, true);
      view.setFloat32(base + 8, depth, true);
      data.set(which === 0 ? [0, 255, 0, 255] : [255, 0, 0, 255], base + 12);
    })
  );
  const resources: ResourceSpec[] = [
    {
      kind: 'vertices',
      stride: STRIDE,
      attributes: [
        { location: 0, offset: 0, format: 'float32x3' },
        { location: 1, offset: 12, format: 'unorm8x4' },
      ],
      topology: 'triangle-list',
      count: 6,
      data,
    },
    target('rgba8unorm'),
    { kind: 'texture', size: { scale: 1 }, format, use: ['attachment'] },
  ];
  return {
    name: `${format} tests depth, over bytes read as a colour`,
    frame: frame(`agree-${format}`, {
      resources,
      pipelines: [
        pipeline('corners', 'place', 'shade', {
          geometry: vertices(0),
          targets: [{ format: 'rgba8unorm' }],
          depth: { format, compare: 'less', write: true },
        }),
      ],
      passes: [
        {
          pipeline: at(0),
          draws: [{ instances: 1 }],
          colour: [{ resource: texture(1), clear: [0, 0, 1, 1] }],
          depth: { resource: texture(2), clear: 1 },
        },
      ],
      present: texture(1),
    }),
    feeds: [{}],
    expect: [0, 255, 0],
  };
};

/**
 * Three triangles in one buffer, each covering the frame in a colour of its own, drawn a
 * range at a time into a target that adds (item 33 step 3). With indices they are put in
 * the other order, so a range counted in vertices where it should be in indices shows.
 */
const ranged = (name: string, id: string, indices: 'uint16' | 'uint32' | undefined, draws: DrawSpec[], expect: Pixel, triangles = 3): Agreement => {
  const STRIDE = 16;
  const data = new Uint8Array(triangles * 3 * STRIDE);
  const view = new DataView(data.buffer);
  for (let vertex = 0; vertex < triangles * 3; vertex++) {
    const corner = vertex % 3;
    view.setFloat32(vertex * STRIDE, corner === 1 ? 3 : -1, true);
    view.setFloat32(vertex * STRIDE + 4, corner === 2 ? 3 : -1, true);
    view.setFloat32(vertex * STRIDE + 8, 0.5, true);
    data[vertex * STRIDE + 12 + Math.floor(vertex / 3)] = 64;
  }
  const order = [6, 7, 8, 3, 4, 5, 0, 1, 2, 0, 1, 2].slice((3 - triangles) * 3);
  const bytes = indices === 'uint16' ? new Uint16Array(order).buffer : new Uint32Array(order).buffer;
  return {
    name,
    frame: frame(`agree-range-${id}`, {
      resources: [
        {
          kind: 'vertices',
          stride: STRIDE,
          attributes: [
            { location: 0, offset: 0, format: 'float32x3' },
            { location: 1, offset: 12, format: 'unorm8x4' },
          ],
          topology: 'triangle-list',
          count: triangles * 3,
          ...(indices ? { indices: indexHandle(2) } : {}),
          data,
        },
        target('rgba8unorm'),
        ...(indices ? [{ kind: 'indices', format: indices, count: order.length, data: new Uint8Array(bytes) } as const] : []),
      ],
      pipelines: [
        pipeline('corners', 'place', 'shade', {
          geometry: vertices(0),
          targets: [{ format: 'rgba8unorm', blend: { color: ONTO, alpha: ONTO } }],
        }),
      ],
      passes: [{ pipeline: at(0), draws, colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }] }],
      present: texture(1),
    }),
    feeds: [{}],
    expect,
  };
};
const half = (first: number, count: number, instances = 1): DrawSpec => ({ instances, range: { first, count } });

const ranges = (): Agreement[] => [
  ranged('a draw that names no range draws all of its geometry', 'all', undefined, [{ instances: 1 }], [64, 64, 64]),
  ranged('two draws of one geometry each draw their own range', 'vertices', undefined, [half(0, 3), half(6, 3, 2)], [64, 0, 128]),
  ranged('a range counts short indices where the geometry has them', 'uint16', 'uint16', [half(0, 3), half(3, 3, 2)], [0, 128, 64]),
  ranged('a range counts long indices where the geometry has them', 'uint32', 'uint32', [half(0, 3), half(3, 3, 2)], [0, 128, 64]),
];

/** A frame whose one pass multiplies what it draws into its target and tests depth. */
const mixing = (): FrameGraph => {
  const multiply = { operation: 'add', srcFactor: 'dst', dstFactor: 'zero' } as const;
  return frame('agree-mixing', {
    resources: [target('rgba8unorm'), { kind: 'texture', size: { scale: 1 }, format: 'depth24plus', use: ['attachment'] }],
    pipelines: [
      pipeline('flat', 'cover', 'shade', {
        targets: [{ format: 'rgba8unorm', blend: { color: multiply, alpha: multiply } }],
        depth: { format: 'depth24plus', compare: 'less', write: true },
      }),
    ],
    passes: [
      {
        pipeline: at(0),
        draws: COVER,
        colour: [{ resource: texture(0), clear: [1, 1, 1, 1] }],
        depth: { resource: texture(1), clear: 1 },
      },
    ],
    present: texture(0),
  });
};

const NEAR = { format: 'depth24plus', compare: 'less', write: true } as const;
const DEPTH: TextureResource = { kind: 'texture', size: { scale: 1 }, format: 'depth24plus', use: ['attachment'] };
const loads = (binding: number, index: number): BindingSpec => ({ ...binds(binding, texture(index)), reads: 'sample' });
const FOUR = [10, 20, 30, 40];

/**
 * Pairs that trade places every frame, read after each of four (item 25 step 2).
 *
 * A backend that keeps two framebuffers for what a pass draws into has to keep the depth
 * in both, so where there is one a second draw at the same distance follows, which only
 * a depth that is attached turns away.
 */
const traded = (): Agreement[] => [
  {
    name: 'a pair that is the picture counts its frames',
    frame: frame('agree-pair', {
      resources: [target('rgba8unorm'), target('rgba8unorm')],
      pipelines: [pipeline('trade', 'cover', 'one', { targets: [{ format: 'rgba8unorm' }], bindings: [loads(0, 0)] })],
      passes: [{ pipeline: at(0), draws: COVER, colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }] }],
      swap: [[texture(0), texture(1)]],
      present: texture(1),
    }),
    feeds: FOUR.map(() => ({})),
    expect: FOUR.map((red): Pixel => [red, 0, 0]),
  },
  {
    name: 'a pair drawn against a depth keeps the depth on every turn',
    frame: frame('agree-pair-depth', {
      resources: [target('rgba8unorm'), target('rgba8unorm'), DEPTH],
      pipelines: [
        pipeline('trade', 'cover', 'one', { targets: [{ format: 'rgba8unorm' }], bindings: [loads(0, 0)], depth: NEAR }),
        pipeline('trade', 'cover', 'spoil', { targets: [{ format: 'rgba8unorm' }], depth: NEAR }),
      ],
      passes: [
        { pipeline: at(0), draws: COVER, colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }], depth: { resource: texture(2), clear: 1 } },
        { pipeline: at(1), draws: COVER, colour: [{ resource: texture(1) }], depth: { resource: texture(2) } },
      ],
      swap: [[texture(0), texture(1)]],
      present: texture(1),
    }),
    feeds: FOUR.map(() => ({})),
    expect: FOUR.map((red): Pixel => [red, 0, 0]),
  },
  {
    name: 'two pairs written by one pass each count their own',
    frame: frame('agree-two-pairs', {
      resources: [target('rgba8unorm'), target('rgba8unorm'), target('rgba16float'), target('rgba16float'), DEPTH],
      pipelines: [
        pipeline('trade', 'cover', 'both', {
          targets: [{ format: 'rgba8unorm' }, { format: 'rgba16float' }],
          bindings: [loads(0, 0), loads(1, 2)],
          depth: NEAR,
        }),
        pipeline('trade', 'cover', 'spoil_both', { targets: [{ format: 'rgba8unorm' }, { format: 'rgba16float' }], depth: NEAR }),
        pipeline('trade', 'cover', 'show', { bindings: [loads(0, 1), loads(1, 3)] }),
      ],
      passes: [
        {
          pipeline: at(0),
          draws: COVER,
          colour: [
            { resource: texture(1), clear: [0, 0, 0, 1] },
            { resource: texture(3), clear: [0, 0, 0, 1] },
          ],
          depth: { resource: texture(4), clear: 1 },
        },
        { pipeline: at(1), draws: COVER, colour: [{ resource: texture(1) }, { resource: texture(3) }], depth: { resource: texture(4) } },
        { pipeline: at(2), draws: COVER },
      ],
      // The second pair the other way round, since which half is listed first means nothing.
      swap: [
        [texture(0), texture(1)],
        [texture(3), texture(2)],
      ],
    }),
    feeds: FOUR.map(() => ({})),
    expect: FOUR.map((red): Pixel => [red, red * 2, 0]),
  },
];

const ONTO = { operation: 'add', srcFactor: 'one', dstFactor: 'one' } as const;
const RGBA = [{ format: 'rgba8unorm' }] as const;
const START = { pipeline: at(0), draws: COVER, colour: [{ resource: texture(0), clear: [0, 0, 0, 1] }] } satisfies PassSpec;

/**
 * Runs that go round several times in one frame, ten of 255 a pass (item 26).
 *
 * Nothing presents the target a run writes, since a picture that is shown is kept whatever
 * reads it. The second and the third are the two whose target nothing after the run reads,
 * so a backend that throws it away between two times round loses the count. The first has
 * it read after, and only counts the times round.
 */
const repeated = (): Agreement[] => [
  {
    name: 'a repeated pass adds to what it drew the time before',
    frame: frame('agree-repeat', {
      resources: [target('rgba8unorm'), { kind: 'buffer', bytes: 16, access: 'read' }],
      pipelines: [
        pipeline('trade', 'cover', 'step', { targets: [{ ...RGBA[0], blend: { color: ONTO, alpha: ONTO } }] }),
        pipeline('trade', 'cover', 'peek', { bindings: [loads(0, 0)] }),
      ],
      // Timed, so a card that can time a pass is asked to write one set of times four times over.
      passes: [START, { ...START, colour: [{ resource: texture(0) }], timed: buffer(1) }, { pipeline: at(1), draws: COVER }],
      repeat: [{ from: 1, to: 1, count: 4 }],
    }),
    feeds: [{}, {}],
    expect: [[50, 0, 0], [50, 0, 0]],
  },
  {
    name: 'two repeated passes each read what the other wrote the time before',
    frame: frame('agree-repeat-two', {
      resources: [target('rgba8unorm'), target('rgba8unorm')],
      pipelines: [
        pipeline('trade', 'cover', 'step', { targets: [...RGBA] }),
        pipeline('trade', 'cover', 'one', { targets: [...RGBA], bindings: [loads(0, 0)] }),
        pipeline('trade', 'cover', 'one', { targets: [...RGBA], bindings: [loads(0, 1)] }),
        pipeline('trade', 'cover', 'peek', { bindings: [loads(0, 1)] }),
      ],
      passes: [
        START,
        { pipeline: at(1), draws: COVER, colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }] },
        { pipeline: at(2), draws: COVER, colour: [{ resource: texture(0), clear: [0, 0, 0, 1] }] },
        { pipeline: at(3), draws: COVER },
      ],
      repeat: [{ from: 1, to: 2, count: 3 }],
    }),
    feeds: [{}],
    // One from the start, then two a time round, less the last write, which nothing shows.
    expect: [60, 0, 0],
  },
  {
    name: 'a repeated pass adds to the samples it kept, averaging them out each time',
    frame: frame('agree-repeat-averaged', {
      resources: [target('rgba8unorm'), target('rgba8unorm', { use: ['attachment'], samples: 4 })],
      pipelines: [
        pipeline('trade', 'cover', 'step', { targets: [{ ...RGBA[0], blend: { color: ONTO, alpha: ONTO } }], samples: 4 }),
        pipeline('trade', 'cover', 'peek', { bindings: [loads(0, 0)] }),
      ],
      passes: [
        { ...START, colour: [{ resource: texture(1), clear: [0, 0, 0, 1], resolve: texture(0) }] },
        { ...START, colour: [{ resource: texture(1), resolve: texture(0) }] },
        { pipeline: at(1), draws: COVER },
      ],
      repeat: [{ from: 1, to: 1, count: 4 }],
    }),
    feeds: [{}],
    expect: [50, 0, 0],
  },
];

/** Those frames with the count fed, a different one each draw. The last leaves the name out
 * and gets the default. A run skipped shows the 10 the pass before it started from. */
const fedRepeats = (): Agreement[] =>
  repeated().map(({ name, frame: fixed }, which) => {
    // The second goes up by two a time round. It shows texture 1, which a skipped run never
    // writes, so it is skipped nowhere here.
    const two = which === 1;
    const steps = two ? [1, 3, 2] : [1, 5, 0];
    const red = (count: number) => (two ? count * 20 : 10 + count * 10);
    return {
      name: `${name}, as often as it is fed`,
      frame: {
        ...fixed,
        id: `${fixed.id}-fed`,
        repeat: fixed.repeat!.map((run) => ({ ...run, count: { uniform: 'u_steps', max: 5, default: 4 } })),
      },
      feeds: [...steps.map((u_steps) => ({ u_steps })), {}],
      expect: [...steps, 4].map((count): Pixel => [red(count), 0, 0]),
    };
  });

/**
 * Two triangles over one another, wound opposite ways, each adding a colour of its own to
 * a target (item 33 step 2). The first adds red, and blue besides where it is a front, and
 * the second adds green.
 */
const wound = (id: string, states: Pick<RenderPipelineSpec, 'cullMode' | 'frontFace'>[]): FrameGraph => {
  const adds = { targets: [{ ...RGBA[0], blend: { color: ONTO, alpha: ONTO } }], bindings: [binds(0, uniform(0))] };
  const fedVertex = adds.bindings.map((one): BindingSpec => ({ ...one, visibility: ['vertex', 'fragment'] }));
  const passes = states.flatMap((_, which) => [which * 2, which * 2 + 1]);
  return frame(`agree-wound-${id}`, {
    resources: [{ kind: 'uniform', block: uniformBlockOf(wgslOf('wound')) }, target('rgba8unorm')],
    pipelines: states.flatMap((state) => [
      pipeline('wound', 'first', 'red', { ...adds, bindings: fedVertex, ...state }),
      pipeline('wound', 'second', 'green', { ...adds, bindings: fedVertex, ...state }),
    ]),
    passes: passes.map((index) => ({
      pipeline: at(index),
      draws: COVER,
      colour: [{ resource: texture(1), ...(index === 0 ? { clear: [0, 0, 0, 1] as [number, number, number, number] } : {}) }],
    })),
    present: texture(1),
  });
};
const WOUND = {
  u_on: 1,
  u_first: [0.25, 0, 0.125],
  u_second: [0, 0.125, 0, 0],
  u_turn: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  u_cell: [-1, -2],
};

/** One flat triangle over the frame, wound the first way. */
const plain = (id: string, state: Pick<RenderPipelineSpec, 'cullMode'> = {}): FrameGraph =>
  frame(id, { resources: [], pipelines: [pipeline('flat', 'cover', 'shade', state)], passes: [{ pipeline: at(0), draws: COVER }] });

const culled = (): Agreement[] => {
  const one = (name: string, id: string, states: Parameters<typeof wound>[1], expect: Pixel): Agreement => ({
    name,
    frame: wound(id, states),
    feeds: [WOUND],
    expect,
  });
  return [
    one('a pipeline that names no face draws both', 'both', [{}], [64, 64, 32]),
    one('a pipeline that culls the back keeps what is wound counter-clockwise', 'back', [{ cullMode: 'back' }], [64, 0, 32]),
    one('a pipeline that culls the front keeps the other', 'front', [{ cullMode: 'front' }], [0, 64, 0]),
    one('a front wound clockwise turns the two round', 'clockwise', [{ cullMode: 'back', frontFace: 'cw' }], [0, 64, 0]),
    one('a front wound clockwise is what the shader is told, with nothing culled', 'told', [{ frontFace: 'cw' }], [64, 64, 0]),
    // The first pair adds green alone, and the second, which names neither, adds all three.
    one('a pass that names no face draws both after one that culled', 'after', [{ cullMode: 'back', frontFace: 'cw' }, {}], [64, 128, 32]),
    {
      name: 'a frame that names no face is not culled by the frame before it',
      before: plain('agree-culling', { cullMode: 'front' }),
      frame: plain('agree-after-culling'),
      feeds: [{}],
      expect: [128, 64, 0],
    },
  ];
};

/** Frames that differ from the first in what one texture holds or in what their draws
 * cover, drawn by the program the first one made (item 35). The ladder is read at its smallest level, so one left
 * over from the contents before shows. */
const rewritten = (): Agreement[] => {
  const lit = (column: number): FrameGraph =>
    frame('agree-rewritten', {
      resources: [
        {
          kind: 'texture',
          size: { width: SIDE + 1, height: SIDE + 1 },
          format: 'r8unorm',
          use: ['sample'],
          data: new Uint8Array((SIDE + 1) ** 2).map((_, i) => (i % (SIDE + 1) === column ? 255 : 0)),
        },
      ],
      pipelines: [pipeline('float-target', 'cover', 'read', { bindings: [{ ...binds(0, texture(0)), reads: 'sample' }] })],
      passes: [{ pipeline: at(0), draws: COVER }],
    });
  const laddered = (left: number, right: number): FrameGraph =>
    frame('agree-rewritten-ladder', {
      resources: [
        { ...pair(left, left, left, 255, right, right, right, 255), format: 'rgba8unorm-srgb', mips: 'generate' },
        { kind: 'sampler', filter: 'linear', wrap: 'clamp' },
      ],
      pipelines: [
        pipeline('ladder', 'cover', 'shade', { bindings: [{ ...binds(0, texture(0)), reads: 'sample' }, binds(1, sampler(1))] }),
      ],
      passes: [{ pipeline: at(0), draws: COVER }],
    });
  // The same three triangles, with the numbers of the draws moved and nothing else.
  const [first, ...moves] = [
    ranged('', 'moved', 'uint16', [half(0, 3), half(3, 3, 2)], [0, 128, 64]),
    ranged('', 'moved', 'uint16', [half(0, 3), half(3, 3, 3)], [0, 192, 64]),
    ranged('', 'moved', 'uint16', [half(6, 3), half(3, 3)], [64, 64, 0]),
    ranged('', 'moved', 'uint16', [{ instances: 2 }, half(0, 3)], [255, 128, 192]),
  ] as [Agreement, ...Agreement[]];
  // More of it and less of it, each with a draw of all there is. The second list is ordered
  // by indices, so two buffers change length at once. An odd count of short ones is no whole
  // number of words, which is all WebGPU writes to a buffer.
  const held = (indices: 'uint16' | undefined, draws: DrawSpec[], each: [number, Pixel][]): Omit<Agreement, 'name'> => {
    const frames = each.map(([triangles, expect]) => ranged('', 'held', indices, draws, expect, triangles).frame);
    return { frame: frames[0]!, later: frames.slice(1), feeds: frames.map(() => ({})), expect: each.map(([, expect]) => expect) };
  };
  return [
    {
      name: 'geometry handed more and less of itself draws all it has',
      ...held(undefined, [{ instances: 1 }], [[2, [64, 64, 0]], [3, [64, 64, 64]], [1, [64, 0, 0]], [2, [64, 64, 0]]]),
    },
    {
      name: 'ordered geometry handed more and less of itself draws all it has',
      ...held('uint16', [{ instances: 1 }, half(0, 3)], [[2, [128, 128, 0]], [3, [128, 64, 128]], [1, [192, 0, 0]], [2, [128, 128, 0]]]),
    },
    {
      name: 'draws handed other counts and ranges draw those',
      frame: first.frame,
      later: moves.map((one) => one.frame),
      feeds: [{}, {}, {}, {}],
      expect: [first, ...moves].map((one) => one.expect as Pixel),
    },
    {
      name: 'a texture handed other contents is read with them',
      frame: lit(0),
      later: [lit(SIDE / 2), lit(1)],
      feeds: [{}, {}, {}],
      expect: [[0, 0, 0], [64, 0, 0], [0, 0, 0]],
    },
    {
      name: 'a ladder is made again from the contents it is handed',
      frame: laddered(255, 0),
      later: [laddered(255, 255), laddered(0, 0)],
      feeds: [{}, {}, {}],
      expect: [[128, 128, 128], [255, 255, 255], [0, 0, 0]],
    },
  ];
};

export const AGREEMENTS: Agreement[] = [
  through('rgba16float'),
  through('rgba32float'),
  averaged('rgba16float'),
  arriving('rgba32float', SIDE, new Uint8Array(new Float32Array(SIDE * SIDE * 4).map((_, i) => [2, -0.5, 0.25, 1][i % 4]!).buffer), [128, 128, 64]),
  // An odd width, one byte a pixel: a row read as if it were padded to four shifts the
  // lit column away from the middle.
  arriving('r8unorm', SIDE + 1, new Uint8Array((SIDE + 1) ** 2).map((_, i) => (i % (SIDE + 1) === SIDE / 2 ? 255 : 0)), [64, 0, 0]),
  {
    name: 'an sRGB ladder averages light and not bytes',
    frame: frame('agree-ladder', {
      resources: [
        { ...pair(255, 255, 255, 255, 0, 0, 0, 255), format: 'rgba8unorm-srgb', mips: 'generate' },
        { kind: 'sampler', filter: 'linear', wrap: 'clamp' },
      ],
      pipelines: [
        pipeline('ladder', 'cover', 'shade', { bindings: [{ ...binds(0, texture(0)), reads: 'sample' }, binds(1, sampler(1))] }),
      ],
      passes: [{ pipeline: at(0), draws: COVER }],
    }),
    feeds: [{}],
    expect: [128, 128, 128],
  },
  {
    name: 'an sRGB picture is shown as it was stored',
    frame: frame('agree-srgb', {
      resources: [target('rgba8unorm-srgb')],
      pipelines: [pipeline('flat', 'cover', 'shade', { targets: [{ format: 'rgba8unorm-srgb' }] })],
      passes: [{ pipeline: at(0), draws: COVER, colour: [{ resource: texture(0), clear: [0, 0, 0, 1] }] }],
      present: texture(0),
    }),
    feeds: [{}],
    expect: [188, 137, 0],
  },
  {
    // Neither texture binding says `reads`, so how it is read comes off the texture.
    name: 'two textures are read, each through its own sampler',
    frame: frame('agree-reads', {
      resources: [
        pair(0, 0, 0, 255, 255, 0, 0, 255),
        pair(0, 255, 64, 255, 0, 0, 0, 255),
        { kind: 'sampler', filter: 'linear', wrap: 'clamp' },
        { kind: 'sampler', filter: 'nearest', wrap: 'clamp' },
      ],
      pipelines: [
        pipeline('two-reads', 'cover', 'shade', {
          bindings: [binds(0, texture(0)), binds(1, texture(1)), binds(2, sampler(2)), binds(3, sampler(3))],
        }),
      ],
      passes: [{ pipeline: at(0), draws: COVER }],
    }),
    feeds: [{}],
    expect: [128, 255, 64],
  },
  {
    name: 'a pass that draws the frame directly starts it empty',
    frame: frame('agree-clear', {
      resources: [{ kind: 'uniform', block: uniformBlockOf(wgslOf('held-back')) }],
      pipelines: [pipeline('held-back', 'cover', 'shade', { bindings: [binds(0, uniform(0))] })],
      passes: [{ pipeline: at(0), draws: COVER }],
    }),
    feeds: [{ u_on: 1 }, { u_on: 0 }],
    expect: [0, 0, 0],
  },
  {
    // The second pass leaves a rectangle in one corner, and the third draws nothing.
    name: 'a clear covers the frame after a pass that wrote only a corner',
    frame: frame('agree-clear-after-scissor', {
      resources: [{ kind: 'uniform', block: uniformBlockOf(wgslOf('held-back')) }, target('rgba8unorm')],
      pipelines: [
        pipeline('flat', 'cover', 'shade'),
        pipeline('flat', 'cover', 'shade', { targets: [{ format: 'rgba8unorm' }] }),
        pipeline('held-back', 'cover', 'shade', { bindings: [binds(0, uniform(0))] }),
      ],
      passes: [
        { pipeline: at(0), draws: COVER },
        {
          pipeline: at(1),
          draws: COVER,
          colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }],
          scissor: { x: 0, y: 0, width: 4, height: 4 },
        },
        { pipeline: at(2), draws: COVER },
      ],
    }),
    feeds: [{ u_on: 0 }],
    expect: [0, 0, 0],
  },
  {
    // Multiplied into the black a frame starts from, this colour would be black.
    name: 'a frame that names no blend is not mixed by the frame before it',
    before: mixing(),
    frame: frame('agree-after-mixing', {
      resources: [],
      pipelines: [pipeline('flat', 'cover', 'shade')],
      passes: [{ pipeline: at(0), draws: COVER }],
    }),
    feeds: [{}],
    expect: [128, 64, 0],
  },
  {
    name: 'a timed pass draws where nothing can time it',
    frame: frame('agree-timed', {
      resources: [{ kind: 'buffer', bytes: 16, access: 'read' }],
      pipelines: [pipeline('flat', 'cover', 'shade')],
      passes: [{ pipeline: at(0), draws: COVER, timed: buffer(0) }],
    }),
    feeds: [{}],
    expect: [128, 64, 0],
  },
  fed('two uniforms whose names differ by a number', 'names', { u_light: 0.25, u_light_2: 1 }, [64, 255, 0]),
  fed('whole numbers reach the shader as whole numbers', 'whole', { u_count: -3, u_mask: 5, u_cell: [2, 4] }, [51, 128, 204]),
  fed('nine numbers fill a three by three matrix', 'turned', { u_turn: [0, 0, 0, 0.25, 0.5, 0.75, 0, 0, 0] }, [64, 128, 191]),
  stacked('depth16unorm'),
  stacked('depth32float'),
  ...traded(),
  ...repeated(),
  ...fedRepeats(),
  ...culled(),
  ...ranges(),
  ...rewritten(),
  { name: 'names a translator numbered are fed by the names they had', frame: numbered(), feeds: [{ u_light: 0.25, u_light_2: 1 }], expect: [64, 255, 0] },
  { name: 'a slice both stages of a draw read is the same slice in each', frame: inBothStages(), feeds: [{ u_lit: 0.5 }], expect: [0, 128, 0] },
];
