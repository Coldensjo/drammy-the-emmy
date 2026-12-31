// The tool of the trade. The handle telescopes, so everyone in the room is within reach.
import * as THREE from 'three';
import { loft } from './geo.ts';
import type { HammerSound } from './audio.ts';
import { retro } from './render.ts';
import { T, skinTexture } from './textures.ts';
import { clamp, damp, lerp, smooth } from './util.ts';

export interface HammerKind { id: string; name: string; blurb: string; sound: HammerSound; /** Days that must be finished first. */ unlock: number }

export const HAMMERS: HammerKind[] = [
	{ id: 'mallet', name: 'Träklubba', blurb: 'Honest birch. Company standard.', sound: 'wood', unlock: 0 },
	{ id: 'squeaky', name: 'Pip-hammare', blurb: 'From the HR conflict workshop.', sound: 'squeak', unlock: 1 },
	{ id: 'sledge', name: 'Slägga', blurb: 'Borrowed from the warehouse. Forever.', sound: 'steel', unlock: 3 },
	{ id: 'gold', name: 'Guldklubban', blurb: '25 years of loyal service.', sound: 'gold', unlock: 5 },
];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HIT_AT = 0.085, HOLD = 0.055, BACK = 0.2;
const UP = V(0, 1, 0);

/** Built along z: the +z face is the one that lands. */
export function hammerHead(kind: HammerKind): THREE.Group {
	const g = new THREE.Group();
	const add = (geo: THREE.BufferGeometry, m: THREE.Material, z = 0) => { const o = new THREE.Mesh(geo.rotateX(Math.PI / 2), m); o.position.z = z; g.add(o); return o; };
	if (kind.id === 'mallet') {
		add(loft([{ y: -0.085, rx: 0.05, rz: 0.05 }, { y: -0.07, rx: 0.056, rz: 0.056 }, { y: 0.07, rx: 0.056, rz: 0.056 }, { y: 0.085, rx: 0.05, rz: 0.05 }], 12), retro({ map: T.wood('#c99a5e', 14) }));
		for (const z of [-0.058, 0.058]) add(new THREE.CylinderGeometry(0.059, 0.059, 0.013, 12), retro({ map: T.metal('#8d8f92') }), z);
	} else if (kind.id === 'squeaky') {
		const red = retro({ map: T.plastic('#e2342c') }), yellow = retro({ map: T.plastic('#f7cf2e') });
		add(new THREE.CylinderGeometry(0.05, 0.05, 0.075, 12), red);
		for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(i % 2 ? 0.05 : 0.064, i % 2 ? 0.064 : 0.05, 0.017, 12), yellow, s * (0.045 + i * 0.017));
	} else if (kind.id === 'sledge') {
		add(loft([{ y: -0.1, rx: 0.044, rz: 0.044, sq: 5 }, { y: -0.08, rx: 0.056, rz: 0.056, sq: 5 }, { y: 0.08, rx: 0.056, rz: 0.056, sq: 5 }, { y: 0.1, rx: 0.044, rz: 0.044, sq: 5 }], 8), retro({ map: T.metal('#6f767c') }));
		add(new THREE.CylinderGeometry(0.047, 0.047, 0.205, 8), retro({ map: T.metal('#aab0b5') }));
	} else {
		add(loft([{ y: -0.095, rx: 0.045, rz: 0.045 }, { y: -0.08, rx: 0.06, rz: 0.06 }, { y: -0.045, rx: 0.052, rz: 0.052 }, { y: 0.045, rx: 0.052, rz: 0.052 }, { y: 0.08, rx: 0.06, rz: 0.06 }, { y: 0.095, rx: 0.045, rz: 0.045 }], 12), retro({ map: T.metal('#ffcf3a'), emissive: 0.25 }));
		add(new THREE.CylinderGeometry(0.056, 0.056, 0.02, 12), retro({ map: T.metal('#b3202c') }));
	}
	return g;
}

/** A bare forearm from the wrist, along +y. Short sleeves are company policy. */
export function forearm(skin: THREE.Material): THREE.Mesh {
	return new THREE.Mesh(loft([{ y: 0.02, rx: 0.027, rz: 0.03 }, { y: 0.09, rx: 0.028, rz: 0.032 }, { y: 0.26, rx: 0.041, rz: 0.044 }, { y: 0.5, rx: 0.046, rz: 0.05 }], 10, 'none'), skin);
}

/** A right hand closed round something upright. */
export function fist(skin: THREE.Material): THREE.Group {
	const g = new THREE.Group();
	g.add(new THREE.Mesh(loft([{ y: -0.05, rx: 0.026, rz: 0.03 }, { y: -0.03, rx: 0.037, rz: 0.041 }, { y: 0.03, rx: 0.038, rz: 0.042 }, { y: 0.05, rx: 0.027, rz: 0.031 }], 9), skin));
	for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.036, 2, 6), skin); f.rotation.z = Math.PI / 2; f.position.set(-0.012, 0.036 - i * 0.024, 0.036); g.add(f); }
	const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.04, 2, 6), skin);
	thumb.position.set(-0.034, 0.03, 0.012); thumb.rotation.set(0.5, 0, 0.35);
	g.add(thumb);
	return g;
}

export class Hammer {
	/** Child of the camera, so everything here is in view space. */
	group = new THREE.Group();
	private hand = new THREE.Group();
	private handle: THREE.Mesh;
	private bands: THREE.Mesh[] = [];
	private head = new THREE.Group();
	private t = -1;
	private target = V();
	private hitDone = false;
	private onHit?: () => void;
	private headPos = V(0.24, 0.05, -0.75);
	private from = V();
	private handPos = V(0.36, -0.3, -0.62);
	private lower = 0;
	private away = 0;
	/** Out of the way while you reach for something on the desk. */
	aside = false;
	/** Shared with whatever else you pick up. */
	readonly skin = retro({ map: skinTexture('#f0cbb0', 5) });
	hidden = false;
	kind = HAMMERS[0];

	constructor() {
		const skin = this.skin;
		this.handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 1, 7).translate(0, 0.5, 0), retro({ map: T.wood('#b8864e', 31) }));
		this.group.add(this.hand, this.handle, this.head);
		for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.022, 7), retro({ map: T.metal('#b9bec2') })); this.bands.push(b); this.group.add(b); }
		const arm = forearm(skin);
		arm.rotation.set(-2.15, 0, 0.38);
		this.hand.add(fist(skin), arm);
		this.set(this.kind);
	}

	set(kind: HammerKind) {
		this.kind = kind;
		this.head.clear();
		this.head.add(hammerHead(kind));
	}

	/** Your arm follows your photo. */
	setSkin(color: string) {
		const u = this.skin.uniforms.uMap;
		(u.value as THREE.Texture).dispose();
		u.value = skinTexture(color, 5);
	}

	get ready() { return !this.hidden && this.lower < 0.45 && (this.t < 0 || this.t > HIT_AT + HOLD + 0.06); }

	/** Aims at a point in view space and calls back at the moment of impact. */
	swing(target: THREE.Vector3, onHit: () => void) {
		if (this.t >= 0 && !this.hitDone) this.onHit?.();
		this.t = 0;
		this.hitDone = false;
		this.target.copy(target);
		this.from.copy(this.headPos);
		this.onHit = onHit;
	}

	update(dt: number, aim: THREE.Vector2, time: number) {
		this.group.visible = this.lower < 0.97;
		this.lower = damp(this.lower, this.hidden ? 1 : 0, 13, dt);
		this.away = damp(this.away, this.aside && this.t < 0 ? 1 : 0, 10, dt);
		const rest = V(0.44 + aim.x * 0.08 + this.away * 0.06, -0.34 + aim.y * 0.04 + Math.sin(time * 1.6) * 0.004 - this.lower * 0.7 - this.away * 0.17, -0.62);
		const restHead = V(rest.x - 0.05 + aim.x * 0.05, rest.y + 0.29, rest.z - 0.16);
		let strike = 0;
		if (this.t >= 0) {
			this.t += dt;
			if (this.t < HIT_AT) {
				const k = clamp(this.t / HIT_AT), e = k * k;
				strike = smooth(k * 1.4);
				// Over the top, not straight at them.
				this.headPos.lerpVectors(this.from, this.target, e);
				this.headPos.y += Math.sin(e * Math.PI) * (0.16 + this.target.length() * 0.1);
			} else {
				if (!this.hitDone) { this.hitDone = true; this.headPos.copy(this.target); this.onHit?.(); }
				strike = 1;
				if (this.t > HIT_AT + HOLD) {
					const k = smooth((this.t - HIT_AT - HOLD) / BACK);
					strike = 1 - k;
					this.headPos.lerpVectors(this.target, restHead, k);
					if (k >= 1) this.t = -1;
				}
			}
		} else this.headPos.lerp(restHead, 1 - Math.exp(-22 * dt));

		// The hand reaches a little, the handle does the rest.
		const reach = this.headPos.clone().sub(rest), far = reach.length();
		const want = rest.clone().add(reach.clone().normalize().multiplyScalar(clamp(far - 0.38, 0, 0.22)));
		this.handPos.lerp(want, 1 - Math.exp(-40 * dt));
		const axis = this.headPos.clone().sub(this.handPos), len = Math.max(0.05, axis.length());
		axis.normalize();
		const q = new THREE.Quaternion().setFromUnitVectors(UP, axis);
		this.handle.position.copy(this.handPos).addScaledVector(axis, -0.1);
		this.handle.quaternion.copy(q);
		const fat = 0.85 + clamp(len - 0.4, 0, 6) * 0.17;
		this.handle.scale.set(fat, len + 0.12, fat);
		this.bands.forEach((b, i) => {
			b.visible = len > 0.55;
			b.position.copy(this.handPos).addScaledVector(axis, len * (0.25 + i * 0.25));
			b.quaternion.copy(q);
			b.scale.setScalar(fat);
		});
		this.hand.position.copy(this.handPos);
		this.hand.quaternion.copy(q);
		const face = V(0, lerp(-0.15, -1, strike), lerp(-1, -0.2, strike));
		face.addScaledVector(axis, -face.dot(axis)).normalize();
		const right = new THREE.Vector3().crossVectors(axis, face);
		this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, axis, face));
		this.head.position.copy(this.headPos);
		this.head.scale.setScalar(0.82 + clamp(len - 0.35, 0, 8) * 0.19);
	}

	/** How far the centre of the head sits above the struck point at a given reach. */
	static clearance(dist: number) { return 0.085 * (0.82 + clamp(dist - 0.9, 0, 8) * 0.19); }
}
