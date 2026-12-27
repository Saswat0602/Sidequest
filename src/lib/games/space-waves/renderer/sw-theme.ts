const STYLE_ID = 'sw-scoped-styles';

const SW_CSS = `
.sw-root {
	position: relative;
	width: 100%;
	height: 100%;
	overflow: hidden;
	user-select: none;
	-webkit-user-select: none;
	touch-action: none;
	font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
	color: var(--ka-ink, #f4f4f1);
}
.sw-hud {
	position: absolute;
	inset: 0;
	pointer-events: none;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	padding: 12px 16px;
}
.sw-hud-top {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}
@media (max-width: 600px) {
	.sw-hud {
		padding: 8px 10px;
	}
	.sw-hud-group {
		gap: 6px;
	}
	.sw-chip,
	.sw-btn {
		padding: 4px 8px;
		font-size: 11px;
	}
	.sw-level-chip {
		display: none;
	}
	.sw-progress-wrap {
		min-width: 72px;
	}
}
.sw-hud-group {
	display: flex;
	align-items: center;
	gap: 10px;
}
.sw-chip {
	pointer-events: none;
	background: var(--ka-hud-panel, rgba(20, 20, 19, 0.9));
	border: 1px solid var(--ka-hud-border, #2c2c28);
	padding: 5px 10px;
	border-radius: 4px;
	font-size: 12px;
	font-weight: 600;
	letter-spacing: 0.04em;
	font-variant-numeric: tabular-nums;
	color: var(--ka-hud-ink, #f4f4f1);
	white-space: nowrap;
}
.sw-chip-muted {
	color: var(--ka-hud-secondary, #b5b5ae);
}
.sw-progress-wrap {
	flex: 1;
	max-width: 340px;
	display: flex;
	flex-direction: column;
	gap: 4px;
}
.sw-progress-track {
	position: relative;
	width: 100%;
	height: 6px;
	background: var(--ka-hud-track, #2c2c28);
	border: 1px solid var(--ka-hud-border, #2c2c28);
	border-radius: 2px;
	overflow: visible;
}
.sw-progress-fill {
	height: 100%;
	width: 0%;
	background: #255387;
	border-radius: 1px;
}
.sw-pb-marker {
	position: absolute;
	top: -4px;
	bottom: -4px;
	width: 2px;
	margin-left: -1px;
	background: #e5b96a;
	z-index: 3;
	pointer-events: none;
}
.sw-pb-label {
	position: absolute;
	top: -15px;
	left: 50%;
	transform: translateX(-50%);
	font-size: 9px;
	font-weight: 700;
	letter-spacing: 0.04em;
	color: #e5b96a;
	white-space: nowrap;
	text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
}
.sw-race-dot {
	position: absolute;
	top: -3px;
	width: 10px;
	height: 10px;
	margin-left: -5px;
	border-radius: 50%;
	background: #94a3b8;
	border: 1px solid #0f172a;
}
.sw-race-dot-player {
	background: #68c3c9;
	width: 12px;
	height: 12px;
	top: -4px;
	margin-left: -6px;
	z-index: 2;
}
.sw-hud-bottom {
	display: flex;
	align-items: flex-end;
	justify-content: space-between;
	gap: 10px;
}
.sw-btn {
	pointer-events: auto;
	cursor: pointer;
	background: var(--ka-surface, #1a1a18);
	color: var(--ka-ink, #f4f4f1);
	border: 1px solid var(--ka-border, #2c2c28);
	border-radius: 4px;
	padding: 6px 12px;
	font-size: 12px;
	font-weight: 600;
	letter-spacing: 0.03em;
}
.sw-btn:hover {
	background: var(--ka-subtle, #242421);
}
.sw-btn-accent {
	background: #255387;
	border-color: #3669a3;
	color: #f4f4f1;
}
.sw-btn-accent:hover {
	background: #2e639e;
}
.sw-btn-flag-add {
	border-color: var(--ka-sage-border, #1f6e4a);
	background: var(--ka-sage-bg, rgba(22, 38, 30, 0.9));
	color: var(--ka-sage-ink, #86cba6);
}
.sw-btn-flag-del {
	border-color: var(--ka-warn-border, #7f1d1d);
	background: var(--ka-warn-bg, rgba(42, 23, 22, 0.9));
	color: var(--ka-warn-ink, #e88d89);
}
.sw-ready-hint {
	pointer-events: none;
	align-self: center;
	background: var(--ka-hud-panel, rgba(20, 20, 19, 0.9));
	border: 1px solid var(--ka-hud-border, #2c2c28);
	color: var(--ka-hud-ink, #f4f4f1);
	padding: 8px 16px;
	border-radius: 4px;
	font-size: 13px;
	font-weight: 600;
	letter-spacing: 0.05em;
}
.sw-overlay {
	position: absolute;
	inset: 0;
	background: var(--ka-hud-scrim, rgba(12, 12, 11, 0.78));
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 16px;
	z-index: 10;
}
.sw-panel {
	width: 100%;
	max-width: 760px;
	max-height: 92%;
	overflow-y: auto;
	background: var(--ka-surface, #1a1a18);
	border: 1px solid var(--ka-border, #2c2c28);
	border-radius: 6px;
	padding: 18px 20px;
	color: var(--ka-ink, #f4f4f1);
	display: flex;
	flex-direction: column;
	gap: 14px;
}
.sw-panel-narrow {
	max-width: 400px;
}
.sw-panel-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	padding-bottom: 10px;
	border-bottom: 1px solid var(--ka-border, #2c2c28);
}
.sw-title {
	margin: 0;
	font-size: 18px;
	font-weight: 700;
	letter-spacing: 0.02em;
}
.sw-subtitle {
	margin: 0;
	font-size: 12px;
	color: var(--ka-ink-secondary, #b5b5ae);
}
.sw-tabs {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}
.sw-tab-active {
	background: #255387;
	border-color: #3669a3;
	color: #f4f4f1;
}
.sw-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
	gap: 8px;
}
.sw-level-card {
	cursor: pointer;
	text-align: left;
	background: var(--ka-subtle, #242421);
	border: 1px solid var(--ka-border, #2c2c28);
	border-radius: 4px;
	padding: 10px;
	color: var(--ka-ink, #f4f4f1);
	display: flex;
	flex-direction: column;
	gap: 4px;
}
.sw-level-card:hover {
	border-color: #255387;
}
.sw-level-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px;
}
.sw-level-badge {
	width: 22px;
	height: 22px;
	display: block;
}
.sw-level-name {
	font-size: 13px;
	font-weight: 600;
}
.sw-level-meta {
	font-size: 11px;
	color: var(--ka-ink-secondary, #b5b5ae);
	font-variant-numeric: tabular-nums;
}
.sw-actions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
.sw-stat-row {
	display: flex;
	justify-content: space-between;
	padding: 6px 0;
	border-top: 1px solid var(--ka-border, #2c2c28);
	font-size: 13px;
	font-variant-numeric: tabular-nums;
}
`;

export function injectSpaceWavesStyles(): void {
	if (typeof document === 'undefined') return;
	if (document.getElementById(STYLE_ID)) return;
	const style = document.createElement('style');
	style.id = STYLE_ID;
	style.textContent = SW_CSS;
	document.head.appendChild(style);
}

export function blurButton(el: HTMLElement): void {
	if (typeof el.blur === 'function') el.blur();
}
