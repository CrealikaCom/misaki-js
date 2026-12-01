import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardinal, expandAcronyms, expandIntegers, normalizeNumbers, normalizeTerms } from '../src/es-normalize.js';

test('Spanish integer expansion covers irregular forms and thousands', () => {
  for (const [n, expected] of [[16,'dieciséis'],[21,'veintiuno'],[100,'cien'],[101,'ciento uno'],
    [500,'quinientos'],[21000,'veintiún mil'],[31000,'treinta y un mil'],[1000000,'un millón'],
    [21000000,'veintiún millones']]) assert.equal(cardinal(n), expected);
  assert.equal(expandIntegers('Tengo 16 libros.'), 'Tengo dieciséis libros.');
  assert.throws(() => expandIntegers('1,25 €'), /context-aware/);
  assert.throws(() => cardinal(1e9), RangeError);
  assert.equal(expandAcronyms('PNV y UE'), 'pe ene uve y u e');
  assert.equal(expandAcronyms('VORONIN AL ASALTO DE LA CORONA'), 'VORONIN AL ASALTO DE LA CORONA');
  assert.equal(normalizeNumbers('1,25 € y 12,5 %'), 'un euro con veinticinco céntimos y doce coma cinco por ciento');
  assert.equal(normalizeNumbers('29/2/2024'), 'veintinueve de febrero de dos mil veinticuatro');
  assert.equal(normalizeNumbers('€ 1.234,50'), 'mil doscientos treinta y cuatro euros con cincuenta céntimos');
  assert.equal(normalizeNumbers('21 km y 1 kg'), 'veintiún kilómetros y un kilogramo');
  assert.equal(normalizeNumbers('1,5 km'), 'uno coma cinco kilómetros');
  assert.equal(normalizeNumbers('101 €'), 'ciento un euros');
  assert.equal(normalizeNumbers('1.000.000 €'), 'un millón de euros');
  assert.equal(normalizeNumbers('$2,05'), 'dos dólares con cinco centavos');
  assert.equal(normalizeNumbers('£1'), 'una libra');
  assert.equal(normalizeNumbers('£201'), 'doscientas una libras');
  assert.equal(normalizeNumbers('1 °C y 21 °C'), 'un grado celsius y veintiún grados celsius');
  assert.equal(normalizeNumbers('-5 y 2.ª'), 'menos cinco y segunda');
  assert.throws(() => normalizeNumbers('29/2/2023'), /invalid date/);
  assert.equal(normalizeTerms('Sr. Sol'), 'señor Sol');
  assert.equal(normalizeTerms('a@x.es'), 'a arroba equis punto e ese');
});
