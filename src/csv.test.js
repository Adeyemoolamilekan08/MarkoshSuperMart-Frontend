import { describe, expect, it } from 'vitest';
import { records } from './csv';

describe('records (splits a CSV into rows for batch import)', () => {
  it('splits on any kind of line ending', () => {
    expect(records('a,b\r\n1,2\n3,4\r5,6\n')).toEqual(['a,b', '1,2', '3,4', '5,6']);
  });
  it('keeps a line break inside quotes in the same row', () => {
    expect(records('sku,name\nA1,"Rice\n5kg"\nA2,Oil\n')).toEqual(['sku,name', 'A1,"Rice\n5kg"', 'A2,Oil']);
  });
  it('keeps escaped quotes and commas inside quotes', () => {
    expect(records('A1,"1,200","say ""hi"""\n')).toEqual(['A1,"1,200","say ""hi"""']);
  });
  it('keeps blank lines so row numbers match the file, and ignores the final newline', () => {
    expect(records('a\n\nb\n')).toEqual(['a', '', 'b']);
  });
  it('copes with no final newline and an empty file', () => {
    expect(records('a\nb')).toEqual(['a', 'b']);
    expect(records('')).toEqual([]);
  });
});
