import { describe, expect, it } from 'vitest';
import {
  Arena,
  buffer,
  type Camera,
  createFrameRenderer,
  type FrameGraph,
  type FrameRenderer,
  mat4,
  type MaterialDraw,
  type RenderPipelineSpec,
  type Scene,
  sceneView,
  type ShaderTarget,
  submit,
  vec3,
  vertices,
} from '@altpsyche/engine';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';

/**
 * A scene that moves, drawn through the door (ROADMAP item 28, step 1).
 *
 * `sceneView` used to write every frame's records into one array it kept and emit
 * that array again, and `refillContents` skips an array it has already written, by
 * identity. Each half is right on its own terms and the pair drew a moving scene's
 * first frame for ever: four draws with a moving camera wrote the views buffer once.
 *
 * **These go through `createFrameRenderer` because that is where the defect lived.**
 * The program cache that calls `refill` sits above both backends, so a test building
 * a backend directly compiles a program per graph and never meets it.
 *
 * **What a double cannot show** is that the draw read the buffer the write landed in.
 */

const VIEW_BYTES = 64; // one mat4x4<f32>
const OBJECT_BYTES = 80; // a world matrix, then a colour and its padding
const DRAWS = 4;

const WGSL = `struct Object { model: mat4x4<f32>, tint: vec4<f32> };
@group(0) @binding(0) var<storage, read> objects: array<Object>;
@group(0) @binding(1) var<storage, read> views: array<mat4x4<f32>>;
@vertex
fn project(@location(0) corner: vec2<f32>, @builtin(instance_index) i: u32) -> @builtin(position) vec4<f32> {
  return views[0] * objects[i].model * vec4<f32>(corner, 0.0, 1.0);
}
@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }`;

const GL_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
struct Object { mat4 model; vec4 tint; };
layout(std140) uniform Objects { Object _group_0_binding_0[2]; };
layout(std140) uniform Views { mat4 _group_0_binding_1[1]; };
void main() {
  gl_Position = _group_0_binding_1[0] * _group_0_binding_0[gl_InstanceID].model * vec4(corner, 0.0, 1.0);
}`;
const GL_FRAGMENT = '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(1.0);}';

type Panel = { tint: [number, number, number] };

const pack = (draw: MaterialDraw<Panel>): Uint8Array => {
  const out = new Uint8Array(OBJECT_BYTES);
  out.set(new Uint8Array(mat4.pack(draw.world).buffer), 0);
  out.set(new Uint8Array(Float32Array.from([...draw.values.tint, 0]).buffer), 64);
  return out;
};

/** Two panels, the left one at `x`, so the world can move as well as the camera. */
const world = (x: number): Scene => ({
  entities: [x, 0.8].map((at, index) => ({
    id: `panel-${index}`,
    material: 'warm',
    transform: { position: vec3(at, 0, -3), rotation: mat4.IDENTITY, scale: vec3(1, 1, 1) },
  })),
});

const camera = (x: number): Camera => ({
  eye: vec3(x, 1, 4),
  target: vec3(0, 0, 0),
  up: vec3(0, 1, 0),
  fovY: Math.PI / 3,
  aspect: 1.5,
  near: 0.5,
  far: 20,
});

/** One scene producer, kept across every draw the way a page keeps one. The
 * triangle is resource 0, the shared views buffer 1 and the objects buffer 2. */
function producer(authored: ShaderTarget) {
  const pipeline: RenderPipelineSpec = {
    kind: 'render',
    source:
      authored === 'wgsl'
        ? { wgsl: { vertex: WGSL, fragment: WGSL } }
        : { glsl: { vertex: GL_VERTEX, fragment: GL_FRAGMENT } },
    vertex: { document: 'scene', entry: authored === 'wgsl' ? 'project' : 'main' },
    fragment: { document: 'scene', entry: authored === 'wgsl' ? 'shade' : 'main' },
    geometry: vertices(0),
    bindings: [
      { group: 0, binding: 0, resource: buffer(2), visibility: ['vertex'] },
      { group: 0, binding: 1, resource: buffer(1), visibility: ['vertex'] },
    ],
  };
  return sceneView<Panel>(new Arena<Uint8Array>(() => {}), {
    id: 'moving',
    authored,
    pipelines: [{ name: 'lit', pipeline, objects: { buffer: 'objects', pack } }],
    materials: { warm: { pipeline: 'lit', values: { tint: [0.9, 0.4, 0.3] } } },
    views: { buffer: 'views' },
    resources: [
      {
        kind: 'vertices',
        stride: 8,
        attributes: [{ location: 0, offset: 0, format: 'float32x2' }],
        topology: 'triangle-list',
        count: 3,
        data: new Uint8Array(24),
      },
    ],
  });
}

const bytesOf = (graph: FrameGraph, index: number): number[] => {
  const resource = graph.resources[index];
  if (resource?.kind !== 'buffer' || !resource.data) throw new Error(`resource ${index} carries no bytes`);
  return [...resource.data];
};

/** Draws four graphs off one producer, returning what each one's buffer held when it
 * was drawn, copied out then so a later graph cannot rewrite the expectation. */
function drawFour(
  renderer: FrameRenderer,
  authored: ShaderTarget,
  index: number,
  at: (step: number) => { scene: Scene; eye: Camera }
): number[][] {
  const view = producer(authored);
  const handed: number[][] = [];
  for (let step = 0; step < DRAWS; step++) {
    const { scene, eye } = at(step);
    const graph = view.graph(scene, [eye]);
    handed.push(bytesOf(graph, index));
    submit(renderer, graph, {});
  }
  return handed;
}

const movingCamera = (step: number) => ({ scene: world(-0.8), eye: camera(step) });
const movingObject = (step: number) => ({ scene: world(-0.8 - step), eye: camera(0) });

describe('a moving scene reaches the card on every draw, through createFrameRenderer', () => {
  const cases = [
    { what: 'views', index: 1, bytes: VIEW_BYTES, at: movingCamera },
    { what: 'objects', index: 2, bytes: 2 * OBJECT_BYTES, at: movingObject },
  ];

  for (const { what, index, bytes, at } of cases) {
    it(`writes the ${what} buffer four times over four draws on WebGPU`, async () => {
      const gpu = createFakeGPU();
      const renderer = await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device });
      if (!renderer) throw new Error('the fake canvas gave no WebGPU renderer');

      const handed = drawFour(renderer, 'wgsl', index, at);

      const writes = gpu.calls('writeBuffer').filter((call) => call.label === `buffer${index}`);
      expect(writes).toHaveLength(DRAWS);
      // And each write is that draw's own bytes, not one frame's written four times.
      expect(writes.map((call) => [...(call.data as Float32Array)])).toEqual(handed);
      // One program over the four, so these are refills and not four compilations.
      expect(gpu.calls('createRenderPipeline')).toHaveLength(1);
    });

    it(`writes the ${what} buffer four times over four draws on WebGL 2`, async () => {
      const gl = createFakeGL();
      gl.blocks = [
        { bytes: 2 * OBJECT_BYTES, members: [{ name: 'Objects._group_0_binding_0[0].model', offset: 0 }] },
        { bytes: VIEW_BYTES, members: [{ name: 'Views._group_0_binding_1[0]', offset: 0 }] },
      ];
      const renderer = await createFrameRenderer(gl.canvas, { backend: 'webgl2' });
      if (!renderer) throw new Error('the fake canvas gave no WebGL 2 renderer');

      drawFour(renderer, 'glsl', index, at);

      // This double names no buffer on a write, so the length is what tells the two
      // apart: no other buffer in the frame is this long. The first write is the
      // program's own `bufferData` and the three after it are refills.
      const first = gl.of('bufferData').filter((call) => call.byteLength === bytes);
      const refills = gl.of('bufferSubData').filter((call) => call.bytes === bytes);
      expect(first).toHaveLength(1);
      expect(first.length + refills.length).toBe(DRAWS);
      expect(gl.of('linkProgram')).toHaveLength(1);
    });
  }
});

describe('a graph already handed out', () => {
  it('keeps the bytes it was built with when the producer builds the next one', () => {
    const view = producer('wgsl');
    const held = view.graph(world(-0.8), [camera(0)]);
    const before = [bytesOf(held, 1), bytesOf(held, 2)];
    view.graph(world(-2), [camera(3)]);
    expect([bytesOf(held, 1), bytesOf(held, 2)]).toEqual(before);
  });
});
