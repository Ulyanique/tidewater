import { icon } from './icons.js';
import { h, differs } from './dom.js';

export class Control {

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

