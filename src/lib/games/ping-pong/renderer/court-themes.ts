import type { TableTheme } from '../progression/state.js';

export interface TablePalette {
	readonly base: string;
	readonly stripe: string;
	readonly line: string;
	readonly net: string;
	readonly paddleLeft: string;
	readonly paddleRight: string;
	readonly paddleArmed: string;
	readonly ball: string;
	readonly ballCharged: string;
	readonly trail: string;
	readonly trailCharged: string;
	readonly serveArrow: string;
}

export const TABLE_PALETTES: Record<TableTheme, { night: TablePalette; day: TablePalette }> = {
	wood: {
		night: {
			base: '#2b1d14',
			stripe: '#332318',
			line: '#e8d7be',
			net: '#d4bfa2',
			paddleLeft: '#f7efe0',
			paddleRight: '#e39a6d',
			paddleArmed: '#ffd080',
			ball: '#fff8e2',
			ballCharged: '#ffb066',
			trail: '#edd097',
			trailCharged: '#ff9654',
			serveArrow: '#f7e5c6'
		},
		day: {
			base: '#6f4b32',
			stripe: '#795338',
			line: '#fbf4e8',
			net: '#efe2ce',
			paddleLeft: '#fff9ef',
			paddleRight: '#ffc89e',
			paddleArmed: '#ffd88a',
			ball: '#ffffff',
			ballCharged: '#ffd087',
			trail: '#fff0c4',
			trailCharged: '#ffab66',
			serveArrow: '#ffffff'
		}
	},
	slate: {
		night: {
			base: '#16392e',
			stripe: '#1a3f33',
			line: '#b8cfb1',
			net: '#cde0c8',
			paddleLeft: '#f8f4e4',
			paddleRight: '#ffad83',
			paddleArmed: '#ffd284',
			ball: '#fff0b9',
			ballCharged: '#ffbf83',
			trail: '#ecd8a5',
			trailCharged: '#ffae7a',
			serveArrow: '#e9f2e4'
		},
		day: {
			base: '#21533e',
			stripe: '#255a43',
			line: '#dcebd7',
			net: '#e6f0e2',
			paddleLeft: '#fcf9ee',
			paddleRight: '#ffb892',
			paddleArmed: '#ffd88f',
			ball: '#fff7d4',
			ballCharged: '#ffc88f',
			trail: '#f5e4b5',
			trailCharged: '#ffb380',
			serveArrow: '#f8fbf6'
		}
	},
	clay: {
		night: {
			base: '#4b261b',
			stripe: '#542c20',
			line: '#f0dfd2',
			net: '#e3cec0',
			paddleLeft: '#f7f3eb',
			paddleRight: '#8fc5b8',
			paddleArmed: '#ffd284',
			ball: '#fff7db',
			ballCharged: '#ffd27d',
			trail: '#f2dfb0',
			trailCharged: '#ffb469',
			serveArrow: '#faefe6'
		},
		day: {
			base: '#874330',
			stripe: '#924935',
			line: '#fcf4ee',
			net: '#f4e8df',
			paddleLeft: '#fffcf5',
			paddleRight: '#b5e3d8',
			paddleArmed: '#ffe094',
			ball: '#fffbe8',
			ballCharged: '#ffde94',
			trail: '#fff1c4',
			trailCharged: '#ffc173',
			serveArrow: '#ffffff'
		}
	},
	glass: {
		night: {
			base: '#18222d',
			stripe: '#1f2b38',
			line: '#b9cfe3',
			net: '#cbe0f2',
			paddleLeft: '#f2f6fa',
			paddleRight: '#e8aa7e',
			paddleArmed: '#ffd588',
			ball: '#fff4c9',
			ballCharged: '#ffbd78',
			trail: '#dce9f5',
			trailCharged: '#ffa666',
			serveArrow: '#eef5fc'
		},
		day: {
			base: '#334a60',
			stripe: '#3b546c',
			line: '#edf4fa',
			net: '#dfeaf4',
			paddleLeft: '#ffffff',
			paddleRight: '#ffc498',
			paddleArmed: '#ffe094',
			ball: '#fff9de',
			ballCharged: '#ffc885',
			trail: '#ffffff',
			trailCharged: '#ffb570',
			serveArrow: '#ffffff'
		}
	}
};
