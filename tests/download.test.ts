import { describe, expect, it } from 'vitest';
import { downloadFile, isPrivateAddress } from '../src/lib/sailor/core/files/download.server';

describe('isPrivateAddress', () => {
  it('flags addresses off the public internet', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      '::',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1'
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });

  it('lets public addresses through', () => {
    for (const address of [
      '1.1.1.1',
      '172.32.0.1',
      '8.8.8.8',
      '2606:4700::1111',
      '::ffff:8.8.8.8'
    ]) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });
});

describe('downloadFile', () => {
  it('refuses private hosts and other protocols before fetching', async () => {
    await expect(
      downloadFile('http://127.0.0.1/secret', { maxBytes: 1000, publicOnly: true })
    ).rejects.toThrow('not a public address');
    await expect(downloadFile('file:///etc/passwd', { maxBytes: 1000 })).rejects.toThrow(
      'Only http and https'
    );
  });
});
