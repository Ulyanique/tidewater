import { mixHex } from './color.js';

// ── time-of-day palette ─────────────────────────────────────────────────────

// [ hour, zenith, horizon ]
// The dial's sun crosses the horizon at 06:00 and 18:00.
const SKY_KEYS = [
	[ 0, '#040915', '#0b1730' ],
	[ 4.4, '#060d22', '#18244a' ],
	[ 5.3, '#18264f', '#b0616a' ],
	[ 6.1, '#35609e', '#f2a86e' ],
	[ 7.6, '#3d7cc2', '#a8d2ec' ],
	[ 12, '#2c74c6', '#c2e4f6' ],
	[ 16.3, '#3778be', '#b6daee' ],
	[ 17.4, '#3a5d9c', '#f1a25f' ],
	[ 18.1, '#262f5d', '#dc6a4e' ],
	[ 18.9, '#101a3c', '#473358' ],
	[ 19.8, '#050b1a', '#0f1b36' ],
	[ 24, '#040915', '#0b1730' ],
];

export function skyAt( hour ) {

	const hh = ( ( hour % 24 ) + 24 ) % 24;
	for ( let i = 0; i < SKY_KEYS.length - 1; i ++ ) {

		const a = SKY_KEYS[ i ], b = SKY_KEYS[ i + 1 ];
		if ( hh >= a[ 0 ] && hh <= b[ 0 ] ) {

			const t = ( hh - a[ 0 ] ) / ( ( b[ 0 ] - a[ 0 ] ) || 1 );
			const s = t * t * ( 3 - 2 * t );
			return [ mixHex( a[ 1 ], b[ 1 ], s ), mixHex( a[ 2 ], b[ 2 ], s ) ];

		}

	}

	return [ SKY_KEYS[ 0 ][ 1 ], SKY_KEYS[ 0 ][ 2 ] ];

}

const PHASES = [ [ 4.8, 'Night' ], [ 5.6, 'Dawn' ], [ 6.4, 'Sunrise' ], [ 7.2, 'Golden hour' ], [ 10.5, 'Morning' ],
	[ 13.5, 'Midday' ], [ 16.8, 'Afternoon' ], [ 17.6, 'Golden hour' ], [ 18.4, 'Sunset' ], [ 19.3, 'Dusk' ], [ 24, 'Night' ] ];

export const phaseAt = ( hh ) => {

	for ( const [ end, name ] of PHASES ) if ( hh < end ) return name;
	return 'Night';

};

export const fmtClock = ( hours ) => {

	const m = Math.round( ( ( ( hours % 24 ) + 24 ) % 24 ) * 60 ) % 1440;
	return `${ String( Math.floor( m / 60 ) ).padStart( 2, '0' ) }:${ String( m % 60 ).padStart( 2, '0' ) }`;

};

