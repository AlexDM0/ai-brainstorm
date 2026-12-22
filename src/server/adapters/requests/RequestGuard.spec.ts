import { describe, expect, test } from 'bun:test';
import { type RequestOrigins, requestRefusalFor } from './RequestGuard.ts';

/**
 * The names and the port must both match: a rebound domain name reaches the loopback address with its own name, and another
 * local server has another port.
 */

const PORT = 4567;
const fromCurl: RequestOrigins = { method: 'POST', host: 'localhost:4567', origin: null, contentType: 'application/json' };

describe('a request is taken', () => {
  test('by each loopback name with the port of the server, in any case', () => {
    for (const host of ['localhost:4567', '127.0.0.1:4567', '[::1]:4567', 'LocalHost:4567']) expect(requestRefusalFor({ ...fromCurl, host }, PORT)).toBeNull();
  });

  test('from the page on each loopback name', () => {
    for (const origin of ['http://localhost:4567', 'http://127.0.0.1:4567', 'http://[::1]:4567']) expect(requestRefusalFor({ ...fromCurl, origin }, PORT)).toBeNull();
  });

  test('without the port when it is the default port of HTTP', () => {
    expect(requestRefusalFor({ ...fromCurl, host: 'localhost', origin: 'http://localhost' }, 80)).toBeNull();
  });

  test('as JSON with a parameter, and as a read without a content type', () => {
    expect(requestRefusalFor({ ...fromCurl, contentType: 'Application/JSON; charset=utf-8' }, PORT)).toBeNull();
    expect(requestRefusalFor({ ...fromCurl, method: 'GET', contentType: null }, PORT)).toBeNull();
  });
});

describe('a request is refused', () => {
  test('on a host that is not a loopback name with the port of the server', () => {
    for (const host of [null, '', 'localhost', 'localhost:4568', 'evil.example:4567', 'localhost.evil.example:4567', '192.168.1.2:4567', '0.0.0.0:4567']) {
      expect({ host, refusal: requestRefusalFor({ ...fromCurl, method: 'GET', host }, PORT) }).toEqual({ host, refusal: 'foreignHost' });
    }
  });

  test('on an origin that is not the page', () => {
    for (const origin of ['', 'null', 'https://evil.example', 'https://localhost:4567', 'http://localhost', 'http://localhost:4568', 'http://localhost:4567.evil.example']) {
      expect({ origin, refusal: requestRefusalFor({ ...fromCurl, method: 'GET', origin }, PORT) }).toEqual({ origin, refusal: 'foreignOrigin' });
    }
  });

  test('on a POST with another content type or none', () => {
    for (const contentType of [null, '', 'text/plain', 'text/plain; application/json', 'application/jsonp']) {
      expect({ contentType, refusal: requestRefusalFor({ ...fromCurl, contentType }, PORT) }).toEqual({ contentType, refusal: 'notJson' });
    }
  });
});
