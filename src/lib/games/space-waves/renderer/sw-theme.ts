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
	top: 10px;
	left: 50%;
	transform: translateX(-50%);
	font-size: 9px;
	font-weight: 700;
	letter-spacing: 0.04em;
	color: #e5b96a;
	white-space: nowrap;
	text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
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
.sw-dash-overlay {
	position: absolute;
	inset: 0;
	z-index: 12;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	padding: 16px 20px;
	background: linear-gradient(180deg, rgba(6, 8, 16, 0.36) 0%, rgba(6, 8, 16, 0.62) 100%);
	color: var(--ka-hud-ink, #f4f4f1);
	overflow-y: auto;
	gap: 12px;
}
.sw-dash-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
}
.sw-dash-brand {
	font-size: 18px;
	font-weight: 800;
	letter-spacing: 0.14em;
	color: #f8fafc;
	text-shadow: 0 2px 10px rgba(0, 0, 0, 0.65);
}
.sw-dash-stats {
	display: flex;
	align-items: center;
	gap: 8px;
}
.sw-dash-pill {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	background: var(--ka-hud-panel, rgba(16, 18, 22, 0.88));
	border: 1px solid var(--ka-hud-border, #334155);
	border-radius: 6px;
	padding: 6px 10px;
	font-size: 12px;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
	color: var(--ka-hud-ink, #f4f4f1);
}
.sw-dash-pill-label {
	letter-spacing: 0.06em;
}
.sw-dash-xp-track {
	width: 56px;
	height: 5px;
	background: rgba(255, 255, 255, 0.16);
	border-radius: 3px;
	overflow: hidden;
}
.sw-dash-xp-fill {
	height: 100%;
	background: var(--sw-accent, #68c3c9);
	border-radius: 3px;
}
.sw-dash-gem-btn {
	cursor: pointer;
	padding-right: 6px;
}
.sw-dash-gem-btn:hover {
	border-color: var(--sw-accent, #68c3c9);
}
.sw-dash-plus {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	border-radius: 4px;
	background: var(--sw-accent, #68c3c9);
	color: #0b1120;
	font-weight: 900;
	font-size: 14px;
	line-height: 1;
}
.sw-dash-mid {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
	width: 100%;
	flex: 1;
	min-height: 0;
}
.sw-dash-rail {
	position: relative;
	cursor: pointer;
	width: 72px;
	padding: 12px 8px;
	border-radius: 8px;
	border: 1px solid rgba(255, 255, 255, 0.32);
	background: var(--ka-hud-panel, rgba(16, 18, 22, 0.86));
	color: var(--ka-hud-ink, #f4f4f1);
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	font-size: 11px;
	font-weight: 800;
	letter-spacing: 0.08em;
	flex-shrink: 0;
}
.sw-dash-rail:hover {
	border-color: var(--sw-accent, #68c3c9);
}
.sw-dash-rail-icon {
	width: 28px;
	height: 28px;
	display: block;
}
.sw-dash-gift-dot {
	position: absolute;
	top: 6px;
	right: 6px;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: #e5b96a;
}
.sw-dash-center {
	flex: 1;
	max-width: 720px;
	margin: 0 auto;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 14px;
}
.sw-dash-heading {
	margin: 0;
	font-size: clamp(18px, 2.4vw, 26px);
	font-weight: 800;
	letter-spacing: 0.1em;
	text-align: center;
	color: #ffffff;
	text-shadow: 0 2px 12px rgba(0, 0, 0, 0.65);
}
.sw-dash-cards {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
	width: 100%;
}
.sw-mode-card {
	background: var(--ka-hud-panel, rgba(16, 18, 22, 0.88));
	border: 1px solid rgba(255, 255, 255, 0.22);
	border-top: 2px solid var(--sw-accent, #68c3c9);
	border-radius: 8px;
	padding: 16px 14px;
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
	gap: 10px;
	min-height: 218px;
}
.sw-mode-title {
	font-size: 16px;
	font-weight: 800;
	letter-spacing: 0.08em;
	color: var(--ka-hud-ink, #f4f4f1);
}
.sw-mode-icon {
	width: 40px;
	height: 40px;
	display: block;
}
.sw-mode-hero {
	font-size: 32px;
	font-weight: 900;
	letter-spacing: 0.02em;
	line-height: 1.1;
	color: var(--sw-accent, #68c3c9);
	font-variant-numeric: tabular-nums;
}
.sw-mode-desc {
	font-size: 11px;
	line-height: 1.35;
	color: var(--ka-hud-secondary, #b5b5ae);
	min-height: 30px;
}
.sw-mode-actions {
	width: 100%;
	margin-top: auto;
	display: flex;
	flex-direction: column;
	gap: 6px;
}
.sw-mode-sec-btn,
.sw-mode-start-btn {
	cursor: pointer;
	width: 100%;
	border-radius: 5px;
	padding: 8px 10px;
	font-size: 12px;
	font-weight: 800;
	letter-spacing: 0.06em;
}
.sw-mode-sec-btn {
	background: transparent;
	border: 1px solid var(--ka-hud-border, #475569);
	color: var(--ka-hud-ink, #f4f4f1);
}
.sw-mode-sec-btn:hover {
	border-color: var(--sw-accent, #68c3c9);
}
.sw-mode-start-btn {
	background: #f4f4f1;
	border: 1px solid #ffffff;
	color: #111318;
}
[data-theme='day'] .sw-mode-start-btn {
	background: #141413;
	border-color: #141413;
	color: #f4f4f1;
}
.sw-mode-start-btn:hover {
	background: var(--sw-accent, #68c3c9);
	border-color: var(--sw-accent, #68c3c9);
	color: #0b1120;
}
.sw-race-diff-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	border: 1px solid var(--ka-hud-border, #475569);
	border-radius: 5px;
	padding: 2px;
}
.sw-diff-arrow {
	cursor: pointer;
	background: transparent;
	border: none;
	color: var(--ka-hud-ink, #f4f4f1);
	font-size: 12px;
	font-weight: 800;
	padding: 4px 8px;
}
.sw-diff-label {
	font-size: 11px;
	font-weight: 800;
	letter-spacing: 0.08em;
	color: var(--ka-hud-ink, #f4f4f1);
}
.sw-dash-bottom {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12px;
}
.sw-dash-bottom-btn {
	cursor: pointer;
	min-width: 140px;
	padding: 9px 18px;
	border-radius: 6px;
	border: 1px solid rgba(255, 255, 255, 0.28);
	background: var(--ka-hud-panel, rgba(16, 18, 22, 0.88));
	color: var(--ka-hud-ink, #f4f4f1);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	font-size: 12px;
	font-weight: 800;
	letter-spacing: 0.08em;
}
.sw-dash-bottom-btn:hover {
	border-color: var(--sw-accent, #68c3c9);
}
.sw-dash-bottom-icon {
	width: 18px;
	height: 18px;
	display: block;
}
.sw-preview-stage {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 14px 12px;
	border-radius: 6px;
	background: rgba(8, 12, 22, 0.72);
	border: 1px solid var(--ka-border, #2c2c28);
}
.sw-preview-canvas {
	display: block;
}
.sw-preview-caption {
	font-size: 11px;
	font-weight: 800;
	letter-spacing: 0.08em;
	text-align: center;
	color: #f4f4f1;
}
.sw-cos-overlay {
	position: absolute;
	inset: 0;
	z-index: 14;
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 16px 20px;
	background: linear-gradient(180deg, rgba(10, 14, 24, 0.84) 0%, rgba(10, 14, 24, 0.94) 100%);
	color: #f4f4f1;
	overflow: hidden;
}
.sw-cos-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
}
.sw-cos-icon-btn {
	cursor: pointer;
	width: 38px;
	height: 38px;
	border-radius: 6px;
	border: 1px solid rgba(255, 255, 255, 0.45);
	background: rgba(16, 20, 30, 0.85);
	color: #f8fafc;
	font-size: 16px;
	font-weight: 800;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	padding: 6px;
}
.sw-cos-icon-btn:hover {
	border-color: var(--sw-accent, #68c3c9);
}
.sw-cos-icon-btn img {
	width: 22px;
	height: 22px;
	display: block;
}
.sw-cos-title {
	margin: 0;
	font-size: 22px;
	font-weight: 800;
	letter-spacing: 0.12em;
	color: #ffffff;
}
.sw-cos-body {
	flex: 1;
	min-height: 0;
	display: grid;
	grid-template-columns: 220px minmax(0, 1fr);
	gap: 18px;
	align-items: start;
}
.sw-cos-preview-col {
	display: flex;
	flex-direction: column;
	gap: 10px;
	position: sticky;
	top: 0;
}
.sw-cos-grid-col {
	min-height: 0;
	height: 100%;
	display: flex;
	flex-direction: column;
	gap: 12px;
}
.sw-cos-tabs {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 6px;
}
.sw-cos-tab {
	cursor: pointer;
	border-radius: 5px;
	border: 1px solid rgba(255, 255, 255, 0.4);
	background: rgba(18, 22, 32, 0.72);
	color: #e2e8f0;
	padding: 9px 10px;
	font-size: 12px;
	font-weight: 800;
	letter-spacing: 0.05em;
}
.sw-cos-tab-active {
	background: #ffffff;
	border-color: #ffffff;
	color: #0f172a;
}
.sw-cos-grid {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
	gap: 8px;
	padding-right: 4px;
	align-content: start;
}
.sw-cos-tile {
	position: relative;
	cursor: pointer;
	aspect-ratio: 1;
	border-radius: 6px;
	border: 1px solid rgba(255, 255, 255, 0.24);
	background: rgba(255, 255, 255, 0.08);
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 4px;
	padding: 6px;
	color: #ffffff;
}
.sw-cos-tile-shop {
	aspect-ratio: auto;
	min-height: 82px;
}
.sw-cos-tile:hover {
	border-color: var(--sw-accent, #68c3c9);
	background: rgba(255, 255, 255, 0.14);
}
.sw-cos-tile-equipped {
	border: 2px solid #ffffff;
	background: rgba(255, 255, 255, 0.2);
}
.sw-cos-tile-locked {
	opacity: 0.5;
}
.sw-cos-tile-img,
.sw-cos-swatch-canvas {
	width: 44px;
	height: 44px;
	display: block;
}
.sw-cos-color-swatch {
	width: 40px;
	height: 40px;
	border-radius: 4px;
	border: 1px solid rgba(255, 255, 255, 0.4);
	display: block;
}
.sw-cos-star {
	position: absolute;
	top: 2px;
	right: 4px;
	font-size: 11px;
	color: #fde047;
	line-height: 1;
}
.sw-cos-lv {
	position: absolute;
	bottom: 2px;
	left: 50%;
	transform: translateX(-50%);
	font-size: 9px;
	font-weight: 800;
	letter-spacing: 0.04em;
	color: #e2e8f0;
	background: rgba(15, 23, 42, 0.85);
	padding: 1px 4px;
	border-radius: 3px;
	white-space: nowrap;
}
.sw-cos-price {
	font-size: 11px;
	font-weight: 800;
	font-variant-numeric: tabular-nums;
	color: #f8fafc;
}
.sw-toast {
	position: absolute;
	top: 56px;
	left: 50%;
	transform: translateX(-50%);
	z-index: 30;
	background: rgba(16, 20, 30, 0.96);
	border: 1px solid #e5b96a;
	color: #fef08a;
	padding: 8px 16px;
	border-radius: 6px;
	font-size: 12px;
	font-weight: 800;
	letter-spacing: 0.05em;
	pointer-events: none;
	white-space: nowrap;
}
@media (max-width: 720px) {
	.sw-cos-overlay {
		padding: 10px 12px;
		gap: 10px;
	}
	.sw-cos-body {
		grid-template-columns: 1fr;
		overflow-y: auto;
	}
	.sw-cos-preview-col {
		position: static;
	}
}
.sw-theme-grid {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 6px;
}
.sw-theme-chip {
	cursor: pointer;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 7px 9px;
	border-radius: 5px;
	border: 1px solid var(--ka-border, #2c2c28);
	background: var(--ka-subtle, #242421);
	color: var(--ka-ink, #f4f4f1);
	font-size: 11px;
	font-weight: 700;
}
.sw-theme-chip-active {
	border-color: var(--sw-accent, #68c3c9);
	box-shadow: inset 0 0 0 1px var(--sw-accent, #68c3c9);
}
.sw-theme-swatch {
	width: 18px;
	height: 18px;
	border-radius: 3px;
	border: 1px solid rgba(255, 255, 255, 0.3);
	flex-shrink: 0;
}
.sw-wheel-stage {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	padding-top: 14px;
}
.sw-wheel-pointer {
	position: absolute;
	top: 2px;
	left: 50%;
	margin-left: -9px;
	width: 0;
	height: 0;
	border-left: 9px solid transparent;
	border-right: 9px solid transparent;
	border-top: 16px solid #fde047;
	z-index: 2;
}
.sw-wheel-rotor {
	display: flex;
	align-items: center;
	justify-content: center;
	will-change: transform;
}
.sw-pause-title {
	margin: 0;
	font-size: 18px;
	font-weight: 800;
	letter-spacing: 0.08em;
	text-align: center;
}
.sw-pause-bar {
	position: relative;
	width: 100%;
	height: 24px;
	background: var(--ka-hud-track, #2c2c28);
	border: 1px solid var(--ka-border, #3f3f3a);
	border-radius: 5px;
	overflow: hidden;
}
.sw-pause-bar-fill {
	height: 100%;
	background: #255387;
}
.sw-pause-bar-label {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	font-weight: 800;
	color: #f8fafc;
	font-variant-numeric: tabular-nums;
}
.sw-pause-resume {
	width: 100%;
	padding: 10px 14px;
	font-size: 14px;
	font-weight: 800;
}
.sw-pause-grid {
	width: 100%;
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 6px;
}
@media (max-width: 720px) {
	.sw-dash-overlay {
		padding: 10px 12px;
	}
	.sw-dash-mid {
		flex-direction: column;
		gap: 12px;
		padding: 6px 0;
	}
	.sw-dash-rail {
		flex-direction: row;
		width: auto;
		padding: 6px 12px;
	}
	.sw-dash-cards {
		grid-template-columns: 1fr;
		gap: 8px;
	}
	.sw-mode-card {
		min-height: 0;
		padding: 10px 12px;
		gap: 6px;
	}
	.sw-mode-icon {
		width: 28px;
		height: 28px;
	}
	.sw-mode-hero {
		font-size: 24px;
	}
	.sw-mode-desc {
		min-height: 0;
	}
	.sw-dash-bottom-btn {
		min-width: 116px;
		padding: 7px 12px;
	}
}
@media (max-height: 460px) {
	.sw-dash-overlay {
		padding: 8px 14px;
		gap: 6px;
	}
	.sw-dash-heading {
		font-size: 16px;
	}
	.sw-mode-card {
		min-height: 0;
		padding: 8px 10px;
		gap: 4px;
	}
	.sw-mode-icon {
		width: 26px;
		height: 26px;
	}
	.sw-mode-hero {
		font-size: 22px;
	}
	.sw-mode-desc {
		display: none;
	}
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
