export type RenderQualityTier = 'low' | 'medium' | 'high';

export interface RenderQualityProfile {
	readonly tier: RenderQualityTier;
	readonly directionalShadows: boolean;
	readonly shadowMapSize: number;
	readonly textureAnisotropy: number;
	readonly maxDpr: number;
}

const QUALITY_PROFILES: Record<RenderQualityTier, RenderQualityProfile> = {
	low: {
		tier: 'low',
		directionalShadows: false,
		shadowMapSize: 0,
		textureAnisotropy: 1,
		maxDpr: 1.5
	},
	medium: {
		tier: 'medium',
		directionalShadows: false,
		shadowMapSize: 512,
		textureAnisotropy: 2,
		maxDpr: 2
	},
	high: {
		tier: 'high',
		directionalShadows: true,
		shadowMapSize: 1024,
		textureAnisotropy: 4,
		maxDpr: 2
	}
};

/**
 * Selects Low / Medium / High 3D quality tier automatically from pointer capability,
 * hardware core count, and viewport size so coarse/low-core devices skip shadow map passes.
 */
export function resolveRenderQualityTier(explicitTier?: RenderQualityTier): RenderQualityTier {
	if (explicitTier) return explicitTier;
	if (typeof window === 'undefined') return 'high';
	const isCoarse =
		typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
	const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 4) : 4;
	const shortEdge = Math.min(window.innerWidth || 1280, window.innerHeight || 720);
	if (isCoarse || cores <= 2 || shortEdge <= 600) {
		return 'low';
	}
	if (cores <= 4) {
		return 'medium';
	}
	return 'high';
}

export function getRenderQualityProfile(explicitTier?: RenderQualityTier): RenderQualityProfile {
	return QUALITY_PROFILES[resolveRenderQualityTier(explicitTier)];
}
