const STYLE_ID = 'shooter-tactical-theme';

const SHOOTER_CSS = `
.sh-scope {
	--sh-scrim-top: rgba(11, 20, 32, 0.56);
	--sh-scrim-bot: rgba(8, 15, 24, 0.80);
	--sh-panel: rgba(16, 28, 42, 0.90);
	--sh-panel-solid: #112030;
	--sh-card: rgba(21, 36, 52, 0.88);
	--sh-card-hover: rgba(29, 49, 70, 0.94);
	--sh-border: rgba(132, 168, 200, 0.24);
	--sh-border-strong: rgba(229, 169, 76, 0.72);
	--sh-ink: #f1f5f9;
	--sh-ink-2: #a9bfd4;
	--sh-muted: #7893ad;
	--sh-accent: #e5a94c;
	--sh-accent-ink: #121a24;
	--sh-steel: #6da8cf;
	--sh-steel-dim: rgba(109, 168, 207, 0.14);
	--sh-amber-dim: rgba(229, 169, 76, 0.14);
	--sh-danger: #e05a55;
	--sh-sage: #58b888;
	--sh-track: rgba(255, 255, 255, 0.11);
	color: var(--sh-ink);
}
[data-theme='day'] .sh-scope {
	--sh-scrim-top: rgba(232, 239, 246, 0.52);
	--sh-scrim-bot: rgba(214, 226, 238, 0.78);
	--sh-panel: rgba(250, 252, 254, 0.92);
	--sh-panel-solid: #f4f8fb;
	--sh-card: rgba(255, 255, 255, 0.90);
	--sh-card-hover: rgba(237, 244, 250, 0.98);
	--sh-border: rgba(24, 48, 72, 0.18);
	--sh-border-strong: rgba(164, 108, 24, 0.72);
	--sh-ink: #112030;
	--sh-ink-2: #3a526a;
	--sh-muted: #5c758c;
	--sh-accent: #a66a16;
	--sh-accent-ink: #ffffff;
	--sh-steel: #215780;
	--sh-steel-dim: rgba(33, 87, 128, 0.12);
	--sh-amber-dim: rgba(166, 106, 22, 0.12);
	--sh-danger: #b92b27;
	--sh-sage: #1c7049;
	--sh-track: rgba(17, 32, 48, 0.12);
}
.sh-dash.hidden {
	display: none;
}
.sh-dash {
	position: absolute;
	inset: 0;
	z-index: 20;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	gap: 12px;
	padding: 14px 18px;
	background: linear-gradient(180deg, var(--sh-scrim-top) 0%, var(--sh-scrim-bot) 100%);
	overflow-y: auto;
	pointer-events: auto;
}
.sh-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	flex-wrap: wrap;
	flex-shrink: 0;
}
.sh-brand {
	display: flex;
	flex-direction: column;
	gap: 1px;
}
.sh-brand-kicker {
	font-family: ui-monospace, SFMono-Regular, monospace;
	font-size: 10px;
	font-weight: 700;
	letter-spacing: 0.2em;
	color: var(--sh-steel);
	text-transform: uppercase;
}
.sh-brand-title {
	margin: 0;
	font-size: clamp(20px, 2.4vw, 26px);
	font-weight: 800;
	letter-spacing: 0.1em;
	line-height: 1.05;
	color: var(--sh-ink);
}
.sh-wallet-row {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
}
.sh-pill {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	border-radius: 7px;
	border: 1px solid var(--sh-border);
	background: var(--sh-panel);
	padding: 6px 10px;
	font-family: ui-monospace, SFMono-Regular, monospace;
	font-size: 12px;
	font-weight: 700;
	color: var(--sh-ink);
	font-variant-numeric: tabular-nums;
}
.sh-pill-btn {
	cursor: pointer;
	padding-right: 6px;
}
.sh-pill-btn:hover {
	border-color: var(--sh-accent);
}
.sh-xp-track {
	width: 66px;
	height: 5px;
	border-radius: 3px;
	background: var(--sh-track);
	overflow: hidden;
}
.sh-xp-fill {
	height: 100%;
	background: var(--sh-steel);
}
.sh-plus {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	border-radius: 4px;
	background: var(--sh-accent);
	color: var(--sh-accent-ink);
	font-weight: 900;
	font-size: 14px;
	line-height: 1;
}
.sh-mid {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 14px;
	flex: 1 0 auto;
}
.sh-rail {
	position: relative;
	cursor: pointer;
	width: 78px;
	padding: 14px 8px;
	border-radius: 8px;
	border: 1px solid var(--sh-border);
	background: var(--sh-panel);
	color: var(--sh-ink);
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
.sh-rail:hover {
	border-color: var(--sh-accent);
	background: var(--sh-card-hover);
}
.sh-rail-dot {
	position: absolute;
	top: 6px;
	right: 6px;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--sh-accent);
}
.sh-rail-count {
	font-size: 9px;
	color: var(--sh-muted);
}
.sh-center {
	flex: 1;
	max-width: 790px;
	margin: 0 auto;
	display: flex;
	flex-direction: column;
	gap: 12px;
	min-width: 0;
}
.sh-heading {
	margin: 0;
	text-align: center;
	font-size: clamp(16px, 2vw, 21px);
	font-weight: 800;
	letter-spacing: 0.14em;
	text-transform: uppercase;
	color: var(--sh-ink);
}
.sh-sectors {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 10px;
}
.sh-sector-card {
	cursor: pointer;
	display: flex;
	align-items: center;
	gap: 12px;
	border-radius: 8px;
	border: 1px solid var(--sh-border);
	border-top: 2px solid var(--sh-steel);
	background: var(--sh-card);
	padding: 10px 12px;
	text-align: left;
	color: var(--sh-ink);
	transition: border-color 140ms ease, background-color 140ms ease;
}
.sh-sector-card:hover {
	background: var(--sh-card-hover);
	border-color: var(--sh-steel);
}
.sh-sector-selected {
	border: 2px solid var(--sh-accent);
	background: var(--sh-card-hover);
}
.sh-loadout-strip {
	display: flex;
	flex-direction: column;
	gap: 6px;
}
.sh-strip-label {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-family: ui-monospace, SFMono-Regular, monospace;
	font-size: 10px;
	font-weight: 700;
	letter-spacing: 0.12em;
	text-transform: uppercase;
	color: var(--sh-ink-2);
}
.sh-loadout-grid {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 8px;
}
.sh-slot-card {
	cursor: pointer;
	display: flex;
	align-items: center;
	gap: 8px;
	border-radius: 7px;
	border: 1px solid var(--sh-border);
	background: var(--sh-card);
	padding: 8px 10px;
	text-align: left;
	color: var(--sh-ink);
	transition: border-color 140ms ease, background-color 140ms ease;
}
.sh-slot-card:hover {
	background: var(--sh-card-hover);
	border-color: var(--sh-steel);
}
.sh-slot-selected {
	border-color: var(--sh-accent);
	background: var(--sh-amber-dim);
}
.sh-bottom {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	flex-wrap: wrap;
	flex-shrink: 0;
	border-top: 1px solid var(--sh-border);
	padding-top: 10px;
}
.sh-bottom-group {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
}
.sh-btn {
	cursor: pointer;
	min-height: 38px;
	border-radius: 6px;
	border: 1px solid var(--sh-border);
	background: var(--sh-panel);
	padding: 7px 14px;
	font-family: ui-monospace, SFMono-Regular, monospace;
	font-size: 11px;
	font-weight: 700;
	letter-spacing: 0.06em;
	color: var(--sh-ink);
	transition: border-color 140ms ease, background-color 140ms ease;
}
.sh-btn:hover:not(:disabled) {
	border-color: var(--sh-accent);
	background: var(--sh-card-hover);
}
.sh-btn:disabled {
	opacity: 0.48;
	cursor: not-allowed;
}
.sh-btn-active {
	border-color: var(--sh-steel);
	background: var(--sh-steel-dim);
	color: var(--sh-ink);
}
.sh-btn-primary {
	cursor: pointer;
	min-height: 40px;
	border-radius: 6px;
	border: 1px solid var(--sh-accent);
	background: var(--sh-accent);
	padding: 8px 22px;
	font-family: ui-monospace, SFMono-Regular, monospace;
	font-size: 12px;
	font-weight: 800;
	letter-spacing: 0.1em;
	text-transform: uppercase;
	color: var(--sh-accent-ink);
}
.sh-btn-primary:hover:not(:disabled) {
	filter: brightness(1.08);
}
.sh-btn-primary:disabled {
	opacity: 1;
	border-color: var(--sh-border);
	background: rgba(255, 255, 255, 0.06);
	color: var(--sh-muted);
	cursor: not-allowed;
}
[data-theme='day'] .sh-btn-primary:disabled {
	background: rgba(17, 32, 48, 0.06);
	color: var(--sh-muted);
}
.sh-modal.hidden {
	display: none;
}
.sh-modal {
	position: absolute;
	inset: 0;
	z-index: 24;
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 14px 18px;
	background: linear-gradient(180deg, #0e1a28 0%, #09121c 100%);
	overflow-y: auto;
	pointer-events: auto;
}
[data-theme='day'] .sh-modal {
	background: linear-gradient(180deg, #eef4f9 0%, #dee8f2 100%);
}
.sh-stage {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	border-radius: 8px;
	border: 1px solid var(--sh-border);
	background:
		linear-gradient(rgba(109, 168, 207, 0.08) 1px, transparent 1px),
		linear-gradient(90deg, rgba(109, 168, 207, 0.08) 1px, transparent 1px),
		radial-gradient(circle at 50% 45%, rgba(29, 52, 74, 0.9) 0%, rgba(11, 18, 28, 0.95) 75%);
	background-size: 24px 24px, 24px 24px, 100% 100%;
	padding: 20px 16px;
	color: #f1f5f9;
}
.sh-pip {
	height: 6px;
	flex: 1;
	border-radius: 2px;
	background: var(--sh-track);
	border: 1px solid var(--sh-border);
}
.sh-pip-filled {
	background: var(--sh-accent);
	border-color: var(--sh-accent);
}
@media (max-width: 780px) {
	.sh-dash {
		justify-content: flex-start;
		padding: 10px 12px;
	}
	.sh-mid {
		flex: 0 0 auto;
		align-items: stretch;
	}
	.sh-rail {
		display: none;
	}
	.sh-sectors {
		grid-template-columns: 1fr;
	}
	.sh-loadout-grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}
`;

let refCount = 0;

export function mountShooterTheme(): () => void {
	if (typeof document === 'undefined') return () => {};
	refCount += 1;
	if (!document.getElementById(STYLE_ID)) {
		const style = document.createElement('style');
		style.id = STYLE_ID;
		style.textContent = SHOOTER_CSS;
		document.head.appendChild(style);
	}
	return () => {
		refCount = Math.max(0, refCount - 1);
		if (refCount === 0) {
			document.getElementById(STYLE_ID)?.remove();
		}
	};
}
