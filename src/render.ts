// Late-90s style renderer: per-vertex lighting, a low internal resolution, 15-bit colour with dithering.
// The monitor picture is drawn afterwards at full resolution so emails stay readable.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

/** 0 to 7 belong to the office, 8 and 9 to whatever is burning or going off. */
const MAX_LIGHTS = 10;

/** Uniforms shared by every material in the scene. */
export const U = {
	uLight: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -100, 0, 1)) },
	uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
	uAmbTop: { value: new THREE.Vector3(0.52, 0.53, 0.55) },
	uAmbBot: { value: new THREE.Vector3(0.36, 0.34, 0.33) },
	uSnap: { value: new THREE.Vector2(320, 180) },
};

export interface RetroOpts {
	map?: THREE.Texture;
	color?: string;
	emissive?: number;
	vertexColors?: boolean;
	alphaTest?: number;
	transparent?: boolean;
	opacity?: number;
	side?: THREE.Side;
	depthWrite?: boolean;
	unlit?: boolean;
}

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;

export function retro(o: RetroOpts = {}): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		uniforms: {
			...U,
			uMap: { value: o.map ?? white },
			uColor: { value: new THREE.Color(o.color ?? '#ffffff') },
			uEmissive: { value: o.emissive ?? (o.unlit ? 1 : 0) },
			uOpacity: { value: o.opacity ?? 1 },
		},
		vertexColors: !!o.vertexColors,
		transparent: !!o.transparent,
		depthWrite: o.depthWrite ?? !o.transparent,
		side: o.side ?? THREE.FrontSide,
		defines: { NL: MAX_LIGHTS, ...(o.alphaTest ? { ALPHA_TEST: o.alphaTest.toFixed(3) } : {}) },
		vertexShader: /* glsl */`
			uniform vec4 uLight[NL];
			uniform vec3 uLightCol[NL];
			uniform vec3 uAmbTop, uAmbBot;
			uniform vec2 uSnap;
			uniform float uEmissive;
			varying vec2 vUv;
			varying vec3 vCol;
			void main() {
				vUv = uv;
				vec4 wp = modelMatrix * vec4(position, 1.0);
				vec3 n = normalize(mat3(modelMatrix) * normal);
				vec3 l = mix(uAmbBot, uAmbTop, n.y * 0.5 + 0.5);
				for (int i = 0; i < NL; i++) {
					vec3 d = uLight[i].xyz - wp.xyz;
					float r = length(d) + 0.0001;
					float a = max(0.0, 1.0 - r / uLight[i].w);
					l += uLightCol[i] * a * a * max(0.0, dot(n, d / r) * 0.62 + 0.38);
				}
				vCol = mix(l, vec3(1.0), uEmissive);
				#ifdef USE_COLOR
					vCol *= color;
				#endif
				gl_Position = projectionMatrix * viewMatrix * wp;
				if (gl_Position.w > 0.2) {
					vec2 ndc = gl_Position.xy / gl_Position.w;
					gl_Position.xy = floor(ndc * uSnap + 0.5) / uSnap * gl_Position.w;
				}
			}`,
		fragmentShader: /* glsl */`
			uniform sampler2D uMap;
			uniform vec3 uColor;
			uniform float uOpacity;
			varying vec2 vUv;
			varying vec3 vCol;
			void main() {
				vec4 t = texture2D(uMap, vUv);
				#ifdef ALPHA_TEST
					if (t.a < ALPHA_TEST) discard;
				#endif
				gl_FragColor = vec4(t.rgb * uColor * vCol, t.a * uOpacity);
			}`,
	});
}

export type Quality = 'chunky' | 'classic' | 'smooth';
const LINES: Record<Quality, number> = { chunky: 270, classic: 405, smooth: 720 };

export class View {
	renderer: THREE.WebGLRenderer;
	scene = new THREE.Scene();
	camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 40);
	/** Drawn at full resolution on top of the low-res frame, depth tested against it. */
	screenScene = new THREE.Scene();
	quality: Quality = 'classic';
	post: THREE.ShaderMaterial;
	private rt: THREE.WebGLRenderTarget;
	private quad: THREE.Mesh;
	private quadScene = new THREE.Scene();
	private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private depthUniform = { value: null as THREE.Texture | null };
	private resUniform = { value: new THREE.Vector2() };

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
		this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
		this.renderer.autoClear = false;
		this.scene.background = new THREE.Color('#8d8873');
		this.rt = new THREE.WebGLRenderTarget(16, 16, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
		this.rt.depthTexture = new THREE.DepthTexture(16, 16, THREE.UnsignedIntType);
		this.post = new THREE.ShaderMaterial({
			uniforms: {
				uTex: { value: this.rt.texture },
				uRes: { value: new THREE.Vector2() },
				uStress: { value: 0 },
				uCoffee: { value: 0 },
				uFade: { value: 0 },
				uHeat: { value: 0 },
				uSmoke: { value: 0 },
				uTime: { value: 0 },
			},
			depthTest: false,
			depthWrite: false,
			vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
			fragmentShader: /* glsl */`
				uniform sampler2D uTex;
				uniform vec2 uRes;
				uniform float uStress, uCoffee, uFade, uHeat, uSmoke, uTime;
				varying vec2 vUv;
				float bayer(vec2 p) {
					ivec2 i = ivec2(mod(p, 4.0));
					int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
					return (float(m[i.y * 4 + i.x]) + 0.5) / 16.0 - 0.5;
				}
				void main() {
					vec2 px = floor(vUv * uRes);
					// Hot air shimmers.
					px += floor(vec2(sin(vUv.y * 60.0 - uTime * 7.0), 0.0) * uHeat * smoothstep(0.35, 0.9, vUv.y) * 1.6 + 0.5);
					vec3 c = texture2D(uTex, (px + 0.5) / uRes).rgb;
					c = (c - 0.5) * 1.06 + 0.5;
					float g = dot(c, vec3(0.3, 0.59, 0.11));
					c = mix(vec3(g), c, 1.12);
					vec2 v = vUv - 0.5;
					float vig = smoothstep(0.35, 0.85, length(v * vec2(1.05, 1.0)));
					c *= 1.0 - vig * 0.4;
					c = mix(c, vec3(g) * vec3(1.18, 0.92, 0.66) + vec3(0.04, 0.02, 0.0), uCoffee * 0.75);
					c = mix(c, c * vec3(1.16, 0.86, 0.66) + vec3(0.07, 0.02, 0.0), uHeat * 0.7);
					// Smoke hangs under the ceiling and works its way down.
					float low = vUv.y + 0.05 * sin(vUv.x * 9.0 + uTime * 0.7) + 0.03 * sin(vUv.x * 23.0 - uTime * 1.1);
					c = mix(c, vec3(0.17, 0.155, 0.145), smoothstep(1.02 - uSmoke * 0.5, 1.12 - uSmoke * 0.12, low) * min(1.0, uSmoke * 1.6) * 0.82);
					c = mix(c, vec3(0.55, 0.05, 0.03), uStress * smoothstep(0.25, 0.8, length(v)) * 0.65);
					c = floor(c * 31.0 + bayer(px) + 0.5) / 31.0;
					gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
				}`,
		});
		this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
		this.quad.frustumCulled = false;
		this.quadScene.add(this.quad);
		this.depthUniform.value = this.rt.depthTexture;
	}

	/** Material for the CRT glass: full-res picture, hidden where the low-res scene has something closer. */
	crtMaterial(map: THREE.Texture): THREE.ShaderMaterial {
		return new THREE.ShaderMaterial({
			uniforms: {
				uMap: { value: map },
				uDepth: this.depthUniform,
				uRes: this.resUniform,
				uNear: { value: this.camera.near },
				uFar: { value: this.camera.far },
				uGlitch: { value: 0 },
				uTime: { value: 0 },
				uFade: this.post.uniforms.uFade,
			},
			vertexShader: /* glsl */`
				varying vec2 vUv;
				varying float vZ;
				void main() {
					vUv = uv;
					vec4 mv = modelViewMatrix * vec4(position, 1.0);
					vZ = -mv.z;
					gl_Position = projectionMatrix * mv;
				}`,
			fragmentShader: /* glsl */`
				uniform sampler2D uMap, uDepth;
				uniform vec2 uRes;
				uniform float uNear, uFar, uGlitch, uTime, uFade;
				varying vec2 vUv;
				varying float vZ;
				float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
				void main() {
					float d = texture2D(uDepth, gl_FragCoord.xy / uRes).r;
					float z = uNear * uFar / (uFar - d * (uFar - uNear));
					if (z < vZ - 0.012) discard;
					vec2 uv = vUv;
					uv.x += uGlitch * 0.06 * sin(uv.y * 40.0 + uTime * 20.0);
					uv.y = fract(uv.y + uGlitch * 0.12);
					vec3 c = texture2D(uMap, uv).rgb;
					c = mix(c, vec3(hash(floor(uv * vec2(160.0, 120.0)) + floor(uTime * 12.0))) * 0.55, uGlitch * 0.6);
					// Scanlines fade out where the screen is too small to show them without shimmer.
					float lines = vUv.y * 240.0;
					float scan = 1.0 - 0.07 * (1.0 - smoothstep(0.28, 0.45, fwidth(lines))) * (1.0 - sin(lines * 6.28318));
					vec2 e = abs(vUv - 0.5) * 2.0;
					float edge = 1.0 - 0.28 * pow(max(e.x, e.y), 7.0);
					float glare = smoothstep(0.55, 0.0, length((vUv - vec2(0.86, 0.95)) * vec2(1.0, 1.7))) * 0.07;
					gl_FragColor = vec4((c * scan * edge * 0.97 + glare) * (1.0 - uFade), 1.0);
				}`,
		});
	}

	resize() {
		const w = window.innerWidth, h = window.innerHeight;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		this.renderer.setPixelRatio(dpr);
		this.renderer.setSize(w, h, false);
		const aspect = w / h;
		this.camera.aspect = aspect;
		// Keep the doors on both side walls in view on narrower windows.
		const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(55) / 2) * (16 / 9));
		this.camera.fov = aspect >= 16 / 9 ? 55 : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / aspect));
		this.camera.updateProjectionMatrix();
		const lh = Math.min(LINES[this.quality], Math.round(h * dpr)), lw = Math.round(lh * aspect);
		this.rt.setSize(lw, lh);
		this.post.uniforms.uRes.value.set(lw, lh);
		U.uSnap.value.set(lw * 0.75, lh * 0.75);
		this.renderer.getDrawingBufferSize(this.resUniform.value);
	}

	render() {
		const r = this.renderer;
		r.setRenderTarget(this.rt);
		r.clear();
		r.render(this.scene, this.camera);
		r.setRenderTarget(null);
		r.clear();
		r.render(this.quadScene, this.quadCam);
		r.render(this.screenScene, this.camera);
	}
}
