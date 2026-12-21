import { Control } from './Control.js';
import { clamp, uid, h, differs } from './dom.js';
import { mixHex } from './color.js';
import { skyAt, phaseAt, fmtClock } from './timeOfDay.js';

// ── Time of day ─────────────────────────────────────────────────────────────
// A sun-path dial: the day arc above the horizon, the night arc squashed
// below it. The sun is draggable; a 24 h sky-gradient strip gives fine control.

const TOD = { w: 300, h: 148, cx: 150, cy: 100, rx: 118, up: 74, down: 32 };

function todPoint( hours ) {

	const th = Math.PI - ( ( hours - 6 ) / 12 ) * Math.PI;
	const s = Math.sin( th );
	return { x: TOD.cx + TOD.rx * Math.cos( th ), y: TOD.cy - ( s >= 0 ? TOD.up : TOD.down ) * s, elev: s };

}

function todHours( x, y ) {

	const nx = ( x - TOD.cx ) / TOD.rx;
	const dy = TOD.cy - y;
	const ny = dy >= 0 ? dy / TOD.up : dy / TOD.down;
	const th = Math.atan2( ny, nx );
	return ( ( 6 + ( Math.PI - th ) / Math.PI * 12 ) % 24 + 24 ) % 24;

}

function todSVG( id ) {

	const { w, h, cx, cy, rx, up, down } = TOD;
	let seed = 11;
	const rnd = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
	let stars = '';
	for ( let i = 0; i < 26; i ++ ) {

		stars += `<circle cx="${ ( 6 + rnd() * ( w - 12 ) ).toFixed( 1 ) }" cy="${ ( 5 + rnd() * ( cy - 16 ) ).toFixed( 1 ) }" r="${ ( 0.45 + rnd() * 0.75 ).toFixed( 2 ) }" opacity="${ ( 0.35 + rnd() * 0.65 ).toFixed( 2 ) }"/>`;

	}

	let ticks = '';
	for ( let hr = 0; hr < 24; hr += 3 ) {

		const p = todPoint( hr );
		ticks += `<circle cx="${ p.x.toFixed( 1 ) }" cy="${ p.y.toFixed( 1 ) }" r="${ hr % 6 ? 1.1 : 1.8 }"/>`;

	}

	const labels = [ [ '06', cx - rx, cy + 13 ], [ '12', cx, cy - up - 7 ], [ '18', cx + rx, cy + 13 ], [ '00', cx, cy + down + 11 ] ]
		.map( ( [ t, x, y ] ) => `<text x="${ x }" y="${ y }">${ t }</text>` ).join( '' );

	return `<svg class="tw-tod-svg" viewBox="0 0 ${ w } ${ h }" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="0" aria-valuemax="24">
		<defs>
			<linearGradient id="${ id }-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c74c6"/><stop offset="1" stop-color="#c2e4f6"/></linearGradient>
			<linearGradient id="${ id }-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2a3a"/><stop offset="1" stop-color="#03101a"/></linearGradient>
			<radialGradient id="${ id }-glow"><stop offset="0" stop-color="#fff1d6" stop-opacity=".95"/><stop offset=".28" stop-color="#ffc98a" stop-opacity=".5"/><stop offset="1" stop-color="#ffb86b" stop-opacity="0"/></radialGradient>
			<radialGradient id="${ id }-haze"><stop offset="0" stop-color="#ffb070" stop-opacity=".8"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient>
			<linearGradient id="${ id }-glint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffdcae" stop-opacity=".9"/><stop offset="1" stop-color="#ffdcae" stop-opacity="0"/></linearGradient>
			<mask id="${ id }-moon"><circle r="5.4" fill="#fff"/><circle cx="2.7" cy="-1.9" r="4.5" fill="#000"/></mask>
			<clipPath id="${ id }-clip"><rect width="${ w }" height="${ h }" rx="10"/></clipPath>
		</defs>
		<g clip-path="url(#${ id }-clip)">
			<rect width="${ w }" height="${ cy + 1 }" fill="url(#${ id }-sky)"/>
			<g class="tw-tod-stars" fill="#fff">${ stars }</g>
			<ellipse class="tw-tod-haze" cx="${ cx }" cy="${ cy }" rx="96" ry="30" fill="url(#${ id }-haze)"/>
			<rect y="${ cy }" width="${ w }" height="${ h - cy }" fill="url(#${ id }-sea)"/>
			<ellipse class="tw-tod-glint" cx="${ cx }" cy="${ cy + 8 }" rx="5" ry="10" fill="url(#${ id }-glint)"/>
			<line class="tw-tod-horizon" x1="0" y1="${ cy + 0.5 }" x2="${ w }" y2="${ cy + 0.5 }"/>
			<path class="tw-tod-path" d="M${ cx - rx } ${ cy } A${ rx } ${ up } 0 0 1 ${ cx + rx } ${ cy }"/>
			<path class="tw-tod-path is-down" d="M${ cx + rx } ${ cy } A${ rx } ${ down } 0 0 1 ${ cx - rx } ${ cy }"/>
			<g class="tw-tod-ticks">${ ticks }</g>
			<g class="tw-tod-labels">${ labels }</g>
			<g class="tw-tod-moon"><circle r="5.4" fill="#e3ecff" mask="url(#${ id }-moon)"/></g>
			<g class="tw-tod-sun"><circle r="24" fill="url(#${ id }-glow)"/><circle class="tw-tod-disc" r="7"/></g>
		</g>
		<text class="tw-tod-phase" x="14" y="23"></text>
	</svg>`;

}

const TOD_TRACK_BG = ( () => {

	const stops = [];
	for ( let hr = 0; hr <= 24; hr ++ ) {

		const [ z, hz ] = skyAt( hr );
		stops.push( `${ mixHex( z, hz, 0.55 ) } ${ ( hr / 24 * 100 ).toFixed( 2 ) }%` );

	}

	return `linear-gradient(90deg, ${ stops.join( ', ' ) })`;

} )();

export class TimeOfDayControl extends Control {

	constructor( parent, o ) {

		super( parent, Object.assign( {}, o, { label: o.label ?? 'Time of day' } ), 'time' );
		this._default = Number( this.value ) || 0;
		this.onFinishChange = o.onFinishChange || null;
		const id = uid( 'tw-tod' );

		const head = h( 'div', 'tw-row' );
		head.append( this._makeLabel( this.label, o.tooltip ) );
		this.valueEl = h( 'button', 'tw-value tw-clock', { type: 'button', tabindex: '-1', 'data-tip': 'Click to type a time' } );
		head.append( this.valueEl );

		const dial = h( 'div', 'tw-tod' );
		dial.innerHTML = todSVG( id );
		this.svg = dial.firstElementChild;
		const q = ( s ) => this.svg.querySelector( s );
		this.stopZ = q( `#${ id }-sky stop:first-child` );
		this.stopH = q( `#${ id }-sky stop:last-child` );
		this.stopSea = q( `#${ id }-sea stop:first-child` );
		this.stars = q( '.tw-tod-stars' );
		this.haze = q( '.tw-tod-haze' );
		this.glint = q( '.tw-tod-glint' );
		this.moon = q( '.tw-tod-moon' );
		this.sun = q( '.tw-tod-sun' );
		this.sunGlow = this.sun.firstElementChild;
		this.disc = q( '.tw-tod-disc' );
		this.phase = q( '.tw-tod-phase' );

		this.track = h( 'div', 'tw-tod-track' );
		this.bar = h( 'div', 'tw-tod-bar' );
		this.bar.style.background = TOD_TRACK_BG;
		this.knob = h( 'div', 'tw-tod-knob' );
		const scale = h( 'div', 'tw-tod-scale', { 'aria-hidden': 'true' } );
		scale.innerHTML = [ 0, 6, 12, 18, 24 ].map( ( hh ) => `<span style="left:${ hh / 24 * 100 }%">${ String( hh ).padStart( 2, '0' ) }</span>` ).join( '' );
		this.track.append( this.bar, this.knob, scale );

		this.el.append( head, dial, this.track );
		this._bind();
		this.update();

	}

	_set( hh ) {

		if ( differs( hh, Number( this.value ) ) ) this.setValue( hh );

	}

	_bind() {

		const svg = this.svg;
		const snap = ( hh, e ) => ( e.shiftKey ? Math.round( hh * 4 ) / 4 : Math.round( hh * 60 ) / 60 );
		const fromDial = ( e ) => {

			const r = svg.getBoundingClientRect();
			const hh = snap( todHours( ( e.clientX - r.left ) / r.width * TOD.w, ( e.clientY - r.top ) / r.height * TOD.h ), e );
			return hh >= 24 ? 0 : hh;

		};

		const fromTrack = ( e ) => {

			const r = this.bar.getBoundingClientRect();
			const hh = snap( clamp( ( e.clientX - r.left ) / Math.max( 1, r.width ), 0, 1 ) * 24, e );
			return Math.min( hh, 24 - 1 / 60 );

		};

		this._dragOn( svg, fromDial );
		this._dragOn( this.track, fromTrack );

		svg.addEventListener( 'keydown', ( e ) => {

			const step = e.shiftKey ? 1 : 0.25;
			let d = 0;
			switch ( e.key ) {

				case 'ArrowRight': case 'ArrowUp': d = step; break;
				case 'ArrowLeft': case 'ArrowDown': d = - step; break;
				case 'PageUp': d = 3; break;
				case 'PageDown': d = - 3; break;
				case 'Enter': this._edit(); break;
				default: return;

			}

			e.preventDefault();
			e.stopPropagation();
			if ( d ) this._set( ( ( ( Number( this.value ) || 0 ) + d ) % 24 + 24 ) % 24 );

		} );
		this.valueEl.addEventListener( 'click', () => this._edit() );

	}

	_dragOn( el, map ) {

		let id = null;
		el.addEventListener( 'pointerdown', ( e ) => {

			if ( ! this.enabled || e.button !== 0 || id !== null ) return;
			e.preventDefault();
			this.svg.focus( { preventScroll: true } );
			id = e.pointerId;
			try {

				el.setPointerCapture( id );

			} catch { /* ignore */ }

			this.el.classList.add( 'is-dragging' );
			this.ui._dragStart();
			this._set( map( e ) );

		} );
		el.addEventListener( 'pointermove', ( e ) => {

			if ( e.pointerId === id ) this._set( map( e ) );

		} );
		const end = ( e ) => {

			if ( e.pointerId !== id ) return;
			id = null;
			this.el.classList.remove( 'is-dragging' );
			this.ui._dragEnd();
			if ( this.onFinishChange ) {

				try {

					this.onFinishChange( this.value, this );

				} catch ( err ) {

					console.error( err );

				}

			}

		};

		el.addEventListener( 'pointerup', end );
		el.addEventListener( 'pointercancel', end );

	}

	// Type "14:30" or decimal hours "14.5".
	_edit() {

		if ( ! this.enabled || this._editing ) return;
		this._editing = true;
		const inp = h( 'input', 'tw-value-input', { type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': this.label, value: fmtClock( Number( this.value ) || 0 ) } );
		this.valueEl.replaceWith( inp );
		inp.focus();
		inp.select();
		const finish = ( commit ) => {

			if ( ! this._editing ) return;
			this._editing = false;
			if ( commit ) {

				const s = inp.value.trim();
				const m = /^(\d{1,2})\s*[:h]\s*(\d{1,2})$/i.exec( s );
				const hh = m ? Number( m[ 1 ] ) + Number( m[ 2 ] ) / 60 : parseFloat( s.replace( ',', '.' ) );
				if ( isFinite( hh ) ) this._set( ( ( hh % 24 ) + 24 ) % 24 );

			}

			inp.replaceWith( this.valueEl );
			this._h = null;
			this.update();

		};

		inp.addEventListener( 'keydown', ( e ) => {

			e.stopPropagation();
			if ( e.key === 'Enter' || e.key === 'Escape' ) {

				e.preventDefault();
				finish( e.key === 'Enter' );
				this.svg.focus( { preventScroll: true } );

			}

		} );
		inp.addEventListener( 'blur', () => finish( true ) );

	}

	isModified() {

		return differs( Number( this.value ) || 0, this._default );

	}

	update() {

		const v = Number( this.value );
		const hrs = isFinite( v ) ? ( ( v % 24 ) + 24 ) % 24 : 0;
		if ( hrs !== this._h ) {

			this._h = hrs;
			this._paint( hrs );

		}

		this._syncModified();
		return this;

	}

	_paint( hrs ) {

		const p = todPoint( hrs );
		const e = p.elev;
		const [ zen, hor ] = skyAt( hrs );
		const f = ( n ) => n.toFixed( 2 );
		this.stopZ.setAttribute( 'stop-color', zen );
		this.stopH.setAttribute( 'stop-color', hor );
		this.stopSea.setAttribute( 'stop-color', mixHex( hor, '#04121c', 0.72 ) );

		this.sun.setAttribute( 'transform', `translate(${ f( p.x ) } ${ f( p.y ) })` );
		this.disc.setAttribute( 'fill', e < 0 ? '#ffd2a0' : mixHex( '#ffe2b4', '#fff8ec', clamp( e * 2.2, 0, 1 ) ) );
		this.sunGlow.setAttribute( 'opacity', clamp( ( e + 0.12 ) / 0.25, 0.2, 1 ).toFixed( 3 ) );
		this.el.classList.toggle( 'is-night', e < - 0.02 );

		const night = clamp( ( 0.08 - e ) / 0.3, 0, 1 );
		this.stars.setAttribute( 'opacity', night.toFixed( 3 ) );
		const m = todPoint( hrs + 12 );
		this.moon.setAttribute( 'transform', `translate(${ f( m.x ) } ${ f( m.y ) })` );
		this.moon.setAttribute( 'opacity', ( night * 0.95 ).toFixed( 3 ) );

		const low = e > - 0.25 ? Math.pow( 1 - Math.min( 1, Math.abs( e ) / 0.6 ), 2 ) : 0;
		this.haze.setAttribute( 'cx', f( p.x ) );
		this.haze.setAttribute( 'opacity', ( low * 0.85 ).toFixed( 3 ) );

		// reflection streak on the water, strongest for a low sun
		const gry = 6 + ( 1 - clamp( e, 0, 1 ) ) * 16;
		this.glint.setAttribute( 'cx', f( p.x ) );
		this.glint.setAttribute( 'cy', f( TOD.cy + gry * 0.95 ) );
		this.glint.setAttribute( 'rx', f( 2.5 + ( 1 - clamp( e, 0, 1 ) ) * 3 ) );
		this.glint.setAttribute( 'ry', f( gry ) );
		this.glint.setAttribute( 'opacity', e > 0 ? ( 0.85 * Math.pow( 1 - e, 1.5 ) ).toFixed( 3 ) : '0' );

		const clock = fmtClock( hrs );
		const phase = phaseAt( hrs );
		this.valueEl.textContent = clock;
		this.phase.textContent = phase;
		this.knob.style.left = `${ ( hrs / 24 ) * 100 }%`;
		this.svg.setAttribute( 'aria-valuenow', hrs.toFixed( 2 ) );
		this.svg.setAttribute( 'aria-valuetext', `${ clock }, ${ phase }` );

	}

}

