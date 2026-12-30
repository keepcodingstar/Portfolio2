/**
 * Shaders for the apex black hole. The passes, in order:
 *   NOISE    one tileable texture, drawn once, that the gas threads come from
 *   TRACE    bends a light ray per pixel around the hole and through the disc
 *   RESOLVE  blends each frame into the previous ones to smooth fine threads
 *   DOWN/UP  the glow
 *   FINAL    exposure and transparency over the page
 *
 * Lengths are in units of the event horizon's radius.
 */

export const VERT = `
in vec3 position;
void main(){ gl_Position = vec4(position, 1.0); }
`;

const HEAD = `
precision highp float;
precision highp int;
`;

export const NOISE = `${HEAD}
uniform float uSize;
out vec4 o;

vec2 hash(vec2 p){
  uvec2 q = uvec2(ivec2(p) + 1024);
  q = q * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  return vec2(n & 0xffffu, n >> 16) / 65535.0;
}
// Gradient noise that repeats every "period" cells, so the texture tiles.
float grad(vec2 p, vec2 period, float seed){
  vec2 i = floor(p), f = fract(p);
  vec2 w = f*f*f*(f*(f*6.0 - 15.0) + 10.0);
  float v[4];
  for (int k = 0; k < 4; k++) {
    vec2 c = vec2(k & 1, k >> 1);
    float a = 6.2831853 * hash(mod(i + c, period) + seed).x;
    v[k] = dot(vec2(cos(a), sin(a)), f - c);
  }
  return mix(mix(v[0], v[1], w.x), mix(v[2], v[3], w.x), w.y);
}
// Long soft streaks: x runs around the disc, where the gas changes slowly, and
// y runs outwards, where it is fine. Square detail here would show its texels
// as dashes once the disc stretches it.
float fbm(vec2 uv, vec2 period, float seed){
  float sum = 0.0, amp = 0.62;
  vec2 p = period;
  for (int k = 0; k < 6; k++) {
    sum += amp * grad(uv * p, p, seed + 37.0 * float(k));
    p = vec2(p.x + period.x, p.y * 2.0);
    amp *= 0.62;
  }
  return sum;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float broad  = fbm(uv, vec2(3.0, 4.0), 11.0);
  float medium = fbm(uv, vec2(4.0, 9.0), 211.0);
  float ridge  = 0.32 - abs(fbm(uv, vec2(3.0, 7.0), 419.0));
  o = vec4(0.5 + vec3(broad, medium, ridge) * 0.8, 1.0);
}
`;

export const TRACE = `${HEAD}
uniform vec2  uCenter;    // the hole's centre, px
uniform float uScale;     // px per unit of view height
uniform vec2  uRoll;      // cos, sin of the picture's tilt
uniform vec2  uJitter;    // sub-pixel offset, px
uniform vec3  uEye;       // distance, height angle, orbit angle
uniform float uFocal;     // focal length in view heights
uniform vec2  uLook;      // cos, sin of the camera's turn away from the hole
uniform float uTime;
uniform float uGain;
uniform float uPoint;     // a star's size on screen, as an angle
uniform float uCrowd;     // share of the stars shown, fewer on small screens
uniform float uLevel;     // height in the sky straight behind the hole, as the page sees it
uniform float uReach;     // how far out the sky is solid black, view heights
uniform vec3  uTint;
uniform sampler2D uNoise;
out vec4 o;               // light, coverage

#define PI 3.14159265
const float DISK_IN = 3.0;
const float DISK_OUT = 8.6;
const float NOISE_SIZE = 1024.0; // as in BlackHoleLaser
const float LIFE = 13.0;  // seconds a generation of threads lives

// Noise over (angle, log radius). The streaks are long and soft around the
// circle, so only the outward size of a pixel decides how much to blur.
vec4 noiseAt(vec2 p, float freq, float out_){
  return textureLod(uNoise, p, log2(max(freq * out_ * NOISE_SIZE, 1e-4))) * 2.0 - 1.0;
}

// Gas structure at a point: x broad lanes, y fine threads.
// Inner gas orbits faster, so every pattern is pulled into long trailing
// threads. Two generations fade in and out in turn, so none winds up forever.
vec2 threads(float r, float ang, float lift, float out_){
  float lr = log(r);
  float omega = 2.6 * pow(r, -1.5);
  float turn = ang / (2.0*PI);
  float rag = smoothstep(4.2, 7.0, r);
  vec2 sum = vec2(0.0);
  float norm = 0.0;
  for (int k = 0; k < 2; k++) {
    float clock = uTime / LIFE + 0.5 * float(k);
    float age = fract(clock), born = floor(clock);
    float w = 1.0 - abs(2.0*age - 1.0);
    float wound = (omega * (age + 0.35) * LIFE) / (2.0*PI);
    float a = turn + wound; // the gas comes towards us on the left
    vec2 seed = vec2(0.37*born + 0.51*float(k), 0.73*born + 0.29*float(k));
    vec4 n1 = noiseAt(vec2(a,     lr*1.7  + lift*0.02) + seed,    1.7, out_);
    vec4 n2 = noiseAt(vec2(a*2.0, lr*5.6  + lift*0.05) + seed.yx, 5.6, out_);
    vec4 n3 = noiseAt(vec2(a*3.0, lr*15.0 + lift*0.12) - seed,    15.0, out_);
    // Hair-fine threads, bent a little by the broad ones so they never look ruled.
    vec4 n4 = noiseAt(vec2(a*4.0, lr*31.0 + 0.12*n2.x + lift*0.2) - seed.yx, 31.0, out_);
    // Towards the rim the gas tears into short wisps.
    sum += w * vec2(n1.x*0.75 + n2.y*0.75 + rag*n3.y*0.25,
                    n2.z*0.35 + (1.0 - 0.45*rag) * (n3.x*0.65 + n3.z*0.65 + n4.x*0.5 + n4.z*0.5));
    norm += w*w;
  }
  return sum / sqrt(norm);
}

// Ember, amber, cream, white, then a breath of blue.
vec3 heatColor(float t){
  vec3 c = mix(vec3(0.50,0.11,0.012), vec3(0.95,0.36,0.075), smoothstep(0.12, 0.36, t));
  c = mix(c, vec3(1.0,0.60,0.27)*uTint*vec3(1.1,1.0,1.1), smoothstep(0.32, 0.60, t));
  c = mix(c, vec3(1.0,0.80,0.55), smoothstep(0.55, 0.85, t));
  c = mix(c, vec3(1.0,0.95,0.90), smoothstep(0.8, 1.15, t));
  return mix(c, vec3(0.90,0.95,1.0), smoothstep(1.15, 1.7, t));
}

// Light and opacity of the gas where the ray crosses the disc.
void crossDisc(vec3 hit, vec3 dir, float foot, inout vec3 light, inout float through){
  float slant = 1.0 / max(abs(dir.y), 0.07);
  float r0 = length(hit.xz);
  float tall = 0.030 * r0;
  // Three slices through the gas, near side first, give it real thickness.
  for (int j = 0; j < 3; j++) {
    if (through < 0.02) break; // nothing behind this can be seen
    float z = (float(j) - 1.0) * 0.8;
    vec3 p = hit + dir * z * tall * slant;
    float r = length(p.xz);
    float t = (r - DISK_IN) / (DISK_OUT - DISK_IN);
    if (t <= 0.0 || t >= 1.25) continue;
    // Which way the pixel is stretched: across the circles or along them.
    float cross_ = abs(dot(normalize(dir.xz), p.xz)) / r;
    float out_ = 0.9 * foot * mix(1.0, slant, cross_) / r;
    vec2 n = threads(r, atan(p.z, p.x), z * sign(dir.y), out_);
    // Fine full circles with thin dark lines between them. Several sizes, none
    // of them broad, or the disc falls apart into a few fat loops.
    float lr = log(r);
    float lines = noiseAt(vec2(0.77, lr*3.4),  3.4, out_).x * 1.2
                + noiseAt(vec2(0.13, lr*6.3),  6.3, out_).y * 1.2
                + noiseAt(vec2(0.52, lr*14.0), 14.0, out_).x * 0.8;
    float fine = 1.0 - smoothstep(4.5, 7.5, r);
    n.x = mix(0.85*n.x, 0.6*n.x, fine);
    n.y += mix(0.55, 1.1, fine) * lines;

    float inner = smoothstep(0.0, 0.075, t);
    // The rim breaks up into streamers instead of stopping at an edge.
    float outer = 1.0 - smoothstep(0.38, 0.98, t - 0.36*n.x - 0.18*n.y);
    outer *= 1.0 - smoothstep(0.80, 1.02, t);
    // The gas thins out quickly but keeps glowing. Seen from above, around the
    // hole, that leaves narrow rings. Seen edge on, across the front, the same
    // gas piles up into a dense, bright sheet.
    float gas = inner * outer * exp(1.9*n.x + 1.7*n.y + 0.05 - 8.6*t);
    float layer = exp(-0.9*z*z);
    float pass = exp(-gas * layer * slant * 0.62);

    // Motion and gravity shift the light: the side coming at us is hotter
    // and brighter, the far side redder and dimmer.
    float beta = min(sqrt(0.5 / (r - 1.0)), 0.62);
    vec3 vel = vec3(p.z, 0.0, -p.x) / r;
    float g = sqrt((1.0 - 1.0/r) * (1.0 - beta*beta)) / (1.0 + beta*dot(vel, dir));
    float heat = pow(DISK_IN / r, 0.85);
    // The far side dims only gently, so it still reads as lit from within.
    float glow = pow(heat, 3.6) * pow(g, 1.7) * exp(1.5*n.x + 1.9*n.y - 1.0);
    float warm = 1.20 * pow(heat, 1.5) * pow(g, 0.80) * (1.0 + min(0.24*n.x + 0.22*n.y, 0.3));
    light += through * (1.0 - pass) * heatColor(warm) * glow * 1.75;
    through *= pass;
  }
}

vec4 hash4(vec3 p){
  uvec3 q = uvec3(ivec3(p) + 4096);
  uint n = q.x*1597334673u ^ q.y*3812015801u ^ q.z*2798796415u;
  uvec4 v = n * uvec4(1u, 0x9E3779B9u, 0x85EBCA6Bu, 0xC2B2AE35u);
  v ^= v >> 15; v *= 0x2C1B3C6Du; v ^= v >> 13;
  return vec4(v & 0xffffu) / 65535.0;
}
// One star per cell on the faces of a cube around the hole. Every star is a
// small round point on the sky; all stretching comes from the bent rays.
// "point" is a star's size, "foot" the patch of sky this pixel covers.
vec3 stars(vec3 d, float point, float foot){
  vec3 m = abs(d);
  float face; vec3 n;
  if (m.x > m.y && m.x > m.z) { n = d.xyz; face = 0.0; }
  else if (m.y > m.z)         { n = d.yzx; face = 1.0; }
  else                        { n = d.zxy; face = 2.0; }
  float s = sign(n.x);
  vec2 q = atan(n.yz / n.x) * 1.2732395;      // -1..1, evenly spaced
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float cells = k == 0 ? 17.0 : 41.0;
    vec2 c = floor(q * cells);
    vec4 h = hash4(vec3(c, face + s*4.0 + 16.0*float(k)));
    if (h.z > uCrowd * (k == 0 ? 0.24 : 0.11)) continue;
    vec2 at = tan((c + 0.12 + 0.76*h.xy) / cells / 1.2732395);
    vec3 star = normalize(vec3(1.0, at)) * s;
    float size = point * (k == 0 ? 1.25 : 0.85);
    // Where the sky is squeezed below a pixel, widen and dim instead of flickering.
    float wide = max(size, 0.75*foot);
    float off = length(star - normalize(n)) / wide;
    float power = k == 0 ? 0.35 + 1.5*h.w*h.w*h.w : 0.16 + 0.5*h.w*h.w;
    sum += mix(vec3(1.0,0.84,0.68), vec3(0.78,0.88,1.0), fract(h.w*7.0)) * power * exp(-off*off) * size*size/(wide*wide);
  }
  return sum;
}

// Stars strung along the path the camera drifts over, so a few are always
// passing behind the hole. Their light arrives as long arcs around it.
vec3 arcs(vec3 d, float point){
  const float gap = 6.2831853 / 56.0;
  float slot = floor(atan(d.x, d.z) / gap);
  vec3 sum = vec3(0.0);
  for (int k = -1; k <= 1; k++) {
    float id = mod(slot + float(k) + 56.0, 56.0);
    vec4 h = hash4(vec3(id, 5.0, 91.0));
    float a = (slot + float(k) + 0.2 + 0.6*h.x) * gap;
    float y = uLevel + (h.y < 0.5 ? -1.0 : 1.0) * (0.022 + 0.07*h.z);
    vec3 star = vec3(sin(a)*cos(y), sin(y), cos(a)*cos(y));
    float off = length(star - d) / (1.9*point);
    sum += mix(vec3(1.0,0.88,0.74), vec3(0.82,0.90,1.0), h.w) * (0.45 + 0.55*h.w) * exp(-off*off);
  }
  return sum;
}

void main(){
  vec2 px = (gl_FragCoord.xy + uJitter - uCenter) / uScale;
  vec2 uv = vec2(uRoll.x*px.x + uRoll.y*px.y, uRoll.x*px.y - uRoll.y*px.x);

  float D = uEye.x;
  float ce = cos(uEye.y), se = sin(uEye.y);
  vec3 out3 = vec3(sin(uEye.z)*ce, se, -cos(uEye.z)*ce);
  vec3 fwd = -out3;
  vec3 rgt = normalize(cross(fwd, vec3(0.0,1.0,0.0)));
  vec3 up  = cross(rgt, fwd);
  vec3 view = normalize(vec3(uv, uFocal));
  view = vec3(uLook.x*view.x + uLook.y*view.z, view.y, uLook.x*view.z - uLook.y*view.x);
  vec3 rd = view.x*rgt + view.y*up + view.z*fwd;

  // What a camera hovering this deep in the gravity well really sees: the
  // sideways part of each ray, corrected so its path past the hole is exact.
  float u0 = 1.0 / D;
  float along = dot(rd, out3);
  vec3 side = rd - along*out3;
  float sinA = max(length(side), 1e-5);
  float k = sinA*sinA / (1.0 - u0);
  float s2 = min(k / (1.0 + k*u0), 1.0);
  float b = D * sqrt(k);                         // how wide the ray passes
  vec3 dir = side/sinA*sqrt(s2) + out3*sign(along)*sqrt(1.0 - s2);

  vec3 pos = out3 * D;
  vec3 aim = dir;
  vec3 hv = cross(pos, dir);
  float h2 = dot(hv, hv);
  float pixel = 1.0 / (uScale * uFocal);

  vec3 light = vec3(0.0);
  float through = 1.0, captured = 0.0, path = 0.0;
  int hits = 0;
  bool turned = false;     // has the ray doubled back yet
  // The third image of the disc is thinner than a pixel and breaks into dots.
  // The ring of light below stands in for it.
  const int most = 2;
  vec3 acc = -1.5*h2*pos / pow(dot(pos,pos), 2.5);
  for (int i = 0; i < 120; i++) {
    float r = length(pos);
    // Long strides far out, short ones where light bends hard.
    float dt = r * mix(0.065, 0.17, smoothstep(2.0, 9.0, r));
    vec3 prev = pos, was = dir;
    vec3 mid = dir + 0.5*dt*acc;
    pos += mid*dt;
    float r2 = dot(pos,pos);
    acc = -1.5*h2*pos / (r2*r2*sqrt(r2));
    dir = mid + 0.5*dt*acc;
    path += dt;
    turned = turned || dot(aim, dir) < 0.0;
    if (r2 < 1.0) { captured = 1.0; break; }
    if (prev.y*pos.y < 0.0 && hits < most) {
      // Where the curved path meets the disc, and its direction there. Taking
      // either from the whole step makes them jump from one step to the next,
      // which cuts every thread at the bends into dashes.
      float at = prev.y/(prev.y - pos.y);
      vec3 m0 = was*dt, m1 = dir*dt, c2 = 3.0*(pos - prev) - 2.0*m0 - m1, c3 = 2.0*(prev - pos) + m0 + m1;
      for (int n = 0; n < 3; n++) {
        float slope = m0.y + at*(2.0*c2.y + at*3.0*c3.y);
        if (abs(slope) < 1e-6) break;
        at = clamp(at - (prev.y + at*(m0.y + at*(c2.y + at*c3.y)))/slope, 0.0, 1.0);
      }
      vec3 hit = prev + at*(m0 + at*(c2 + at*c3));
      vec3 way = normalize(m0 + at*(2.0*c2 + at*3.0*c3)); // its direction right there
      float rr = dot(hit.xz, hit.xz);
      if (rr > 5.0 && rr < 150.0) {
        // Bent light squeezes more of the disc into each pixel.
        float squeeze = 1.0 + 5.0*(1.0 - dot(aim, way));
        vec4 before = vec4(light, through);
        crossDisc(hit, way, pixel*path*squeeze, light, through);
        // Light that has nearly circled the hole lands anywhere: the least
        // difference between two pixels throws it across the disc. It would
        // show as grit on the ring of light, so it fades out there.
        if (along < 0.0 && turned) {
          vec4 kept = mix(before, vec4(light, through), smoothstep(2.62, 2.70, b));
          light = kept.rgb; through = kept.a;
        }
        hits++;
        if (through < 0.01) break;
      }
    }
    if (r2 > 150.0 && dot(pos, dir) > 0.0) {
      dir += acc * sqrt(r2) / 3.0; // the little bending still to come, all the way out
      break;
    }
  }

  // The hair-thin ring of light that has circled the hole.
  float w = max(0.014, 0.7*pixel*D);
  float off = (b - 2.63) / w;
  float side1 = 0.62 - 0.38*uv.x/(abs(uv.x) + 0.05);
  // Only for rays aimed inwards; looking back out, the same path isn't lensed.
  if (along < 0.0 || D < 1.5) light += through * vec3(1.0,0.80,0.56) * exp(-off*off) * side1 * 0.75 * min(1.0, 0.03/w) * smoothstep(1.4, 3.0, D);

  float cover = captured > 0.5 ? 1.0 : 1.0 - through;
  // The sky, seen along the bent rays. Stars right behind the hole arrive as a
  // big ring around it, which is never drawn: you notice it because stars turn
  // into long arcs there, and relax to points farther out.
  vec3 seen = normalize(dir);
  float bent = acos(clamp(dot(aim, seen), -1.0, 1.0));
  float foot = min(sqrt(length(cross(dFdx(seen), dFdy(seen)))), 0.03);
  if (captured < 0.5) {
    // Inside that ring the light is swallowed or thrown aside: keep it empty.
    float clear = 1.0 - smoothstep(0.35, 0.42, bent);
    // Rays that wind right around the hole come out looking barely bent.
    if (along < 0.0) clear *= smoothstep(3.6, 4.2, b);
    // The disc hides what is behind it, even where the gas is thin.
    clear *= smoothstep(0.90, 1.0, through);
    // A star dead centre would light the whole ring at once and give it away.
    clear *= smoothstep(0.008, 0.022, length(seen + out3));
    vec3 far = clear > 0.0 ? stars(seen, uPoint, foot) + arcs(seen, uPoint) : vec3(0.0);
    light += clear * far / max(uGain, 0.05);
    cover = 1.0 - pow(through, 8.0);
  }
  cover = mix(cover, 1.0, 1.0 - smoothstep(0.7*uReach, uReach, length(px)));
  // Coverage above 1 marks the black of the hole, and most of the dark gap
  // between it and the disc, which the glow must not fog.
  float dark = captured > 0.5 ? 1.0 : 0.8 * (1.0 - smoothstep(4.2, 6.0, b));
  o = vec4(min(light * uGain, vec3(30.0)), cover + dark * through);
}
`;

/**
 * Builds a picture sharper than the ray pass: every frame samples slightly
 * different points, and each lands in the full-size history where it belongs.
 */
export const RESOLVE = `${HEAD}
uniform sampler2D uNow, uPast;
uniform vec2 uSize;       // of the history
uniform vec2 uJitter;     // where in its pixel this frame was sampled
uniform float uBlend;     // share of the new frame
uniform float uFirst;     // 1 when there is no history yet
out vec4 o;
// Squash brightness first, or one hot pixel outweighs all its neighbours.
vec4 squash(vec4 c){ return vec4(c.rgb / (1.0 + max(c.r, max(c.g, c.b))), c.a); }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize, size = vec2(textureSize(uNow, 0));
  vec2 p = uv*size - uJitter;
  ivec2 at = ivec2(floor(p)), top = ivec2(size) - 1;
  vec2 off = p - floor(p) - 0.5;
  vec4 mean = vec4(0.0), sq = vec4(0.0), now = vec4(0.0);
  float total = 0.0;
  // In fast motion there is little history to fill the gaps, so blend evenly
  // and softly; picking single samples would show their grid.
  float moving = smoothstep(0.2, 0.6, uBlend);
  float tight = mix(2.2, 1.1, moving);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 c = squash(texelFetch(uNow, clamp(at + ivec2(x,y), ivec2(0), top), 0));
    vec2 d = vec2(x,y) - off;
    float w = exp(-tight*dot(d,d));
    now += c*w; total += w; mean += c; sq += c*c;
  }
  now /= total; mean /= 9.0;
  vec4 dev = sqrt(max(sq/9.0 - mean*mean, 0.0)) * 1.5 + 0.004;
  vec4 past = clamp(squash(texture(uPast, uv)), mean - dev, mean + dev);
  // Trust this frame most where one of its samples falls right on this pixel.
  float share = uBlend * mix(mix(0.35, 1.6, exp(-4.0*dot(off,off))), 1.0, moving);
  vec4 c = mix(past, now, max(uFirst, min(1.0, share)));
  o = vec4(max(c.rgb, 0.0) / max(1.0 - max(c.r, max(c.g, c.b)), 0.02), c.a);
}
`;

export const DOWN = `${HEAD}
uniform sampler2D uSrc;
uniform vec2 uTexel;      // of the source
uniform vec2 uSize;       // of the target
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = vec3(0.0);
  for (int k = 0; k < 4; k++)
    c += texture(uSrc, uv + (vec2(k & 1, k >> 1)*2.0 - 1.0) * uTexel).rgb;
  o = vec4(c * 0.25, 1.0);
}
`;

export const UP = `${HEAD}
uniform sampler2D uSrc, uBase;
uniform vec2 uTexel, uSize;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    c += texture(uSrc, uv + vec2(x,y)*uTexel).rgb * float((2 - abs(x))*(2 - abs(y)));
  o = vec4(mix(texture(uBase, uv).rgb, c / 16.0, 0.80), 1.0);
}
`;

export const FINAL = `${HEAD}
uniform sampler2D uTrace, uGlow;
uniform vec2 uSize;
uniform float uFade;
uniform float uBloom;
uniform float uEdge;      // 1 fades the bottom out into the page's own sky
uniform vec4 uSpark;      // the last point of light in the fall: centre, radius (px), brightness
out vec4 o;
void main(){
  vec2 at = gl_FragCoord.xy / uSize;
  vec4 t = texture(uTrace, at);
  float hole = clamp(t.a - 1.0, 0.0, 1.0);
  t.a = min(t.a, 1.0);
  vec3 glow = texture(uGlow, at).rgb * (1.0 - 0.95*hole) * vec3(1.22, 0.86, 0.52) * uBloom;
  vec3 c = 1.0 - exp(-(t.rgb + glow));
  c = mix(12.92*c, 1.055*pow(max(c, 1e-5), vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  c = mix(vec3(dot(c, vec3(0.3,0.59,0.11))), c, 1.12);
  if (uSpark.w > 0.0) {
    // Never thinner than a pixel, so it stays steady while it shrinks.
    float d = length(gl_FragCoord.xy - uSpark.xy) / max(uSpark.z, 0.6);
    c += uSpark.w * vec3(1.0, 0.93, 0.84) * (exp(-d*d) + 0.10*exp(-0.12*d*d));
  }
  c = clamp(c, 0.0, 1.0);
  float a = max(t.a, max(c.r, max(c.g, c.b)));

  // Break up banding in the dark falloff.
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  float ends = mix(1.0, smoothstep(0.0, 0.22, at.y), uEdge);
  o = vec4(max(c + n*a/255.0, 0.0), a) * uFade * ends;
}
`;
