import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  imageFromClipboard,
  isDescriptionValid,
  isSafeLink,
  isTitleValid,
  validateImage,
} from './central-ticket-form';

describe('isTitleValid', () => {
  it('exige de 3 a 200 caracteres, sem contar espaços nas pontas', () => {
    expect(isTitleValid('  ab  ')).toBe(false);
    expect(isTitleValid('abc')).toBe(true);
    expect(isTitleValid('x'.repeat(200))).toBe(true);
    expect(isTitleValid('x'.repeat(201))).toBe(false);
  });
});

describe('isDescriptionValid', () => {
  it('recusa descrição vazia ou só com espaços', () => {
    expect(isDescriptionValid('   ')).toBe(false);
    expect(isDescriptionValid('Travou')).toBe(true);
  });

  it('recusa descrição acima de 50.000 caracteres', () => {
    expect(isDescriptionValid('x'.repeat(50_000))).toBe(true);
    expect(isDescriptionValid('x'.repeat(50_001))).toBe(false);
  });
});

describe('validateImage', () => {
  it('aceita png, jpeg, webp e gif até 10 MB', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/gif']) {
      expect(validateImage({ type, size: MAX_IMAGE_BYTES })).toBeNull();
    }
  });

  it('recusa outro tipo de arquivo', () => {
    expect(validateImage({ type: 'application/pdf', size: 10 })).toMatch(/PNG, JPG, WEBP ou GIF/);
    expect(validateImage({ type: 'image/svg+xml', size: 10 })).not.toBeNull();
  });

  it('recusa imagem acima de 10 MB', () => {
    expect(validateImage({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toMatch(/10 MB/);
  });
});

describe('imageFromClipboard', () => {
  const item = (kind: string, type: string, file: File | null) =>
    ({ kind, type, getAsFile: () => file }) as unknown as DataTransferItem;

  it('devolve a primeira imagem colada', () => {
    const png = new File(['x'], 'print.png', { type: 'image/png' });
    expect(imageFromClipboard([item('string', 'text/plain', null), item('file', 'image/png', png)])).toBe(png);
  });

  it('devolve null quando só há texto', () => {
    expect(imageFromClipboard([item('string', 'text/plain', null)])).toBeNull();
    expect(imageFromClipboard(null)).toBeNull();
  });
});

describe('isSafeLink', () => {
  it('só aceita http(s)', () => {
    expect(isSafeLink('https://central.exemplo/t/HELP-12')).toBe(true);
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
    expect(isSafeLink('não é url')).toBe(false);
    expect(isSafeLink(undefined)).toBe(false);
  });
});
