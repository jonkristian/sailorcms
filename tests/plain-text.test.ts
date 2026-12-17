import { describe, expect, it } from 'vitest';
import { plainText, type TextNodeLike } from '../src/lib/sailor/core/edit/plain-text';

const text = (value: string): TextNodeLike => ({
  nodeType: 3,
  nodeName: '#text',
  textContent: value,
  childNodes: []
});
const el = (name: string, ...children: (TextNodeLike | string)[]): TextNodeLike => ({
  nodeType: 1,
  nodeName: name.toUpperCase(),
  textContent: null,
  childNodes: children.map((c) => (typeof c === 'string' ? text(c) : c))
});

describe('plainText', () => {
  it('keeps <br> and the lines a browser types as <div>s, empty ones too', () => {
    expect(
      plainText(el('div', 'One', el('div', 'Two'), el('div', el('br')), el('div', 'Three')))
    ).toBe('One\nTwo\n\nThree');
    expect(plainText(el('div', 'One', el('br'), 'Two'))).toBe('One\nTwo');
  });

  it('puts list items on their own lines, skipping the whitespace between them', () => {
    const list = el('ul', '\n  ', el('li', 'Fast'), '\n  ', el('li', 'Calm'), '\n');
    expect(plainText(el('div', list))).toBe('Fast\nCalm');
  });

  it('starts a new line for text after a block', () => {
    expect(plainText(el('div', el('h3', 'Title'), 'Body'))).toBe('Title\nBody');
    expect(plainText(el('div', el('p', 'One'), el('p', 'Two')))).toBe('One\nTwo');
  });

  it('leaves inline elements and their spaces alone', () => {
    expect(plainText(el('div', 'A ', el('strong', 'bold'), ' word'))).toBe('A bold word');
  });
});
