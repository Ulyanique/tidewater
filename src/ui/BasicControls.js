import { Control } from './Control.js';
import { icon } from './icons.js';
import { esc, h } from './dom.js';
import { normHex, hexToRgb, rgbToHex } from './color.js';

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

