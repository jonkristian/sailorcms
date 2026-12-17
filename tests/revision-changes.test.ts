import { describe, expect, it } from 'vitest';
import { revisionChanges } from '../src/lib/sailor/core/content/revision-changes';

const fields = {
  title: { type: 'string', title: 'Title' },
  excerpt: { type: 'textarea', title: 'Excerpt' },
  content: { type: 'wysiwyg', title: 'Content' },
  featured_image: { type: 'file', title: 'Featured Image' },
  tags: { type: 'tags', title: 'Tags' },
  status: {
    type: 'select',
    title: 'Status',
    options: [
      { label: 'Draft', value: 'draft' },
      { label: 'Published', value: 'published' }
    ]
  }
};
const blockDefs = {
  hero: { name: 'Hero Section', fields: { title: { type: 'string', title: 'Title' } } },
  gallery: { name: 'Gallery', fields: { images: { type: 'file', title: 'Images' } } }
};

describe('revisionChanges', () => {
  it('lists changed fields by label and skips bookkeeping', () => {
    const changes = revisionChanges(
      { id: 'a', updated_at: 1, author_name: 'Kari', excerpt: 'Old', status: 'draft', content: '' },
      {
        id: 'a',
        updated_at: 2,
        author_name: 'Ola',
        excerpt: 'New',
        status: 'published',
        content: null
      },
      fields
    );
    expect(changes).toEqual([
      {
        type: 'field',
        label: 'Excerpt',
        block: undefined,
        from: { kind: 'text', text: 'Old' },
        to: { kind: 'text', text: 'New' }
      },
      {
        type: 'field',
        label: 'Status',
        block: undefined,
        from: { kind: 'text', text: 'Draft' },
        to: { kind: 'text', text: 'Published' }
      }
    ]);
  });

  it('shows rich text as plain text, files as counts and tags by name', () => {
    const [content, image, tags] = revisionChanges(
      { content: '<p>One</p>', featured_image: ['f1'], tags: [{ id: 't1', name: 'harbour' }] },
      { content: '<p>One</p><p>Two</p>', featured_image: ['f1', 'f2'], tags: [] },
      fields
    );
    expect(content).toMatchObject({ to: { kind: 'text', text: 'One Two' } });
    expect(image).toMatchObject({
      from: { kind: 'files', count: 1 },
      to: { kind: 'files', count: 2 }
    });
    expect(tags).toMatchObject({
      from: { kind: 'list', items: ['harbour'] },
      to: { kind: 'empty' }
    });
  });

  it('matches blocks by id: added, removed, reordered and edited inside', () => {
    const hero = { id: 'b1', blockType: 'hero', content: { title: 'Welcome' } };
    const gallery = { id: 'b2', blockType: 'gallery', content: { images: ['x'] } };
    const changes = revisionChanges(
      { blocks: [hero, gallery, { id: 'b3', blockType: 'hero', content: { title: 'Gone' } }] },
      {
        blocks: [
          { ...gallery, content: { images: ['x', 'y'] } },
          hero,
          { id: 'b4', blockType: 'hero', content: { title: 'New one' } }
        ]
      },
      fields,
      blockDefs
    );
    expect(changes).toEqual([
      { type: 'block-removed', block: 'Hero Section', title: 'Gone' },
      {
        type: 'field',
        label: 'Images',
        block: 'Gallery',
        from: { kind: 'files', count: 1 },
        to: { kind: 'files', count: 2 }
      },
      { type: 'block-added', block: 'Hero Section', title: 'New one' },
      { type: 'blocks-reordered' }
    ]);
  });

  it('finds nothing when only bookkeeping moved', () => {
    expect(
      revisionChanges({ updated_at: 1, title: 'A' }, { updated_at: 2, title: 'A' }, fields)
    ).toEqual([]);
  });
});
