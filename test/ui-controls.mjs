import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { UI } from '../src/ui/UI.js';

// DOM-level characterization, not a replacement for a real browser/layout test.
const dom = new JSDOM( '<!doctype html><body></body>', { url: 'https://example.test/', pretendToBeVisual: true } );
const { window } = dom;
for ( const key of [ 'window', 'document', 'localStorage', 'AbortController', 'requestAnimationFrame', 'cancelAnimationFrame' ] ) {
	globalThis[ key ] = key === 'requestAnimationFrame' || key === 'cancelAnimationFrame' ? window[ key ].bind( window ) : window[ key ];
}
const ui = new UI();
try {
	const values = { level: 0.5, enabled: false, color: '#123456', time: 12, mode: 'a' };
	const changes = [];
	const tab = ui.addTab( 'sky', 'Sky', 'sky' );
	const other = ui.addTab( 'ocean', 'Ocean', 'ocean' );
	const folder = tab.addFolder( 'Settings' );
	const nested = folder.addFolder( 'Nested', { open: false } );
	const slider = folder.addSlider( { label: 'Level', object: values, key: 'level', min: 0, max: 1, step: 0.1, onChange: v => changes.push( v ) } );
	const toggle = nested.addToggle( { label: 'Enabled', object: values, key: 'enabled' } );
	folder.addColor( { label: 'Color', object: values, key: 'color' } );
	const dial = folder.addTimeOfDay( { object: values, key: 'time' } );
	const select = folder.addSelect( { label: 'Mode', object: values, key: 'mode', options: { A: 'a', B: 'b' } } );
	let clicks = 0;
	const button = folder.addButton( { label: 'Action', onClick: () => clicks ++ } );
	const presets = folder.addPresets( { presets: [ { label: 'High', apply: () => { values.level = 0.9; } } ] } );
	const info = folder.addInfo( { label: 'Level info', get: () => values.level } );
	assert.equal( dial.svg.getAttribute( 'aria-valuetext' ), '12:00, Midday' );
	assert.equal( ui.activeTab, tab );
	assert.equal( tab.controls().length, 8 );
	const ids = [ ...document.querySelectorAll( '[id]' ) ].map( el => el.id );
	assert.equal( new Set( ids ).size, ids.length );
	assert.equal( nested.head.getAttribute( 'aria-expanded' ), 'false' );
	nested.head.click();
	assert.equal( nested.head.getAttribute( 'aria-expanded' ), 'true' );
	ui.togglePanel( true );
	slider.track.focus();
	slider.track.dispatchEvent( new window.KeyboardEvent( 'keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true } ) );
	assert.equal( values.level, 0.6 );
	assert.deepEqual( changes, [ 0.6 ] );
	assert.equal( slider.track.getAttribute( 'aria-valuenow' ), '0.6' );
	toggle.sw.click();
	assert.equal( values.enabled, true );
	assert.equal( toggle.sw.getAttribute( 'aria-checked' ), 'true' );
	select.btns[ 1 ].click();
	assert.equal( values.mode, 'b' );
	button.btn.click();
	assert.equal( clicks, 1 );
	presets.chips[ 0 ].click();
	assert.equal( values.level, 0.9 );
	assert.equal( info.valEl.textContent, '0.90' );
	folder.reset();
	assert.equal( values.level, 0.5 );
	assert.equal( values.enabled, false );
	other.btn.click();
	assert.equal( ui.activeTab, other );
	assert.equal( tab.page.hidden, true );
	assert.equal( other.btn.getAttribute( 'aria-selected' ), 'true' );
	ui.setPhotoMode( true );
	assert.equal( ui.root.classList.contains( 'is-photo' ), true );
	ui.setPhotoMode( false );
} finally {
	ui.dispose();
	dom.window.close();
}
assert.equal( document.querySelector( '.tw-root' ), null );
console.log( 'UI controls DOM tests passed' );
