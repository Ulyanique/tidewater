// Pure colour conversions used by the settings controls and time-of-day dial.
const clamp = ( v, a, b ) => ( v < a ? a : v > b ? b : v );
const lerp = ( a, b, t ) => a + ( b - a ) * t;

// ── colour helpers ──────────────────────────────────────────────────────────

export function normHex( v ) {

	if ( typeof v === 'number' && isFinite( v ) ) return '#' + ( v & 0xffffff ).toString( 16 ).padStart( 6, '0' );
	let s = String( v ?? '' ).trim().replace( /^#/, '' ).toLowerCase();
	if ( s.length === 3 ) s = s.split( '' ).map( ( c ) => c + c ).join( '' );
	return /^[0-9a-f]{6}$/.test( s ) ? '#' + s : '#000000';

}

export const hexToRgb = ( hex ) => {

	const n = parseInt( normHex( hex ).slice( 1 ), 16 );
	return [ ( n >> 16 ) & 255, ( n >> 8 ) & 255, n & 255 ];

};

export const rgbToHex = ( r, g, b ) => '#' + [ r, g, b ].map( ( x ) => clamp( Math.round( x ), 0, 255 ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

export const mixHex = ( a, b, t ) => {

	const A = hexToRgb( a ), B = hexToRgb( b );
	return rgbToHex( lerp( A[ 0 ], B[ 0 ], t ), lerp( A[ 1 ], B[ 1 ], t ), lerp( A[ 2 ], B[ 2 ], t ) );

};

