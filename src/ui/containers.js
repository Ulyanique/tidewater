import { icon } from './icons.js';
import { uid, esc, h } from './dom.js';
import { SliderControl, ToggleControl, SelectControl, ColorControl, ButtonControl, PresetsControl, InfoControl, TimeOfDayControl } from './controls.js';

class Container {

	constructor( ui, parent = null ) {

		this.ui = ui;
		this.parent = parent;
		this.children = [];
		this.body = null;

	}

	_append( el ) {

		this.body.append( el );

	}

	_add( c ) {

		this.children.push( c );
		return c;

	}

	addFolder( label, opts ) {

		return this._add( new Folder( this, label, opts ) );

	}

	addSlider( o ) {

		return this._add( new SliderControl( this, o ) );

	}

	addToggle( o ) {

		return this._add( new ToggleControl( this, o ) );

	}

	addSelect( o ) {

		return this._add( new SelectControl( this, o ) );

	}

	addColor( o ) {

		return this._add( new ColorControl( this, o ) );

	}

	addButton( o ) {

		return this._add( new ButtonControl( this, o ) );

	}

	addPresets( o ) {

		return this._add( new PresetsControl( this, o ) );

	}

	addTimeOfDay( o ) {

		return this._add( new TimeOfDayControl( this, o ) );

	}

	addInfo( o ) {

		return this._add( new InfoControl( this, o ) );

	}

	// All controls below this container, depth first.
	controls() {

		const out = [];
		for ( const c of this.children ) {

			if ( c instanceof Container ) out.push( ...c.controls() );
			else out.push( c );

		}

		return out;

	}

	refresh() {

		for ( const c of this.controls() ) c.update();
		return this;

	}

	// Resets every control below this container to its default.
	reset() {

		for ( const c of this.controls() ) c.reset();
		return this;

	}

}

class Folder extends Container {

	constructor( parent, label, { icon: iconName, open = true, tooltip } = {} ) {

		super( parent.ui, parent );
		this.label = String( label ?? '' );
		this.isOpen = true;
		this.el = h( 'section', 'tw-folder' + ( parent instanceof Folder ? ' is-nested' : '' ) );
		const bodyId = uid( 'tw-fb' );
		this.head = h( 'button', 'tw-folder-head', { type: 'button', 'aria-expanded': 'true', 'aria-controls': bodyId } );
		this.head.innerHTML = ( iconName ? icon( iconName, 'tw-folder-ico' ) : '' ) +
			`<span class="tw-folder-title">${ esc( this.label ) }</span>` + icon( 'chevron-down', 'tw-folder-chev' );
		if ( tooltip ) this.head.dataset.tip = tooltip;
		this.wrap = h( 'div', 'tw-folder-wrap', { id: bodyId } );
		this.body = h( 'div', 'tw-folder-body' );
		this.wrap.append( this.body );
		this.el.append( this.head, this.wrap );
		parent._append( this.el );
		this.head.addEventListener( 'click', () => this.toggle() );
		this.setOpen( open );

	}

	setOpen( b ) {

		this.isOpen = !! b;
		this.el.classList.toggle( 'is-open', this.isOpen );
		this.head.setAttribute( 'aria-expanded', String( this.isOpen ) );
		this.wrap.inert = ! this.isOpen;
		if ( this.isOpen ) this.refresh();
		return this;

	}

	open() {

		return this.setOpen( true );

	}

	close() {

		return this.setOpen( false );

	}

	toggle() {

		return this.setOpen( ! this.isOpen );

	}

	setVisible( b ) {

		this.el.hidden = ! b;
		return this;

	}

	setLabel( text ) {

		this.label = String( text );
		this.head.querySelector( '.tw-folder-title' ).textContent = this.label;
		return this;

	}

}

export class Tab extends Container {

	constructor( ui, id, label, iconName ) {

		super( ui, null );
		this.isTab = true;
		this.isOpen = true;
		this.id = id;
		this.label = String( label );
		this.iconName = iconName;
		this._scroll = 0;
		const pageId = uid( 'tw-page' ), tabId = uid( 'tw-tab' );
		this.page = h( 'div', 'tw-page', { role: 'tabpanel', id: pageId, 'aria-labelledby': tabId, hidden: true } );
		this.body = this.page;
		this.btn = h( 'button', 'tw-tab', { type: 'button', role: 'tab', id: tabId, 'aria-selected': 'false', 'aria-controls': pageId, tabindex: '-1', 'data-tip': this.label } );
		this.btn.innerHTML = icon( iconName ) + `<span class="tw-tab-label">${ esc( this.label ) }</span>`;
		this.railBtn = h( 'button', 'tw-rail-btn', { type: 'button', 'aria-label': this.label, 'data-tip': this.label, 'data-tip-side': 'left' } );
		this.railBtn.innerHTML = icon( iconName );
		this.btn.addEventListener( 'click', () => ui.selectTab( id ) );
		this.railBtn.addEventListener( 'click', () => {

			ui.selectTab( id );
			ui.togglePanel( true );

		} );

	}

	get el() {

		return this.page;

	}

	select() {

		this.ui.selectTab( this.id );
		return this;

	}

	setVisible( b ) {

		this.btn.hidden = ! b;
		this.railBtn.hidden = ! b;
		if ( ! b && this.ui.activeTab === this ) {

			const next = [ ...this.ui.tabs.values() ].find( ( t ) => t !== this && ! t.btn.hidden );
			if ( next ) this.ui.selectTab( next.id );

		}

		return this;

	}

}

