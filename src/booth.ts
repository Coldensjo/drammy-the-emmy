// The photo booth: renders one person at a time into a small canvas for menus, the status bar and the face editor.
import * as THREE from 'three';
import { Body } from './body.ts';
import type { Look } from './looks.ts';
import type { Act } from './people.ts';
import { canvas } from './textures.ts';

export interface Shot { act?: Act; bg?: string; zoom?: number; pose?: (b: Body) => void; flip?: boolean }

export class Booth {
	private cam = new THREE.PerspectiveCamera(26, 1, 0.1, 10);
	private scene = new THREE.Scene();
	private live?: { body: Body; rt: THREE.WebGLRenderTarget; out: HTMLCanvasElement; x: CanvasRenderingContext2D; img: ImageData; px: Uint8Array; t: number };

	constructor(private renderer: THREE.WebGLRenderer) { }

	private place(b: Body) {
		// Stand where the office lighting is good.
		b.root.position.set(0.9, 0, -1.6);
		this.scene.add(b.root);
	}

	private snap(b: Body, rt: THREE.WebGLRenderTarget, bg: string, zoom: number, low: number) {
		const r = this.renderer, c = b.headCenter();
		this.scene.background = new THREE.Color(bg);
		b.root.updateWorldMatrix(true, true);
		b.headCenter(c);
		this.cam.position.set(c.x, c.y + 0.02 - low, c.z + 1.28 * b.look.height * zoom);
		this.cam.lookAt(c.x, c.y - 0.005 - low, c.z);
		r.setRenderTarget(rt); r.clear(); r.render(this.scene, this.cam);
	}

	private read(rt: THREE.WebGLRenderTarget, px: Uint8Array, img: ImageData, flip = false) {
		const n = rt.width;
		this.renderer.readRenderTargetPixels(rt, 0, 0, n, n, px);
		this.renderer.setRenderTarget(null);
		for (let y = 0; y < n; y++) { const from = flip ? y : n - 1 - y; img.data.set(px.subarray(from * n * 4, (from + 1) * n * 4), y * n * 4); }
		for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
	}

	shoot(look: Look, name: string, o: Shot = {}): HTMLCanvasElement {
		const n = 96, rt = new THREE.WebGLRenderTarget(n, n), [cv, x] = canvas(n, n), img = x.createImageData(n, n), b = new Body(look, name, o.act), zoom = o.zoom ?? 1;
		b.lookYaw = 0.22;
		o.pose?.(b);
		// Whoever is in the editor steps out for a moment.
		const live = this.live?.body.root;
		if (live) live.visible = false;
		this.place(b);
		for (let i = 0; i < 40; i++) b.update(0.03, this.cam);
		this.snap(b, rt, o.bg ?? '#4a7078', zoom, (zoom - 1) * 0.2);
		this.read(rt, new Uint8Array(n * n * 4), img, o.flip);
		x.putImageData(img, 0, 0);
		b.dispose();
		rt.dispose();
		if (live) live.visible = true;
		return cv;
	}

	/** A thing instead of a person. `from` is where the camera stands, seen from the middle of it. */
	still(o: THREE.Object3D, middle: THREE.Vector3, from: THREE.Vector3, bg: string): HTMLCanvasElement {
		const n = 96, r = this.renderer, rt = new THREE.WebGLRenderTarget(n, n), [cv, x] = canvas(n, n), img = x.createImageData(n, n), at = new THREE.Vector3(0.9, 1.2, -1.6), live = this.live?.body.root;
		if (live) live.visible = false;
		o.position.copy(at).sub(middle);
		this.scene.add(o);
		this.scene.background = new THREE.Color(bg);
		this.cam.position.copy(at).add(from);
		this.cam.lookAt(at);
		r.setRenderTarget(rt); r.clear(); r.render(this.scene, this.cam);
		this.read(rt, new Uint8Array(n * n * 4), img);
		x.putImageData(img, 0, 0);
		o.removeFromParent();
		o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
		rt.dispose();
		if (live) live.visible = true;
		return cv;
	}

	/** A moving portrait for the editor. Pass a look when it changed. */
	preview(dt: number, change?: { look: Look; name: string }): HTMLCanvasElement | undefined {
		if (change) {
			const n = 224, keep = this.live;
			keep?.body.dispose();
			const rt = keep?.rt ?? new THREE.WebGLRenderTarget(n, n), [out, x] = keep ? [keep.out, keep.x] : canvas(n, n);
			this.live = { body: new Body(change.look, change.name), rt, out, x, img: keep?.img ?? x.createImageData(n, n), px: keep?.px ?? new Uint8Array(n * n * 4), t: keep?.t ?? 0 };
			this.place(this.live.body);
		}
		const l = this.live;
		if (!l) return undefined;
		l.t += dt;
		// Turning the whole body shows ponytails and noses alike.
		l.body.root.rotation.y = Math.sin(l.t * 0.8) * 0.75;
		l.body.lookYaw = Math.sin(l.t * 0.8 + 0.5) * 0.25;
		l.body.talking = l.t % 5 < 1.1;
		for (let i = 0; i < (change ? 30 : 1); i++) l.body.update(change ? 0.03 : dt, this.cam);
		this.snap(l.body, l.rt, '#4a7078', 1.45, 0.075);
		this.read(l.rt, l.px, l.img);
		l.x.putImageData(l.img, 0, 0);
		return l.out;
	}

	close() {
		if (!this.live) return;
		this.live.body.dispose();
		this.live.rt.dispose();
		this.live = undefined;
	}
}
