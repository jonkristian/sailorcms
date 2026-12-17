import { describe, expect, it } from 'vitest';
import {
  cropFits,
  cropOption,
  fileUsesInput,
  parseCropParam,
  formatCropParam,
  parseUsageCrop,
  serializeUsageCrop
} from '../src/lib/sailor/core/files/file-use';

const crop = { x: 0.1, y: 0.2, width: 0.5, height: 0.4 };

describe('file uses', () => {
  it('reads the crop option from items or the legacy file key', () => {
    expect(cropOption({ items: { fileType: 'image' } })).toBeNull();
    expect(cropOption({ items: { crop: true } })).toEqual({});
    expect(cropOption({ file: { crop: { aspectRatio: 16 / 9 } } })).toEqual({
      aspectRatio: 16 / 9
    });
    expect(cropOption({ items: { crop: { aspectRatio: -1 } } })).toEqual({});
  });

  it('fits a crop only to a field that takes one, at its ratio', () => {
    expect(cropFits(crop, null)).toBe(false);
    expect(cropFits(crop, {})).toBe(true);
    expect(cropFits({ ...crop, ratio: 16 / 9 }, { aspectRatio: 16 / 9 })).toBe(true);
    expect(cropFits({ ...crop, ratio: 4 / 3 }, { aspectRatio: 16 / 9 })).toBe(false);
    expect(cropFits(crop, { aspectRatio: 16 / 9 })).toBe(false);
  });

  it('stores crops canonically and drops no-ops', () => {
    expect(parseUsageCrop(serializeUsageCrop({ ...crop, ratio: 1.5 }))).toEqual({
      ...crop,
      ratio: 1.5
    });
    expect(serializeUsageCrop({ x: 0, y: 0, width: 1, height: 1 })).toBeNull();
    expect(parseUsageCrop('not json')).toBeNull();
    expect(parseCropParam(formatCropParam(crop))).toEqual(crop);
    expect(parseCropParam('1,2')).toBeUndefined();
  });

  it('keeps settings a use leaves out, and clears those sent as null', () => {
    expect(
      fileUsesInput(['a', { id: 'b' }, { id: 'c', crop: null, alt_override: '  ' }, 'a', ''])
    ).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c', crop: null, alt_override: null }]);
    expect(fileUsesInput('["x"]')).toEqual([{ id: 'x' }]);
    expect(fileUsesInput('x')).toEqual([{ id: 'x' }]);
    expect(fileUsesInput('')).toEqual([]);
    expect(fileUsesInput([{ id: 'e', crop }], { aspectRatio: 2 })).toEqual([
      { id: 'e', crop: JSON.stringify({ ...crop, ratio: 2 }) }
    ]);
    expect(fileUsesInput([{ id: 'd', crop, alt_override: 'Here' }])).toEqual([
      { id: 'd', crop: JSON.stringify(crop), alt_override: 'Here' }
    ]);
  });
});
