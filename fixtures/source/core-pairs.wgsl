// Pairs: two fields that each grow out of their own last state, kept in two
// formats, so a frame declaring more than one pair has something that shows
// whether each pair traded places on its own. Each pass adds a fixed step to what
// the field held a frame ago, so after a number of frames each field holds that
// number of steps, and a pair that failed to swap holds a count that stopped.

// Uniform block: the two values every fixture is handed. Neither is read here,
// since the count lives in the fields rather than in anything a caller passes.
struct Uniforms {
    u_time: f32,
    u_resolution: vec2<f32>,
};

@binding(0) @group(0) var<uniform> uniforms: Uniforms;

// Half-float field: last frame's count, four channels of 16 bits. A 16 bit float
// holds every whole number up to 2048 exactly, so a count read back is the
// count written rather than the nearest number the format has.
@binding(1) @group(0) var halfWas: texture_2d<f32>;
@binding(2) @group(0) var halfNow: texture_storage_2d<rgba16float, write>;

// Full-float field: last frame's count, one channel of 32 bits. Its format is
// not one a card may filter between pixels of, so it is read with
// `textureLoad` and never through a sampler.
@binding(3) @group(0) var fullWas: texture_2d<f32>;
@binding(4) @group(0) var fullNow: texture_storage_2d<r32float, write>;

// Steps: what each pass adds to each field. They differ so that a binding that
// handed one pair's texture to the other's name reads a count the wrong size,
// rather than a count that happens to match.
const HALF_STEP = 1.0;
const FULL_STEP = 3.0;

// Read-back levels: the colour one count of each field moves its channel by,
// and where the channel starts. The start is above the level a corpus draw reads
// as unlit, so the first frame, which shows two counts of zero, is still a
// picture.
const BASE = 10.0;
const HALF_LEVEL = 50.0;
const FULL_LEVEL = 20.0;

@compute @workgroup_size(8, 8)
fn step(@builtin(global_invocation_id) cell: vec3<u32>) {
    let size = vec2<u32>(textureDimensions(halfNow));

    // Edge guard: a block running past the grid writes outside the texture, which
    // the card throws away rather than reports.
    if (cell.x >= size.x || cell.y >= size.y) {
        return;
    }

    let at = vec2<i32>(cell.xy);
    let halfCount = textureLoad(halfWas, at, 0).r + HALF_STEP;
    let fullCount = textureLoad(fullWas, at, 0).r + FULL_STEP;
    textureStore(halfNow, at, vec4<f32>(halfCount, 0.0, 0.0, 1.0));
    textureStore(fullNow, at, vec4<f32>(fullCount, 0.0, 0.0, 1.0));
}

@fragment
fn shade(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // One frame behind: this reads the halves the compute pass is not writing, so
    // the picture after frame n shows the counts frame n - 1 left, and the first
    // frame shows zero for both.
    let size = vec2<f32>(textureDimensions(halfWas));
    let at = vec2<i32>(pixel.xy / uniforms.u_resolution * size);
    let halfCount = textureLoad(halfWas, at, 0).r;
    let fullCount = textureLoad(fullWas, at, 0).r;

    // Encoding: each count becomes a whole step of an 8 bit channel, so the
    // canvas reads back as two counts a caller can recover exactly. Blue is full
    // so that no frame of this shader is dark.
    let red = (BASE + HALF_LEVEL * halfCount) / 255.0;
    let green = (BASE + FULL_LEVEL * fullCount) / 255.0;
    return vec4<f32>(red, green, 1.0, 1.0);
}
