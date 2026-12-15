import { describe, expect, it } from 'vitest';
import { groupScannedFiles, renderedCopyName } from '../src/lib/sailor/core/files/image-edits';

/** Storage's naming: stem, upload time in base 36 and four random characters. */
const stored = (name: string, time: number) => {
  const dot = name.lastIndexOf('.');
  return `${name.slice(0, dot)}-${time.toString(36)}abcd${name.slice(dot)}`;
};

describe('renderedCopyName', () => {
  it('marks the copy with its upload', () => {
    expect(renderedCopyName('uploads/photo-mabc1234wxyz.jpg')).toBe('photo-mabc1234wxyz.edit.jpg');
  });
});

describe('groupScannedFiles', () => {
  const upload = { path: stored('photo.jpg', 1_800_000_000_000) };
  const first = { path: stored(renderedCopyName(upload.path), 1_800_000_100_000) };
  const second = { path: stored(renderedCopyName(upload.path), 1_800_000_200_000) };
  const other = { path: stored('other.png', 1_800_000_000_000) };

  it('makes an upload and its copies one file showing the newest', () => {
    expect(groupScannedFiles([second, upload, other, first])).toEqual([
      { file: second, original: upload, previous: [first] },
      { file: other, previous: [] }
    ]);
  });

  it('keeps a copy without its upload as a file of its own', () => {
    expect(groupScannedFiles([first])).toEqual([{ file: first, previous: [] }]);
  });

  it('pairs across folders by name', () => {
    const inFolder = { path: `uploads/${upload.path}` };
    const copy = { path: `uploads/${first.path}` };
    expect(groupScannedFiles([copy, inFolder])).toEqual([
      { file: copy, original: inFolder, previous: [] }
    ]);
  });
});
