const STYLE_ID = 'nebula-dash-aerospace-theme';

const NEBULA_THEME_CSS = `
.nd-scope {
	--nd-bg: rgba(7, 11, 18, 0.82);
	--nd-panel: #0e141f;
	--nd-panel-elev: #131b29;
	--nd-card: #121a26;
	--nd-card-hover: #182334;
	--nd-stage-a: #121e2f;
	--nd-stage-b: #080c13;
	--nd-border: rgba(138, 178, 212, 0.16);
	--nd-border-strong: rgba(83, 199, 214, 0.48);
	--nd-ink: #eef4f8;
	--nd-ink-2: #9db2c6;
	--nd-muted: #6c849b;
	--nd-cyan: #53c7d6;
	--nd-cyan-dim: rgba(83, 199, 214, 0.12);
	--nd-amber: #efb64e;
	--nd-amber-dim: rgba(239, 182, 78, 0.12);
	--nd-green: #45c88b;
	--nd-red: #ea6875;
	--nd-cta-bg: #14808c;
	--nd-cta-hover: #1898a6;
	--nd-cta-ink: #f4fcff;
	--nd-disabled-bg: rgba(255, 255, 255, 0.045);
	--nd-disabled-border: rgba(148, 179, 206, 0.12);
	--nd-disabled-ink: #6f859b;
	--nd-track: rgba(255, 255, 255, 0.08);
	--nd-grid: rgba(83, 199, 214, 0.06);
}
[data-theme='day'] .nd-scope {
	--nd-bg: rgba(226, 234, 242, 0.78);
	--nd-panel: #f4f7fa;
	--nd-panel-elev: #ffffff;
	--nd-card: #ffffff;
	--nd-card-hover: #edf3f8;
	--nd-stage-a: #152233;
	--nd-stage-b: #0b111a;
	--nd-border: rgba(18, 36, 56, 0.14);
	--nd-border-strong: rgba(14, 118, 130, 0.5);
	--nd-ink: #0f1b28;
	--nd-ink-2: #41566c;
	--nd-muted: #62778c;
	--nd-cyan: #0d7480;
	--nd-cyan-dim: rgba(13, 116, 128, 0.1);
	--nd-amber: #9e650d;
	--nd-amber-dim: rgba(158, 101, 13, 0.11);
	--nd-green: #187a4e;
	--nd-red: #b82d3b;
	--nd-cta-bg: #0e7682;
	--nd-cta-hover: #0a5f69;
	--nd-cta-ink: #ffffff;
	--nd-disabled-bg: rgba(15, 27, 40, 0.05);
	--nd-disabled-border: rgba(15, 27, 40, 0.12);
	--nd-disabled-ink: #728599;
	--nd-track: rgba(15, 27, 40, 0.1);
	--nd-grid: rgba(83, 199, 214, 0.08);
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
