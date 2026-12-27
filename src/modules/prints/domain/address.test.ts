import { parseAddress } from './address';

describe('parseAddress', () => {
  it.each([
    [' 192.168.1.20 ', { host: '192.168.1.20', port: 631 }],
    ['10.0.0.5:8631', { host: '10.0.0.5', port: 8631 }],
    ['192.168.1.256', null],
    ['192.168.1', null],
    ['printer.local', null],
    ['192.168.1.20:99999', null],
    ['', null],
  ])('%j', (text, address) => {
    expect(parseAddress(text)).toEqual(address);
  });
});
