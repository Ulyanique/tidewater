import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { UI } from '../src/ui/UI.js';

// Uses the actual loader markup; jsdom does not exercise layout, CSS or WebGPU.
const dom = new JSDOM( readFileSync( new URL( '../index.html', import.meta.url ), 'utf8' ), { url: 'https://example.test/', pretendToBeVisual: true } );
const { window } = dom;
for ( const key of [ 'window', 'document', 'localStorage', 'AbortController', 'requestAnimationFrame', 'cancelAnimationFrame' ] ) {
	globalThis[ key ] = key === 'requestAnimationFrame' || key === 'cancelAnimationFrame' ? window[ key ].bind( window ) : window[ key ];
}
const ui = new UI();
try {
	const key = ( code, value = code ) => window.dispatchEvent( new window.KeyboardEvent( 'keydown', { code, key: value, bubbles: true } ) );
	key( 'KeyH', 'h' );
	assert.equal( ui.panelOpen, true );
	key( 'F1' );
	assert.equal( ui.helpOpen, true );
	assert.equal( document.activeElement, ui.helpEl.querySelector( '.tw-help-close' ) );
	key( 'Escape' );
	assert.equal( ui.helpOpen, false );
	key( 'KeyP', 'p' );
	assert.equal( ui.photoMode, true );
	key( 'KeyH', 'h' );
	assert.equal( ui.photoMode, false );
	assert.equal( ui.panelOpen, false );

	let started = 0;
	const start = ui.showStartOverlay( () => started ++ );
	assert.equal( ui.isPointerOverUI, true );
	key( 'Enter' );
	await start;
	assert.equal( started, 1 );
	assert.equal( ui.root.classList.contains( 'is-starting' ), false );

	const loader = document.getElementById( 'loader' );
	ui.setLoading( 0.3, 'Compiling shaders…', 0.8 );
	assert.equal( loader.classList.contains( 'is-compiling' ), true );
	ui.setLoadingDetail( 2, 4 );
	assert.equal( loader.querySelector( '.loader-status' ).textContent, 'Compiling shaders · 2 / 4' );
	ui.setLoadingError( 'GPU unavailable' );
	assert.equal( loader.classList.contains( 'tw-error' ), true );
	assert.equal( loader.classList.contains( 'is-compiling' ), false );
	assert.equal( loader.querySelector( '.loader-status' ).textContent, 'GPU unavailable' );
	const hidden = ui.hideLoader();
	assert.equal( ui.hideLoader(), hidden );
	await hidden;
	assert.equal( loader.style.display, 'none' );
} finally {
	ui.dispose();
	dom.window.close();
}
console.log( 'UI overlay and loader DOM tests passed' );
