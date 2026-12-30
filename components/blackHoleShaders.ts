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
float grad(vec2 p, float period, float seed){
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
float fbm(vec2 uv, float period, float seed){
  float sum = 0.0, amp = 0.62;
  for (int k = 0; k < 5; k++) {
    sum += amp * grad(uv * period, period, seed + 37.0 * float(k));
    period *= 2.0; amp *= 0.62;
  }
  return sum;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float broad  = fbm(uv, 4.0, 11.0);
  float medium = fbm(uv, 9.0, 211.0);
  float ridge  = 0.32 - abs(fbm(uv, 7.0, 419.0));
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
uniform vec3  uAbove;     // the line of the page's top edge; past it is never seen
uniform float uReach;     // how far out our own sky covers the page, view heights
uniform vec3  uTint;
uniform sampler2D uNoise;
uniform float uNoiseSize;
out vec4 o;               // light, coverage

#define PI 3.14159265
const float DISK_IN = 3.0;
const float DISK_OUT = 8.6;
const float LIFE = 13.0;  // seconds a generation of threads lives

vec4 noiseAt(vec2 p, float foot){
  return textureLod(uNoise, p, log2(max(foot * uNoiseSize, 1e-4))) * 2.0 - 1.0;
}

// Gas structure at a point: x broad lanes, y fine threads.
// Inner gas orbits faster, so every pattern is pulled into long trailing
// threads. Two generations fade in and out in turn, so none winds up forever.
vec2 threads(float r, float ang, float lift, float foot){
  float lr = log(r);
  float omega = 2.6 * pow(r, -1.5);
  float turn = ang / (2.0*PI);
  vec2 sum = vec2(0.0);
  float norm = 0.0;
  for (int k = 0; k < 2; k++) {
    float clock = uTime / LIFE + 0.5 * float(k);
    float age = fract(clock), born = floor(clock);
    float w = 1.0 - abs(2.0*age - 1.0);
    float wound = (omega * (age + 0.35) * LIFE) / (2.0*PI);
    float a = turn - wound;
    float shear = 1.5 * wound;
    vec2 seed = vec2(0.37*born + 0.51*float(k), 0.73*born + 0.29*float(k));
    float f = foot / r;
    vec4 n1 = noiseAt(vec2(a,         lr*0.95 + lift*0.02) + seed,    f*(0.95 + shear));
    vec4 n2 = noiseAt(vec2(a*2.0,     lr*4.2  + lift*0.05) + seed.yx, f*(4.2 + 2.0*shear));
    vec4 n3 = noiseAt(vec2(a*3.0,     lr*13.0 + lift*0.12) - seed,    f*(13.0 + 3.0*shear));
    sum += w * vec2(n1.x*1.1 + n2.y*0.7, n2.z*0.5 + n3.x*0.75 + n3.z*0.65);
    norm += w*w;
  }
  return sum / sqrt(norm);
}

// Ember, amber, cream, white, then a breath of blue.
vec3 heatColor(float t){
  vec3 c = mix(vec3(0.55,0.17,0.03), vec3(1.0,0.52,0.20)*uTint*1.1, smoothstep(0.12, 0.5, t));
  c = mix(c, vec3(1.0,0.80,0.57), smoothstep(0.45, 0.85, t));
  c = mix(c, vec3(1.0,0.94,0.88), smoothstep(0.8, 1.15, t));
  return mix(c, vec3(0.90,0.95,1.0), smoothstep(1.15, 1.7, t));
}

// Light and opacity of the gas where the ray crosses the disc.
void crossDisc(vec3 hit, vec3 dir, float foot, inout vec3 light, inout float through){
  float slant = 1.0 / max(abs(dir.y), 0.10);
  float r0 = length(hit.xz);
  float tall = 0.030 * r0;
  // Three slices through the gas, near side first, give it real thickness.
  for (int j = 0; j < 3; j++) {
    float z = (float(j) - 1.0) * 0.8;
    vec3 p = hit + dir * z * tall * slant;
    float r = length(p.xz);
    float t = (r - DISK_IN) / (DISK_OUT - DISK_IN);
    if (t <= 0.0 || t >= 1.25) continue;
    vec2 n = threads(r, atan(p.z, p.x), z * sign(dir.y), foot * slant * 0.45);
    // Whole rings with more or less gas, which open the dark lanes.
    n.x += 1.1 * noiseAt(vec2(0.31, log(r)*1.15), foot * slant / r).y;

    float inner = smoothstep(0.0, 0.075, t);
    // The rim breaks up into streamers instead of stopping at an edge.
    float outer = 1.0 - smoothstep(0.50, 1.02, t - 0.22*n.x - 0.06*n.y);
    // The gas is thick in one narrow band by the hole. Past it there are only
    // dim ember strands, or the rings bent around the hole look too wide.
    float band = 1.0 - smoothstep(0.12, 0.29, t - 0.04*n.x);
    outer *= mix(0.32, 1.0, band);
    outer *= 1.0 - smoothstep(0.88, 1.08, t);
    float gas = inner * outer * exp(3.4*n.x + 2.4*n.y - 0.95);
    float layer = exp(-0.9*z*z);
    float pass = exp(-gas * layer * slant * 0.23 * mix(1.3, 0.55, clamp(t,0.0,1.0)));

    // Motion and gravity shift the light: the side coming at us is hotter
    // and brighter, the far side redder and dimmer.
    float beta = min(sqrt(0.5 / (r - 1.0)), 0.62);
    vec3 vel = vec3(-p.z, 0.0, p.x) / r;
    float g = sqrt((1.0 - 1.0/r) * (1.0 - beta*beta)) / (1.0 + beta*dot(vel, dir));
    float heat = pow(DISK_IN / r, 0.85);
    float glow = mix(0.12, 1.0, band) * pow(heat, 2.4) * pow(g, 2.7) * exp(1.9*n.x + 2.0*n.y - 0.45);
    light += through * (1.0 - pass) * heatColor(mix(0.74, 1.16, band) * heat * g * (1.0 + 0.12*n.x)) * glow * 1.85;
    through *= pass;
  }
}

float hash13(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
// Faint stars, thicker along one band that runs behind the hole. They drift
// slowly, so you can watch them slide around it.
vec3 stars(vec3 d, float pixel){
  float a = uTime * 0.006;
  d = vec3(cos(a)*d.x + sin(a)*d.z, d.y, cos(a)*d.z - sin(a)*d.x);
  float off = dot(d, normalize(vec3(0.62, 0.78, 0.05))) / 0.13;
  float least = mix(0.955, 0.87, exp(-off*off));
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float density = k == 0 ? 58.0 : 127.0;
    vec3 p = d * density, c = floor(p);
    float pick = hash13(c + 7.0*float(k));
    if (pick > least) {
      vec3 at = c + 0.25 + 0.5*vec3(hash13(c+1.7), hash13(c+5.1), hash13(c+9.3));
      float q = length(p - at);
      // Never thinner than a pixel, or they flicker.
      float thin = min(110.0, 0.8 / (pixel*pixel*density*density));
      float size = hash13(c + 13.7);
      sum += mix(vec3(1.0,0.82,0.64), vec3(0.74,0.86,1.0), hash13(c+3.3))
           * exp(-q*q*thin)
           * (0.25 + 2.6*size*size*size) * (k == 0 ? 1.0 : 0.7) * thin/110.0;
    }
  }
  return sum;
}

void main(){
  vec2 px = (gl_FragCoord.xy + uJitter - uCenter) / uScale;
  if (dot(px, uAbove.xy) > uAbove.z) { o = vec4(0.0); return; }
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
  vec3 hv = cross(pos, dir);
  float h2 = dot(hv, hv);
  float pixel = 1.0 / (uScale * uFocal);

  vec3 light = vec3(0.0);
  float through = 1.0, captured = 0.0, path = 0.0;
  int hits = 0;
  // Close in, the third image of the disc is thinner than a pixel and breaks
  // into dots. The ring of light below stands in for it.
  int most = D > 14.0 ? 3 : 2;
  vec3 acc = -1.5*h2*pos / pow(dot(pos,pos), 2.5);
  for (int i = 0; i < 120; i++) {
    float r = length(pos);
    // Long strides far out, short ones where light bends hard.
    float dt = r * mix(0.065, 0.17, smoothstep(2.0, 9.0, r));
    vec3 prev = pos;
    vec3 mid = dir + 0.5*dt*acc;
    pos += mid*dt;
    float r2 = dot(pos,pos);
    acc = -1.5*h2*pos / (r2*r2*sqrt(r2));
    dir = mid + 0.5*dt*acc;
    path += dt;
    if (r2 < 1.0) { captured = 1.0; break; }
    if (prev.y*pos.y < 0.0 && hits < most) {
      vec3 hit = mix(prev, pos, prev.y/(prev.y - pos.y));
      float rr = dot(hit.xz, hit.xz);
      if (rr > 5.0 && rr < 150.0) {
        crossDisc(hit, normalize(mid), pixel*path*(hits > 1 ? 6.0 : 1.0), light, through);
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
  float side1 = 0.62 + 0.38*uv.x/(abs(uv.x) + 0.05);
  light += through * vec3(1.0,0.80,0.56) * exp(-off*off) * side1 * 0.75 * min(1.0, 0.03/w) * smoothstep(1.4, 3.0, D);

  float cover = captured > 0.5 ? 1.0 : 1.0 - through;
  // Our own black sky replaces the page's near the hole, because these stars
  // are seen along the bent rays.
  float sky = 1.0 - smoothstep(0.62*uReach, uReach, length(px));
  if (captured < 0.5 && sky > 0.0) light += through * sky * stars(normalize(dir), pixel) / max(uGain, 0.05);
  cover = mix(cover, 1.0, sky);
  o = vec4(min(light * uGain, vec3(30.0)), cover);
}
`;

export const RESOLVE = `${HEAD}
uniform sampler2D uNow, uPast;
uniform float uBlend;     // share of the new frame
out vec4 o;
// Squash brightness first, or one hot pixel outweighs all its neighbours.
vec4 squash(vec4 c){ return vec4(c.rgb / (1.0 + max(c.r, max(c.g, c.b))), c.a); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(uNow, 0) - 1;
  vec4 now = squash(texelFetch(uNow, p, 0));
  vec4 lo = now, hi = now;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 c = squash(texelFetch(uNow, clamp(p + ivec2(x,y), ivec2(0), top), 0));
    lo = min(lo, c); hi = max(hi, c);
  }
  vec4 past = clamp(squash(texelFetch(uPast, p, 0)), lo, hi);
  vec4 c = mix(past, now, uBlend);
  o = vec4(c.rgb / max(1.0 - max(c.r, max(c.g, c.b)), 0.02), c.a);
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
  o = vec4(mix(texture(uBase, uv).rgb, c / 16.0, 0.68), 1.0);
}
`;

export const FINAL = `${HEAD}
uniform sampler2D uTrace, uGlow;
uniform vec2 uSize;
uniform float uFade;
uniform float uBloom;
uniform float uEdge;      // 1 fades the glow out before the canvas ends
out vec4 o;
void main(){
  vec2 at = gl_FragCoord.xy / uSize;
  vec4 t = texture(uTrace, at);
  // On a narrow stage the disc runs past the canvas; let it thin out there.
  t *= mix(1.0, smoothstep(0.0, 0.10, at.x) * smoothstep(0.0, 0.10, 1.0 - at.x), uEdge);
  vec2 rim = smoothstep(vec2(0.0), vec2(0.16), at) * smoothstep(vec2(0.0), vec2(0.16), 1.0 - at);
  vec3 glow = texture(uGlow, at).rgb * uBloom * mix(1.0, rim.x*rim.y, uEdge);
  vec3 c = 1.0 - exp(-(t.rgb + glow));
  c = mix(12.92*c, 1.055*pow(max(c, 1e-5), vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  c = mix(vec3(dot(c, vec3(0.3,0.59,0.11))), c, 1.12);
  c = clamp(c, 0.0, 1.0);
  float a = max(t.a, max(c.r, max(c.g, c.b)));

  // Break up banding in the dark falloff.
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  o = vec4(max(c + n*a/255.0, 0.0), a) * uFade;
}
`;
