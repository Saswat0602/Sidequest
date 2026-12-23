import type { TextureSource } from 'pixi.js';

const counts = { renderers: 0, textureSources: 0, observers: 0, voices: 0, worlds: 0 };
const contexts = new Set<WeakRef<WebGLRenderingContext>>();
const frames = new Set<number>();
let enabled = false;

export function readRuntimeResources() {
	let live = 0;
	for (const ref of contexts) {
		const gl = ref.deref();
		if (!gl) contexts.delete(ref);
		else if (!gl.isContextLost()) live++;
	}
	return { ...counts, contexts: live, frames: frames.size };
}

declare global {
	interface Window {
		sideQuestResources?: typeof readRuntimeResources;
	}
}

export function enableResourceTracking() {
	enabled = true;
	window.sideQuestResources = readRuntimeResources;
}

export function changeResource(kind: keyof typeof counts, amount: 1 | -1) {
	if (enabled) counts[kind] += amount;
}

export function trackContext(gl: WebGLRenderingContext) {
	if (enabled) contexts.add(new WeakRef(gl));
}

export function trackTexture(source: TextureSource) {
	if (!enabled) return;
	counts.textureSources++;
	source.once('destroy', () => {
		counts.textureSources--;
	});
}

export function trackVoice(source: AudioScheduledSourceNode) {
	if (!enabled) return;
	counts.voices++;
	source.addEventListener(
		'ended',
		() => {
			counts.voices--;
		},
		{ once: true }
	);
}

export function requestGameFrame(callback: FrameRequestCallback) {
	const id = requestAnimationFrame(callback);
	if (enabled) frames.add(id);
	return id;
}

export function retireGameFrame(id: number) {
	if (enabled) frames.delete(id);
}

export function observeGameTheme(callback: MutationCallback) {
	if (typeof MutationObserver === 'undefined') return null;
	const observer = new MutationObserver(callback);
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
	changeResource('observers', 1);
	return () => {
		observer.disconnect();
		changeResource('observers', -1);
	};
}
