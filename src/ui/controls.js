import { icon } from './icons.js';
import { clamp, uid, esc, h, differs, decimalsOf, autoDecimals } from './dom.js';
import { normHex, hexToRgb, rgbToHex, mixHex } from './color.js';
import { skyAt, phaseAt, fmtClock } from './timeOfDay.js';

class Control {

	constructor( parent, opts, type ) {

		this.parent = parent;
		this.ui = parent.ui;
		this.opts = opts;
		this.type = type;
		this.label = opts.label ?? ( opts.key != null ? String( opts.key ) : '' );
		if ( opts.object && opts.key != null ) {

			this.object = opts.object;
			this.key = opts.key;

		} else {

			// no bound object: keep the value locally (`value` option)
			this.object = { value: opts.value };
			this.key = 'value';

		}

		this.onChange = opts.onChange || null;
		this.enabled = true;
		this._default = undefined;
		this._mod = false;
		this.el = h( 'div', `tw-ctl tw-ctl-${ type }` );
		parent._append( this.el );
		this.ui._controls.add( this );

	}

	get value() {

		return this.object[ this.key ];

	}

	set value( v ) {

		this.setValue( v );

	}

	// Writes the value to the bound object, repaints and (optionally) notifies.
	setValue( v, notify = true ) {

		this.object[ this.key ] = v;
		this.update();
		if ( notify ) this._emit();
		return this;

	}

	_emit() {

		if ( ! this.onChange ) return;
		try {

			this.onChange( this.value, this );

		} catch ( err ) {

			console.error( `[UI] onChange failed for "${ this.label }"`, err );

		}

	}

	// Re-reads the value from the bound object.
	update() {

		this._syncModified();
		return this;

	}

	reset() {

		if ( this._default === undefined || ! this.isModified() ) return this;
		this.setValue( this._default );
		this._flash();
		return this;

	}

	isModified() {

		return this._default !== undefined && differs( this.value, this._default );

	}

	setVisible( b ) {

		this.el.hidden = ! b;
		return this;

	}

	setEnabled( b ) {

		this.enabled = !! b;
		this.el.classList.toggle( 'is-disabled', ! this.enabled );
		this.el.inert = ! this.enabled;
		return this;

	}

	setLabel( text ) {

		this.label = String( text );
		if ( this.labelText ) this.labelText.textContent = this.label;
		return this;

	}

	dispose() {

		this.el.remove();
		this.ui._controls.delete( this );

	}

	_syncModified() {

		const m = this.isModified();
		if ( m !== this._mod ) {

			this._mod = m;
			this.el.classList.toggle( 'is-modified', m );

		}

	}

	_flash() {

		this.el.classList.remove( 'is-flash' );
		void this.el.offsetWidth;
		this.el.classList.add( 'is-flash' );

	}

	// Label with a reset affordance: double-click the label, or the ↺ button
	// that appears while the value differs from its default.
	_makeLabel( text, tooltip ) {

		const lab = h( 'span', 'tw-label' );
		const txt = h( 'span', 'tw-label-text', { text } );
		if ( tooltip ) {

			txt.dataset.tip = tooltip;
			txt.dataset.tipHint = 'Double-click to reset';

		}

		const rst = h( 'button', 'tw-reset', { type: 'button', tabindex: '-1', 'aria-label': `Reset ${ text }`, 'data-tip': 'Reset to default', html: icon( 'reset' ) } );
		rst.addEventListener( 'click', ( e ) => {

			e.stopPropagation();
			this.reset();

		} );
		lab.addEventListener( 'dblclick', ( e ) => {

			e.preventDefault();
			e.stopPropagation();
			this.reset();

		} );
		lab.append( txt, rst );
		this.labelEl = lab;
		this.labelText = txt;
		return lab;

	}

	// Visible = active tab, panel open, every ancestor folder open.
	_isShown() {

		if ( this.el.hidden ) return false;
		let p = this.parent;
		while ( p ) {

			if ( p.isTab ) return p === this.ui.activeTab && this.ui._panelOpen && ! this.ui._photo;
			if ( ! p.isOpen || p.el.hidden ) return false;
			p = p.parent;

		}

		return false;

	}

}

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

// ── Toggle ──────────────────────────────────────────────────────────────────

export class ToggleControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'toggle' );
		this._default = !! this.value;
		this.sw = h( 'button', 'tw-switch', { type: 'button', role: 'switch', 'aria-checked': 'false', 'aria-label': this.label } );
		this.sw.append( h( 'span', 'tw-switch-knob' ) );
		this.el.append( this._makeLabel( this.label, o.tooltip ), this.sw );
		// whole row toggles; the 2nd click of a double-click is left to the reset gesture
		this.el.addEventListener( 'click', ( e ) => {

			if ( ! this.enabled || e.detail > 1 || e.target.closest( '.tw-reset' ) ) return;
			this.setValue( ! this.value );

		} );
		this.update();

	}

	isModified() {

		return !! this.value !== this._default;

	}

	update() {

		const on = !! this.value;
		if ( on !== this._on ) {

			this._on = on;
			this.sw.setAttribute( 'aria-checked', String( on ) );
			this.el.classList.toggle( 'is-on', on );

		}

		this._syncModified();
		return this;

	}

}

// ── Select (segmented ≤ 4 options, dropdown otherwise) ──────────────────────

function normalizeOptions( options ) {

	if ( ! options ) return [];
	if ( Array.isArray( options ) ) {

		return options.map( ( o ) => ( o !== null && typeof o === 'object' )
			? { label: String( o.label ?? o.value ), value: 'value' in o ? o.value : o.label }
			: { label: String( o ), value: o } );

	}

	return Object.keys( options ).map( ( k ) => ( { label: k, value: options[ k ] } ) );

}

export class SelectControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'select' );
		this._default = this.value;
		this._build( o.options );

	}

	_build( options ) {

		this.options = normalizeOptions( options );
		this.segmented = this.opts.segmented ?? this.options.length <= 4;
		this.el.replaceChildren();
		this.el.classList.toggle( 'is-segmented', this.segmented );
		this.el.classList.toggle( 'is-dropdown', ! this.segmented );
		this._i = undefined;
		this._mod = undefined;
		if ( this.segmented ) this._buildSegmented();
		else this._buildDropdown();
		this.update();

	}

	setOptions( options ) {

		this._build( options );
		return this;

	}

	_buildSegmented() {

		const head = h( 'div', 'tw-row' );
		head.append( this._makeLabel( this.label, this.opts.tooltip ) );
		const seg = h( 'div', 'tw-seg', { role: 'radiogroup', 'aria-label': this.label } );
		seg.style.setProperty( '--n', Math.max( 1, this.options.length ) );
		this.ind = h( 'span', 'tw-seg-ind' );
		seg.append( this.ind );
		this.btns = this.options.map( ( opt, i ) => {

			const b = h( 'button', 'tw-seg-btn', { type: 'button', role: 'radio', 'aria-checked': 'false', tabindex: '-1', text: opt.label } );
			b.addEventListener( 'click', () => this._pick( i ) );
			seg.append( b );
			return b;

		} );
		seg.addEventListener( 'keydown', ( e ) => {

			const d = ( e.key === 'ArrowRight' || e.key === 'ArrowDown' ) ? 1 : ( e.key === 'ArrowLeft' || e.key === 'ArrowUp' ) ? - 1 : 0;
			if ( ! d ) return;
			e.preventDefault();
			e.stopPropagation();
			const n = this.options.length;
			const i = ( ( Math.max( 0, this._index() ) + d ) % n + n ) % n;
			this._pick( i );
			this.btns[ i ].focus();

		} );
		this.el.append( head, seg );

	}

	_buildDropdown() {

		this.btn = h( 'button', 'tw-dd', { type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': this.label } );
		this.btnText = h( 'span', 'tw-dd-text' );
		this.btn.append( this.btnText );
		this.btn.insertAdjacentHTML( 'beforeend', icon( 'chevron-down', 'tw-dd-chev' ) );
		const open = () => this.ui._openMenu( this.btn, this.options.map( ( o ) => o.label ), this._index(), ( i ) => this._pick( i ) );
		this.btn.addEventListener( 'click', () => {

			if ( this.ui._menuAnchor === this.btn ) this.ui._closeMenu();
			else open();

		} );
		this.btn.addEventListener( 'keydown', ( e ) => {

			if ( e.key !== 'ArrowDown' && e.key !== 'ArrowUp' ) return;
			e.preventDefault();
			e.stopPropagation();
			open();

		} );
		this.el.append( this._makeLabel( this.label, this.opts.tooltip ), this.btn );

	}

	_index() {

		const v = this.value;
		let i = this.options.findIndex( ( o ) => o.value === v );
		if ( i < 0 ) i = this.options.findIndex( ( o ) => String( o.value ) === String( v ) );
		return i;

	}

	_pick( i ) {

		const o = this.options[ i ];
		if ( ! o || ! this.enabled ) return;
		if ( o.value !== this.value ) this.setValue( o.value );

	}

	isModified() {

		return this.value !== this._default;

	}

	update() {

		const i = this._index();
		if ( i !== this._i ) {

			this._i = i;
			if ( this.segmented ) {

				this.btns.forEach( ( b, j ) => {

					b.setAttribute( 'aria-checked', String( j === i ) );
					b.tabIndex = j === Math.max( 0, i ) ? 0 : - 1;

				} );
				this.ind.style.setProperty( '--i', Math.max( 0, i ) );
				this.ind.hidden = i < 0;

			} else {

				this.btnText.textContent = i >= 0 ? this.options[ i ].label : String( this.value ?? '—' );

			}

		}

		this._syncModified();
		return this;

	}

}

// ── Color ───────────────────────────────────────────────────────────────────
// object[key] may be a hex string, a 0xRRGGBB number, or a THREE.Color-like
// object ({ getHexString, setHex } or plain { r, g, b } in 0..1).

export class ColorControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'color' );
		this._default = this._read();
		const wrap = h( 'label', 'tw-color' );
		this.hexEl = h( 'span', 'tw-hex' );
		this.swatch = h( 'span', 'tw-swatch' );
		this.input = h( 'input', 'tw-color-input', { type: 'color', 'aria-label': this.label } );
		wrap.append( this.hexEl, this.swatch, this.input );
		this.input.addEventListener( 'input', () => {

			this._write( this.input.value );
			this.update();
			this._emit();

		} );
		this.el.append( this._makeLabel( this.label, o.tooltip ), wrap );
		this.update();

	}

	get hex() {

		return this._read();

	}

	_read() {

		const v = this.object[ this.key ];
		if ( v && typeof v === 'object' ) {

			if ( typeof v.getHexString === 'function' ) return '#' + v.getHexString();
			if ( 'r' in v ) return rgbToHex( v.r * 255, v.g * 255, v.b * 255 );

		}

		return normHex( v );

	}

	_write( hex ) {

		hex = normHex( hex );
		const v = this.object[ this.key ];
		if ( v && typeof v === 'object' ) {

			if ( typeof v.setHex === 'function' ) v.setHex( parseInt( hex.slice( 1 ), 16 ) );
			else if ( 'r' in v ) {

				const [ r, g, b ] = hexToRgb( hex );
				v.r = r / 255;
				v.g = g / 255;
				v.b = b / 255;

			}

		} else if ( typeof v === 'number' ) this.object[ this.key ] = parseInt( hex.slice( 1 ), 16 );
		else this.object[ this.key ] = hex;

	}

	// Accepts '#rrggbb', 0xrrggbb or a colour object; writes in the bound format.
	setValue( v, notify = true ) {

		if ( v && typeof v === 'object' ) {

			v = typeof v.getHexString === 'function' ? '#' + v.getHexString() : rgbToHex( v.r * 255, v.g * 255, v.b * 255 );

		}

		this._write( v );
		this.update();
		if ( notify ) this._emit();
		return this;

	}

	isModified() {

		return this._read() !== this._default;

	}

	update() {

		const hex = this._read();
		if ( hex !== this._hex ) {

			this._hex = hex;
			this.swatch.style.background = hex;
			this.hexEl.textContent = hex.slice( 1 ).toUpperCase();
			if ( this.input.value !== hex ) this.input.value = hex;

		}

		this._syncModified();
		return this;

	}

}

// ── Button ──────────────────────────────────────────────────────────────────

export class ButtonControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'button' );
		const variant = o.variant === 'primary' || o.variant === 'ghost' ? o.variant : 'default';
		this.btn = h( 'button', `tw-btn tw-btn-${ variant }`, { type: 'button' } );
		this.btn.innerHTML = ( o.icon ? icon( o.icon ) : '' ) + `<span class="tw-btn-text">${ esc( this.label ) }</span>`;
		if ( o.tooltip ) this.btn.dataset.tip = o.tooltip;
		this.btn.addEventListener( 'click', ( e ) => {

			if ( ! this.enabled ) return;
			try {

				o.onClick?.( this, e );

			} catch ( err ) {

				console.error( `[UI] button "${ this.label }" failed`, err );

			}

		} );
		this.el.append( this.btn );

	}

	setLabel( text ) {

		this.label = String( text );
		this.btn.querySelector( '.tw-btn-text' ).textContent = this.label;
		return this;

	}

	update() {

		return this;

	}

}

// ── Presets (chip row) ──────────────────────────────────────────────────────

export class PresetsControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'presets' );
		this.presets = o.presets || [];
		this.active = this._resolve( o.active );
		if ( o.label ) {

			const head = h( 'div', 'tw-row' );
			const lab = h( 'span', 'tw-label' );
			this.labelText = h( 'span', 'tw-label-text', { text: o.label } );
			lab.append( this.labelText );
			head.append( lab );
			this.el.append( head );

		}

		const grid = h( 'div', 'tw-presets', { role: 'radiogroup', 'aria-label': o.label || 'Presets' } );
		grid.style.setProperty( '--n', Math.min( 4, Math.max( 1, this.presets.length ) ) );
		this.chips = this.presets.map( ( p, i ) => {

			const b = h( 'button', 'tw-chip', { type: 'button', role: 'radio', 'aria-checked': 'false' } );
			b.innerHTML = ( p.icon ? icon( p.icon ) : '' ) + `<span>${ esc( p.label ) }</span>`;
			if ( p.tooltip || p.description ) b.dataset.tip = p.tooltip || p.description;
			b.addEventListener( 'click', () => this.apply( i ) );
			grid.append( b );
			return b;

		} );
		this.el.append( grid );
		this.update();

	}

	_resolve( a ) {

		if ( typeof a === 'number' ) return a;
		if ( typeof a === 'string' ) return this.presets.findIndex( ( p ) => p.label === a || p.id === a );
		return - 1;

	}

	get value() {

		return this.active >= 0 ? ( this.presets[ this.active ]?.label ?? null ) : null;

	}

	set value( v ) {

		this.setActive( v );

	}

	// Runs the preset, then re-reads every control so sliders reflect it.
	apply( which ) {

		const i = typeof which === 'number' ? which : this._resolve( which );
		const p = this.presets[ i ];
		if ( ! p || ! this.enabled ) return this;
		this.active = i;
		try {

			p.apply?.( p, i );

		} catch ( err ) {

			console.error( `[UI] preset "${ p.label }" failed`, err );

		}

		this.ui.refresh();
		try {

			this.opts.onChange?.( p, i );

		} catch ( err ) {

			console.error( err );

		}

		return this;

	}

	setActive( which ) {

		this.active = this._resolve( which );
		this.update();
		return this;

	}

	reset() {

		return this;

	}

	isModified() {

		return false;

	}

	update() {

		if ( this.active !== this._a ) {

			this._a = this.active;
			this.chips.forEach( ( c, j ) => {

				c.classList.toggle( 'is-active', j === this.active );
				c.setAttribute( 'aria-checked', String( j === this.active ) );

			} );

		}

		return this;

	}

}

// ── Info (read-only live value) ─────────────────────────────────────────────

export class InfoControl extends Control {

	constructor( parent, o ) {

		super( parent, o, 'info' );
		this.getter = typeof o.get === 'function' ? o.get : () => this.object[ this.key ];
		const lab = h( 'span', 'tw-label' );
		this.labelText = h( 'span', 'tw-label-text', { text: this.label } );
		if ( o.tooltip ) this.labelText.dataset.tip = o.tooltip;
		lab.append( this.labelText );
		this.valEl = h( 'span', 'tw-info-value' );
		this.el.append( lab, this.valEl );
		this.update();

	}

	reset() {

		return this;

	}

	isModified() {

		return false;

	}

	update() {

		let v;
		try {

			v = this.getter();

		} catch {

			v = null;

		}

		if ( typeof v === 'number' ) v = Number.isInteger( v ) ? v.toLocaleString( 'en-US' ) : v.toFixed( 2 );
		const s = v == null || v === '' ? '—' : String( v );
		if ( s !== this._s ) {

			this._s = s;
			this.valEl.textContent = s;

		}

		return this;

	}

}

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

