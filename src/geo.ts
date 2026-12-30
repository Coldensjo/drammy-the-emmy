// Low-poly building blocks.
import * as THREE from 'three';

export interface Ring { y: number; rx: number; rz: number; cx?: number; cz?: number; sq?: number }

/** Skins a stack of ellipses. u = 0.5 faces +z, v follows the ring index height. */
export function loft(rings: Ring[], sides = 10, caps: 'both' | 'none' | 'top' | 'bottom' = 'both'): THREE.BufferGeometry {
	const pos: number[] = [], uv: number[] = [], idx: number[] = [];
	const y0 = rings[0].y, y1 = rings[rings.length - 1].y;
	for (const r of rings) {
		for (let i = 0; i <= sides; i++) {
			const u = i / sides, a = (u - 0.5) * Math.PI * 2;
			const s = Math.sin(a), c = Math.cos(a), n = r.sq ?? 2;
			const k = n === 2 ? 1 : 1 / Math.pow(Math.pow(Math.abs(s), n) + Math.pow(Math.abs(c), n), 1 / n);
			pos.push(s * r.rx * k + (r.cx ?? 0), r.y, c * r.rz * k + (r.cz ?? 0));
			uv.push(u, (r.y - y0) / (y1 - y0 || 1));
		}
	}
	const w = sides + 1;
	for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
		const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
		if (y1 >= y0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
	}
	const cap = (j: number, up: boolean) => {
		const r = rings[j], ci = pos.length / 3;
		pos.push(r.cx ?? 0, r.y, r.cz ?? 0);
		uv.push(0.5, up ? 0.999 : 0.001);
		for (let i = 0; i < sides; i++) up ? idx.push(j * w + i, j * w + i + 1, ci) : idx.push(j * w + i + 1, j * w + i, ci);
	};
	const topUp = y1 >= y0;
	if (caps === 'both' || caps === 'bottom') cap(0, !topUp);
	if (caps === 'both' || caps === 'top') cap(rings.length - 1, topUp);
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(idx);
	g.computeVertexNormals();
	weldSeam(g, rings.length, sides);
	return g;
}

/** Averages normals where the texture seam duplicates vertices. */
export function weldSeam(g: THREE.BufferGeometry, rows: number, sides: number) {
	const n = g.attributes.normal as THREE.BufferAttribute;
	const w = sides + 1;
	for (let j = 0; j < rows; j++) {
		const a = j * w, b = a + sides;
		const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
		n.setXYZ(a, v.x, v.y, v.z);
		n.setXYZ(b, v.x, v.y, v.z);
	}
}

/** Free-form surface from a grid of points, same winding as loft. */
export function surface(rows: number, sides: number, f: (u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
	const pos: number[] = [], uv: number[] = [], idx: number[] = [];
	for (let j = 0; j < rows; j++) for (let i = 0; i <= sides; i++) {
		const p = f(i / sides, j / (rows - 1));
		pos.push(p.x, p.y, p.z);
		uv.push(i / sides, j / (rows - 1));
	}
	const w = sides + 1;
	for (let j = 0; j < rows - 1; j++) for (let i = 0; i < sides; i++) {
		const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
		idx.push(a, b, c, b, d, c);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(idx);
	g.computeVertexNormals();
	weldSeam(g, rows, sides);
	return g;
}

/** Box whose texture repeats per `tile` metres and whose faces are split so vertex lighting has something to work with. */
export function tiledBox(w: number, h: number, d: number, tile = 0, seg = 0.7): THREE.BufferGeometry {
	const n = (v: number) => Math.max(1, Math.min(24, Math.round(v / seg)));
	const g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d));
	if (tile > 0) {
		const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv;
		for (let i = 0; i < p.count; i++) {
			const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i));
			const u = ax > 0.5 ? p.getZ(i) : p.getX(i);
			const v = ay > 0.5 ? p.getZ(i) : p.getY(i);
			uv.setXY(i, u / tile, v / tile);
		}
	}
	return g;
}

export function starShape(points = 5, r1 = 1, r2 = 0.45): THREE.BufferGeometry {
	const s = new THREE.Shape();
	for (let i = 0; i < points * 2; i++) {
		const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r2 : r1;
		i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
	}
	return new THREE.ShapeGeometry(s);
}
