import assert from 'node:assert/strict';
import { normHex, hexToRgb, rgbToHex, mixHex } from '../src/ui/color.js';
import { skyAt, phaseAt, fmtClock } from '../src/ui/timeOfDay.js';

assert.equal( normHex( '#AbC' ), '#aabbcc' );
assert.equal( normHex( 0x10203 ), '#010203' );
assert.equal( normHex( 'invalid' ), '#000000' );
assert.deepEqual( hexToRgb( '#aabbcc' ), [ 170, 187, 204 ] );
assert.equal( rgbToHex( -1, 127.5, 300 ), '#0080ff' );
assert.equal( mixHex( '#000', '#fff', 0.5 ), '#808080' );
assert.deepEqual( skyAt( 0 ), [ '#040915', '#0b1730' ] );
assert.deepEqual( skyAt( -1 ), skyAt( 23 ) );
assert.deepEqual( skyAt( 25 ), skyAt( 1 ) );
assert.equal( phaseAt( 5 ), 'Dawn' );
assert.equal( phaseAt( 12 ), 'Midday' );
assert.equal( fmtClock( -0.5 ), '23:30' );
assert.equal( fmtClock( 23 + 59.6 / 60 ), '00:00' );
console.log( 'UI helper tests passed' );
