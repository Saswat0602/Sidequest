const STYLE_ID = 'nebula-dash-aerospace-theme';

const NEBULA_THEME_CSS = `
.nd-scope {
	--nd-bg: linear-gradient(180deg, rgba(7, 19, 36, 0.42) 0%, rgba(7, 16, 30, 0.72) 100%);
	--nd-bg-solid: rgba(7, 16, 30, 0.84);
	--nd-panel: rgba(11, 24, 42, 0.90);
	--nd-panel-elev: rgba(15, 31, 52, 0.94);
	--nd-card: rgba(16, 33, 55, 0.86);
	--nd-card-hover: rgba(23, 46, 74, 0.94);
	--nd-stage-a: #16314f;
	--nd-stage-b: #08121f;
	--nd-border: rgba(112, 186, 224, 0.22);
	--nd-border-strong: rgba(83, 199, 214, 0.62);
	--nd-ink: #f0f6fb;
	--nd-ink-2: #a5c0d6;
	--nd-muted: #7594b0;
	--nd-cyan: #53c7d6;
	--nd-cyan-dim: rgba(83, 199, 214, 0.14);
	--nd-amber: #efb64e;
	--nd-amber-dim: rgba(239, 182, 78, 0.14);
	--nd-green: #45c88b;
	--nd-red: #ea6875;
	--nd-cta-bg: #14808c;
	--nd-cta-hover: #1898a6;
	--nd-cta-ink: #f4fcff;
	--nd-disabled-bg: rgba(255, 255, 255, 0.05);
	--nd-disabled-border: rgba(148, 179, 206, 0.14);
	--nd-disabled-ink: #728da6;
	--nd-track: rgba(255, 255, 255, 0.10);
	--nd-grid: rgba(83, 199, 214, 0.08);
}
[data-theme='day'] .nd-scope {
	--nd-bg: linear-gradient(180deg, rgba(226, 238, 248, 0.46) 0%, rgba(206, 224, 240, 0.76) 100%);
	--nd-bg-solid: rgba(226, 234, 242, 0.86);
	--nd-panel: rgba(244, 249, 253, 0.94);
	--nd-panel-elev: rgba(255, 255, 255, 0.96);
	--nd-card: rgba(255, 255, 255, 0.90);
	--nd-card-hover: rgba(235, 244, 252, 0.98);
	--nd-stage-a: #152b44;
	--nd-stage-b: #0b1624;
	--nd-border: rgba(18, 42, 68, 0.16);
	--nd-border-strong: rgba(14, 118, 130, 0.62);
	--nd-ink: #0e1e30;
	--nd-ink-2: #3a5570;
	--nd-muted: #5b7690;
	--nd-cyan: #0d7480;
	--nd-cyan-dim: rgba(13, 116, 128, 0.12);
	--nd-amber: #9e650d;
	--nd-amber-dim: rgba(158, 101, 13, 0.12);
	--nd-green: #187a4e;
	--nd-red: #b82d3b;
	--nd-cta-bg: #0e7682;
	--nd-cta-hover: #0a5f69;
	--nd-cta-ink: #ffffff;
	--nd-disabled-bg: rgba(15, 27, 40, 0.05);
	--nd-disabled-border: rgba(15, 27, 40, 0.12);
	--nd-disabled-ink: #6d849a;
	--nd-track: rgba(15, 27, 40, 0.11);
	--nd-grid: rgba(13, 116, 128, 0.09);
}
.nd-dash {
	position: relative;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	width: 100%;
	height: 100%;
	padding: 16px 20px;
	gap: 14px;
	overflow-y: auto;
	color: var(--nd-ink);
}
.nd-dash-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
	flex-shrink: 0;
}
.nd-dash-mid {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
	flex: 1 0 auto;
}
.nd-dash-rail {
	position: relative;
	cursor: pointer;
	width: 82px;
	padding: 14px 8px;
	border-radius: 8px;
	border: 1px solid var(--nd-border);
	background: var(--nd-panel);
	color: var(--nd-ink);
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	font-family: ui-monospace, SFMono-Regular, monospace;
	font-size: 10px;
	font-weight: 800;
	letter-spacing: 0.08em;
	flex-shrink: 0;
	transition: border-color 140ms ease, background-color 140ms ease;
}
.nd-dash-rail:hover {
	border-color: var(--nd-cyan);
	background: var(--nd-card-hover);
}
.nd-dash-dot {
	position: absolute;
	top: 6px;
	right: 6px;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--nd-amber);
}
.nd-dash-center {
	flex: 1;
	max-width: 790px;
	margin: 0 auto;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 14px;
	min-width: 0;
}
.nd-dash-cards {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
	width: 100%;
}
.nd-mode-card {
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
	gap: 10px;
	border-radius: 10px;
	border: 1px solid var(--nd-border);
	border-top: 2px solid var(--nd-cyan);
	background: var(--nd-card);
	padding: 16px 14px;
	min-height: 224px;
	transition: border-color 140ms ease, background-color 140ms ease;
}
.nd-mode-card:hover {
	background: var(--nd-card-hover);
}
.nd-mode-card-boss {
	border-top-color: var(--nd-red);
}
.nd-mode-card-daily {
	border-top-color: var(--nd-amber);
}
.nd-dash-bottom {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	flex-wrap: wrap;
	flex-shrink: 0;
	border-top: 1px solid var(--nd-border);
	padding-top: 10px;
}
@media (max-width: 820px) {
	.nd-dash {
		justify-content: flex-start;
		padding: 12px 14px;
		gap: 12px;
	}
	.nd-dash-mid {
		flex: 0 0 auto;
		align-items: stretch;
	}
	.nd-dash-rail {
		display: none;
	}
	.nd-dash-cards {
		grid-template-columns: 1fr;
		gap: 10px;
	}
	.nd-mode-card {
		min-height: auto;
		padding: 14px 12px;
	}
}
.nd-shell.hidden {
	display: none;
}
.nd-shell {
	display: grid;
	grid-template-rows: auto minmax(0, 1fr) auto;
	width: 100%;
	max-width: 1320px;
	max-height: min(94vh, 760px);
	background: var(--nd-panel);
	border: 1px solid var(--nd-border);
	color: var(--nd-ink);
	overflow: hidden;
	box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
}
.nd-header {
	background: var(--nd-panel-elev);
	border-bottom: 1px solid var(--nd-border);
}
.nd-body {
	overflow-y: auto;
	min-height: 0;
}
.nd-footer {
	background: var(--nd-panel-elev);
	border-top: 1px solid var(--nd-border);
}
.nd-stage {
	position: relative;
	background:
		linear-gradient(var(--nd-grid) 1px, transparent 1px),
		linear-gradient(90deg, var(--nd-grid) 1px, transparent 1px),
		radial-gradient(circle at 50% 44%, var(--nd-stage-a) 0%, var(--nd-stage-b) 72%);
	background-size: 28px 28px, 28px 28px, 100% 100%;
	border: 1px solid rgba(138, 178, 212, 0.22);
	color: #eef4f8;
	overflow: hidden;
}
.nd-stage::before,
.nd-stage::after {
	content: '';
	position: absolute;
	inset: 8px;
	pointer-events: none;
}
.nd-stage::before {
	border-top: 1px solid rgba(83, 199, 214, 0.35);
	border-left: 1px solid rgba(83, 199, 214, 0.35);
	width: 18px;
	height: 18px;
}
.nd-stage::after {
	left: auto;
	top: auto;
	border-right: 1px solid rgba(83, 199, 214, 0.35);
	border-bottom: 1px solid rgba(83, 199, 214, 0.35);
	width: 18px;
	height: 18px;
}
.nd-ship-float {
	animation: nd-hover 3.6s ease-in-out infinite;
	filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.65));
}
@keyframes nd-hover {
	0%, 100% { transform: translateY(0px); }
	50% { transform: translateY(-5px); }
}
@media (prefers-reduced-motion: reduce) {
	.nd-ship-float { animation: none; }
}
.nd-card {
	background: var(--nd-card);
	border: 1px solid var(--nd-border);
	transition: border-color 140ms ease, background-color 140ms ease;
}
.nd-card:hover {
	background: var(--nd-card-hover);
	border-color: var(--nd-border-strong);
}
.nd-card-inspected {
	background: var(--nd-card-hover);
}
.nd-shard-pill {
	background: var(--nd-amber-dim);
	border: 1px solid rgba(239, 182, 78, 0.35);
	color: var(--nd-amber);
}
[data-theme='day'] .nd-shard-pill {
	background: rgba(255, 250, 240, 0.94);
	border: 1px solid rgba(158, 101, 13, 0.45);
	color: #7c4d08;
}
.nd-tab {
	border: 1px solid var(--nd-border);
	background: transparent;
	color: var(--nd-ink-2);
	transition: all 140ms ease;
}
.nd-tab:hover {
	color: var(--nd-ink);
	border-color: var(--nd-border-strong);
}
.nd-tab-active {
	border-color: var(--nd-cyan);
	background: var(--nd-cyan-dim);
	color: var(--nd-cyan);
}
.nd-btn {
	border: 1px solid var(--nd-border);
	background: var(--nd-panel-elev);
	color: var(--nd-ink);
	transition: border-color 130ms ease, background-color 130ms ease, color 130ms ease;
}
.nd-btn:hover:not(:disabled) {
	border-color: var(--nd-border-strong);
	background: var(--nd-card-hover);
}
.nd-btn:disabled {
	background: var(--nd-disabled-bg);
	border-color: var(--nd-disabled-border);
	color: var(--nd-disabled-ink);
	cursor: not-allowed;
}
.nd-btn-primary {
	border: 1px solid var(--nd-cyan);
	background: var(--nd-cta-bg);
	color: var(--nd-cta-ink);
	transition: background-color 130ms ease;
}
.nd-btn-primary:hover:not(:disabled) {
	background: var(--nd-cta-hover);
}
.nd-btn-primary:disabled {
	background: var(--nd-disabled-bg);
	border-color: var(--nd-disabled-border);
	color: var(--nd-disabled-ink);
	cursor: not-allowed;
}
.nd-track {
	background: var(--nd-track);
	overflow: hidden;
}
.nd-dock-slot {
	background: var(--nd-card);
	border: 1px solid var(--nd-border);
}
.nd-pip {
	border: 1px solid var(--nd-border);
	background: var(--nd-track);
}
.nd-pip-filled {
	background: var(--nd-cyan);
	border-color: var(--nd-cyan);
}
`;

let refCount = 0;

export function mountNebulaTheme(): () => void {
	if (typeof document === 'undefined') return () => {};
	refCount += 1;
	if (!document.getElementById(STYLE_ID)) {
		const style = document.createElement('style');
		style.id = STYLE_ID;
		style.textContent = NEBULA_THEME_CSS;
		document.head.appendChild(style);
	}
	return () => {
		refCount = Math.max(0, refCount - 1);
		if (refCount === 0) {
			document.getElementById(STYLE_ID)?.remove();
		}
	};
}
