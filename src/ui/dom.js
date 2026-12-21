// Shared DOM and control helpers; ID allocation remains shared across the UI.
export const clamp = ( v, a, b ) => ( v < a ? a : v > b ? b : v );

let uidCounter = 0;
export const uid = ( p = 'tw' ) => `${ p }-${ ++ uidCounter }`;

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' };
export const esc = ( s ) => String( s ?? '' ).replace( /[&<>"']/g, ( c ) => ESC[ c ] );

// Tiny element factory: h( 'button', 'cls', { type: 'button', text: 'Hi' } )
export function h( tag, cls, attrs ) {

	const e = document.createElement( tag );
	if ( cls ) e.className = cls;
	if ( attrs ) {

		for ( const k in attrs ) {

			const v = attrs[ k ];
			if ( v === undefined || v === null || v === false ) continue;
			if ( k === 'html' ) e.innerHTML = v;
			else if ( k === 'text' ) e.textContent = v;
			else e.setAttribute( k, v === true ? '' : String( v ) );

		}

	}

	return e;

}

export const isTypingTarget = ( t ) => !! t && ( t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' ||
	( t.tagName === 'INPUT' && ! /^(checkbox|radio|range|button|color|submit|reset)$/i.test( t.type ) ) );

export const differs = ( a, b ) => ( typeof a === 'number' && typeof b === 'number' )
	? Math.abs( a - b ) > 1e-9 * Math.max( 1, Math.abs( b ) )
	: a !== b;

export function decimalsOf( step ) {

	if ( ! step || ! isFinite( step ) ) return 0;
	const s = String( step );
	const e = s.indexOf( 'e-' );
	if ( e >= 0 ) return parseInt( s.slice( e + 2 ), 10 );
	const d = s.indexOf( '.' );
	return d < 0 ? 0 : s.length - d - 1;

}

export const autoDecimals = ( range ) => ( range <= 1 ? 3 : range <= 10 ? 2 : range <= 100 ? 1 : 0 );


export function callHook( fn, ...args ) {

	const list = Array.isArray( fn ) ? fn : [ fn ];
	for ( const f of list ) {

		if ( typeof f !== 'function' ) continue;
		try {

			f( ...args );

		} catch ( err ) {

			console.error( '[UI] callback failed', err );

		}

	}

}

