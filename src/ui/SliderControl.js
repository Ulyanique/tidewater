import { Control } from './Control.js';
import { clamp, esc, h, differs, decimalsOf, autoDecimals } from './dom.js';

// ── Slider ──────────────────────────────────────────────────────────────────

export class SliderControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'slider' );
		let min = Number( o.min ?? 0 ), max = Number( o.max ?? 1 );
		if ( max < min ) [ min, max ] = [ max, min ];
		this.min = min;
		this.max = max;
		this.step = o.step > 0 ? Number( o.step ) : 0;
		this.log = !! o.log && min > 0;
		this.unit = o.unit || '';
		this.format = typeof o.format === 'function' ? o.format : null;
		this.onFinishChange = o.onFinishChange || null;
		this.decimals = o.decimals ?? ( this.step ? decimalsOf( this.step ) : autoDecimals( max - min ) );
		this._default = this.value;

		const head = h( 'div', 'tw-row' );
		head.append( this._makeLabel( this.label, o.tooltip ) );
		this.valueEl = h( 'button', 'tw-value', { type: 'button', tabindex: '-1', 'data-tip': 'Click to type a value' } );
		head.append( this.valueEl );

		this.track = h( 'div', 'tw-slider', { role: 'slider', tabindex: '0', 'aria-label': this.label, 'aria-valuemin': min, 'aria-valuemax': max } );
		this.rail = h( 'div', 'tw-slider-rail' );
		this.fill = h( 'div', 'tw-slider-fill' );
		this.mark = h( 'div', 'tw-slider-mark' );
		this.thumb = h( 'div', 'tw-slider-thumb' );
		this.rail.append( this.fill, this.mark, this.thumb );
		this.track.append( this.rail );
		this.el.append( head, this.track );

		// bipolar ranges fill outward from zero
		this._t0 = ( ! this.log && min < 0 && max > 0 ) ? this._toT( 0 ) : 0;
		if ( typeof this._default === 'number' ) this.mark.style.left = `${ this._toT( this._default ) * 100 }%`;

		this._bindPointer();
		this._bindKeys();
		this.valueEl.addEventListener( 'click', () => this._edit() );
		this.update();

	}

	_toT( v ) {

		if ( typeof v !== 'number' || ! isFinite( v ) ) return 0;
		if ( this.log ) return clamp( Math.log( v / this.min ) / Math.log( this.max / this.min ), 0, 1 );
		return this.max > this.min ? clamp( ( v - this.min ) / ( this.max - this.min ), 0, 1 ) : 0;

	}

	_fromT( t ) {

		const v = this.log ? this.min * Math.pow( this.max / this.min, t ) : this.min + ( this.max - this.min ) * t;
		return this._quantize( v );

	}

	_quantize( v ) {

		v = clamp( v, this.min, this.max );
		if ( this.step ) {

			const base = this.log ? 0 : this.min;
			v = base + Math.round( ( v - base ) / this.step ) * this.step;
			v = clamp( + v.toFixed( Math.min( 12, this.decimals + 3 ) ), this.min, this.max );

		} else if ( this.log ) {

			v = + v.toPrecision( 6 );

		}

		return v;

	}

	_setFromT( t ) {

		const v = this._fromT( t );
		if ( differs( v, this.value ) ) this.setValue( v );

	}

	_num( v ) {

		if ( v == null ) return '—';
		if ( typeof v !== 'number' || ! isFinite( v ) ) return String( v );
		let d = this.decimals;
		if ( this.log && ! this.step ) {

			const a = Math.abs( v );
			d = a < 0.1 ? 4 : a < 1 ? 3 : a < 10 ? 2 : a < 100 ? 1 : 0;

		}

		let s = v.toFixed( d );
		if ( /^-0(\.0*)?$/.test( s ) ) s = s.slice( 1 );
		return s.replace( '-', '−' );

	}

	_text( v ) {

		if ( this.format ) {

			let s;
			try {

				s = this.format( v );

			} catch {

				s = this._num( v );

			}

			return esc( s );

		}

		if ( ! this.unit ) return esc( this._num( v ) );
		const tight = /^(°|%|×|x)$/.test( this.unit ) ? ' is-tight' : '';
		return `${ esc( this._num( v ) ) }<span class="tw-unit${ tight }">${ esc( this.unit ) }</span>`;

	}

	update() {

		const v = this.value;
		const t = this._toT( v );
		if ( t !== this._t ) {

			this._t = t;
			const a = Math.min( t, this._t0 ), b = Math.max( t, this._t0 );
			this.fill.style.left = `${ a * 100 }%`;
			this.fill.style.width = `${ ( b - a ) * 100 }%`;
			this.thumb.style.left = `${ t * 100 }%`;

		}

		const txt = this._text( v );
		if ( txt !== this._txt ) {

			this._txt = txt;
			this.valueEl.innerHTML = txt;
			this.track.setAttribute( 'aria-valuenow', typeof v === 'number' ? v : 0 );
			this.track.setAttribute( 'aria-valuetext', this.format ? this.valueEl.textContent : `${ this._num( v ) }${ this.unit ? ' ' + this.unit : '' }` );

		}

		this._syncModified();
		return this;

	}

	// Drag: click on the rail jumps, grabbing the thumb keeps its offset,
	// holding Shift gives 10× finer control.
	_bindPointer() {

		const track = this.track;
		let baseT = 0, baseX = 0, fine = false, width = 1, id = null;

		const move = ( e ) => {

			if ( e.pointerId !== id ) return;
			const f = e.shiftKey;
			if ( f !== fine ) {

				baseT = this._dragT;
				baseX = e.clientX;
				fine = f;

			}

			const t = clamp( baseT + ( e.clientX - baseX ) / width * ( fine ? 0.1 : 1 ), 0, 1 );
			this._dragT = t;
			this._setFromT( t );

		};

		const end = ( e ) => {

			if ( e.pointerId !== id ) return;
			id = null;
			track.removeEventListener( 'pointermove', move );
			track.removeEventListener( 'pointerup', end );
			track.removeEventListener( 'pointercancel', end );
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

		track.addEventListener( 'pointerdown', ( e ) => {

			if ( ! this.enabled || e.button !== 0 || id !== null ) return;
			e.preventDefault();
			track.focus( { preventScroll: true } );
			const r = this.rail.getBoundingClientRect();
			width = Math.max( 1, r.width );
			fine = e.shiftKey;
			const onThumb = e.target === this.thumb;
			const t = onThumb ? this._toT( this.value ) : clamp( ( e.clientX - r.left ) / width, 0, 1 );
			baseT = t;
			baseX = e.clientX;
			this._dragT = t;
			id = e.pointerId;
			try {

				track.setPointerCapture( id );

			} catch { /* pointer already released */ }

			track.addEventListener( 'pointermove', move );
			track.addEventListener( 'pointerup', end );
			track.addEventListener( 'pointercancel', end );
			this.el.classList.add( 'is-dragging' );
			this.ui._dragStart();
			if ( ! onThumb ) this._setFromT( t );

		} );

	}

	_bindKeys() {

		this.track.addEventListener( 'keydown', ( e ) => {

			if ( ! this.enabled ) return;
			let stepT = this.log || ! this.step ? 0.01 : this.step / ( this.max - this.min || 1 );
			stepT = Math.max( stepT, 0.001 ) * ( e.shiftKey ? 10 : 1 );
			switch ( e.key ) {

				case 'ArrowRight': case 'ArrowUp': this._nudge( 1, stepT ); break;
				case 'ArrowLeft': case 'ArrowDown': this._nudge( - 1, stepT ); break;
				case 'PageUp': this._nudge( 1, 0.1 ); break;
				case 'PageDown': this._nudge( - 1, 0.1 ); break;
				case 'Home': this._setFromT( 0 ); break;
				case 'End': this._setFromT( 1 ); break;
				case 'Enter': this._edit(); break;
				default: return;

			}

			e.preventDefault();
			e.stopPropagation();

		} );

	}

	// Moves by at least one representable value (log + step can otherwise stall).
	_nudge( dir, stepT ) {

		const v0 = this.value;
		let t = this._toT( v0 );
		for ( let i = 0; i < 200; i ++ ) {

			t = clamp( t + dir * stepT, 0, 1 );
			const v = this._fromT( t );
			if ( differs( v, v0 ) ) {

				this.setValue( v );
				return;

			}

			if ( t === 0 || t === 1 ) return;

		}

	}

	// Click the readout to type an exact value.
	_edit() {

		if ( ! this.enabled || this._editing ) return;
		this._editing = true;
		const v = this.value;
		const inp = h( 'input', 'tw-value-input', {
			type: 'text', inputmode: 'decimal', spellcheck: 'false', autocomplete: 'off', 'aria-label': this.label,
			value: typeof v === 'number' ? String( + v.toFixed( Math.max( this.decimals, 4 ) ) ) : String( v ?? '' ),
		} );
		this.valueEl.replaceWith( inp );
		inp.focus();
		inp.select();

		const finish = ( commit ) => {

			if ( ! this._editing ) return;
			this._editing = false;
			if ( commit ) {

				const n = parseFloat( inp.value.replace( ',', '.' ).replace( '−', '-' ) );
				if ( isFinite( n ) ) {

					const q = this._quantize( n );
					if ( differs( q, this.value ) ) this.setValue( q );

				}

			}

			inp.replaceWith( this.valueEl );
			this._txt = null;
			this.update();

		};

		inp.addEventListener( 'keydown', ( e ) => {

			e.stopPropagation();
			if ( e.key === 'Enter' || e.key === 'Escape' ) {

				e.preventDefault();
				finish( e.key === 'Enter' );
				this.track.focus( { preventScroll: true } );

			}

		} );
		inp.addEventListener( 'blur', () => finish( true ) );

	}

}

