import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const BLUR = /* glsl */ `
uniform sampler2D map; uniform vec2 stride; uniform float threshold; varying vec2 vUv;
vec3 take(vec2 uv){ vec3 c = texture2D(map, uv).rgb; float l = max(c.r, max(c.g, c.b)); return min(c * smoothstep(threshold, threshold + 0.6, l), 12.0); }
void main(){
  vec3 s = take(vUv) * 0.227;
  s += (take(vUv + stride * 1.385) + take(vUv - stride * 1.385)) * 0.316;
  s += (take(vUv + stride * 3.231) + take(vUv - stride * 3.231)) * 0.0703;
  gl_FragColor = vec4(s, 1.0);
}`;

const FINISH = /* glsl */ `
#include <packing>
uniform sampler2D map, glow, depth;
uniform vec2 size; uniform float near, far, focus, aperture, bloom, eye, facets, aspect, fade, time, exposure;
varying vec2 vUv;
float viewZ(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(depth, uv).x, near, far); }
float coc(float z){ return clamp(aperture * abs(1.0 / focus - 1.0 / z) * focus, 0.0, 1.0); }
vec3 aces(vec3 x){ x *= 0.72; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

/* One ommatidium per hexagon. Returns the centre of the facet and the distance to its edge. */
vec3 facet(vec2 uv){
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) * facets;
  vec2 r = vec2(1.0, 1.7320508);
  vec2 a = mod(p, r) - r * 0.5, b = mod(p - r * 0.5, r) - r * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 c = (p - g) / facets;
  vec2 q = abs(g);
  return vec3(c.x / aspect + 0.5, c.y + 0.5, 0.5 - max(dot(q, vec2(0.5, 0.8660254)), q.x));
}

vec3 view(vec2 uv){
  if (aperture < 0.001) return texture2D(map, uv).rgb;
  float z = viewZ(uv);
  float own = coc(z);
  float reach = max(own, 0.35 * coc(viewZ(uv + vec2(0.012, 0.0))));
  if (reach < 0.02) return texture2D(map, uv).rgb;
  vec3 sum = texture2D(map, uv).rgb; float w = 1.0;
  float turn = hash(uv * size) * 6.283;
  for (int i = 1; i < 22; i++) {
    float a = float(i) * 2.39996 + turn, d = sqrt(float(i) / 22.0);
    vec2 o = vec2(cos(a), sin(a)) * d * reach * 20.0 / size.y * vec2(1.0 / aspect, 1.0);
    float zs = viewZ(uv + o);
    // A sharp foreground must not bleed into a blurred background.
    float k = zs > z - 0.6 ? 1.0 : coc(zs);
    vec3 c = texture2D(map, uv + o).rgb;
    k *= 1.0 + 0.5 * min(4.0, dot(c, vec3(0.33)));
    sum += c * k; w += k;
  }
  return sum / w;
}

void main(){
  vec2 uv = vUv;
  vec3 c;
  if (eye > 0.5) {
    vec3 f = facet(uv);
    c = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      float a = float(i) * 1.0472; float r = i == 6 ? 0.0 : 0.42 / facets;
      c += texture2D(map, clamp(f.xy + vec2(cos(a) / aspect, sin(a)) * r, 0.001, 0.999)).rgb;
    }
    c /= 7.0;
    // Little sensitivity to long wavelengths.
    c = vec3(0.32 * c.r + 0.5 * c.g, 0.12 * c.r + 0.95 * c.g, 0.1 * c.g + 1.18 * c.b);
    c *= 0.35 + 0.75 * smoothstep(0.0, 0.16, f.z);
  } else {
    c = view(uv) + texture2D(glow, uv).rgb * bloom;
  }
  vec2 v = (uv - 0.5) * vec2(min(1.0, aspect), min(1.0, 1.0 / aspect)) * 1.4;
  c *= mix(1.0, 0.32, smoothstep(0.12, 1.05, dot(v, v)) * (eye > 0.5 ? 1.4 : 1.0));
  c = aces(c * exposure);
  c += (hash(uv * size + fract(time) * 61.0) - 0.5) * 0.01;
  gl_FragColor = vec4(max(c, 0.0) * fade, 1.0);
  #include <colorspace_fragment>
}`;

/** Final image: focus blur, glow, tone curve, grain, and the compound-eye mosaic. */
export class Lens {
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly half: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly blur = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: BLUR,
      uniforms: { map: { value: null }, stride: { value: new THREE.Vector2() }, threshold: { value: 0 } },
    }),
  );
  private readonly finish = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FINISH,
      uniforms: {
        map: { value: null },
        glow: { value: null },
        depth: { value: null },
        size: { value: new THREE.Vector2() },
        near: { value: 0.1 },
        far: { value: 400 },
        focus: { value: 20 },
        aperture: { value: 0 },
        bloom: { value: 0.5 },
        eye: { value: 0 },
        facets: { value: 40 },
        aspect: { value: 1 },
        fade: { value: 1 },
        time: { value: 0 },
        exposure: { value: 1 },
      },
    }),
  );
  focus = 20;
  aperture = 0;
  bloom = 0.5;
  eye = false;
  facets = 24;
  fade = 1;
  exposure = 1;

  constructor(samples: number) {
    const target = (depth: boolean) =>
      new THREE.WebGLRenderTarget(4, 4, {
        type: THREE.HalfFloatType,
        samples: depth ? samples : 0,
        depthBuffer: depth,
      });
    this.scene = target(true);
    this.scene.depthTexture = new THREE.DepthTexture(4, 4);
    this.half = [target(false), target(false)];
  }

  resize(w: number, h: number): void {
    this.scene.setSize(w, h);
    this.half.forEach((t) => t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)));
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    time: number,
  ): void {
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    const [a, b] = this.half;
    if (this.bloom > 0 && !this.eye) {
      const u = (this.blur.material as THREE.ShaderMaterial).uniforms;
      const pass = (
        from: THREE.WebGLRenderTarget,
        to: THREE.WebGLRenderTarget,
        x: number,
        y: number,
        threshold: number,
      ) => {
        u.map.value = from.texture;
        u.stride.value.set(x / a.width, y / a.height);
        u.threshold.value = threshold;
        renderer.setRenderTarget(to);
        this.blur.render(renderer);
      };
      pass(this.scene, a, 1, 0, 0.85);
      pass(a, b, 0, 1, -1);
      pass(b, a, 2.4, 0, -1);
      pass(a, b, 0, 2.4, -1);
    }
    const u = (this.finish.material as THREE.ShaderMaterial).uniforms;
    u.map.value = this.scene.texture;
    u.glow.value = b.texture;
    u.depth.value = this.scene.depthTexture;
    u.size.value.set(this.scene.width, this.scene.height);
    Object.entries({
      near: camera.near,
      far: camera.far,
      focus: this.focus,
      aperture: this.aperture,
      bloom: this.bloom,
      eye: this.eye ? 1 : 0,
      facets: this.facets,
      aspect: this.scene.width / this.scene.height,
      fade: this.fade,
      time,
      exposure: this.exposure,
    }).forEach(([k, v]) => {
      u[k].value = v;
    });
    renderer.setRenderTarget(null);
    this.finish.render(renderer);
  }

  dispose(): void {
    this.scene.dispose();
    this.half.forEach((t) => t.dispose());
    this.blur.dispose();
    this.finish.dispose();
  }
}
