import * as THREE from 'three';
import type {
	CarDefinition,
	CopKind,
	LiveryDefinition,
	SpoilerType,
	TrafficKind
} from '#lib/games/midnight-apex/game/types.js';

export interface ResourceBag {
	readonly geometries: THREE.BufferGeometry[];
	readonly materials: THREE.Material[];
	readonly textures: THREE.Texture[];
	readonly instanced: THREE.InstancedMesh[];
}

export function createResourceBag(): ResourceBag {
	return { geometries: [], materials: [], textures: [], instanced: [] };
}

export function trackGeo<T extends THREE.BufferGeometry>(bag: ResourceBag, geo: T): T {
	bag.geometries.push(geo);
	return geo;
}

export function trackMat<T extends THREE.Material>(bag: ResourceBag, mat: T): T {
	bag.materials.push(mat);
	return mat;
}

export function trackTex<T extends THREE.Texture>(bag: ResourceBag, tex: T): T {
	bag.textures.push(tex);
	return tex;
}

export function disposeResourceBag(bag: ResourceBag): void {
	for (let i = 0; i < bag.instanced.length; i += 1) {
		bag.instanced[i].dispose();
	}
	bag.instanced.length = 0;
	for (let i = 0; i < bag.textures.length; i += 1) {
		bag.textures[i].dispose();
	}
	bag.textures.length = 0;
	for (let i = 0; i < bag.materials.length; i += 1) {
		bag.materials[i].dispose();
	}
	bag.materials.length = 0;
	for (let i = 0; i < bag.geometries.length; i += 1) {
		bag.geometries[i].dispose();
	}
	bag.geometries.length = 0;
}

export interface PlayerCarRig {
	readonly root: THREE.Group;
	readonly wheels: THREE.Group[];
	readonly flames: THREE.Mesh[];
	readonly shieldBubble: THREE.Mesh;
	readonly bodyMat: THREE.MeshStandardMaterial;
	readonly accentMat: THREE.MeshBasicMaterial;
	readonly flameMat: THREE.MeshBasicMaterial;
}

export interface TrafficRig {
	readonly root: THREE.Group;
	readonly kind: TrafficKind;
	readonly signalLeft: THREE.Mesh | null;
	readonly signalRight: THREE.Mesh | null;
}

export interface CopRig {
	readonly root: THREE.Group;
	readonly redBar: THREE.Mesh;
	readonly blueBar: THREE.Mesh;
	readonly redMat: THREE.MeshBasicMaterial;
	readonly blueMat: THREE.MeshBasicMaterial;
}

export interface BossRig {
	readonly root: THREE.Group;
	readonly bodyMat: THREE.MeshStandardMaterial;
	readonly accentMat: THREE.MeshBasicMaterial;
}

export interface ChopperRig {
	readonly root: THREE.Group;
	readonly rotor: THREE.Group;
	readonly spotlight: THREE.Mesh;
}

function addSpoiler(
	root: THREE.Group,
	spoiler: SpoilerType,
	width: number,
	length: number,
	bodyMat: THREE.Material,
	darkMat: THREE.Material,
	bag: ResourceBag
): void {
	if (spoiler === 'none') return;
	const zRear = length * 0.44;
	if (spoiler === 'ducktail') {
		const lip = new THREE.Mesh(
			trackGeo(bag, new THREE.BoxGeometry(width * 0.94, 0.2, 0.36)),
			bodyMat
		);
		lip.position.set(0, 1.02, zRear);
		lip.rotation.x = -0.35;
		root.add(lip);
		return;
	}
	const wingWidth = spoiler === 'f1' ? width + 0.34 : width + 0.14;
	const blade = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(wingWidth, 0.1, spoiler === 'f1' ? 0.56 : 0.46)),
		spoiler === 'f1' ? darkMat : bodyMat
	);
	blade.position.set(0, 1.38, zRear);
	blade.rotation.x = 0.12;
	root.add(blade);
	const strutGeo = trackGeo(bag, new THREE.BoxGeometry(0.1, 0.44, 0.24));
	for (const sx of [-0.74, 0.74]) {
		const strut = new THREE.Mesh(strutGeo, darkMat);
		strut.position.set(sx, 1.15, zRear);
		root.add(strut);
	}
	if (spoiler === 'f1') {
		const fin = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.08, 0.48, 1.2)), darkMat);
		fin.position.set(0, 1.24, zRear - 0.75);
		root.add(fin);
	}
}

export function buildPlayerCarRig(
	car: CarDefinition,
	livery: LiveryDefinition,
	bag: ResourceBag,
	hoodDecalTex?: THREE.Texture | null
): PlayerCarRig {
	const root = new THREE.Group();
	const w = car.mesh3D.width;
	const len = car.mesh3D.length;
	const bodyHex = livery.bodyOverride ?? car.mesh3D.bodyHex;
	const accentHex = livery.accentOverride ?? car.mesh3D.accentHex;
	const trimHex = livery.trimOverride ?? car.mesh3D.trimHex;

	const bodyMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({
			color: bodyHex,
			metalness: livery.id === 'stealth' ? 0.28 : 0.72,
			roughness: livery.id === 'stealth' ? 0.65 : 0.22
		})
	);
	const darkMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: trimHex, metalness: 0.45, roughness: 0.55 })
	);
	const glassMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({
			color: 0x0b132b,
			metalness: 0.92,
			roughness: 0.08,
			emissive: accentHex,
			emissiveIntensity: 0.14
		})
	);
	const accentMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: accentHex }));
	const tailMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xff1e42 }));
	const headMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));

	const base = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(w, 0.54, len)), bodyMat);
	base.position.set(0, 0.58, 0);
	root.add(base);

	const hood = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(w * 0.89, 0.34, len * 0.39)),
		bodyMat
	);
	hood.position.set(0, 0.76, -len * 0.27);
	hood.rotation.x = 0.14;
	root.add(hood);

	if (hoodDecalTex) {
		const decal = new THREE.Mesh(
			trackGeo(bag, new THREE.PlaneGeometry(w * 0.62, 0.8)),
			trackMat(
				bag,
				new THREE.MeshBasicMaterial({
					map: hoodDecalTex,
					transparent: true,
					opacity: 0.88,
					depthWrite: false
				})
			)
		);
		decal.rotation.x = -Math.PI * 0.5 + 0.14;
		decal.position.set(0, 0.945, -len * 0.26);
		root.add(decal);
	}

	const splitter = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(w + 0.08, 0.12, 0.65)),
		darkMat
	);
	splitter.position.set(0, 0.3, -len * 0.48);
	root.add(splitter);

	const cabin = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(w * 0.72, 0.52, len * 0.44)),
		glassMat
	);
	cabin.position.set(0, 1.06, 0.15);
	root.add(cabin);

	const rearDeck = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(w * 0.92, 0.32, len * 0.26)),
		darkMat
	);
	rearDeck.position.set(0, 0.92, len * 0.33);
	root.add(rearDeck);

	addSpoiler(root, car.mesh3D.spoiler, w, len, bodyMat, darkMat, bag);

	// Underglow side rails
	const neonGeo = trackGeo(bag, new THREE.BoxGeometry(0.06, 0.08, len * 0.76));
	for (const sx of [-(w * 0.5 + 0.02), w * 0.5 + 0.02]) {
		const neon = new THREE.Mesh(neonGeo, accentMat);
		neon.position.set(sx, 0.32, 0);
		root.add(neon);
	}

	const tailBar = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(w * 0.91, 0.15, 0.08)),
		tailMat
	);
	tailBar.position.set(0, 0.74, len * 0.5 + 0.01);
	root.add(tailBar);

	const hlGeo = trackGeo(bag, new THREE.BoxGeometry(0.46, 0.14, 0.1));
	const coneGeo = trackGeo(bag, new THREE.ConeGeometry(1.9, 13, 12, 1, true));
	const coneMat = trackMat(
		bag,
		new THREE.MeshBasicMaterial({
			color: 0xbae6fd,
			transparent: true,
			opacity: 0.08,
			side: THREE.DoubleSide,
			depthWrite: false
		})
	);
	for (const hx of [-w * 0.34, w * 0.34]) {
		const hl = new THREE.Mesh(hlGeo, headMat);
		hl.position.set(hx, 0.66, -len * 0.5 - 0.01);
		root.add(hl);
		const cone = new THREE.Mesh(coneGeo, coneMat);
		cone.rotation.x = Math.PI * 0.5;
		cone.position.set(hx, 0.55, -len * 0.5 - 6.4);
		root.add(cone);
	}

	const wheels: THREE.Group[] = [];
	const tireGeo = trackGeo(bag, new THREE.CylinderGeometry(0.42, 0.42, 0.36, 14));
	tireGeo.rotateZ(Math.PI * 0.5);
	const rimGeo = trackGeo(bag, new THREE.CylinderGeometry(0.24, 0.24, 0.38, 8));
	rimGeo.rotateZ(Math.PI * 0.5);
	const tireMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 })
	);
	const wx = w * 0.48;
	const wz = len * 0.3;
	for (const [px, pz] of [
		[-wx, -wz],
		[wx, -wz],
		[-wx - 0.02, wz],
		[wx + 0.02, wz]
	]) {
		const grp = new THREE.Group();
		grp.position.set(px, 0.42, pz);
		grp.add(new THREE.Mesh(tireGeo, tireMat));
		grp.add(new THREE.Mesh(rimGeo, accentMat));
		root.add(grp);
		wheels.push(grp);
	}

	const flameGeo = trackGeo(bag, new THREE.ConeGeometry(0.22, 2.4, 8));
	flameGeo.rotateX(Math.PI * 0.5);
	const flameMat = trackMat(
		bag,
		new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
	);
	const flames: THREE.Mesh[] = [];
	for (const ex of [-0.52, 0.52]) {
		const fl = new THREE.Mesh(flameGeo, flameMat);
		fl.position.set(ex, 0.48, len * 0.5 + 1.1);
		fl.scale.set(0.01, 0.01, 0.01);
		root.add(fl);
		flames.push(fl);
	}

	const shieldBubble = new THREE.Mesh(
		trackGeo(bag, new THREE.SphereGeometry(len * 0.58, 18, 12)),
		trackMat(
			bag,
			new THREE.MeshBasicMaterial({
				color: 0x38bdf8,
				transparent: true,
				opacity: 0.16,
				wireframe: true,
				depthWrite: false
			})
		)
	);
	shieldBubble.scale.set(0.65, 0.42, 1.0);
	shieldBubble.position.set(0, 0.85, 0);
	shieldBubble.visible = false;
	root.add(shieldBubble);

	return { root, wheels, flames, shieldBubble, bodyMat, accentMat, flameMat };
}

export function buildTrafficRig(kind: TrafficKind, colorHex: number, bag: ResourceBag): TrafficRig {
	const root = new THREE.Group();
	const bodyMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.52, roughness: 0.36 })
	);
	const glassMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.22 })
	);
	const tailMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
	const headMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));

	let len = 4.4;
	let width = 2.0;
	let signalLeft: THREE.Mesh | null = null;
	let signalRight: THREE.Mesh | null = null;

	if (kind === 'hauler') {
		len = 8.4;
		width = 2.36;
		const trailer = new THREE.Mesh(
			trackGeo(bag, new THREE.BoxGeometry(width, 2.2, 6.2)),
			trackMat(
				bag,
				new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.55 })
			)
		);
		trailer.position.set(0, 1.65, 0.8);
		root.add(trailer);
		const strip = new THREE.Mesh(
			trackGeo(bag, new THREE.BoxGeometry(width + 0.06, 0.14, 5.8)),
			trackMat(bag, new THREE.MeshBasicMaterial({ color: colorHex }))
		);
		strip.position.set(0, 1.3, 0.8);
		root.add(strip);
		const cab = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(2.15, 1.8, 2.0)), bodyMat);
		cab.position.set(0, 1.3, -3.1);
		root.add(cab);
	} else if (kind === 'suv') {
		len = 4.9;
		width = 2.15;
		const base = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(width, 0.8, len)), bodyMat);
		base.position.set(0, 0.72, 0);
		root.add(base);
		const top = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(1.85, 0.72, 3.0)), glassMat);
		top.position.set(0, 1.42, 0.2);
		root.add(top);
		const sigGeo = trackGeo(bag, new THREE.BoxGeometry(0.24, 0.18, 0.1));
		const sigMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
		signalLeft = new THREE.Mesh(sigGeo, sigMat);
		signalLeft.position.set(-0.92, 0.76, len * 0.5 + 0.05);
		signalLeft.visible = false;
		signalRight = new THREE.Mesh(sigGeo, sigMat);
		signalRight.position.set(0.92, 0.76, len * 0.5 + 0.05);
		signalRight.visible = false;
		root.add(signalLeft, signalRight);
	} else {
		const base = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(width, 0.62, len)), bodyMat);
		base.position.set(0, 0.62, 0);
		root.add(base);
		const top = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(1.62, 0.52, 2.1)), glassMat);
		top.position.set(0, 1.15, 0.1);
		root.add(top);
	}

	const tBar = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(width * 0.82, 0.16, 0.08)),
		tailMat
	);
	tBar.position.set(0, 0.75, len * 0.5 + 0.02);
	root.add(tBar);
	const hBar = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(width * 0.78, 0.14, 0.08)),
		headMat
	);
	hBar.position.set(0, 0.72, -len * 0.5 - 0.02);
	root.add(hBar);

	return { root, kind, signalLeft, signalRight };
}

export function buildCopRig(kind: CopKind, bag: ResourceBag): CopRig {
	const root = new THREE.Group();
	const w = kind === 'swat' ? 2.45 : 2.18;
	const h = kind === 'swat' ? 1.55 : 0.6;
	const len = kind === 'swat' ? 5.6 : 4.8;
	const baseColor = kind === 'swat' ? 0x1e293b : kind === 'blackops' ? 0x090d16 : 0x0b0f1a;
	const baseMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: baseColor, metalness: 0.7, roughness: 0.25 })
	);
	const base = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(w, h, len)), baseMat);
	base.position.set(0, kind === 'swat' ? 1.0 : 0.62, 0);
	root.add(base);

	if (kind === 'cruiser') {
		const doors = new THREE.Mesh(
			trackGeo(bag, new THREE.BoxGeometry(w + 0.04, 0.46, 1.85)),
			trackMat(
				bag,
				new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.35 })
			)
		);
		doors.position.set(0, 0.64, 0.1);
		root.add(doors);
	}
	if (kind !== 'swat') {
		const cabin = new THREE.Mesh(
			trackGeo(bag, new THREE.BoxGeometry(1.66, 0.56, 2.1)),
			trackMat(
				bag,
				new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 })
			)
		);
		cabin.position.set(0, 1.15, 0.1);
		root.add(cabin);
	}
	const bumper = new THREE.Mesh(
		trackGeo(bag, new THREE.BoxGeometry(w - 0.08, 0.36, 0.25)),
		trackMat(
			bag,
			new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 })
		)
	);
	bumper.position.set(0, 0.58, -len * 0.5 - 0.08);
	root.add(bumper);

	const barY = kind === 'swat' ? 1.88 : 1.52;
	const redMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xff1133 }));
	const blueMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0x2288ff }));
	const barGeo = trackGeo(bag, new THREE.BoxGeometry(0.68, 0.18, 0.26));
	const redBar = new THREE.Mesh(barGeo, redMat);
	redBar.position.set(-0.38, barY, 0.05);
	const blueBar = new THREE.Mesh(barGeo, blueMat);
	blueBar.position.set(0.38, barY, 0.05);
	root.add(redBar, blueBar);

	return { root, redBar, blueBar, redMat, blueMat };
}

export function buildBossRig(bag: ResourceBag): BossRig {
	const root = new THREE.Group();
	const bodyMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0xf472b6, metalness: 0.78, roughness: 0.18 })
	);
	const accentMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xfde047 }));
	const darkMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.75, roughness: 0.3 })
	);
	const base = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(2.48, 0.62, 5.1)), bodyMat);
	base.position.set(0, 0.62, 0);
	root.add(base);
	const cabin = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(1.75, 0.56, 2.2)), darkMat);
	cabin.position.set(0, 1.16, 0.1);
	root.add(cabin);
	addSpoiler(root, 'f1', 2.48, 5.1, bodyMat, darkMat, bag);
	const tail = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(2.3, 0.2, 0.12)), accentMat);
	tail.position.set(0, 0.76, 2.58);
	root.add(tail);
	return { root, bodyMat, accentMat };
}

export function buildChopperRig(bag: ResourceBag): ChopperRig {
	const root = new THREE.Group();
	const bodyMat = trackMat(
		bag,
		new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.72, roughness: 0.3 })
	);
	const hull = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(1.8, 1.2, 4.6)), bodyMat);
	root.add(hull);
	const tail = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.42, 0.5, 3.8)), bodyMat);
	tail.position.set(0, 0.2, 3.8);
	root.add(tail);
	const rotor = new THREE.Group();
	rotor.position.set(0, 0.85, -0.2);
	const bladeGeo = trackGeo(bag, new THREE.BoxGeometry(7.6, 0.08, 0.32));
	const bladeMat = trackMat(
		bag,
		new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.7 })
	);
	const b1 = new THREE.Mesh(bladeGeo, bladeMat);
	const b2 = new THREE.Mesh(bladeGeo, bladeMat);
	b2.rotation.y = Math.PI * 0.5;
	rotor.add(b1, b2);
	root.add(rotor);
	const spotlight = new THREE.Mesh(
		trackGeo(bag, new THREE.ConeGeometry(4.2, 16, 16, 1, true)),
		trackMat(
			bag,
			new THREE.MeshBasicMaterial({
				color: 0xe0f2fe,
				transparent: true,
				opacity: 0.14,
				side: THREE.DoubleSide,
				depthWrite: false
			})
		)
	);
	spotlight.position.set(0, -8.4, -0.4);
	root.add(spotlight);
	root.visible = false;
	return { root, rotor, spotlight };
}
